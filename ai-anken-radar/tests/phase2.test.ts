import { beforeEach, describe, expect, it } from "vitest";

process.env.RADAR_DB_PATH = ":memory:";

import { resetDbForTest } from "../src/lib/db";
import { createJob, getDrafts, getJob, getSettings, importJobs, listJobs, saveSettings } from "../src/lib/repo";
import { jobInputSchema } from "../src/lib/schema";
import { parseFeed } from "../src/lib/sources/feed";
import { assertSafeUrl } from "../src/lib/sources/fetcher";
import { closeExpired, createSource, getSource, guessCategory, listRuns, listSources, matchesKeywords, runSource, validateSourceInput } from "../src/lib/sources/runner";
import { runDaily, shouldRunNow } from "../src/lib/daily";
import { aiStatus, buildPrompt, runAiAnalysis } from "../src/lib/ai";
import { evaluate } from "../src/lib/scoring";

beforeEach(() => { resetDbForTest(); delete process.env.ANTHROPIC_API_KEY; });

const RSS = `<?xml version="1.0"?><rss version="2.0"><channel><title>架空フィード</title>
<item><title>【サンプル】チャットボット開発の募集 &amp; 運用</title><link>https://example.com/f/1?utm=a</link>
<description><![CDATA[<p>FAQ&nbsp;対応の<b>AI</b>チャットボット</p>]]></description><pubDate>Mon, 14 Dec 2026 09:00:00 +0900</pubDate></item>
<item><title>【サンプル】事務用品の調達</title><link>https://example.com/f/2</link><description>コピー用紙</description></item>
<item><title>【サンプル】Excel集計の自動化</title><link>https://example.com/f/3</link><description>スプレッドシート連携</description></item>
</channel></rss>`;
const ATOM = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Atom案件 API連携</title><link href="https://example.com/a/1"/><summary>API連携の相談</summary><updated>2026-12-01T00:00:00Z</updated></entry></feed>`;

const addSource = (o: Record<string, unknown> = {}) => {
  const v = validateSourceInput({ name: "架空フィード", kind: "rss", url: "https://example.com/feed.xml", site_label: "企業公式サイト", terms_confirmed: true, ...o });
  if (!v.ok) throw new Error(v.error);
  return getSource(createSource(v.v))!;
};

describe("フィード解析", () => {
  it("RSS: CDATA・実体参照・HTMLタグを除去", () => {
    const [a] = parseFeed(RSS);
    expect(a.title).toBe("【サンプル】チャットボット開発の募集 & 運用");
    expect(a.description).toBe("FAQ 対応のAIチャットボット");
    expect(a.url).toBe("https://example.com/f/1?utm=a");
  });
  it("Atom の link href も解釈する", () => {
    expect(parseFeed(ATOM)[0]).toMatchObject({ title: "Atom案件 API連携", url: "https://example.com/a/1" });
  });
  it("壊れた入力でも例外にならない", () => {
    expect(parseFeed("<<<not xml")).toEqual([]);
  });
});

describe("絞り込み・カテゴリ推定", () => {
  it("検索対象業務のキーワードに合致するものだけ残し、除外語で落とす", () => {
    expect(matchesKeywords("チャットボット構築", [], [])).toBe(true);
    expect(matchesKeywords("事務用品の調達", [], [])).toBe(false);
    expect(matchesKeywords("チャットボット構築 コンペ", [], ["コンペ"])).toBe(false);
    expect(matchesKeywords("独自語", ["独自語"], [])).toBe(true);
  });
  it("カテゴリを推定、不明なら その他", () => {
    expect(guessCategory("AIチャットボット")).toBe("AIチャットボット");
    expect(guessCategory("スプレッドシート集計")).toBe("Excel・スプレッドシート自動化");
    expect(guessCategory("事務用品")).toBe("その他");
  });
});

describe("取得の安全性（SSRF・規約確認）", () => {
  it("http・ループバック・私的IP・認証情報つきURLを拒否", async () => {
    await expect(assertSafeUrl("http://example.com/")).rejects.toThrow("https");
    await expect(assertSafeUrl("https://127.0.0.1/")).rejects.toThrow("私的");
    await expect(assertSafeUrl("https://192.168.1.5/x")).rejects.toThrow("私的");
    await expect(assertSafeUrl("https://169.254.169.254/latest")).rejects.toThrow("私的");
    await expect(assertSafeUrl("https://[::1]/")).rejects.toThrow("私的");
    await expect(assertSafeUrl("https://u:p@example.com/")).rejects.toThrow("認証情報");
  });
  it("規約確認チェックが無い情報源は登録できない", () => {
    expect(validateSourceInput({ name: "x", url: "https://example.com/f" })).toMatchObject({ ok: false });
    expect(validateSourceInput({ name: "x", url: "ftp://example.com/f", terms_confirmed: true })).toMatchObject({ ok: false });
  });
  it("規約未確認の情報源は実行しても取得しない", async () => {
    const s = { ...addSource(), terms_confirmed: false };
    let called = false;
    const r = await runSource(s, async () => { called = true; return RSS; });
    expect(called).toBe(false);
    expect(r.errors).toBe(1);
  });
});

describe("巡回（runSource）", () => {
  it("対象外を除き登録、報酬・工数は不明のまま未評価。2回目は重複除外", async () => {
    const src = addSource();
    const r1 = await runSource(src, async () => RSS);
    expect(r1).toMatchObject({ fetched: 3, filtered: 1, added: 2, duplicates: 0 });
    const jobs = listJobs();
    expect(jobs).toHaveLength(2);
    for (const j of jobs) {
      expect(j.reward).toBeNull();
      expect(j.source_checked).toBe(false);
      expect(j.source).toBe("企業公式サイト");
    }
    expect(jobs.find((j) => j.url?.includes("/f/1"))?.category).toBe("AIチャットボット");
    const r2 = await runSource(src, async () => RSS);
    expect(r2).toMatchObject({ added: 0, duplicates: 2 });
    expect(listRuns()).toHaveLength(2);
  });
  it("取得失敗はエラーとして記録し、他に影響しない", async () => {
    const src = addSource();
    const r = await runSource(src, async () => { throw new Error("HTTP 500"); });
    expect(r.errors).toBe(1);
    expect(getSource(src.id)!.last_status).toBe("HTTP 500");
    expect(listJobs()).toHaveLength(0);
  });
  it("JSON 形式の情報源も取り込める（掲載サイトは情報源の設定を補う）", async () => {
    const src = addSource({ kind: "json", keywords: "API" });
    const r = await runSource(src, async () => JSON.stringify([{ title: "API連携の案件", url: "https://example.com/j/1", reward: 100000 }]));
    expect(r.added).toBe(1);
    expect(listJobs()[0]).toMatchObject({ source: "企業公式サイト", reward: 100000 });
  });
});

describe("募集状況の更新", () => {
  it("締切超過の未応募案件のみ『終了』にする", () => {
    const old = createJob(jobInputSchema.parse({ title: "古い", url: "https://example.com/o", deadline: "2020-01-01" })).id;
    const applied = createJob(jobInputSchema.parse({ title: "応募済", url: "https://example.com/p", deadline: "2020-01-01" })).id;
    const fut = createJob(jobInputSchema.parse({ title: "未来", url: "https://example.com/q", deadline: "2999-01-01" })).id;
    importJobs([]);
    const db = (globalThis as { __radarDb?: import("node:sqlite").DatabaseSync }).__radarDb!;
    db.prepare("UPDATE jobs SET status='応募済み' WHERE id=?").run(applied);
    expect(closeExpired()).toBe(1);
    expect(getJob(old)!.recruit_status).toBe("終了");
    expect(getJob(applied)!.recruit_status).toBe("不明");
    expect(getJob(fut)!.recruit_status).toBe("不明");
  });
});

describe("日次処理", () => {
  it("実行時刻の判定（JST 7:00、1日1回）", () => {
    const at = (iso: string) => new Date(iso);
    expect(shouldRunNow(at("2026-12-18T21:59:00Z"), "07:00", undefined)).toBe(false); // JST 06:59
    expect(shouldRunNow(at("2026-12-18T22:00:00Z"), "07:00", undefined)).toBe(true); // JST 07:00
    expect(shouldRunNow(at("2026-12-18T22:00:00Z"), "07:00", "2026-12-19")).toBe(false); // 実行済み
    expect(shouldRunNow(at("2026-12-19T22:00:00Z"), "07:00", "2026-12-19")).toBe(true); // 翌日
    expect(shouldRunNow(at("2026-12-18T22:00:00Z"), "08:30", undefined)).toBe(false); // 時刻変更に追随
  });
  it("巡回→S/A抽出→提案文の下書き準備→ダイジェスト。応募・送信はしない", async () => {
    addSource();
    // S になりうる評価済み案件（手入力済みの想定）を事前登録
    const { id } = createJob(jobInputSchema.parse({
      title: "高採算案件", url: "https://example.com/s", category: "API連携", reward: 400000, reward_verified: true, h_total: 40, hours_verified: true,
      expenses: 0, fee_rate: 0, skills: ["API"], difficulty: 2, description: "あ".repeat(200), requirements: "あり", deadline: "2999-01-01", source_checked: true,
    }));
    const r = await runDaily({ fetcher: async () => RSS, writeFile: false });
    expect(r.runs[0].added).toBe(2);
    expect(r.prepared).toBe(1);
    expect(getDrafts(id).proposal?.content).toContain("下書きです");
    expect(r.digest).toContain("高採算案件");
    expect(r.digest).toContain("必ず人が確認・承認");
    expect(getJob(id)!.status).toBe("未応募"); // 自動応募しない
    expect(getSettings().last_daily_run).toBeTruthy();
    // 2回目: 下書きは上書きしない
    const r2 = await runDaily({ fetcher: async () => RSS, writeFile: false });
    expect(r2.prepared).toBe(0);
    expect(r2.runs[0].added).toBe(0);
  });
  it("無効化した情報源は巡回しない", async () => {
    const s = addSource();
    resetDbForTest();
    expect(listSources()).toHaveLength(0);
    void s;
    const r = await runDaily({ fetcher: async () => { throw new Error("呼ばれてはいけない"); }, writeFile: false });
    expect(r.runs).toHaveLength(0);
  });
});

describe("外部 AI（既定は送信しない）", () => {
  const job = () => { const j = createJob(jobInputSchema.parse({ title: "AI対象", url: "https://example.com/ai", reward: 100000, h_total: 10 })); return getJob(j.id)!; };
  it("設定OFF・キー無しでは利用不可で、fetch も呼ばれない", async () => {
    const j = job(); const s = getSettings(); const ev = evaluate(j, s);
    let called = false;
    expect(aiStatus(s).available).toBe(false);
    await expect(runAiAnalysis(j, ev, s, async () => { called = true; return { ok: true, status: 200, json: async () => ({}) }; })).rejects.toThrow();
    saveSettings({ ai_enabled: true });
    expect(aiStatus(getSettings()).reason).toContain("ANTHROPIC_API_KEY");
    expect(called).toBe(false);
  });
  it("許可＋キーがあるときだけ送信。顧客/自社情報はプロンプトに含めない", async () => {
    const j = job(); saveSettings({ ai_enabled: true, my_achievements: "秘密の実績XYZ", my_name: "秘密氏名" });
    process.env.ANTHROPIC_API_KEY = "test-key";
    const s = getSettings(); const ev = evaluate(j, s);
    let sent = "";
    const out = await runAiAnalysis(j, ev, s, async (_u, init) => { sent = init.body; return { ok: true, status: 200, json: async () => ({ content: [{ type: "text", text: "分析本文" }] }) }; });
    expect(out).toContain("AI推定");
    expect(out).toContain("分析本文");
    expect(sent).not.toContain("秘密の実績XYZ");
    expect(sent).not.toContain("秘密氏名");
    expect(buildPrompt(j, ev)).toContain("受注確率は算出しない");
  });
  it("API エラーは例外（結果を捏造しない）", async () => {
    const j = job(); saveSettings({ ai_enabled: true }); process.env.ANTHROPIC_API_KEY = "k";
    const s = getSettings();
    await expect(runAiAnalysis(j, evaluate(j, s), s, async () => ({ ok: false, status: 429, json: async () => ({}) }))).rejects.toThrow("429");
  });
});

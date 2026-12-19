import { beforeEach, describe, expect, it } from "vitest";

process.env.RADAR_DB_PATH = ":memory:";

import { resetDbForTest } from "../src/lib/db";
import {
  createJob, dashboard, deleteSamples, evaluateAll, getDrafts, getHistory, getJob, getSettings,
  hoursCorrectionFactor, importJobs, listJobs, saveDraft, saveSettings, setStatus, updateActuals, updateJob,
  type ImportResult,
} from "../src/lib/repo";
import { jobInputSchema, toNumberOrNull } from "../src/lib/schema";
import { dedupeKey, normalizeUrl } from "../src/lib/dedupe";
import { sampleJobs } from "../src/lib/samples";

beforeEach(() => resetDbForTest());

const mk = (o: Record<string, unknown> = {}) =>
  jobInputSchema.parse({ title: "テスト", url: "https://example.com/a", reward: 100000, h_total: 20, ...o });

describe("入力検証", () => {
  it("案件名が無いと拒否、不明な値は null になる", () => {
    expect(jobInputSchema.safeParse({}).success).toBe(false);
    const j = jobInputSchema.parse({ title: "x", reward: "不明", deadline: "不明", client: "" });
    expect(j.reward).toBeNull();
    expect(j.deadline).toBeNull();
    expect(j.client).toBeNull();
  });
  it("金額表記ゆれを解釈する", () => {
    expect(toNumberOrNull("300,000円")).toBe(300000);
    expect(toNumberOrNull("30万")).toBe(300000);
    expect(toNumberOrNull("応相談")).toBeNull();
  });
  it("不正な URL は拒否", () => {
    expect(jobInputSchema.safeParse({ title: "x", url: "javascript:alert(1)" }).success).toBe(false);
  });
});

describe("重複排除", () => {
  it("URL のクエリ・末尾スラッシュ・www の差は同一とみなす", () => {
    expect(normalizeUrl("https://www.Example.com/job/1/?utm=a#x")).toBe(normalizeUrl("https://example.com/job/1"));
  });
  it("URL が無い場合は掲載サイト+募集元+案件名で判定", () => {
    const a = dedupeKey({ url: null, source: "ランサーズ", client: "A社", title: "ＨＰ制作【急募】" });
    const b = dedupeKey({ url: null, source: "ランサーズ", client: "A社", title: "HP制作 急募" });
    expect(a).toBe(b);
  });
  it("取り込みで既存・同一バッチ内の重複を除外する", () => {
    createJob(mk());
    const r = importJobs([
      { title: "重複", url: "https://example.com/a?x=1" },
      { title: "新規", url: "https://example.com/b" },
      { title: "新規(同一バッチ重複)", url: "https://example.com/b" },
    ]) as ImportResult;
    expect(r.added).toBe(1);
    expect(r.duplicates).toHaveLength(2);
    expect(listJobs()).toHaveLength(2);
  });
});

describe("JSON 取り込み", () => {
  it("日本語キーでも取り込める。検証エラーの行は取り込まず理由を返す", () => {
    const r = importJobs({
      jobs: [
        { 案件名: "日本語キー案件", 契約報酬: "30万", 総作業時間: 30, 掲載サイト: "ランサーズ" },
        { 契約報酬: 1000 },
        "文字列",
      ],
    }) as ImportResult;
    expect(r.added).toBe(1);
    expect(r.errors).toHaveLength(2);
    const j = listJobs()[0];
    expect(j.reward).toBe(300000);
    expect(j.h_total).toBe(30);
    expect(j.reward_verified).toBe(false); // 指定が無ければ未確認
  });
  it("配列でない JSON は fatal", () => {
    expect(importJobs({ foo: 1 })).toHaveProperty("fatal");
  });
  it("dryRun は保存しない", () => {
    const r = importJobs([{ title: "a" }], { dryRun: true }) as ImportResult;
    expect(r.added).toBe(1);
    expect(listJobs()).toHaveLength(0);
  });
});

describe("サンプル案件", () => {
  it("すべて is_sample で架空と分かり、S〜C・未評価・重大リスクが揃う", () => {
    const r = importJobs(sampleJobs(), { markSample: true }) as ImportResult;
    expect(r.errors).toEqual([]);
    const views = evaluateAll(listJobs());
    expect(views.every((v) => v.job.is_sample && v.job.title.startsWith("【サンプル】"))).toBe(true);
    expect(views.every((v) => !v.job.url || v.job.url.startsWith("https://example.com/"))).toBe(true);
    const ranks = new Set(views.map((v) => v.ev.rank));
    for (const rk of ["S", "A", "B", "C", "未評価"]) expect(ranks.has(rk as never)).toBe(true);
    expect(views.some((v) => v.ev.majorRisk)).toBe(true);
    expect(deleteSamples()).toBe(10);
    expect(listJobs()).toHaveLength(0);
  });
});

describe("承認が必要な操作", () => {
  it("承認なしの『応募済み』『受注』は拒否され、状態が変わらない", () => {
    const { id } = createJob(mk());
    expect(setStatus(id, "応募済み", false)).toMatchObject({ ok: false });
    expect(setStatus(id, "受注", false)).toMatchObject({ ok: false });
    expect(getJob(id)!.status).toBe("未応募");
  });
  it("承認ありなら遷移でき、履歴に承認フラグが残る", () => {
    const { id } = createJob(mk());
    expect(setStatus(id, "提案準備", false)).toMatchObject({ ok: true });
    expect(setStatus(id, "応募済み", true)).toMatchObject({ ok: true });
    const h = getHistory(id);
    expect(h.map((x) => x.status)).toEqual(["未応募", "提案準備", "応募済み"]);
    expect(h[2].approved).toBe(1);
  });
  it("不正なステータスは拒否", () => {
    const { id } = createJob(mk());
    expect(setStatus(id, "なぞ", true)).toMatchObject({ ok: false });
  });
});

describe("更新・実績・ドラフト・設定", () => {
  it("送られた項目だけ更新し、他は変わらない", () => {
    const { id } = createJob(mk({ client: "A社", reward: 100000 }));
    expect(updateJob(id, { reward: 200000 })).toMatchObject({ ok: true });
    const j = getJob(id)!;
    expect(j.reward).toBe(200000);
    expect(j.client).toBe("A社");
  });
  it("別の案件と重複する URL への更新は拒否", () => {
    createJob(mk({ url: "https://example.com/1", title: "a" }));
    const { id } = createJob(mk({ url: "https://example.com/2", title: "b" }));
    expect(updateJob(id, { url: "https://example.com/1" })).toMatchObject({ ok: false });
  });
  it("ドラフトは保存・上書きできる", () => {
    const { id } = createJob(mk());
    saveDraft(id, "proposal", "v1");
    saveDraft(id, "proposal", "v2");
    expect(getDrafts(id).proposal?.content).toBe("v2");
  });
  it("設定の保存と既定値", () => {
    expect(getSettings().target_daily).toBe(50000);
    expect(getSettings().schedule_time).toBe("07:00");
    saveSettings({ target_daily: 60000, hours_per_day: 6 });
    expect(getSettings()).toMatchObject({ target_daily: 60000, hours_per_day: 6 });
  });
});

describe("ダッシュボード集計", () => {
  it("件数・受注率・月間売上/利益・実質平均日当・入金予定・ランキング", () => {
    const a = createJob(mk({ url: "https://example.com/a", title: "A", reward: 300000, h_total: 30 })).id;
    const b = createJob(mk({ url: "https://example.com/b", title: "B", reward: 100000, h_total: 20 })).id;
    createJob(mk({ url: "https://example.com/c", title: "C(未応募)" }));
    for (const id of [a, b]) setStatus(id, "応募済み", true);
    setStatus(a, "商談中", false);
    setStatus(a, "受注", true);
    setStatus(a, "開発中", false);
    setStatus(a, "納品済み", false);
    updateActuals(a, { act_revenue: 300000, act_fee: 30000, act_expense: 10000, act_hours: 32, payment_due: "2030-01-31" });
    const d = dashboard();
    expect(d.applied).toBe(2);
    expect(d.negotiating).toBe(1);
    expect(d.won).toBe(1);
    expect(d.winRate).toBe(50);
    expect(d.monthRevenue).toBe(300000);
    expect(d.monthProfit).toBe(260000);
    expect(d.avgDaily).toBe(Math.round((260000 / 32) * 8));
    expect(d.receivablesTotal).toBe(300000);
    expect(d.receivables[0].due).toBe("2030-01-31");
    expect(d.ranking[0]).toMatchObject({ id: a, profit: 260000 });
    expect(d.newToday).toBe(3);
  });
  it("応募が 0 件のとき受注率は null（0 除算しない）", () => {
    createJob(mk());
    expect(dashboard().winRate).toBeNull();
  });
  it("入金済みにすると入金予定から外れる", () => {
    const { id } = createJob(mk());
    setStatus(id, "納品済み", false);
    updateActuals(id, { act_revenue: 50000, act_hours: 5 });
    expect(dashboard().receivablesTotal).toBe(50000);
    setStatus(id, "入金済み", false);
    expect(dashboard().receivablesTotal).toBe(0);
  });
  it("実績が 3 件未満のうちは工数補正係数を出さない", () => {
    expect(hoursCorrectionFactor(listJobs()).factor).toBeNull();
  });
});

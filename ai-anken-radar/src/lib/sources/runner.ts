// 情報源の巡回: 取得 → キーワード絞り込み → 重複除外して登録 → 実行ログ。
// 報酬・工数・手数料などフィードに無い項目は null（不明）のまま登録する。推測で埋めない。
import { getDb } from "../db";
import { CATEGORIES } from "../constants";
import { jstDate } from "../dates";
import { normalizeDate } from "../dates";
import { logError } from "../logger";
import { importJobs, type ImportResult } from "../repo";
import { parseFeed } from "./feed";
import { safeFetchText, type Fetcher } from "./fetcher";

export interface Source {
  id: number; name: string; kind: "rss" | "json"; url: string; site_label: string;
  keywords: string[]; exclude_keywords: string[]; enabled: boolean; terms_confirmed: boolean;
  last_run_at: string | null; last_status: string | null; created_at: string;
}

/** 検索対象業務のキーワード（フィード側のタイトル・本文に含まれるか判定する） */
export const DEFAULT_KEYWORDS = [
  "AI", "生成AI", "ChatGPT", "チャットボット", "ホームページ", "Webサイト", "Webアプリ", "システム開発", "業務自動化", "自動化",
  "Excel", "スプレッドシート", "SNS運用", "MEO", "営業リスト", "データ分析", "API連携", "API", "DX", "デジタル化",
];

const CATEGORY_WORDS: [string, string[]][] = [
  ["AIチャットボット", ["チャットボット", "chatbot"]],
  ["AIシステム開発", ["生成AI", "chatgpt", "機械学習", "AI開発", "AIシステム", "ＡＩ"]],
  ["Excel・スプレッドシート自動化", ["excel", "エクセル", "スプレッドシート", "vba", "gas"]],
  ["業務自動化", ["自動化", "rpa", "効率化"]],
  ["API連携", ["api連携", "api"]],
  ["MEO対策", ["meo", "ローカルseo"]],
  ["SNS運用", ["sns運用", "インスタ", "instagram", "x運用"]],
  ["営業リスト作成", ["営業リスト", "リスト作成"]],
  ["データ分析", ["データ分析", "集計", "bi"]],
  ["自治体向けシステム開発", ["自治体", "市役所", "県庁", "庁内"]],
  ["DX支援", ["dx", "デジタル化"]],
  ["Webアプリ開発", ["webアプリ", "システム開発", "アプリ開発"]],
  ["ホームページ制作", ["ホームページ", "webサイト", "lp制作", "サイト制作", "wordpress"]],
];

export function guessCategory(text: string): string {
  const t = text.toLowerCase();
  for (const [cat, words] of CATEGORY_WORDS) if (words.some((w) => t.includes(w.toLowerCase()))) return cat;
  return "その他";
}

export function matchesKeywords(text: string, include: string[], exclude: string[]): boolean {
  const t = text.toLowerCase();
  if (exclude.some((w) => w && t.includes(w.toLowerCase()))) return false;
  const inc = include.length ? include : DEFAULT_KEYWORDS;
  return inc.some((w) => w && t.includes(w.toLowerCase()));
}

// ------------------------------------------------------------ sources CRUD
type Row = Record<string, string | number | null>;
const toSource = (r: Row): Source => ({
  ...(r as unknown as Source),
  keywords: JSON.parse(String(r.keywords ?? "[]")),
  exclude_keywords: JSON.parse(String(r.exclude_keywords ?? "[]")),
  enabled: Boolean(r.enabled),
  terms_confirmed: Boolean(r.terms_confirmed),
});

export const listSources = (): Source[] =>
  (getDb().prepare("SELECT * FROM sources ORDER BY id").all() as Row[]).map(toSource);
export const getSource = (id: number): Source | null => {
  const r = getDb().prepare("SELECT * FROM sources WHERE id=?").get(id) as Row | undefined;
  return r ? toSource(r) : null;
};

export interface SourceInput { name: string; kind: "rss" | "json"; url: string; site_label: string; keywords: string[]; exclude_keywords: string[]; terms_confirmed: boolean }

export function validateSourceInput(b: Record<string, unknown>): { ok: true; v: SourceInput } | { ok: false; error: string } {
  const name = String(b.name ?? "").trim();
  const url = String(b.url ?? "").trim();
  const kind = b.kind === "json" ? "json" : "rss";
  if (!name || name.length > 100) return { ok: false, error: "名称は1〜100文字で入力してください" };
  if (!/^https?:\/\//i.test(url) || url.length > 2000) return { ok: false, error: "URL は http(s):// で始めてください" };
  if (b.terms_confirmed !== true) return { ok: false, error: "取得元の利用規約・取得の可否を確認した旨のチェックが必要です" };
  const list = (v: unknown) => (Array.isArray(v) ? v : String(v ?? "").split(/[,、，\n]/)).map((x) => String(x).trim()).filter(Boolean).slice(0, 50);
  return { ok: true, v: { name, kind, url, site_label: String(b.site_label || "その他").slice(0, 100), keywords: list(b.keywords), exclude_keywords: list(b.exclude_keywords), terms_confirmed: true } };
}

export function createSource(v: SourceInput): number {
  const r = getDb()
    .prepare("INSERT INTO sources(name,kind,url,site_label,keywords,exclude_keywords,enabled,terms_confirmed,created_at) VALUES(?,?,?,?,?,?,1,1,?)")
    .run(v.name, v.kind, v.url, v.site_label, JSON.stringify(v.keywords), JSON.stringify(v.exclude_keywords), new Date().toISOString());
  return Number(r.lastInsertRowid);
}
export const setSourceEnabled = (id: number, enabled: boolean) => getDb().prepare("UPDATE sources SET enabled=? WHERE id=?").run(enabled ? 1 : 0, id).changes > 0;
export const deleteSource = (id: number) => getDb().prepare("DELETE FROM sources WHERE id=?").run(id).changes > 0;

export function listRuns(limit = 20) {
  return getDb().prepare("SELECT * FROM runs ORDER BY id DESC LIMIT ?").all(limit) as {
    id: number; at: string; source_name: string; fetched: number; added: number; duplicates: number; filtered: number; errors: number; message: string | null;
  }[];
}

// ------------------------------------------------------------ 実行
export interface RunSummary { source: string; fetched: number; added: number; duplicates: number; filtered: number; errors: number; message: string; addedIds: number[] }

export async function runSource(src: Source, fetcher: Fetcher = safeFetchText): Promise<RunSummary> {
  const sum: RunSummary = { source: src.name, fetched: 0, added: 0, duplicates: 0, filtered: 0, errors: 0, message: "", addedIds: [] };
  try {
    if (!src.terms_confirmed) throw new Error("利用規約の確認が未完了の情報源は実行しません");
    const body = await fetcher(src.url);
    let items: Record<string, unknown>[];
    if (src.kind === "json") {
      const j = JSON.parse(body);
      const arr = Array.isArray(j) ? j : Array.isArray(j?.jobs) ? j.jobs : null;
      if (!arr) throw new Error("JSON は配列または {jobs:[...]} 形式にしてください");
      items = arr.filter((x: unknown) => x && typeof x === "object").map((x: Record<string, unknown>) => ({ ...x, source: x.source ?? src.site_label }));
    } else {
      items = parseFeed(body).map((f) => ({
        title: f.title,
        url: f.url,
        description: f.description,
        source: src.site_label,
        category: guessCategory(`${f.title} ${f.description ?? ""}`),
        start_date: normalizeDate(f.date) ?? (f.date ? normalizeDate(new Date(f.date).toISOString()) : null),
        recruit_status: "募集中",
        fetched_at: new Date().toISOString(),
      }));
    }
    sum.fetched = items.length;
    const kept = items.filter((it) => matchesKeywords(`${it.title ?? ""} ${it.description ?? ""}`, src.keywords, src.exclude_keywords));
    sum.filtered = items.length - kept.length;
    const before = new Set((getDb().prepare("SELECT id FROM jobs").all() as { id: number }[]).map((r) => r.id));
    const res = importJobs(kept) as ImportResult | { fatal: string };
    if ("fatal" in res) throw new Error(res.fatal);
    sum.added = res.added;
    sum.duplicates = res.duplicates.length;
    sum.errors = res.errors.length;
    sum.addedIds = (getDb().prepare("SELECT id FROM jobs").all() as { id: number }[]).map((r) => r.id).filter((id) => !before.has(id));
    sum.message = "成功";
  } catch (e) {
    sum.errors += 1;
    sum.message = e instanceof Error ? e.message : String(e);
    logError(`source:${src.name}`, e);
  }
  const now = new Date().toISOString();
  getDb().prepare("UPDATE sources SET last_run_at=?, last_status=? WHERE id=?").run(now, sum.message, src.id);
  getDb()
    .prepare("INSERT INTO runs(at,source_id,source_name,fetched,added,duplicates,filtered,errors,message) VALUES(?,?,?,?,?,?,?,?,?)")
    .run(now, src.id, src.name, sum.fetched, sum.added, sum.duplicates, sum.filtered, sum.errors, sum.message);
  return sum;
}

/** 締切を過ぎた未応募・提案準備の案件を「終了」に更新（外部アクセスなし） */
export function closeExpired(): number {
  return Number(
    getDb()
      .prepare("UPDATE jobs SET recruit_status='終了', updated_at=? WHERE deadline IS NOT NULL AND deadline < ? AND recruit_status <> '終了' AND status IN ('未応募','提案準備')")
      .run(new Date().toISOString(), jstDate()).changes,
  );
}
export { CATEGORIES };

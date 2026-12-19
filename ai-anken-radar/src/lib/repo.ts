// データアクセス層。画面・API はここだけを経由する。
import { getDb, tx } from "./db";
import { dedupeKey } from "./dedupe";
import {
  APPROVAL_REQUIRED,
  DIRECT_SOURCES,
  STATUSES,
  type DraftKind,
  type Status,
} from "./constants";
import { evaluate, totalHoursOf, type Evaluation, type EvalJob, type Settings } from "./scoring";
import {
  actualsSchema,
  extractItems,
  formatZodError,
  jobInputSchema,
  jobPatchSchema,
  normalizeKeys,
  type ActualsInput,
  type JobInput,
} from "./schema";
import { jstDate, jstMonth } from "./dates";

type SqlVal = string | number | null;

export interface Job extends EvalJob {
  id: number;
  dedupe_key: string;
  client: string | null;
  start_date: string | null;
  continuation: string;
  fetched_at: string;
  risk_notes: string | null;
  status: Status;
  is_sample: boolean;
  act_revenue: number | null;
  act_fee: number | null;
  act_expense: number | null;
  act_hours: number | null;
  payment_due: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

const BOOL_COLS = ["reward_verified", "hours_verified", "source_checked", "major_risk", "skip_recommended", "is_sample"] as const;

function rowToJob(r: Record<string, SqlVal>): Job {
  const o: Record<string, unknown> = { ...r };
  for (const c of BOOL_COLS) o[c] = Boolean(r[c]);
  o.skills = JSON.parse(String(r.skills ?? "[]"));
  return o as unknown as Job;
}

// ---------------------------------------------------------------- settings
export const DEFAULT_SETTINGS: Settings = {
  target_daily: 50000,
  hours_per_day: 8,
  assumed_fee_rate: 0.2,
  platform_fee_rates: Object.fromEntries(DIRECT_SOURCES.map((s) => [s, 0])),
  my_skills: ["Next.js", "TypeScript", "Python", "Excel", "スプレッドシート", "API", "チャットボット", "業務自動化", "ホームページ制作", "データ分析"],
  apply_hours_correction: false,
  schedule_time: "07:00",
  notify_channel: "file",
  ai_enabled: false,
  my_name: "",
  my_profile: "",
  my_achievements: "",
};

export function getSettings(): Settings {
  const rows = getDb().prepare("SELECT key, value FROM settings").all() as { key: string; value: string }[];
  const s: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const { key, value } of rows) {
    try {
      s[key] = JSON.parse(value);
    } catch {
      /* 壊れた値は既定値のまま */
    }
  }
  return s as unknown as Settings;
}

export function saveSettings(patch: Partial<Settings>) {
  const db = getDb();
  const st = db.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value");
  tx(() => {
    for (const [k, v] of Object.entries(patch)) st.run(k, JSON.stringify(v));
  });
}

// ---------------------------------------------------------------- jobs
const INSERT_COLS = [
  "title", "client", "source", "url", "category", "start_date", "deadline", "recruit_status",
  "reward", "reward_verified", "h_sales", "h_meeting", "h_dev", "h_test", "h_fix", "h_delivery", "h_total",
  "hours_verified", "skills", "difficulty", "requirements", "description", "expenses", "fee_rate", "fee_amount",
  "continuation", "fetched_at", "source_checked", "major_risk", "skip_recommended", "risk_notes", "is_sample",
] as const;

function toDbValue(col: string, v: unknown): SqlVal {
  if (col === "skills") return JSON.stringify(v ?? []);
  if (typeof v === "boolean") return v ? 1 : 0;
  return (v ?? null) as SqlVal;
}

export function createJob(input: JobInput): { id: number } {
  const db = getDb();
  const now = new Date().toISOString();
  const key = dedupeKey(input);
  return tx(() => {
    const cols = [...INSERT_COLS, "dedupe_key", "created_at", "updated_at"];
    const vals = [...INSERT_COLS.map((c) => toDbValue(c, (input as Record<string, unknown>)[c])), key, now, now];
    const r = db
      .prepare(`INSERT INTO jobs(${cols.join(",")}) VALUES(${cols.map(() => "?").join(",")})`)
      .run(...vals);
    const id = Number(r.lastInsertRowid);
    db.prepare("INSERT INTO status_history(job_id,status,at,approved) VALUES(?,?,?,0)").run(id, "未応募", now);
    return { id };
  });
}

export function findByDedupeKey(key: string): { id: number } | undefined {
  return getDb().prepare("SELECT id FROM jobs WHERE dedupe_key = ?").get(key) as { id: number } | undefined;
}

export function getJob(id: number): Job | null {
  const r = getDb().prepare("SELECT * FROM jobs WHERE id = ?").get(id) as Record<string, SqlVal> | undefined;
  return r ? rowToJob(r) : null;
}

export function listJobs(): Job[] {
  const rows = getDb().prepare("SELECT * FROM jobs ORDER BY fetched_at DESC, id DESC").all() as Record<string, SqlVal>[];
  return rows.map(rowToJob);
}

export function updateJob(id: number, patch: Record<string, unknown>): { ok: true } | { ok: false; error: string } {
  const parsed = jobPatchSchema.safeParse(normalizeKeys(patch));
  if (!parsed.success) return { ok: false, error: formatZodError(parsed.error) };
  const data = parsed.data as Record<string, unknown>;
  // zod の default が入るため、実際に送られたキーだけを更新対象にする
  const sent = new Set(Object.keys(normalizeKeys(patch)));
  const cols = (INSERT_COLS as readonly string[]).filter((c) => sent.has(c));
  const existing = getJob(id);
  if (!existing) return { ok: false, error: "案件が見つかりません" };
  const sets = cols.map((c) => `${c} = ?`);
  const vals = cols.map((c) => toDbValue(c, data[c]));
  const merged = { ...existing, ...Object.fromEntries(cols.map((c) => [c, data[c]])) };
  const key = dedupeKey(merged);
  if (key !== existing.dedupe_key) {
    const dup = findByDedupeKey(key);
    if (dup && dup.id !== id) return { ok: false, error: `同じ案件（ID ${dup.id}）が既に登録されています` };
    sets.push("dedupe_key = ?");
    vals.push(key);
  }
  if (sets.length === 0) return { ok: true };
  sets.push("updated_at = ?");
  vals.push(new Date().toISOString());
  getDb().prepare(`UPDATE jobs SET ${sets.join(", ")} WHERE id = ?`).run(...vals, id);
  return { ok: true };
}

export function updateActuals(id: number, raw: unknown): { ok: true } | { ok: false; error: string } {
  const parsed = actualsSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: formatZodError(parsed.error) };
  const a: ActualsInput = parsed.data;
  const r = getDb()
    .prepare(
      "UPDATE jobs SET act_revenue=?, act_fee=?, act_expense=?, act_hours=?, payment_due=?, paid_at=?, updated_at=? WHERE id=?",
    )
    .run(a.act_revenue, a.act_fee, a.act_expense, a.act_hours, a.payment_due, a.paid_at, new Date().toISOString(), id);
  return r.changes ? { ok: true } : { ok: false, error: "案件が見つかりません" };
}

export function deleteJob(id: number): boolean {
  return getDb().prepare("DELETE FROM jobs WHERE id = ?").run(id).changes > 0;
}

/** ステータス変更。応募・契約（受注）は人間の承認が無ければ拒否する */
export function setStatus(id: number, status: string, approved: boolean, note?: string): { ok: true } | { ok: false; error: string } {
  if (!(STATUSES as readonly string[]).includes(status)) return { ok: false, error: "不正なステータスです" };
  const job = getJob(id);
  if (!job) return { ok: false, error: "案件が見つかりません" };
  if ((APPROVAL_REQUIRED as string[]).includes(status) && !approved)
    return { ok: false, error: `「${status}」への変更には人間の承認が必要です（応募・契約は自動実行しません）` };
  const now = new Date().toISOString();
  tx(() => {
    getDb().prepare("UPDATE jobs SET status=?, updated_at=? WHERE id=?").run(status, now, id);
    getDb()
      .prepare("INSERT INTO status_history(job_id,status,at,approved,note) VALUES(?,?,?,?,?)")
      .run(id, status, now, approved ? 1 : 0, note ?? null);
  });
  return { ok: true };
}

export function getHistory(id: number) {
  return getDb()
    .prepare("SELECT status, at, approved, note FROM status_history WHERE job_id = ? ORDER BY id")
    .all(id) as { status: Status; at: string; approved: number; note: string | null }[];
}

// ---------------------------------------------------------------- drafts
export function getDrafts(jobId: number): Partial<Record<DraftKind, { content: string; updated_at: string }>> {
  const rows = getDb().prepare("SELECT kind, content, updated_at FROM drafts WHERE job_id = ?").all(jobId) as {
    kind: DraftKind; content: string; updated_at: string;
  }[];
  return Object.fromEntries(rows.map((r) => [r.kind, { content: r.content, updated_at: r.updated_at }]));
}

export function saveDraft(jobId: number, kind: string, content: string): boolean {
  if (!getJob(jobId)) return false;
  getDb()
    .prepare(
      "INSERT INTO drafts(job_id,kind,content,updated_at) VALUES(?,?,?,?) ON CONFLICT(job_id,kind) DO UPDATE SET content=excluded.content, updated_at=excluded.updated_at",
    )
    .run(jobId, kind, content.slice(0, 50000), new Date().toISOString());
  return true;
}

export function deleteDraft(jobId: number, kind: string) {
  getDb().prepare("DELETE FROM drafts WHERE job_id=? AND kind=?").run(jobId, kind);
}

// ---------------------------------------------------------------- import
export interface ImportResult {
  total: number;
  added: number;
  duplicates: { index: number; title: string; existingId: number | null }[];
  errors: { index: number; title: string; message: string }[];
  dryRun: boolean;
}

/** JSON 取り込み。URL 等が同じ案件は重複として除外する（既存データは上書きしない） */
export function importJobs(json: unknown, opts: { dryRun?: boolean; markSample?: boolean } = {}): ImportResult | { fatal: string } {
  const items = extractItems(json);
  if (!items) return { fatal: "JSON は配列、または {\"jobs\": [...]} 形式で指定してください" };
  if (items.length > 2000) return { fatal: "一度に取り込めるのは 2000 件までです" };
  const res: ImportResult = { total: items.length, added: 0, duplicates: [], errors: [], dryRun: Boolean(opts.dryRun) };
  const seen = new Set<string>();
  items.forEach((raw, index) => {
    const title = raw && typeof raw === "object" ? String((raw as Record<string, unknown>)["title"] ?? (raw as Record<string, unknown>)["案件名"] ?? "") : "";
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      res.errors.push({ index, title, message: "オブジェクトではありません" });
      return;
    }
    const parsed = jobInputSchema.safeParse(normalizeKeys(raw as Record<string, unknown>));
    if (!parsed.success) {
      res.errors.push({ index, title, message: formatZodError(parsed.error) });
      return;
    }
    const input = parsed.data;
    if (opts.markSample) input.is_sample = true;
    const key = dedupeKey(input);
    const existing = findByDedupeKey(key);
    if (existing || seen.has(key)) {
      res.duplicates.push({ index, title: input.title, existingId: existing?.id ?? null });
      return;
    }
    seen.add(key);
    if (!opts.dryRun) createJob(input);
    res.added++;
  });
  return res;
}

export function deleteSamples(): number {
  return Number(getDb().prepare("DELETE FROM jobs WHERE is_sample = 1").run().changes);
}

export function countSamples(): number {
  return Number((getDb().prepare("SELECT COUNT(*) AS n FROM jobs WHERE is_sample = 1").get() as { n: number }).n);
}

export function exportAll() {
  const db = getDb();
  return {
    exported_at: new Date().toISOString(),
    schema: "ai-anken-radar/1",
    settings: getSettings(),
    jobs: listJobs(),
    status_history: db.prepare("SELECT * FROM status_history ORDER BY id").all(),
    drafts: db.prepare("SELECT * FROM drafts").all(),
  };
}

// ---------------------------------------------------------------- 実績からの補正
/** 実績工数 ÷ 想定工数 の平均（納品済み・入金済みで両方が揃った案件）。3 件未満は null */
export function hoursCorrectionFactor(jobs: Job[]): { factor: number | null; n: number } {
  const ratios: number[] = [];
  for (const j of jobs) {
    if (!["納品済み", "入金済み"].includes(j.status) || j.is_sample) continue;
    const est = totalHoursOf(j);
    if (est && est > 0 && j.act_hours && j.act_hours > 0) ratios.push(j.act_hours / est);
  }
  if (ratios.length < 3) return { factor: null, n: ratios.length };
  const avg = ratios.reduce((a, b) => a + b, 0) / ratios.length;
  return { factor: Math.round(avg * 100) / 100, n: ratios.length };
}

export interface JobView {
  job: Job;
  ev: Evaluation;
  expired: boolean;
}

export function evaluateAll(jobs: Job[], s: Settings = getSettings()): JobView[] {
  const { factor } = hoursCorrectionFactor(jobs);
  const today = jstDate();
  return jobs.map((job) => ({
    job,
    ev: evaluate(job, s, { hoursCorrection: factor ?? 1, today }),
    expired: job.recruit_status === "終了" || Boolean(job.deadline && job.deadline < today),
  }));
}

// ---------------------------------------------------------------- dashboard
export function dashboard() {
  const settings = getSettings();
  const jobs = listJobs();
  const views = evaluateAll(jobs, settings);
  const today = jstDate();
  const month = jstMonth();
  const hist = getDb().prepare("SELECT job_id, status, at FROM status_history").all() as { job_id: number; status: Status; at: string }[];
  const reached = new Map<string, Set<number>>();
  const firstAt = new Map<string, string>(); // `${job}:${status}` -> 最初に到達した日時
  for (const h of hist) {
    if (!reached.has(h.status)) reached.set(h.status, new Set());
    reached.get(h.status)!.add(h.job_id);
    const k = `${h.job_id}:${h.status}`;
    if (!firstAt.has(k) || h.at < firstAt.get(k)!) firstAt.set(k, h.at);
  }
  const everAny = (statuses: Status[]) => {
    const s = new Set<number>();
    for (const st of statuses) reached.get(st)?.forEach((id) => s.add(id));
    return s.size;
  };

  const active = views.filter((v) => v.job.status !== "見送り" && !v.expired && ["未応募", "提案準備"].includes(v.job.status));
  const count = (rank: string) => active.filter((v) => v.ev.rank === rank).length;

  const applied = everAny(["応募済み", "商談中", "受注", "開発中", "納品済み", "入金済み"]);
  const negotiating = everAny(["商談中", "受注", "開発中", "納品済み", "入金済み"]);
  const won = everAny(["受注", "開発中", "納品済み", "入金済み"]);

  // 売上・利益は「納品済み・入金済み」で実績が入力された案件のみ（予定値は混ぜない）
  const done = jobs.filter((j) => ["納品済み", "入金済み"].includes(j.status) && j.act_revenue != null);
  const profitOf = (j: Job) => (j.act_revenue ?? 0) - (j.act_fee ?? 0) - (j.act_expense ?? 0);
  const recognizedMonth = (j: Job) =>
    jstMonth(firstAt.get(`${j.id}:納品済み`) ?? firstAt.get(`${j.id}:入金済み`) ?? j.updated_at);
  const monthJobs = done.filter((j) => recognizedMonth(j) === month);
  const withHours = done.filter((j) => j.act_hours && j.act_hours > 0);
  const sumProfit = withHours.reduce((a, j) => a + profitOf(j), 0);
  const sumHours = withHours.reduce((a, j) => a + (j.act_hours ?? 0), 0);

  const receivables = jobs
    .filter((j) => j.status === "納品済み" && j.act_revenue != null)
    .map((j) => ({ id: j.id, title: j.title, amount: j.act_revenue!, due: j.payment_due }))
    .sort((a, b) => (a.due ?? "9999").localeCompare(b.due ?? "9999"));

  const ranking = done
    .map((j) => ({ id: j.id, title: j.title, profit: profitOf(j), is_sample: j.is_sample }))
    .sort((a, b) => b.profit - a.profit)
    .slice(0, 5);

  const corr = hoursCorrectionFactor(jobs);

  return {
    settings,
    today,
    month,
    newToday: jobs.filter((j) => jstDate(j.fetched_at) === today).length,
    sCount: count("S"),
    aCount: count("A"),
    topOpen: active
      .filter((v) => v.ev.rank === "S" || v.ev.rank === "A")
      .sort((a, b) => (b.ev.dailyRate ?? 0) - (a.ev.dailyRate ?? 0))
      .slice(0, 5),
    unevaluated: active.filter((v) => !v.ev.evaluated).length,
    totalJobs: jobs.length,
    applied,
    negotiating,
    won,
    winRate: applied > 0 ? Math.round((won / applied) * 1000) / 10 : null,
    monthRevenue: monthJobs.reduce((a, j) => a + (j.act_revenue ?? 0), 0),
    monthProfit: monthJobs.reduce((a, j) => a + profitOf(j), 0),
    avgDaily: sumHours > 0 ? Math.round((sumProfit / sumHours) * settings.hours_per_day) : null,
    avgDailyN: withHours.length,
    receivables,
    receivablesTotal: receivables.reduce((a, r) => a + r.amount, 0),
    ranking,
    correction: corr,
    sampleCount: jobs.filter((j) => j.is_sample).length,
  };
}

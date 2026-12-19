// 入力検証（フォーム・API・JSON 取り込み共通）。確認できない項目は null（=不明）として扱う。
import { z } from "zod";
import { CATEGORIES, CONTINUATIONS, RECRUIT_STATES } from "./constants";
import { normalizeDate } from "./dates";

/** 「300,000円」「30万」「不明」「」→ number | null */
export function toNumberOrNull(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  let s = String(v).trim();
  if (!s || s === "不明" || s === "未定") return null;
  s = s.replace(/[,，円¥￥\s]/g, "");
  const man = s.match(/^(\d+(?:\.\d+)?)万$/);
  if (man) return Math.round(Number(man[1]) * 10000);
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const numOrNull = (min = 0, max = Number.MAX_SAFE_INTEGER) =>
  z.preprocess(toNumberOrNull, z.number().min(min).max(max).nullable());

const strOrNull = z.preprocess((v) => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === "" || s === "不明" ? null : s;
}, z.string().max(20000).nullable());

const dateOrNull = z.preprocess(normalizeDate, z.string().nullable());

const bool = z.preprocess((v) => {
  if (typeof v === "string") return ["1", "true", "on", "はい", "確認済み"].includes(v);
  return Boolean(v);
}, z.boolean());

const skills = z.preprocess((v) => {
  if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
  if (typeof v === "string") return v.split(/[,、，\n]/).map((x) => x.trim()).filter(Boolean);
  return [];
}, z.array(z.string().max(100)).max(50));

/** 1 件の案件入力 */
export const jobInputSchema = z.object({
  title: z.string().trim().min(1, "案件名は必須です").max(300),
  client: strOrNull.default(null),
  source: z.string().trim().min(1).max(100).default("その他"),
  url: z.preprocess(
    (v) => (v === "" || v === undefined || v === "不明" ? null : v),
    z
      .string()
      .trim()
      .max(2000)
      .refine((s) => /^https?:\/\//i.test(s), "URL は http(s):// で始めてください")
      .nullable(),
  ).default(null),
  category: z.preprocess(
    (v) => ((CATEGORIES as readonly string[]).includes(String(v)) ? v : "その他"),
    z.string(),
  ).default("その他"),
  start_date: dateOrNull.default(null),
  deadline: dateOrNull.default(null),
  recruit_status: z.preprocess(
    (v) => ((RECRUIT_STATES as readonly string[]).includes(String(v)) ? v : "不明"),
    z.string(),
  ).default("不明"),
  reward: numOrNull().default(null),
  reward_verified: bool.default(false),
  h_sales: numOrNull(0, 10000).default(null),
  h_meeting: numOrNull(0, 10000).default(null),
  h_dev: numOrNull(0, 10000).default(null),
  h_test: numOrNull(0, 10000).default(null),
  h_fix: numOrNull(0, 10000).default(null),
  h_delivery: numOrNull(0, 10000).default(null),
  h_total: numOrNull(0, 10000).default(null),
  hours_verified: bool.default(false),
  skills: skills.default([]),
  difficulty: numOrNull(1, 5).default(null),
  requirements: strOrNull.default(null),
  description: strOrNull.default(null),
  expenses: numOrNull().default(null),
  fee_rate: numOrNull(0, 1).default(null),
  fee_amount: numOrNull().default(null),
  continuation: z.preprocess(
    (v) => ((CONTINUATIONS as readonly string[]).includes(String(v)) ? v : "不明"),
    z.string(),
  ).default("不明"),
  fetched_at: z.preprocess(
    (v) => {
      if (!v) return new Date().toISOString();
      const t = Date.parse(String(v));
      return Number.isNaN(t) ? new Date().toISOString() : new Date(t).toISOString();
    },
    z.string(),
  ).default(() => new Date().toISOString()),
  source_checked: bool.default(false),
  major_risk: bool.default(false),
  skip_recommended: bool.default(false),
  risk_notes: strOrNull.default(null),
  is_sample: bool.default(false),
});
export type JobInput = z.infer<typeof jobInputSchema>;

/** 更新用: 送られたキーだけ検証する */
export const jobPatchSchema = jobInputSchema.partial();

/** 実績（受注後に記録）*/
export const actualsSchema = z.object({
  act_revenue: numOrNull().default(null),
  act_fee: numOrNull().default(null),
  act_expense: numOrNull().default(null),
  act_hours: numOrNull(0, 100000).default(null),
  payment_due: dateOrNull.default(null),
  paid_at: dateOrNull.default(null),
});
export type ActualsInput = z.infer<typeof actualsSchema>;

export const settingsSchema = z.object({
  target_daily: z.preprocess(toNumberOrNull, z.number().min(1000).max(10_000_000)),
  hours_per_day: z.preprocess(toNumberOrNull, z.number().min(1).max(24)),
  assumed_fee_rate: z.preprocess(toNumberOrNull, z.number().min(0).max(1)),
  platform_fee_rates: z.record(z.string(), z.number().min(0).max(1)),
  my_skills: skills,
  apply_hours_correction: bool,
  schedule_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "HH:MM 形式で入力してください"),
  notify_channel: z.enum(["none", "file", "email", "line"]),
  ai_enabled: bool,
  my_name: z.string().max(200),
  my_profile: z.string().max(5000),
  my_achievements: z.string().max(10000),
});
export type SettingsInput = z.infer<typeof settingsSchema>;

/** 日本語キーの JSON（ChatGPT 等が出力しがち）を英語キーへ寄せる */
const KEY_ALIASES: Record<string, string> = {
  案件名: "title",
  タイトル: "title",
  募集元: "client",
  クライアント: "client",
  掲載サイト: "source",
  情報源: "source",
  案件URL: "url",
  URL: "url",
  カテゴリ: "category",
  募集開始日: "start_date",
  締切日: "deadline",
  締切: "deadline",
  募集状況: "recruit_status",
  契約報酬: "reward",
  報酬: "reward",
  報酬確認済み: "reward_verified",
  必要スキル: "skills",
  難易度: "difficulty",
  応募条件: "requirements",
  依頼内容: "description",
  概要: "description",
  想定経費: "expenses",
  手数料率: "fee_rate",
  手数料: "fee_amount",
  継続契約の可能性: "continuation",
  情報取得日時: "fetched_at",
  原文確認状況: "source_checked",
  想定作業時間: "h_total",
  総作業時間: "h_total",
  作業時間確認済み: "hours_verified",
  営業工数: "h_sales",
  打合せ工数: "h_meeting",
  開発工数: "h_dev",
  テスト工数: "h_test",
  修正工数: "h_fix",
  納品工数: "h_delivery",
};
const CAMEL: Record<string, string> = {
  startDate: "start_date",
  recruitStatus: "recruit_status",
  rewardVerified: "reward_verified",
  hoursSales: "h_sales",
  hoursMeeting: "h_meeting",
  hoursDev: "h_dev",
  hoursTest: "h_test",
  hoursFix: "h_fix",
  hoursDelivery: "h_delivery",
  hoursTotal: "h_total",
  totalHours: "h_total",
  estimatedHours: "h_total",
  hoursVerified: "hours_verified",
  feeRate: "fee_rate",
  feeAmount: "fee_amount",
  fetchedAt: "fetched_at",
  sourceChecked: "source_checked",
  majorRisk: "major_risk",
  skipRecommended: "skip_recommended",
  riskNotes: "risk_notes",
  isSample: "is_sample",
};

export function normalizeKeys(raw: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    const key = KEY_ALIASES[k] || CAMEL[k] || k;
    out[key] = v;
  }
  return out;
}

/** 取り込み対象 JSON（配列 または {jobs:[...]} ）を配列にそろえる */
export function extractItems(json: unknown): unknown[] | null {
  if (Array.isArray(json)) return json;
  if (json && typeof json === "object") {
    const o = json as Record<string, unknown>;
    if (Array.isArray(o.jobs)) return o.jobs;
    if (Array.isArray(o.items)) return o.items;
    if (Array.isArray(o.案件)) return o.案件;
  }
  return null;
}

export function formatZodError(e: z.ZodError): string {
  return e.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join(" / ");
}

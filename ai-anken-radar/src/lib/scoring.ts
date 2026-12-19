// 案件評価（100点満点）・実質日当・ランク判定。副作用なしの純粋関数のみ。
import { CATEGORIES, HOUR_PHASES, type Rank } from "./constants";
import { daysBetween, jstDate } from "./dates";

export interface Settings {
  target_daily: number; // 目標日当（円）
  hours_per_day: number; // 1日の作業時間
  assumed_fee_rate: number; // 手数料不明時の仮定率（仮定値であることを明示する）
  platform_fee_rates: Record<string, number>; // 掲載サイト別の手数料率（ユーザー設定）
  my_skills: string[];
  apply_hours_correction: boolean; // 実績に基づく工数補正を評価に使う
  schedule_time: string;
  notify_channel: "none" | "file" | "email" | "line";
  ai_enabled: boolean; // 外部 AI API の利用を許可（既定 false）
  last_daily_run?: string;
  my_name: string;
  my_profile: string;
  my_achievements: string;
}

/** 評価に必要な案件フィールド */
export interface EvalJob {
  title: string;
  source: string;
  category: string;
  deadline: string | null;
  recruit_status: string;
  reward: number | null;
  reward_verified: boolean | number;
  h_sales: number | null;
  h_meeting: number | null;
  h_dev: number | null;
  h_test: number | null;
  h_fix: number | null;
  h_delivery: number | null;
  h_total: number | null;
  hours_verified: boolean | number;
  skills: string[];
  difficulty: number | null;
  requirements: string | null;
  description: string | null;
  expenses: number | null;
  fee_rate: number | null;
  fee_amount: number | null;
  source_checked: boolean | number;
  major_risk: boolean | number;
  skip_recommended: boolean | number;
  url: string | null;
}

export interface Evaluation {
  evaluated: boolean;
  unevaluatedReason?: string;
  rank: Rank;
  total: number | null;
  breakdown: { profit: number; fit: number; clarity: number; risk: number } | null;
  dailyRate: number | null;
  reward: number | null;
  fee: number | null;
  expenses: number | null;
  net: number | null;
  totalHours: number | null;
  /** 仮定値・未確認値を含む評価か */
  provisional: boolean;
  assumptions: string[];
  notes: string[];
  majorRisk: boolean;
  riskReasons: string[];
}

export const RANK_THRESHOLDS = {
  S: { score: 85, dailyRatio: 1 },
  A: { score: 70, dailyRatio: 0.65 }, // 目標5万円なら 32,500円
  B: { score: 50, dailyRatio: 0.35 }, // 目標5万円なら 17,500円
} as const;

const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** 総作業時間（営業・打合せ・開発・テスト・修正・納品の合計）。内訳が無ければ直接入力値 */
export function totalHoursOf(j: EvalJob): number | null {
  const parts = HOUR_PHASES.map((p) => j[p.key]).filter((v): v is number => typeof v === "number");
  if (parts.length > 0) return round1(parts.reduce((a, b) => a + b, 0));
  return typeof j.h_total === "number" ? j.h_total : null;
}

/** 実質日当 = (契約報酬 − 手数料 − 追加経費) ÷ 総作業時間 × 1日の作業時間 */
export function effectiveDaily(
  reward: number,
  fee: number,
  expenses: number,
  totalHours: number,
  hoursPerDay: number,
): number {
  return ((reward - fee - expenses) / totalHours) * hoursPerDay;
}

const MAJOR_RISK_WORDS = ["無償", "無料で", "無報酬", "ボランティア", "コンペ", "成果報酬のみ", "採用された場合のみ"];
const MINOR_RISK_WORDS = ["実績作り", "テスト案件", "修正無制限", "何度でも修正", "ノーギャラ", "即日納品", "格安", "低予算"];
const VAGUE_WORDS = ["応相談", "別途相談", "詳細は", "一式", "要相談", "未定"];

/** 手数料の決定順: 金額指定 > 率指定 > 掲載サイト別設定 > 仮定率（仮定として明示） */
export function resolveFee(
  j: Pick<EvalJob, "fee_amount" | "fee_rate" | "source">,
  reward: number,
  s: Settings,
): { fee: number; assumed: boolean; note: string } {
  if (j.fee_amount != null) return { fee: j.fee_amount, assumed: false, note: "手数料: 入力値" };
  if (j.fee_rate != null)
    return { fee: Math.round(reward * j.fee_rate), assumed: false, note: `手数料率 ${round1(j.fee_rate * 100)}%` };
  const siteRate = s.platform_fee_rates[j.source];
  if (siteRate != null)
    return { fee: Math.round(reward * siteRate), assumed: false, note: `掲載サイト別の設定 ${round1(siteRate * 100)}%` };
  return {
    fee: Math.round(reward * s.assumed_fee_rate),
    assumed: true,
    note: `手数料が不明のため仮定率 ${round1(s.assumed_fee_rate * 100)}% を適用（仮定値）`,
  };
}

export function evaluate(
  j: EvalJob,
  s: Settings,
  opts: { hoursCorrection?: number; today?: string } = {},
): Evaluation {
  const today = opts.today ?? jstDate();
  const base: Evaluation = {
    evaluated: false,
    rank: "未評価",
    total: null,
    breakdown: null,
    dailyRate: null,
    reward: j.reward,
    fee: null,
    expenses: j.expenses,
    net: null,
    totalHours: null,
    provisional: false,
    assumptions: [],
    notes: [],
    majorRisk: false,
    riskReasons: [],
  };

  // --- 未評価の判定（報酬不明は必ず未評価。作業時間が無ければ日当を出せない）---
  if (j.reward == null) return { ...base, unevaluatedReason: "契約報酬が不明のため未評価" };
  if (j.reward <= 0) return { ...base, unevaluatedReason: "契約報酬が 0 円以下のため未評価" };
  const rawHours = totalHoursOf(j);
  if (rawHours == null || rawHours <= 0)
    return { ...base, unevaluatedReason: "総作業時間が不明のため未評価（「工数の目安を入力」で推定値を入れられます）" };

  const assumptions: string[] = [];
  const notes: string[] = [];

  // --- 実質日当 ---
  let hours = rawHours;
  const corr = opts.hoursCorrection ?? 1;
  if (s.apply_hours_correction && corr !== 1) {
    hours = round1(rawHours * corr);
    assumptions.push(`実績に基づく工数補正 ×${corr.toFixed(2)} を適用（${rawHours}h → ${hours}h）`);
  }
  const feeInfo = resolveFee(j, j.reward, s);
  if (feeInfo.assumed) assumptions.push(feeInfo.note);
  const expenses = j.expenses ?? 0;
  if (j.expenses == null) assumptions.push("想定経費が不明のため 0 円として計算（仮定値）");
  if (!j.reward_verified) assumptions.push("契約報酬は原文で未確認");
  if (!j.hours_verified) assumptions.push("総作業時間は推定値（未確認）");

  const net = j.reward - feeInfo.fee - expenses;
  const daily = effectiveDaily(j.reward, feeInfo.fee, expenses, hours, s.hours_per_day);

  // --- 採算性 50点: 実質日当 / 目標日当 ---
  const profit = daily <= 0 ? 0 : 50 * clamp(daily / s.target_daily, 0, 1);

  // --- 対応可能性 25点: カテゴリ適合10 + 難易度10 + スキル一致5 ---
  const catScore = (CATEGORIES as readonly string[]).includes(j.category) && j.category !== "その他" ? 10 : 3;
  let diffScore = 5;
  if (j.difficulty != null) diffScore = [10, 8, 5, 2, 0][clamp(Math.round(j.difficulty), 1, 5) - 1];
  else notes.push("難易度が不明のため中間点（5/10）で採点");
  let skillScore = 2.5;
  if (j.skills.length > 0) {
    const mine = s.my_skills.map((x) => x.toLowerCase());
    const hit = j.skills.filter((sk) => {
      const k = sk.toLowerCase();
      return mine.some((m) => m && (k.includes(m) || m.includes(k)));
    }).length;
    skillScore = 5 * (hit / j.skills.length);
  } else notes.push("必要スキルが不明のため中間点（2.5/5）で採点");
  const fit = catScore + diffScore + skillScore;

  // --- 依頼内容の明確さ 15点 ---
  const descLen = (j.description ?? "").length;
  let clarity = descLen === 0 ? 0 : descLen < 50 ? 1 : descLen < 150 ? 3 : 5;
  clarity += j.deadline ? 2 : 0;
  clarity += 3; // 報酬が判明している（未評価でない案件は必ず該当）
  clarity += j.requirements ? 2 : 0;
  clarity += j.skills.length > 0 ? 1 : 0;
  clarity += j.url ? 1 : 0;
  clarity += j.source_checked ? 1 : 0;
  const text = [j.title, j.description, j.requirements].filter(Boolean).join(" ");
  const vague = VAGUE_WORDS.filter((w) => text.includes(w)).length;
  clarity = clamp(clarity - Math.min(vague, 2), 0, 15);

  // --- リスクの低さ 10点 ---
  let risk = 10;
  const riskReasons: string[] = [];
  const majorHits = MAJOR_RISK_WORDS.filter((w) => text.includes(w));
  const minorHits = MINOR_RISK_WORDS.filter((w) => text.includes(w));
  const major = Boolean(j.major_risk) || majorHits.length > 0;
  if (Boolean(j.major_risk)) riskReasons.push("手動で重大リスクに設定");
  if (majorHits.length) riskReasons.push(`重大リスクの語句: ${majorHits.join("・")}`);
  if (major) risk -= 5;
  if (minorHits.length) {
    risk -= Math.min(4, minorHits.length * 2);
    riskReasons.push(`注意が必要な語句: ${minorHits.join("・")}`);
  }
  if (!j.source_checked) {
    risk -= 2;
    riskReasons.push("原文を未確認（掲載内容の食い違いリスク）");
  }
  if (j.deadline) {
    const left = daysBetween(today, j.deadline);
    if (left < 0) riskReasons.push(`締切を ${-left} 日超過`);
    else if (left <= 3) {
      risk -= 2;
      riskReasons.push(`締切まで ${left} 日（準備期間が短い）`);
    }
  }
  if (feeInfo.assumed) riskReasons.push("手数料が仮定値のため採算がぶれる可能性");
  risk = clamp(risk, 0, 10);

  const total = round1(profit + fit + clarity + risk);

  // --- ランク ---
  const ratio = daily / s.target_daily;
  let rank: Rank = "C";
  if (!Boolean(j.skip_recommended)) {
    if (total >= RANK_THRESHOLDS.S.score && ratio >= RANK_THRESHOLDS.S.dailyRatio && !major) rank = "S";
    else if (total >= RANK_THRESHOLDS.A.score && ratio >= RANK_THRESHOLDS.A.dailyRatio && !major) rank = "A";
    else if (total >= RANK_THRESHOLDS.B.score && ratio >= RANK_THRESHOLDS.B.dailyRatio) rank = "B";
  } else notes.push("見送り推奨に設定されているため C ランク");

  return {
    evaluated: true,
    rank,
    total,
    breakdown: { profit: round1(profit), fit: round1(fit), clarity: round1(clarity), risk: round1(risk) },
    dailyRate: Math.round(daily),
    reward: j.reward,
    fee: feeInfo.fee,
    expenses,
    net,
    totalHours: hours,
    provisional: assumptions.length > 0,
    assumptions,
    notes,
    majorRisk: major,
    riskReasons,
  };
}

/** ランク基準の説明（目標日当に連動） */
export function rankCriteria(targetDaily: number) {
  return {
    S: { score: 85, daily: Math.round(targetDaily * 1) },
    A: { score: 70, daily: Math.round(targetDaily * 0.65) },
    B: { score: 50, daily: Math.round(targetDaily * 0.35) },
  };
}

// 外部 AI（Anthropic Messages API）による案件分析。外部送信・従量課金が発生するため、
// (1) 設定で ai_enabled=true  (2) 環境変数 ANTHROPIC_API_KEY  (3) 画面での案件ごとの確認 の全てが揃うときだけ実行する。
// 送るのは案件の公開情報のみ（自社の実績・顧客情報は送らない）。結果は「AI推定」として保存・表示する。
import type { Job } from "./repo";
import type { Evaluation, Settings } from "./scoring";

export type AiFetch = (url: string, init: { method: string; headers: Record<string, string>; body: string; signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

export const AI_MODEL = () => process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

export function aiStatus(s: Settings): { available: boolean; reason: string } {
  if (!s.ai_enabled) return { available: false, reason: "設定で外部 AI の利用が許可されていません" };
  if (!process.env.ANTHROPIC_API_KEY) return { available: false, reason: "環境変数 ANTHROPIC_API_KEY が未設定です" };
  return { available: true, reason: "" };
}

export function buildPrompt(job: Job, ev: Evaluation): string {
  const facts = {
    案件名: job.title, カテゴリ: job.category, 掲載サイト: job.source, 契約報酬: job.reward ?? "不明", 締切: job.deadline ?? "不明",
    必要スキル: job.skills.length ? job.skills : "不明", 応募条件: job.requirements ?? "不明", 依頼内容: job.description ?? "不明",
    システムの暫定評価: ev.evaluated ? { ランク: ev.rank, 実質日当: ev.dailyRate, 暫定: ev.provisional } : "未評価",
  };
  return [
    "あなたは受託開発・業務自動化の案件を審査するシニアエンジニア兼経営コンサルタントです。",
    "次の案件情報だけを根拠に、日本語で分析してください。原文にない数値・事実・実績を作らないこと。不明な点は「不明」と書き、顧客への確認事項に回すこと。",
    "出力見出し: 受注推奨理由 / 見送り理由 / 必要な技術 / 想定作業工程 / 想定工数の見立て（推定と明記） / 顧客への確認事項 / 開発リスク / 継続契約の提案 / ChatGPTとClaude Codeの役割分担。",
    "受注確率は算出しないこと。",
    "",
    "案件情報(JSON):",
    JSON.stringify(facts, null, 2),
  ].join("\n");
}

export async function runAiAnalysis(job: Job, ev: Evaluation, s: Settings, f: AiFetch = fetch as unknown as AiFetch): Promise<string> {
  const st = aiStatus(s);
  if (!st.available) throw new Error(st.reason);
  const res = await f("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY!, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: AI_MODEL(), max_tokens: 2000, messages: [{ role: "user", content: buildPrompt(job, ev) }] }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`AI API がエラーを返しました（HTTP ${res.status}）`);
  const data = (await res.json()) as { content?: { type: string; text?: string }[] };
  const text = (data.content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n").trim();
  if (!text) throw new Error("AI の応答が空でした");
  return `【AI推定（${AI_MODEL()}）】入力情報のみに基づく推定です。事実確認は原文で行ってください。\n\n${text}`;
}

"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CATEGORIES, CONTINUATIONS, HOURS_HINT, HOUR_PHASES, RECRUIT_STATES, SOURCES } from "@/lib/constants";
import { Field } from "./ui";
import { api } from "./api-client";

type V = Record<string, string | boolean>;

export default function JobForm({ id, initial }: { id?: number; initial?: V }) {
  const router = useRouter();
  const [v, setV] = useState<V>({
    title: "", client: "", source: "クラウドワークス", url: "", category: "その他", start_date: "", deadline: "",
    recruit_status: "募集中", reward: "", reward_verified: false, h_sales: "", h_meeting: "", h_dev: "", h_test: "", h_fix: "", h_delivery: "", h_total: "",
    hours_verified: false, skills: "", difficulty: "", requirements: "", description: "", expenses: "", fee_rate: "", fee_amount: "",
    continuation: "不明", source_checked: false, major_risk: false, skip_recommended: false, risk_notes: "", ...initial,
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string, val: string | boolean) => setV((p) => ({ ...p, [k]: val }));
  const t = (k: string) => String(v[k] ?? "");
  const breakdownSum = HOUR_PHASES.reduce((a, p) => a + (Number(v[p.key]) || 0), 0);
  const hasBreakdown = HOUR_PHASES.some((p) => t(p.key) !== "");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const body: Record<string, unknown> = { ...v };
    // 手数料率は画面では「%」で入力
    body.fee_rate = t("fee_rate") === "" ? null : Number(t("fee_rate")) / 100;
    const res = id ? await api(`/api/jobs/${id}`, "PATCH", body) : await api<{ id: number }>("/api/jobs", "POST", body);
    setBusy(false);
    if (!res.ok) return setErr(res.data.error ?? "保存に失敗しました");
    const newId = id ?? (res.data as { id: number }).id;
    router.push(`/jobs/${newId}`);
    router.refresh();
  }

  const text = (k: string, label: string, p: { type?: string; ph?: string; hint?: string; req?: boolean } = {}) => (
    <Field label={label} hint={p.hint}>
      <input className="input" type={p.type ?? "text"} value={t(k)} placeholder={p.ph} required={p.req} onChange={(e) => set(k, e.target.value)} step={p.type === "number" ? "any" : undefined} />
    </Field>
  );
  const check = (k: string, label: string) => (
    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(v[k])} onChange={(e) => set(k, e.target.checked)} />{label}</label>
  );

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="card grid gap-4 p-4 md:grid-cols-2 md:p-5">
        <div className="md:col-span-2">{text("title", "案件名（必須）", { req: true })}</div>
        {text("client", "募集元", { hint: "不明なら空欄（不明として扱います）" })}
        <Field label="掲載サイト">
          <select className="input" value={t("source")} onChange={(e) => set("source", e.target.value)}>
            {SOURCES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <div className="md:col-span-2">{text("url", "案件URL", { type: "url", ph: "https://", hint: "同じURLの案件は重複として登録できません" })}</div>
        <Field label="カテゴリ">
          <select className="input" value={t("category")} onChange={(e) => set("category", e.target.value)}>
            {CATEGORIES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="募集状況">
          <select className="input" value={t("recruit_status")} onChange={(e) => set("recruit_status", e.target.value)}>
            {RECRUIT_STATES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        {text("start_date", "募集開始日", { type: "date" })}
        {text("deadline", "締切日", { type: "date" })}
      </div>

      <div className="card space-y-4 p-4 md:p-5">
        <h2 className="font-serif text-lg font-bold text-navy">報酬・コスト</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div>
            {text("reward", "契約報酬（円）", { type: "number", hint: "不明なら空欄 → 未評価になります" })}
            <div className="mt-2">{check("reward_verified", "原文で確認済み")}</div>
          </div>
          {text("expenses", "想定経費（円）", { type: "number", hint: "空欄は不明（評価では0円として計算し、仮定と表示）" })}
          <Field label="継続契約の可能性">
            <select className="input" value={t("continuation")} onChange={(e) => set("continuation", e.target.value)}>
              {CONTINUATIONS.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {text("fee_rate", "プラットフォーム手数料率（%）", { type: "number", hint: "空欄なら掲載サイト別の設定→仮定率の順に適用" })}
          {text("fee_amount", "手数料（円・金額で指定する場合）", { type: "number" })}
        </div>
      </div>

      <div className="card space-y-3 p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-lg font-bold text-navy">作業時間（営業・打合せ・開発・テスト・修正・納品を含む）</h2>
          <button type="button" className="btn btn-ghost" onClick={() => { set("h_total", String(HOURS_HINT[t("category")] ?? 20)); set("hours_verified", false); }}>
            工数の目安を入力
          </button>
        </div>
        <p className="text-xs text-muted">「目安」はカテゴリごとの仮の値です（推定として扱い、評価は「暫定」表示）。必ず案件内容に合わせて見直してください。</p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-6">
          {HOUR_PHASES.map((p) => (
            <Field key={p.key} label={`${p.label}(h)`}>
              <input className="input" type="number" step="any" min="0" value={t(p.key)} onChange={(e) => set(p.key, e.target.value)} />
            </Field>
          ))}
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="総作業時間(h)（直接入力）" hint={hasBreakdown ? `内訳があるため合計 ${breakdownSum}h を使用します` : "内訳を入れない場合はここに入力"}>
            <input className="input" type="number" step="any" min="0" value={t("h_total")} onChange={(e) => set("h_total", e.target.value)} disabled={hasBreakdown} />
          </Field>
          <div className="flex items-end pb-2">{check("hours_verified", "作業時間は確認済み（推定でない）")}</div>
        </div>
      </div>

      <div className="card grid gap-4 p-4 md:grid-cols-2 md:p-5">
        {text("skills", "必要スキル（カンマ区切り）", { ph: "Python, API, スプレッドシート" })}
        <Field label="難易度（1:易 〜 5:難）">
          <select className="input" value={t("difficulty")} onChange={(e) => set("difficulty", e.target.value)}>
            <option value="">不明</option>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </Field>
        <div className="md:col-span-2">
          <Field label="依頼内容（原文の要約・コピー）">
            <textarea className="input min-h-28" value={t("description")} onChange={(e) => set("description", e.target.value)} />
          </Field>
        </div>
        <div className="md:col-span-2">
          <Field label="応募条件">
            <textarea className="input min-h-16" value={t("requirements")} onChange={(e) => set("requirements", e.target.value)} />
          </Field>
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 md:col-span-2">
          {check("source_checked", "原文を確認済み")}
          {check("major_risk", "重大リスクあり（手動）")}
          {check("skip_recommended", "見送り推奨")}
        </div>
        <div className="md:col-span-2">{text("risk_notes", "リスクメモ")}</div>
      </div>

      {err && <p role="alert" className="rounded-lg border border-danger bg-[#fbeeee] px-3 py-2 text-sm text-danger">{err}</p>}
      <div className="flex gap-2">
        <button className="btn btn-gold" disabled={busy} type="submit">{busy ? "保存中…" : id ? "更新する" : "登録する"}</button>
        <button type="button" className="btn btn-ghost" onClick={() => router.back()}>キャンセル</button>
      </div>
    </form>
  );
}

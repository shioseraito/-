"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { APPROVAL_REQUIRED, STATUSES, type Status } from "@/lib/constants";
import { api } from "./api-client";

const APPROVAL_TEXT: Record<string, string> = {
  応募済み:
    "【人間の承認】この案件に応募済みとして記録します。\n\n実際の応募（送信）は、あなた自身が掲載先サイトで行ってください。本システムは応募・メール送信を行いません。\n\n提案文・金額・内容を確認し、応募を承認しますか？",
  受注:
    "【人間の承認】この案件を受注（契約成立）として記録します。\n\n契約内容・金額・納期・支払条件を確認済みで、契約を承認しますか？",
};

export function StatusControl({ id, status }: { id: number; status: Status }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function change(next: string) {
    if (next === status) return;
    let approved = false;
    if ((APPROVAL_REQUIRED as string[]).includes(next)) {
      if (!window.confirm(APPROVAL_TEXT[next])) return;
      approved = true;
    }
    setBusy(true);
    setErr("");
    const r = await api(`/api/jobs/${id}/status`, "POST", { status: next, approved });
    setBusy(false);
    if (!r.ok) return setErr(r.data.error ?? "変更に失敗しました");
    router.refresh();
  }

  return (
    <div>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="ステータス変更">
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            disabled={busy}
            onClick={() => change(s)}
            aria-pressed={s === status}
            className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${s === status ? "border-navy bg-navy text-white" : "border-line bg-white text-ink-soft hover:bg-gold-soft"}`}
          >
            {s}{(APPROVAL_REQUIRED as string[]).includes(s) ? " ✓承認" : ""}
          </button>
        ))}
      </div>
      {err && <p role="alert" className="mt-2 text-sm text-danger">{err}</p>}
    </div>
  );
}

export function DeleteButton({ id }: { id: number }) {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn btn-danger"
      onClick={async () => {
        if (!window.confirm("この案件を削除します（ドラフト・履歴も削除されます）。元に戻せません。よろしいですか？")) return;
        const r = await api(`/api/jobs/${id}`, "DELETE");
        if (r.ok) { router.push("/jobs"); router.refresh(); }
      }}
    >
      削除
    </button>
  );
}

export function ActualsForm({ id, initial }: { id: number; initial: Record<string, string> }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [msg, setMsg] = useState("");
  const f = (k: string, label: string, type = "number") => (
    <label className="block">
      <span className="label mb-1 block">{label}</span>
      <input className="input" type={type} step="any" value={v[k] ?? ""} onChange={(e) => setV((p) => ({ ...p, [k]: e.target.value }))} />
    </label>
  );
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        const r = await api(`/api/jobs/${id}/actuals`, "PUT", v);
        setMsg(r.ok ? "保存しました" : r.data.error ?? "保存に失敗しました");
        if (r.ok) router.refresh();
      }}
    >
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {f("act_revenue", "売上（円）")}
        {f("act_fee", "手数料（円）")}
        {f("act_expense", "経費（円）")}
        {f("act_hours", "実際の作業時間(h)")}
        {f("payment_due", "入金予定日", "date")}
        {f("paid_at", "入金日", "date")}
      </div>
      <div className="flex items-center gap-3">
        <button className="btn" type="submit">実績を保存</button>
        {msg && <span role="status" className="text-sm text-muted">{msg}</span>}
      </div>
    </form>
  );
}

export interface DraftItem { kind: string; label: string; generated: string; saved: string | null }

export function DraftTabs({ id, items }: { id: number; items: DraftItem[] }) {
  const router = useRouter();
  const [active, setActive] = useState(items[0].kind);
  const [texts, setTexts] = useState<Record<string, string>>(Object.fromEntries(items.map((i) => [i.kind, i.saved ?? i.generated])));
  const [msg, setMsg] = useState("");
  const cur = items.find((i) => i.kind === active)!;
  const edited = texts[active] !== (cur.saved ?? cur.generated);

  return (
    <div>
      <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1" role="tablist">
        {items.map((i) => (
          <button key={i.kind} role="tab" aria-selected={i.kind === active} onClick={() => { setActive(i.kind); setMsg(""); }}
            className={`whitespace-nowrap rounded-lg border px-3 py-2 text-sm ${i.kind === active ? "border-navy bg-navy text-white" : "border-line bg-white text-ink-soft"}`}>
            {i.label}{i.saved != null ? " ●" : ""}
          </button>
        ))}
      </div>
      <textarea
        aria-label={cur.label}
        className="input min-h-80 font-mono text-[13px] leading-relaxed"
        value={texts[active]}
        onChange={(e) => setTexts((p) => ({ ...p, [active]: e.target.value }))}
      />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button className="btn" disabled={!edited} onClick={async () => {
          const r = await api(`/api/jobs/${id}/drafts`, "PUT", { kind: active, content: texts[active] });
          setMsg(r.ok ? "保存しました" : r.data.error ?? "保存に失敗"); if (r.ok) router.refresh();
        }}>編集内容を保存</button>
        <button className="btn btn-ghost" onClick={async () => {
          await navigator.clipboard?.writeText(texts[active]); setMsg("コピーしました");
        }}>コピー</button>
        <button className="btn btn-ghost" onClick={async () => {
          if (!window.confirm("編集内容を破棄して、最新の案件情報から再生成します。よろしいですか？")) return;
          await api(`/api/jobs/${id}/drafts?kind=${active}`, "DELETE");
          setTexts((p) => ({ ...p, [active]: cur.generated })); setMsg("再生成しました"); router.refresh();
        }}>再生成</button>
        {msg && <span role="status" className="text-sm text-muted">{msg}</span>}
      </div>
    </div>
  );
}

export function AiAnalysisBox({ id, result, availability }: { id: number; result: string | null; availability: { available: boolean; reason: string } }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  return (
    <div className="space-y-3">
      {result ? <pre className="whitespace-pre-wrap rounded-lg bg-ivory p-3 text-sm">{result}</pre> : <p className="text-sm text-muted">未実行です。ルールベースの分析は上の「案件分析」に表示されています。</p>}
      {!availability.available && <p className="text-xs text-muted">現在は利用できません: {availability.reason}（設定画面・環境変数で許可すると実行できます）</p>}
      <button
        className="btn btn-ghost"
        disabled={busy || !availability.available}
        onClick={async () => {
          if (!window.confirm("【人間の承認】この案件の公開情報（案件名・依頼内容・報酬など）を外部の AI サービス（Anthropic）へ送信し、API 利用料が発生します。\n自社の実績・顧客情報は送信しません。実行しますか？")) return;
          setBusy(true); setErr("");
          const r = await api(`/api/jobs/${id}/ai`, "POST", { confirmed: true });
          setBusy(false);
          if (!r.ok) return setErr(r.data.error ?? "失敗しました");
          router.refresh();
        }}
      >{busy ? "分析中…" : result ? "AI分析を再実行" : "AI分析を実行"}</button>
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
    </div>
  );
}

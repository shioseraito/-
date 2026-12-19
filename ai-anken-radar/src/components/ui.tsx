import type { ReactNode } from "react";
import type { Rank } from "@/lib/constants";

const RANK_STYLE: Record<Rank, string> = {
  S: "bg-gold text-white border-gold",
  A: "bg-navy text-white border-navy",
  B: "bg-[#dfe6ee] text-navy border-[#c4d0dd]",
  C: "bg-[#ece9e2] text-muted border-line",
  未評価: "bg-transparent text-muted border-dashed border-[#b9b3a5]",
};

export function RankBadge({ rank, provisional, size = "md" }: { rank: Rank; provisional?: boolean; size?: "sm" | "md" | "lg" }) {
  const dim = size === "lg" ? "h-14 min-w-14 text-3xl" : size === "sm" ? "h-6 min-w-6 text-xs" : "h-8 min-w-8 text-base";
  return (
    <span className="inline-flex items-center gap-1" title={provisional ? "推定値・仮定値を含む暫定評価" : undefined}>
      <span className={`num inline-flex items-center justify-center rounded-lg border px-2 font-bold ${dim} ${RANK_STYLE[rank]}`}>
        {rank === "未評価" ? <span className="font-sans text-xs font-semibold">未評価</span> : rank}
      </span>
      {provisional && rank !== "未評価" && <span className="rounded border border-[#d8c48e] bg-gold-soft px-1 text-[10px] text-gold">暫定</span>}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone =
    status === "入金済み" ? "bg-[#e3f0e9] text-ok" : status === "見送り" ? "bg-[#ece9e2] text-muted" : ["受注", "開発中", "納品済み"].includes(status) ? "bg-gold-soft text-gold" : "bg-[#e6ecf3] text-navy";
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${tone}`}>{status}</span>;
}

export function SampleBadge() {
  return <span className="rounded border border-[#d8c48e] bg-gold-soft px-1.5 py-0.5 text-[10px] font-bold text-gold">サンプル（架空）</span>;
}

export function Stat({ label, value, sub, accent }: { label: string; value: ReactNode; sub?: ReactNode; accent?: boolean }) {
  return (
    <div className="card p-4">
      <div className="label">{label}</div>
      <div className={`num mt-1 text-[28px] leading-tight ${accent ? "text-gold" : "text-ink"}`}>{value}</div>
      {sub && <div className="mt-1 text-xs text-muted">{sub}</div>}
    </div>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="card min-w-0 p-4 md:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="font-serif text-lg font-bold text-navy">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label mb-1 block">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-muted">{hint}</span>}
    </label>
  );
}

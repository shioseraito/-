"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api-client";

interface Res {
  total: number; added: number; dryRun: boolean;
  duplicates: { index: number; title: string; existingId: number | null }[];
  errors: { index: number; title: string; message: string }[];
}

export default function ImportPanel({ sampleCount }: { sampleCount: number }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [res, setRes] = useState<Res | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function run(dryRun: boolean) {
    setErr(""); setRes(null);
    let data: unknown;
    try { data = JSON.parse(text); } catch { return setErr("JSON の形式が正しくありません（カンマ・括弧を確認してください）"); }
    setBusy(true);
    const r = await api<Res>("/api/import", "POST", { data, dryRun });
    setBusy(false);
    if (!r.ok) return setErr(r.data.error ?? "取り込みに失敗しました");
    setRes(r.data as Res);
    if (!dryRun) router.refresh();
  }

  async function sample(load: boolean) {
    if (!load && !window.confirm(`サンプル案件 ${sampleCount} 件を削除します。実案件は削除されません。よろしいですか？`)) return;
    setBusy(true);
    const r = await api("/api/samples", load ? "POST" : "DELETE");
    setBusy(false);
    if (!r.ok) return setErr(r.data.error ?? "失敗しました");
    router.refresh();
    setErr("");
    setRes(null);
    window.alert(load ? "サンプル（架空）案件を投入しました" : "サンプル案件を削除しました");
  }

  return (
    <div className="space-y-4">
      <textarea className="input min-h-56 font-mono text-[13px]" aria-label="取り込むJSON" value={text} onChange={(e) => setText(e.target.value)}
        placeholder={'[\n  { "title": "案件名", "source": "クラウドワークス", "url": "https://…", "reward": 150000, "h_total": 20 }\n]'} />
      <div className="flex flex-wrap items-center gap-2">
        <label className="btn btn-ghost cursor-pointer">
          ファイルを選択
          <input type="file" accept=".json,application/json" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0]; if (f) setText(await f.text());
          }} />
        </label>
        <button className="btn btn-ghost" disabled={busy || !text} onClick={() => run(true)}>検証のみ（保存しない）</button>
        <button className="btn btn-gold" disabled={busy || !text} onClick={() => run(false)}>取り込む</button>
      </div>
      {err && <p role="alert" className="rounded-lg border border-danger bg-[#fbeeee] px-3 py-2 text-sm text-danger">{err}</p>}
      {res && (
        <div role="status" className="card p-4 text-sm">
          <p className="font-bold text-navy">{res.dryRun ? "検証結果（まだ保存していません）" : "取り込み完了"}</p>
          <p>全 {res.total} 件 → 追加 {res.added} 件／重複除外 {res.duplicates.length} 件／エラー {res.errors.length} 件</p>
          {res.duplicates.length > 0 && <ul className="mt-2 list-disc pl-5 text-muted">{res.duplicates.slice(0, 20).map((d) => <li key={d.index}>#{d.index + 1} {d.title}（重複{d.existingId ? `: ID ${d.existingId}` : "・同一ファイル内"}）</li>)}</ul>}
          {res.errors.length > 0 && <ul className="mt-2 list-disc pl-5 text-danger">{res.errors.slice(0, 20).map((d) => <li key={d.index}>#{d.index + 1} {d.title || "(案件名なし)"}: {d.message}</li>)}</ul>}
        </div>
      )}
      <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <p className="font-semibold text-navy">動作確認用サンプル（架空）</p>
          <p className="text-xs text-muted">【サンプル】と表示される架空の案件10件を投入できます。いつでも一括削除できます（現在 {sampleCount} 件）。</p>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-ghost" disabled={busy} onClick={() => sample(true)}>サンプルを投入</button>
          <button className="btn btn-danger" disabled={busy || sampleCount === 0} onClick={() => sample(false)}>サンプルを削除</button>
        </div>
      </div>
    </div>
  );
}

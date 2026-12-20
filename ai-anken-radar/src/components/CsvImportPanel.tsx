"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api-client";
import { CSV_FIELDS, guessMapping, parseCsv, rowsToJobs } from "@/lib/csv";
import { SOURCES } from "@/lib/constants";

interface Res {
  total: number; added: number; dryRun: boolean;
  duplicates: { index: number; title: string; existingId: number | null }[];
  errors: { index: number; title: string; message: string }[];
}

/** UTF-8 を優先し、不正なら Shift_JIS として読む（官公庁の CSV 対策） */
async function readFileText(f: File): Promise<string> {
  const buf = await f.arrayBuffer();
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); }
  catch { return new TextDecoder("shift_jis").decode(buf); }
}

export default function CsvImportPanel() {
  const router = useRouter();
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, number>>({});
  const [source, setSource] = useState("政府調達ポータル");
  const [res, setRes] = useState<Res | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const headers = rows[0] ?? [];
  const body = useMemo(() => rows.slice(1), [rows]);

  function load(text: string) {
    setRes(null); setErr("");
    const r = parseCsv(text);
    if (r.length < 2) { setRows([]); return setErr("見出し行とデータ行が必要です（2行以上）"); }
    setRows(r);
    setMapping(guessMapping(r[0]));
  }

  async function run(dryRun: boolean) {
    setErr(""); setRes(null);
    if ((mapping.title ?? -1) < 0) return setErr("「案件名」に対応する列を選んでください");
    setBusy(true);
    const data = rowsToJobs(body, mapping, { source });
    const r = await api<Res>("/api/import", "POST", { data, dryRun });
    setBusy(false);
    if (!r.ok) return setErr(r.data.error ?? "取り込みに失敗しました");
    setRes(r.data as Res);
    if (!dryRun) router.refresh();
  }

  return (
    <section className="card space-y-3 p-4">
      <div>
        <h2 className="font-serif text-lg font-bold text-navy">CSV取り込み</h2>
        <p className="text-xs text-muted">調達ポータル等から手でダウンロードした CSV を取り込めます（文字コードは UTF-8 / Shift_JIS 自動判定）。割り当てのない項目は「不明」のまま保存し、値は補いません。サイトの利用規約の範囲で入手した CSV を使ってください。</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="btn btn-ghost cursor-pointer">
          CSVファイルを選択
          <input type="file" accept=".csv,.tsv,text/csv,text/plain" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0]; if (f) load(await readFileText(f));
          }} />
        </label>
        <label className="flex items-center gap-2 text-sm">掲載サイト
          <select className="input w-auto" value={source} onChange={(e) => setSource(e.target.value)}>
            {SOURCES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
      </div>
      {headers.length > 0 && (
        <>
          <p className="text-sm text-muted">{body.length} 行を読み込みました。各項目に対応する列を選んでください（自動推測済み）。</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {CSV_FIELDS.map((f) => (
              <label key={f.key} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0">{f.label}</span>
                <select className="input w-48" aria-label={f.label} value={mapping[f.key] ?? -1}
                  onChange={(e) => setMapping({ ...mapping, [f.key]: Number(e.target.value) })}>
                  <option value={-1}>（割り当てなし＝不明）</option>
                  {headers.map((h, i) => <option key={i} value={i}>{h || `列${i + 1}`}</option>)}
                </select>
              </label>
            ))}
          </div>
          <div className="overflow-x-auto text-xs">
            <table className="w-full border-collapse">
              <thead><tr>{headers.map((h, i) => <th key={i} className="border-b px-2 py-1 text-left">{h}</th>)}</tr></thead>
              <tbody>{body.slice(0, 3).map((r, i) => <tr key={i}>{headers.map((_, j) => <td key={j} className="max-w-48 truncate px-2 py-1">{r[j]}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <div className="flex gap-2">
            <button className="btn btn-ghost" disabled={busy} onClick={() => run(true)}>検証のみ（保存しない）</button>
            <button className="btn btn-gold" disabled={busy} onClick={() => run(false)}>取り込む</button>
          </div>
        </>
      )}
      {err && <p role="alert" className="rounded-lg border border-danger bg-[#fbeeee] px-3 py-2 text-sm text-danger">{err}</p>}
      {res && (
        <div role="status" className="text-sm">
          <p className="font-bold text-navy">{res.dryRun ? "検証結果（まだ保存していません）" : "取り込み完了"}</p>
          <p>全 {res.total} 件 → 追加 {res.added} 件／重複除外 {res.duplicates.length} 件／エラー {res.errors.length} 件</p>
          {res.errors.length > 0 && <ul className="mt-2 list-disc pl-5 text-danger">{res.errors.slice(0, 20).map((d) => <li key={d.index}>#{d.index + 1} {d.title || "(案件名なし)"}: {d.message}</li>)}</ul>}
        </div>
      )}
    </section>
  );
}

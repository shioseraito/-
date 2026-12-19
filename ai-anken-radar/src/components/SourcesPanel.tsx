"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { SOURCES } from "@/lib/constants";
import { Field } from "./ui";
import { api } from "./api-client";

export interface SourceView { id: number; name: string; kind: string; url: string; site_label: string; keywords: string[]; enabled: boolean; last_run_at: string | null; last_status: string | null }

export default function SourcesPanel({ sources }: { sources: SourceView[] }) {
  const router = useRouter();
  const [v, setV] = useState({ name: "", kind: "rss", url: "", site_label: "その他", keywords: "", exclude_keywords: "", terms_confirmed: false });
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    const r = await api("/api/sources", "POST", v);
    setBusy(false);
    if (!r.ok) return setErr(r.data.error ?? "登録に失敗しました");
    setV({ ...v, name: "", url: "", keywords: "", exclude_keywords: "" });
    router.refresh();
  }
  async function run(sourceId?: number) {
    setBusy(true); setMsg("実行中…"); setErr("");
    const r = await api<{ runs: { source: string; fetched: number; added: number; duplicates: number; filtered: number; errors: number; message: string }[] }>("/api/run", "POST", sourceId ? { sourceId } : {});
    setBusy(false);
    if (!r.ok) { setMsg(""); return setErr(r.data.error ?? "実行に失敗しました"); }
    const runs = (r.data as { runs: { source: string; added: number; message: string }[] }).runs;
    setMsg(runs.length ? runs.map((x) => `${x.source}: 追加${x.added}件（${x.message}）`).join(" ／ ") : "有効な情報源がありません");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <div className="card p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-serif text-lg font-bold text-navy">登録済みの情報源</h2>
          <button className="btn btn-gold" disabled={busy || sources.length === 0} onClick={() => run()}>日次処理を今すぐ実行</button>
        </div>
        {msg && <p role="status" className="mb-2 text-sm text-ok">{msg}</p>}
        {err && <p role="alert" className="mb-2 text-sm text-danger">{err}</p>}
        {sources.length === 0 ? <p className="text-sm text-muted">まだありません。下のフォームから登録してください。</p> : (
          <ul className="divide-y divide-line">
            {sources.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-navy">{s.name} <span className="text-xs font-normal text-muted">（{s.kind.toUpperCase()}／{s.site_label}）</span></p>
                  <p className="truncate text-xs text-muted">{s.url}</p>
                  <p className="text-xs text-muted">最終実行: {s.last_run_at ? new Date(s.last_run_at).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" }) : "未実行"}{s.last_status ? ` ／ ${s.last_status}` : ""}</p>
                </div>
                <button className="btn btn-ghost" disabled={busy} onClick={() => run(s.id)}>実行</button>
                <button className="btn btn-ghost" onClick={async () => { await api(`/api/sources/${s.id}`, "PATCH", { enabled: !s.enabled }); router.refresh(); }}>{s.enabled ? "有効（停止する）" : "停止中（有効にする）"}</button>
                <button className="btn btn-danger" onClick={async () => { if (window.confirm(`情報源「${s.name}」を削除します（取り込み済みの案件は残ります）。よろしいですか？`)) { await api(`/api/sources/${s.id}`, "DELETE"); router.refresh(); } }}>削除</button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form onSubmit={add} className="card grid gap-4 p-4 md:grid-cols-2">
        <h2 className="font-serif text-lg font-bold text-navy md:col-span-2">情報源を追加</h2>
        <Field label="名称"><input className="input" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
        <Field label="形式">
          <select className="input" value={v.kind} onChange={(e) => setV({ ...v, kind: e.target.value })}>
            <option value="rss">RSS / Atom フィード</option><option value="json">JSON（取り込み形式の配列）</option>
          </select>
        </Field>
        <div className="md:col-span-2"><Field label="URL（https）" hint="公式が公開しているフィード・API・許可された公開情報のみ。ログインが必要な画面や規約で禁止されている取得は登録しないでください。">
          <input className="input" type="url" required value={v.url} onChange={(e) => setV({ ...v, url: e.target.value })} />
        </Field></div>
        <Field label="掲載サイト名（案件に付与）">
          <select className="input" value={v.site_label} onChange={(e) => setV({ ...v, site_label: e.target.value })}>{SOURCES.map((s) => <option key={s}>{s}</option>)}</select>
        </Field>
        <Field label="キーワード（カンマ区切り・空欄=検索対象業務の標準語）"><input className="input" value={v.keywords} onChange={(e) => setV({ ...v, keywords: e.target.value })} /></Field>
        <Field label="除外キーワード（カンマ区切り）"><input className="input" value={v.exclude_keywords} onChange={(e) => setV({ ...v, exclude_keywords: e.target.value })} /></Field>
        <label className="flex items-start gap-2 text-sm md:col-span-2">
          <input type="checkbox" className="mt-1" checked={v.terms_confirmed} onChange={(e) => setV({ ...v, terms_confirmed: e.target.checked })} />
          この取得元の利用規約・robots・取得可否を確認し、取得が許可されていることを確認しました
        </label>
        <div className="md:col-span-2"><button className="btn" disabled={busy} type="submit">登録する</button></div>
      </form>
    </div>
  );
}

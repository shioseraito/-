import { getSettings } from "@/lib/repo";
import { listRuns, listSources } from "@/lib/sources/runner";
import { latestDigest } from "@/lib/daily";
import SourcesPanel from "@/components/SourcesPanel";
import { Section } from "@/components/ui";

export const dynamic = "force-dynamic";

export default function SourcesPage() {
  const s = getSettings();
  const runs = listRuns(15);
  const digest = latestDigest();
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-serif text-2xl font-bold text-navy">情報源・自動巡回</h1>
        <p className="text-sm text-muted">
          毎日 {s.schedule_time}（日本時間）に、有効な情報源を巡回→重複除外→募集状況更新→評価→S/A抽出→提案文の下書き準備→ダイジェスト作成を行います（サーバー起動時に <code>RADAR_SCHEDULER=1</code> で有効）。
          報酬・工数がフィードに無い案件は「未評価」で登録され、原文確認後に入力します。
        </p>
      </div>
      <SourcesPanel sources={listSources().map((x) => ({ id: x.id, name: x.name, kind: x.kind, url: x.url, site_label: x.site_label, keywords: x.keywords, enabled: x.enabled, last_run_at: x.last_run_at, last_status: x.last_status }))} />
      <Section title="実行ログ">
        {runs.length === 0 ? <p className="text-sm text-muted">まだ実行していません。</p> : (
          <ul className="divide-y divide-line text-sm">
            {runs.map((r) => (
              <li key={r.id} className="py-2">
                <span className="text-muted">{new Date(r.at).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" })}</span>　<b>{r.source_name}</b>　取得{r.fetched}・追加{r.added}・重複{r.duplicates}・対象外{r.filtered}・エラー{r.errors}
                <span className={r.errors ? "text-danger" : "text-muted"}>　{r.message}</span>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="最新の日次ダイジェスト">
        {digest ? <pre className="whitespace-pre-wrap rounded-lg bg-ivory p-3 text-sm">{digest.text}</pre> : <p className="text-sm text-muted">まだありません。</p>}
      </Section>
    </div>
  );
}

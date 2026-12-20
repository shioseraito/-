import { countSamples } from "@/lib/repo";
import ImportPanel from "@/components/ImportPanel";
import CsvImportPanel from "@/components/CsvImportPanel";

export const dynamic = "force-dynamic";

export default function ImportPage() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-serif text-2xl font-bold text-navy">JSON/CSV取り込み・バックアップ</h1>
        <p className="text-sm text-muted">
          API キー未設定でも、ChatGPT 等で整理した案件 JSON を貼り付けて取り込めます。URL（またはサイト+募集元+案件名）が同じ案件は重複として除外します。
        </p>
      </div>
      <ImportPanel sampleCount={countSamples()} />
      <CsvImportPanel />
      <section className="card p-4 text-sm">
        <h2 className="font-serif text-lg font-bold text-navy">対応フォーマット</h2>
        <p className="mt-1 text-muted">配列、または {"{ \"jobs\": [...] }"}。キーは英語（title, source, url, reward, h_total …）か日本語（案件名, 掲載サイト, 契約報酬 …）。不明な項目は省略か null にしてください（架空の値は入れない）。</p>
        <p className="mt-1 text-muted">詳細は <code>docs/import-format.md</code> を参照。</p>
      </section>
      <section className="card flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <h2 className="font-serif text-lg font-bold text-navy">バックアップ</h2>
          <p className="text-xs text-muted">全データ（案件・ドラフト・設定・履歴）を JSON でダウンロードします。顧客情報を含むため、公開リポジトリ等にはアップロードしないでください。</p>
        </div>
        <a className="btn" href="/api/export" download>JSONをダウンロード</a>
      </section>
    </div>
  );
}

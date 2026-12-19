import { getSettings } from "@/lib/repo";
import SettingsForm from "@/components/SettingsForm";

export const dynamic = "force-dynamic";

export default function SettingsPage() {
  const s = getSettings();
  return (
    <div className="space-y-4">
      <h1 className="font-serif text-2xl font-bold text-navy">設定</h1>
      <SettingsForm initial={s} />
      <section className="card p-4 text-sm text-muted">
        <h2 className="font-serif text-lg font-bold text-navy">外部サービス接続</h2>
        <p className="mt-1">OpenAI / Anthropic API 等の接続は未実装です（Phase 2 以降）。有料 API・クラウドの契約や課金は、あなたの承認なしに行いません。認証情報は環境変数（<code>.env</code>、Git 管理外）で管理します。</p>
      </section>
    </div>
  );
}

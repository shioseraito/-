import Link from "next/link";
import { dashboard } from "@/lib/repo";
import { dateJa, yen } from "@/lib/format";
import { latestDigest } from "@/lib/daily";
import { RankBadge, SampleBadge, Section, Stat } from "@/components/ui";

export const dynamic = "force-dynamic";

export default function Dashboard() {
  const d = dashboard();
  const noData = d.totalJobs === 0;
  const digest = latestDigest();
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-serif text-2xl font-bold text-navy">ダッシュボード</h1>
          <p className="text-sm text-muted">
            {dateJa(d.today)}（日本時間）／ 目標日当 {yen(d.settings.target_daily)}・1日 {d.settings.hours_per_day} 時間
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/jobs/new" className="btn btn-gold">＋ 案件を登録</Link>
          <Link href="/import" className="btn btn-ghost">JSON取り込み</Link>
        </div>
      </div>

      {noData && (
        <div className="card border-dashed p-6 text-center">
          <p className="font-serif text-lg text-navy">案件がまだありません</p>
          <p className="mt-1 text-sm text-muted">案件を登録するか、JSON を取り込んでください。動作確認用の架空サンプルも投入できます。</p>
          <Link href="/import" className="btn mt-4">取り込み画面へ</Link>
        </div>
      )}
      {d.sampleCount > 0 && (
        <div className="rounded-xl border border-[#d8c48e] bg-gold-soft px-4 py-2 text-sm text-gold">
          サンプル（架空）案件 {d.sampleCount} 件が含まれています。数値は動作確認用で、実在の案件・実績ではありません。
          <Link href="/import" className="ml-2 underline">削除する</Link>
        </div>
      )}

      {digest && (
        <div className="card p-4 text-sm">
          <div className="mb-1 flex items-center justify-between"><b className="font-serif text-navy">最新の日次通知（{digest.name.replace(".md", "")}）</b><Link href="/sources" className="text-gold underline">詳細</Link></div>
          <p className="text-muted">{digest.text.split("\n").find((l) => l.startsWith("- 巡回")) ?? ""}</p>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="本日の新着案件" value={`${d.newToday}件`} sub={`登録 全${d.totalJobs}件`} />
        <Stat label="Sランク（対応中）" value={`${d.sCount}件`} accent />
        <Stat label="Aランク（対応中）" value={`${d.aCount}件`} sub={d.unevaluated ? `未評価 ${d.unevaluated}件` : undefined} />
        <Stat label="応募数" value={`${d.applied}件`} />
        <Stat label="商談数" value={`${d.negotiating}件`} />
        <Stat label="受注件数" value={`${d.won}件`} />
        <Stat
          label="受注率（受注÷応募）"
          value={d.winRate == null ? "—" : `${d.winRate}%`}
          sub={d.applied < 10 ? `応募${d.applied}件のため参考値` : undefined}
        />
        <Stat label="入金予定" value={yen(d.receivablesTotal)} sub={`${d.receivables.length}件`} />
        <Stat label={`月間売上（${d.month}）`} value={yen(d.monthRevenue)} sub="納品済み・入金済みの実績のみ" />
        <Stat label="月間利益" value={yen(d.monthProfit)} sub="売上−手数料−経費" accent />
        <Stat
          label="実質平均日当"
          value={d.avgDaily == null ? "—" : yen(d.avgDaily)}
          sub={d.avgDaily == null ? "実績（作業時間）の入力待ち" : `実績 ${d.avgDailyN}件の平均`}
        />
        <Stat
          label="工数補正係数"
          value={d.correction.factor == null ? "—" : `×${d.correction.factor}`}
          sub={d.correction.factor == null ? `実績 ${d.correction.n}/3件（蓄積中）` : "実績工数÷想定工数"}
        />
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Section title="注力すべきS・Aランク案件" right={<Link href="/jobs?rank=S,A" className="text-sm text-gold underline">すべて見る</Link>}>
          {d.topOpen.length === 0 ? (
            <p className="text-sm text-muted">該当する案件はありません。</p>
          ) : (
            <ul className="divide-y divide-line">
              {d.topOpen.map(({ job, ev }) => (
                <li key={job.id} className="flex items-center gap-3 py-2.5">
                  <RankBadge rank={ev.rank} provisional={ev.provisional} />
                  <div className="min-w-0 flex-1">
                    <Link href={`/jobs/${job.id}`} className="block truncate font-semibold text-navy hover:underline">{job.title}</Link>
                    <div className="text-xs text-muted">{job.source}・締切 {dateJa(job.deadline)} {job.is_sample && <SampleBadge />}</div>
                  </div>
                  <div className="text-right">
                    <div className="num text-base">{yen(ev.dailyRate)}</div>
                    <div className="text-[11px] text-muted">実質日当</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="案件別利益ランキング">
          {d.ranking.length === 0 ? (
            <p className="text-sm text-muted">納品済みで実績（売上）を入力した案件がここに並びます。</p>
          ) : (
            <ol className="divide-y divide-line">
              {d.ranking.map((r, i) => (
                <li key={r.id} className="flex items-center gap-3 py-2.5">
                  <span className="num w-6 text-lg text-gold">{i + 1}</span>
                  <Link href={`/jobs/${r.id}`} className="min-w-0 flex-1 truncate text-navy hover:underline">{r.title}</Link>
                  <span className="num">{yen(r.profit)}</span>
                </li>
              ))}
            </ol>
          )}
        </Section>

        <Section title="入金予定">
          {d.receivables.length === 0 ? (
            <p className="text-sm text-muted">納品済み・未入金の案件はありません。</p>
          ) : (
            <ul className="divide-y divide-line">
              {d.receivables.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-2.5">
                  <Link href={`/jobs/${r.id}`} className="min-w-0 flex-1 truncate text-navy hover:underline">{r.title}</Link>
                  <span className="text-xs text-muted">{r.due ? dateJa(r.due) : "期日未入力"}</span>
                  <span className="num">{yen(r.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="評価ルール">
          <ul className="space-y-1 text-sm text-ink-soft">
            <li><b>S</b>: 85点以上・実質日当 {yen(d.settings.target_daily)}以上・重大リスクなし</li>
            <li><b>A</b>: 70点以上・{yen(Math.round(d.settings.target_daily * 0.65))}以上・重大リスクなし</li>
            <li><b>B</b>: 50点以上・{yen(Math.round(d.settings.target_daily * 0.35))}以上</li>
            <li><b>C</b>: 上記未満／見送り推奨　<b>未評価</b>: 報酬または作業時間が不明</li>
          </ul>
          <p className="mt-2 text-xs text-muted">採算性50＋対応可能性25＋依頼内容の明確さ15＋リスクの低さ10。「暫定」は推定値・仮定値を含む評価です。</p>
        </Section>
      </div>
    </div>
  );
}

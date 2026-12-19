import Link from "next/link";
import { evaluateAll, listJobs } from "@/lib/repo";
import { STATUSES } from "@/lib/constants";
import { dateJa, yen } from "@/lib/format";
import { RankBadge, SampleBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

export default function Pipeline() {
  const views = evaluateAll(listJobs());
  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-serif text-2xl font-bold text-navy">受注管理</h1>
        <p className="text-sm text-muted">ステータス別の進捗。カードを開いてステータス変更・実績入力ができます（応募・受注は確認ダイアログで人間の承認が必要）。</p>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-3 md:grid md:grid-cols-3 md:overflow-visible lg:grid-cols-5">
        {STATUSES.map((st) => {
          const items = views.filter((v) => v.job.status === st);
          const sum = items.reduce((a, v) => a + (v.job.act_revenue ?? v.job.reward ?? 0), 0);
          return (
            <section key={st} className="card min-w-64 flex-1 p-3 md:min-w-0" aria-label={st}>
              <div className="mb-2 flex items-baseline justify-between">
                <h2 className="font-serif font-bold text-navy">{st}</h2>
                <span className="num text-sm text-muted">{items.length}件</span>
              </div>
              {items.length > 0 && <div className="mb-2 text-[11px] text-muted">報酬/売上 計 {yen(sum)}</div>}
              <ul className="space-y-2">
                {items.map(({ job, ev }) => (
                  <li key={job.id} className="rounded-lg border border-line bg-white p-2.5">
                    <div className="flex items-start gap-2">
                      <RankBadge rank={ev.rank} provisional={ev.provisional} size="sm" />
                      <Link href={`/jobs/${job.id}`} className="text-sm font-semibold text-navy hover:underline">{job.title}</Link>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-muted">
                      <span>{yen(job.act_revenue ?? job.reward)}</span>
                      {job.deadline && <span>締切 {dateJa(job.deadline)}</span>}
                      {job.payment_due && <span>入金予定 {dateJa(job.payment_due)}</span>}
                      {job.is_sample && <SampleBadge />}
                    </div>
                  </li>
                ))}
                {items.length === 0 && <li className="py-3 text-center text-xs text-muted">なし</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

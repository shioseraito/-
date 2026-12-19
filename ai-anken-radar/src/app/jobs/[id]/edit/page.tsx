import { notFound } from "next/navigation";
import JobForm from "@/components/JobForm";
import { getJob } from "@/lib/repo";

export const dynamic = "force-dynamic";

export default async function EditJob({ params }: { params: Promise<{ id: string }> }) {
  const job = getJob(Number((await params).id));
  if (!job) notFound();
  const s = (v: unknown) => (v == null ? "" : String(v));
  const initial = {
    title: job.title, client: s(job.client), source: job.source, url: s(job.url), category: job.category,
    start_date: s(job.start_date), deadline: s(job.deadline), recruit_status: job.recruit_status,
    reward: s(job.reward), reward_verified: Boolean(job.reward_verified),
    h_sales: s(job.h_sales), h_meeting: s(job.h_meeting), h_dev: s(job.h_dev), h_test: s(job.h_test), h_fix: s(job.h_fix), h_delivery: s(job.h_delivery), h_total: s(job.h_total),
    hours_verified: Boolean(job.hours_verified), skills: job.skills.join(", "), difficulty: s(job.difficulty),
    requirements: s(job.requirements), description: s(job.description), expenses: s(job.expenses),
    fee_rate: job.fee_rate == null ? "" : String(Math.round(job.fee_rate * 1000) / 10), fee_amount: s(job.fee_amount),
    continuation: job.continuation, source_checked: Boolean(job.source_checked), major_risk: Boolean(job.major_risk),
    skip_recommended: Boolean(job.skip_recommended), risk_notes: s(job.risk_notes),
  };
  return (
    <div className="space-y-4">
      <h1 className="font-serif text-2xl font-bold text-navy">案件を編集</h1>
      <JobForm id={job.id} initial={initial} />
    </div>
  );
}

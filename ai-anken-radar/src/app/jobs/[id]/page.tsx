import Link from "next/link";
import { notFound } from "next/navigation";
import { evaluateAll, getDrafts, getHistory, getJob, getSettings, listJobs } from "@/lib/repo";
import { analyze } from "@/lib/analysis";
import { DRAFT_KINDS, HOUR_PHASES } from "@/lib/constants";
import { DRAFT_NOTICE, generateDraft } from "@/lib/drafts";
import { dateJa, dateTimeJa, num, yen } from "@/lib/format";
import { RankBadge, SampleBadge, Section, StatusBadge } from "@/components/ui";
import { ActualsForm, AiAnalysisBox, DeleteButton, DraftTabs, StatusControl } from "@/components/JobActions";
import { aiStatus } from "@/lib/ai";

export const dynamic = "force-dynamic";

function Bar({ label, v, max }: { label: string; v: number; max: number }) {
  return (
    <div>
      <div className="flex justify-between text-xs"><span>{label}</span><span className="num">{v} / {max}</span></div>
      <div className="mt-1 h-2 rounded-full bg-[#ece9e2]"><div className="h-2 rounded-full bg-gold" style={{ width: `${Math.min(100, (v / max) * 100)}%` }} /></div>
    </div>
  );
}
const Row = ({ k, children }: { k: string; children: React.ReactNode }) => (
  <div className="flex justify-between gap-4 border-b border-line py-1.5 text-sm last:border-0"><dt className="text-muted">{k}</dt><dd className="text-right">{children}</dd></div>
);

export default async function JobDetail({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const job = getJob(id);
  if (!job) notFound();
  const settings = getSettings();
  // 工数補正は全案件の実績から計算するため、一覧と同じ結果になるよう全件で評価する
  const { ev, expired } = evaluateAll(listJobs(), settings).find((v) => v.job.id === id)!;
  const analysis = analyze(job, ev, settings);
  const saved = getDrafts(id);
  const drafts = DRAFT_KINDS.map((d) => ({
    kind: d.key, label: d.label, generated: generateDraft(d.key, job, ev, settings), saved: saved[d.key]?.content ?? null,
  }));
  const history = getHistory(id);
  const s = (v: unknown) => (v == null ? "" : String(v));

  return (
    <div className="space-y-5">
      <div className="card min-w-0 p-4 md:p-5">
        <div className="flex flex-wrap items-start gap-4">
          <RankBadge rank={ev.rank} provisional={ev.provisional} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-2"><StatusBadge status={job.status} />{job.is_sample && <SampleBadge />}{expired && <b className="text-xs text-danger">募集終了／期限超過</b>}</div>
            <h1 className="font-serif text-xl font-bold text-navy md:text-2xl">{job.title}</h1>
            <p className="mt-1 text-sm text-muted">{job.source}・{job.category}・募集元 {job.client ?? "不明"}</p>
            {job.url && <a href={job.url} target="_blank" rel="noopener noreferrer" className="text-sm text-gold underline break-all">{job.url}</a>}
          </div>
          <div className="w-full text-left md:w-auto md:text-right">
            <div className="label">実質日当</div>
            <div className="num text-3xl text-navy">{ev.dailyRate == null ? "—" : yen(ev.dailyRate)}</div>
            {ev.total != null && <div className="text-sm text-muted">{ev.total} / 100点</div>}
          </div>
        </div>
        <div className="mt-4"><StatusControl id={id} status={job.status} /></div>
        <div className="mt-4 flex gap-2"><Link href={`/jobs/${id}/edit`} className="btn btn-ghost">編集</Link><DeleteButton id={id} /></div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Section title="評価">
          {!ev.evaluated ? (
            <p className="rounded-lg border border-dashed border-[#b9b3a5] p-3 text-sm text-ink-soft">未評価: {ev.unevaluatedReason}</p>
          ) : (
            <div className="space-y-3">
              <Bar label="採算性" v={ev.breakdown!.profit} max={50} />
              <Bar label="対応可能性" v={ev.breakdown!.fit} max={25} />
              <Bar label="依頼内容の明確さ" v={ev.breakdown!.clarity} max={15} />
              <Bar label="リスクの低さ" v={ev.breakdown!.risk} max={10} />
              <dl className="mt-3 rounded-lg bg-ivory px-3 py-1">
                <Row k="契約報酬">{yen(ev.reward)} {job.reward_verified ? <span className="text-ok">確認済み</span> : <span className="text-warn">未確認</span>}</Row>
                <Row k="− 手数料">{yen(ev.fee)}</Row>
                <Row k="− 追加経費">{yen(ev.expenses)}</Row>
                <Row k="= 差引">{yen(ev.net)}</Row>
                <Row k="総作業時間">{num(ev.totalHours, "h")} {job.hours_verified ? <span className="text-ok">確認済み</span> : <span className="text-warn">推定</span>}</Row>
                <Row k="実質日当">{yen(ev.dailyRate)}（÷総時間×{settings.hours_per_day}h）</Row>
              </dl>
              {ev.assumptions.length > 0 && (
                <div className="rounded-lg border border-[#d8c48e] bg-gold-soft p-3 text-xs text-ink-soft">
                  <b>推定・仮定を含む暫定評価</b>
                  <ul className="mt-1 list-disc pl-4">{ev.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
                </div>
              )}
              {(ev.riskReasons.length > 0 || ev.notes.length > 0) && (
                <ul className="list-disc pl-4 text-xs text-ink-soft">
                  {ev.riskReasons.map((a) => <li key={a} className={ev.majorRisk ? "text-danger" : ""}>{a}</li>)}
                  {ev.notes.map((a) => <li key={a}>{a}</li>)}
                </ul>
              )}
            </div>
          )}
        </Section>

        <Section title="案件情報">
          <dl>
            <Row k="募集期間">{dateJa(job.start_date)} 〜 {dateJa(job.deadline)}</Row>
            <Row k="募集状況">{job.recruit_status}</Row>
            <Row k="必要スキル">{job.skills.length ? job.skills.join("、") : "不明"}</Row>
            <Row k="難易度">{job.difficulty ?? "不明"}</Row>
            <Row k="応募条件">{job.requirements ?? "不明"}</Row>
            <Row k="継続契約の可能性">{job.continuation}</Row>
            <Row k="原文確認">{job.source_checked ? "確認済み" : "未確認"}</Row>
            <Row k="情報取得日時">{dateTimeJa(job.fetched_at)}</Row>
            {HOUR_PHASES.some((p) => job[p.key] != null) && (
              <Row k="工数内訳">{HOUR_PHASES.filter((p) => job[p.key] != null).map((p) => `${p.label} ${job[p.key]}h`).join("／")}</Row>
            )}
          </dl>
          {job.description && <p className="mt-3 whitespace-pre-wrap rounded-lg bg-ivory p-3 text-sm">{job.description}</p>}
        </Section>
      </div>

      <Section title="案件分析">
        <p className="mb-3 rounded-lg bg-ivory px-3 py-2 text-xs text-muted">{analysis.generatedBy}</p>
        <div className="grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
          <div><h3 className="mb-1 font-bold text-ok">受注推奨理由</h3><ul className="list-disc pl-5">{analysis.recommendReasons.map((x) => <li key={x}>{x}</li>)}</ul></div>
          <div><h3 className="mb-1 font-bold text-danger">見送り理由・懸念</h3><ul className="list-disc pl-5">{analysis.passReasons.map((x) => <li key={x}>{x}</li>)}</ul></div>
          <div><h3 className="mb-1 font-bold text-navy">必要な技術</h3><ul className="list-disc pl-5">{analysis.techs.map((x) => <li key={x}>{x}</li>)}</ul></div>
          <div><h3 className="mb-1 font-bold text-navy">想定作業工程</h3><ol className="list-decimal pl-5">{analysis.steps.map((x) => <li key={x.name}>{x.name}{x.hours != null && `（${x.hours}h）`}</li>)}</ol></div>
          <div><h3 className="mb-1 font-bold text-navy">想定納期</h3><p>{analysis.delivery}</p></div>
          <div><h3 className="mb-1 font-bold text-navy">想定利益（{analysis.profit.label}）</h3><p>差引 {yen(analysis.profit.net)}／{num(analysis.profit.hours, "h")}／日当 {yen(analysis.profit.daily)}</p></div>
          <div><h3 className="mb-1 font-bold text-navy">顧客への確認事項</h3><ul className="list-disc pl-5">{analysis.questions.map((x) => <li key={x}>{x}</li>)}</ul></div>
          <div><h3 className="mb-1 font-bold text-navy">開発リスク</h3><ul className="list-disc pl-5">{analysis.risks.map((x) => <li key={x}>{x}</li>)}</ul></div>
          <div><h3 className="mb-1 font-bold text-navy">継続契約の提案</h3><p>{analysis.continuationIdea}</p></div>
          <div>
            <h3 className="mb-1 font-bold text-navy">役割分担</h3>
            <p><b>ChatGPT:</b> {analysis.roles.chatgpt.join("／")}</p>
            <p><b>Claude Code:</b> {analysis.roles.claude.join("／")}</p>
            <p><b>人（あなた）:</b> {analysis.roles.human.join("／")}</p>
          </div>
        </div>
        <p className="mt-3 text-xs text-muted">受注確率: {analysis.winProbability}</p>
      </Section>

      <Section title="外部AIによる分析（任意・外部送信／従量課金あり）">
        <AiAnalysisBox id={id} result={(saved as Record<string, { content: string } | undefined>).ai_analysis?.content ?? null} availability={aiStatus(settings)} />
      </Section>

      <Section title="営業支援ドラフト">
        <p className="mb-3 text-xs text-warn">{DRAFT_NOTICE}</p>
        <DraftTabs id={id} items={drafts} />
      </Section>

      <Section title="実績（受注後に記録）">
        <p className="mb-3 text-xs text-muted">納品済み・入金済みにして売上を入力すると、ダッシュボードの売上・利益・実質平均日当・今後の工数補正に反映されます。</p>
        <ActualsForm id={id} initial={{ act_revenue: s(job.act_revenue), act_fee: s(job.act_fee), act_expense: s(job.act_expense), act_hours: s(job.act_hours), payment_due: s(job.payment_due), paid_at: s(job.paid_at) }} />
      </Section>

      <Section title="ステータス履歴">
        <ol className="space-y-1 text-sm">
          {history.map((h, i) => (
            <li key={i} className="flex gap-3"><span className="w-40 text-muted">{dateTimeJa(h.at)}</span><span>{h.status}</span>{h.approved ? <span className="text-xs text-ok">人間の承認あり</span> : null}</li>
          ))}
        </ol>
      </Section>
    </div>
  );
}

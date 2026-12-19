import Link from "next/link";
import { evaluateAll, listJobs } from "@/lib/repo";
import { CATEGORIES, RANKS, SOURCES, STATUSES } from "@/lib/constants";
import { dateJa, yen } from "@/lib/format";
import { RankBadge, SampleBadge, StatusBadge } from "@/components/ui";

export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function JobsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const q = one(sp.q).trim().toLowerCase();
  const ranks = one(sp.rank).split(",").filter(Boolean);
  const status = one(sp.status);
  const source = one(sp.source);
  const category = one(sp.category);
  const sort = one(sp.sort) || "daily";
  const showClosed = one(sp.closed) === "1";

  let views = evaluateAll(listJobs());
  const total = views.length;
  views = views.filter(({ job, ev, expired }) => {
    if (q && !`${job.title} ${job.client ?? ""} ${job.description ?? ""} ${job.skills.join(" ")}`.toLowerCase().includes(q)) return false;
    if (ranks.length && !ranks.includes(ev.rank)) return false;
    if (status && job.status !== status) return false;
    if (!status && !showClosed && job.status === "見送り") return false;
    if (source && job.source !== source) return false;
    if (category && job.category !== category) return false;
    if (!showClosed && expired && !status && ["未応募", "提案準備"].includes(job.status)) return false;
    return true;
  });
  const rankOrder = { S: 0, A: 1, B: 2, C: 3, 未評価: 4 } as const;
  views.sort((a, b) => {
    if (sort === "deadline") return (a.job.deadline ?? "9999").localeCompare(b.job.deadline ?? "9999");
    if (sort === "score") return (b.ev.total ?? -1) - (a.ev.total ?? -1);
    if (sort === "new") return b.job.fetched_at.localeCompare(a.job.fetched_at);
    if (rankOrder[a.ev.rank] !== rankOrder[b.ev.rank]) return rankOrder[a.ev.rank] - rankOrder[b.ev.rank];
    return (b.ev.dailyRate ?? -1) - (a.ev.dailyRate ?? -1);
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-serif text-2xl font-bold text-navy">案件一覧</h1>
          <p className="text-sm text-muted">{views.length}件を表示（登録 全{total}件）。見送り・募集終了は既定で非表示。</p>
        </div>
        <Link href="/jobs/new" className="btn btn-gold">＋ 案件を登録</Link>
      </div>

      <form method="get" className="card grid grid-cols-2 gap-3 p-4 md:grid-cols-6">
        <input name="q" defaultValue={one(sp.q)} placeholder="キーワード検索" className="input col-span-2" aria-label="キーワード" />
        <select name="rank" defaultValue={one(sp.rank)} className="input" aria-label="ランク">
          <option value="">ランク: すべて</option>
          <option value="S,A">S・A</option>
          {RANKS.map((r) => <option key={r} value={r}>{r}</option>)}
        </select>
        <select name="status" defaultValue={status} className="input" aria-label="ステータス">
          <option value="">状況: 対応中</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select name="source" defaultValue={source} className="input" aria-label="掲載サイト">
          <option value="">掲載サイト: すべて</option>
          {SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select name="category" defaultValue={category} className="input" aria-label="カテゴリ">
          <option value="">カテゴリ: すべて</option>
          {CATEGORIES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select name="sort" defaultValue={sort} className="input" aria-label="並び順">
          <option value="daily">並び: ランク→日当</option>
          <option value="score">並び: 点数</option>
          <option value="deadline">並び: 締切が近い順</option>
          <option value="new">並び: 新着順</option>
        </select>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="closed" value="1" defaultChecked={showClosed} />見送り・終了も表示</label>
        <div className="col-span-2 flex gap-2 md:col-span-3 md:justify-end">
          <button className="btn" type="submit">絞り込む</button>
          <Link href="/jobs" className="btn btn-ghost">クリア</Link>
        </div>
      </form>

      {views.length === 0 ? (
        <div className="card p-8 text-center text-muted">条件に合う案件がありません。</div>
      ) : (
        <ul className="space-y-3">
          {views.map(({ job, ev, expired }) => (
            <li key={job.id} className="card p-4">
              <div className="flex items-start gap-3">
                <RankBadge rank={ev.rank} provisional={ev.provisional} />
                <div className="min-w-0 flex-1">
                  <Link href={`/jobs/${job.id}`} className="block font-semibold text-navy hover:underline">{job.title}</Link>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
                    <span>{job.source}</span>
                    <span>{job.category}</span>
                    <span>締切 {dateJa(job.deadline)}{expired && <b className="ml-1 text-danger">終了</b>}</span>
                    {!job.source_checked && <span className="text-warn">原文未確認</span>}
                    {ev.majorRisk && <b className="text-danger">重大リスク</b>}
                    {job.is_sample && <SampleBadge />}
                  </div>
                  {!ev.evaluated && <p className="mt-1 text-xs text-muted">{ev.unevaluatedReason}</p>}
                </div>
                <div className="hidden text-right md:block">
                  <div className="label">報酬</div>
                  <div className="num">{yen(job.reward)}</div>
                </div>
                <div className="text-right">
                  <div className="label">実質日当</div>
                  <div className="num text-lg">{ev.dailyRate == null ? "—" : yen(ev.dailyRate)}</div>
                  {ev.total != null && <div className="text-[11px] text-muted">{ev.total}点</div>}
                </div>
                <div className="hidden md:block"><StatusBadge status={job.status} /></div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

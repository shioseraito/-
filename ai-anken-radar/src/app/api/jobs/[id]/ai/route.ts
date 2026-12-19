import { bad, guard, json, parseId, readJson } from "@/lib/api";
import { runAiAnalysis } from "@/lib/ai";
import { evaluateAll, getJob, getSettings, listJobs, saveDraft } from "@/lib/repo";

type Ctx = { params: Promise<{ id: string }> };

/** body: { confirmed: true } — 画面で外部送信・課金を人が確認したときだけ実行 */
export const POST = guard("POST /api/jobs/[id]/ai", async (req: Request, ctx: Ctx) => {
  const id = parseId((await ctx.params).id);
  if (!id) return bad("不正な ID です");
  const r = await readJson(req);
  if (!r.ok) return r.res;
  if ((r.body as Record<string, unknown> | null)?.confirmed !== true) return bad("外部 AI への送信には人間の確認が必要です", 403);
  const job = getJob(id);
  if (!job) return bad("案件が見つかりません", 404);
  const settings = getSettings();
  const v = evaluateAll(listJobs(), settings).find((x) => x.job.id === id)!;
  try {
    const text = await runAiAnalysis(job, v.ev, settings);
    saveDraft(id, "ai_analysis", text);
    return json({ ok: true });
  } catch (e) {
    return bad(e instanceof Error ? e.message : "AI 分析に失敗しました", 400);
  }
});

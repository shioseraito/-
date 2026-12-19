import { bad, guard, json, parseId, readJson } from "@/lib/api";
import { deleteJob, updateJob } from "@/lib/repo";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = guard("PATCH /api/jobs/[id]", async (req: Request, ctx: Ctx) => {
  const id = parseId((await ctx.params).id);
  if (!id) return bad("不正な ID です");
  const r = await readJson(req);
  if (!r.ok) return r.res;
  if (!r.body || typeof r.body !== "object" || Array.isArray(r.body)) return bad("オブジェクトで指定してください");
  const res = updateJob(id, r.body as Record<string, unknown>);
  return res.ok ? json({ ok: true }) : bad(res.error, res.error.includes("見つかりません") ? 404 : 400);
});

export const DELETE = guard("DELETE /api/jobs/[id]", async (_req: Request, ctx: Ctx) => {
  const id = parseId((await ctx.params).id);
  if (!id) return bad("不正な ID です");
  return deleteJob(id) ? json({ ok: true }) : bad("案件が見つかりません", 404);
});

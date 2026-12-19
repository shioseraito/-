import { bad, guard, json, parseId, readJson } from "@/lib/api";
import { updateActuals } from "@/lib/repo";

type Ctx = { params: Promise<{ id: string }> };

export const PUT = guard("PUT /api/jobs/[id]/actuals", async (req: Request, ctx: Ctx) => {
  const id = parseId((await ctx.params).id);
  if (!id) return bad("不正な ID です");
  const r = await readJson(req);
  if (!r.ok) return r.res;
  const res = updateActuals(id, r.body);
  return res.ok ? json({ ok: true }) : bad(res.error);
});

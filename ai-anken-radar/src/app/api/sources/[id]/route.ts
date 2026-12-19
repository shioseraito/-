import { bad, guard, json, parseId, readJson } from "@/lib/api";
import { deleteSource, setSourceEnabled } from "@/lib/sources/runner";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = guard("PATCH /api/sources/[id]", async (req: Request, ctx: Ctx) => {
  const id = parseId((await ctx.params).id);
  const r = await readJson(req);
  if (!id || !r.ok) return r.ok ? bad("不正な ID です") : r.res;
  return setSourceEnabled(id, (r.body as Record<string, unknown>)?.enabled === true) ? json({ ok: true }) : bad("情報源が見つかりません", 404);
});

export const DELETE = guard("DELETE /api/sources/[id]", async (_req: Request, ctx: Ctx) => {
  const id = parseId((await ctx.params).id);
  return id && deleteSource(id) ? json({ ok: true }) : bad("情報源が見つかりません", 404);
});

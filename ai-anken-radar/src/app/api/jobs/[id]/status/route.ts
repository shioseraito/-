import { bad, guard, json, parseId, readJson } from "@/lib/api";
import { setStatus } from "@/lib/repo";

type Ctx = { params: Promise<{ id: string }> };

/** body: { status, approved?: boolean, note?: string } — 応募済み・受注は approved:true（人間の承認）が必須 */
export const POST = guard("POST /api/jobs/[id]/status", async (req: Request, ctx: Ctx) => {
  const id = parseId((await ctx.params).id);
  if (!id) return bad("不正な ID です");
  const r = await readJson(req);
  if (!r.ok) return r.res;
  const b = (r.body ?? {}) as Record<string, unknown>;
  const res = setStatus(id, String(b.status ?? ""), b.approved === true, typeof b.note === "string" ? b.note.slice(0, 500) : undefined);
  return res.ok ? json({ ok: true }) : bad(res.error, res.error.includes("承認") ? 403 : 400);
});

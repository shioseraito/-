import { bad, guard, json, parseId, readJson } from "@/lib/api";
import { DRAFT_KINDS } from "@/lib/constants";
import { deleteDraft, saveDraft } from "@/lib/repo";

type Ctx = { params: Promise<{ id: string }> };
const validKind = (k: unknown) => DRAFT_KINDS.some((d) => d.key === k);

export const PUT = guard("PUT /api/jobs/[id]/drafts", async (req: Request, ctx: Ctx) => {
  const id = parseId((await ctx.params).id);
  if (!id) return bad("不正な ID です");
  const r = await readJson(req);
  if (!r.ok) return r.res;
  const b = (r.body ?? {}) as Record<string, unknown>;
  if (!validKind(b.kind) || typeof b.content !== "string") return bad("kind と content が必要です");
  return saveDraft(id, String(b.kind), b.content) ? json({ ok: true }) : bad("案件が見つかりません", 404);
});

/** 保存済みの編集内容を破棄して、生成テンプレートに戻す */
export const DELETE = guard("DELETE /api/jobs/[id]/drafts", async (req: Request, ctx: Ctx) => {
  const id = parseId((await ctx.params).id);
  const kind = new URL(req.url).searchParams.get("kind");
  if (!id || !validKind(kind)) return bad("不正なリクエストです");
  deleteDraft(id, kind!);
  return json({ ok: true });
});

import { bad, guard, json, readJson } from "@/lib/api";
import { createSource, validateSourceInput } from "@/lib/sources/runner";
import { assertSafeUrl } from "@/lib/sources/fetcher";

export const POST = guard("POST /api/sources", async (req: Request) => {
  const r = await readJson(req);
  if (!r.ok) return r.res;
  const v = validateSourceInput((r.body ?? {}) as Record<string, unknown>);
  if (!v.ok) return bad(v.error);
  try { await assertSafeUrl(v.v.url); } catch (e) { return bad(e instanceof Error ? e.message : "URL が不正です"); }
  return json({ ok: true, id: createSource(v.v) }, 201);
});

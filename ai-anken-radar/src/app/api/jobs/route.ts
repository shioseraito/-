import { bad, guard, json, readJson } from "@/lib/api";
import { dedupeKey } from "@/lib/dedupe";
import { createJob, findByDedupeKey } from "@/lib/repo";
import { formatZodError, jobInputSchema, normalizeKeys } from "@/lib/schema";

export const POST = guard("POST /api/jobs", async (req: Request) => {
  const r = await readJson(req);
  if (!r.ok) return r.res;
  if (!r.body || typeof r.body !== "object" || Array.isArray(r.body)) return bad("オブジェクトで指定してください");
  const parsed = jobInputSchema.safeParse(normalizeKeys(r.body as Record<string, unknown>));
  if (!parsed.success) return bad(formatZodError(parsed.error));
  const dup = findByDedupeKey(dedupeKey(parsed.data));
  if (dup) return bad(`同じ案件が既に登録されています（ID ${dup.id}）`, 409);
  return json({ ok: true, ...createJob(parsed.data) }, 201);
});

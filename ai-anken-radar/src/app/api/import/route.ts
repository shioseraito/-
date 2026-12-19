import { bad, guard, json, readJson } from "@/lib/api";
import { importJobs } from "@/lib/repo";

/** body: { data: <JSON 配列 or {jobs:[...]}>, dryRun?: boolean } */
export const POST = guard("POST /api/import", async (req: Request) => {
  const r = await readJson(req);
  if (!r.ok) return r.res;
  const b = (r.body ?? {}) as Record<string, unknown>;
  const res = importJobs(b.data, { dryRun: b.dryRun === true });
  if ("fatal" in res) return bad(res.fatal);
  return json({ ok: true, ...res });
});

import { guard, json } from "@/lib/api";
import { deleteSamples, importJobs } from "@/lib/repo";
import { sampleJobs } from "@/lib/samples";

/** 架空のサンプル案件を投入（is_sample=1） */
export const POST = guard("POST /api/samples", async () => {
  const res = importJobs(sampleJobs(), { markSample: true });
  return json({ ok: true, ...res });
});

export const DELETE = guard("DELETE /api/samples", async () => json({ ok: true, deleted: deleteSamples() }));

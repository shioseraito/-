import { bad, guard, json, readJson } from "@/lib/api";
import { runDaily } from "@/lib/daily";
import { getSource, runSource } from "@/lib/sources/runner";

/** body: { sourceId?: number } — 指定すればその情報源だけ、無ければ日次処理一式（cron からも呼べる） */
export const POST = guard("POST /api/run", async (req: Request) => {
  const r = await readJson(req).catch(() => ({ ok: true as const, body: {} }));
  const body = (r.ok ? r.body : {}) as Record<string, unknown> | null;
  if (body?.sourceId != null) {
    const src = getSource(Number(body.sourceId));
    if (!src) return bad("情報源が見つかりません", 404);
    return json({ ok: true, runs: [await runSource(src)] });
  }
  const d = await runDaily();
  return json({ ok: true, runs: d.runs, closed: d.closed, prepared: d.prepared, digestPath: d.digestPath });
});

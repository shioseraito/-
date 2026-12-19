import { bad, guard, json, readJson } from "@/lib/api";
import { getSettings, saveSettings } from "@/lib/repo";
import { formatZodError, settingsSchema } from "@/lib/schema";

export const GET = guard("GET /api/settings", async () => json(getSettings()));

export const PUT = guard("PUT /api/settings", async (req: Request) => {
  const r = await readJson(req);
  if (!r.ok) return r.res;
  const merged = { ...getSettings(), ...((r.body ?? {}) as object) };
  const parsed = settingsSchema.safeParse(merged);
  if (!parsed.success) return bad(formatZodError(parsed.error));
  saveSettings(parsed.data);
  return json({ ok: true });
});

// 日付ユーティリティ（日本時間 JST 基準）
const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** ISO 日時 → JST の YYYY-MM-DD */
export function jstDate(iso: string | Date = new Date()): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return new Date(d.getTime() + JST_OFFSET_MS).toISOString().slice(0, 10);
}

export function jstMonth(iso: string | Date = new Date()): string {
  return jstDate(iso).slice(0, 7);
}

/** YYYY-MM-DD 同士の日数差（b - a） */
export function daysBetween(a: string, b: string): number {
  const ms = Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z");
  return Math.round(ms / 86_400_000);
}

/** 「2026/1/5」「2026-01-05T10:00:00Z」などを YYYY-MM-DD に正規化。解釈できなければ null */
export function normalizeDate(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s || s === "不明") return null;
  const m = s.match(/^(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})/);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

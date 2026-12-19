// 重複案件の判定キー
import { createHash } from "node:crypto";

/** URL を正規化（クエリ・ハッシュ・末尾スラッシュ・大文字小文字の差を無視） */
export function normalizeUrl(url: string): string {
  try {
    const u = new URL(url.trim());
    const path = u.pathname.replace(/\/+$/, "");
    return `${u.hostname.toLowerCase().replace(/^www\./, "")}${path}`.toLowerCase();
  } catch {
    return url.trim().toLowerCase();
  }
}

function normText(s: string | null | undefined): string {
  return (s ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s　【】\[\]（）()「」『』・、。,.!！?？〜~\-ー_]/g, "");
}

/** URL があれば URL、なければ 掲載サイト+募集元+案件名 のハッシュ */
export function dedupeKey(j: { url: string | null; source: string; client: string | null; title: string }): string {
  if (j.url) return "u:" + normalizeUrl(j.url);
  const raw = [normText(j.source), normText(j.client), normText(j.title)].join("|");
  return "t:" + createHash("sha256").update(raw).digest("hex").slice(0, 32);
}

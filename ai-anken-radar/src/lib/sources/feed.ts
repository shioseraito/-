// RSS 2.0 / Atom の最小パーサ（依存なし）。外部入力なので結果は必ず後段の zod で検証する。
export interface FeedItem { title: string; url: string | null; description: string | null; date: string | null }

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === "#") {
        const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
      }
      return ENT[e.toLowerCase()] ?? m;
    });
}
const stripHtml = (s: string) =>
  decode(
    decode(s)
      .replace(/<\/?(?:p|br|div|li|ul|ol|h[1-6]|tr|td|table)\b[^>]*>/gi, " ") // ブロック要素は区切りの空白に
      .replace(/<[^>]*>/g, ""), // インライン要素は除去のみ（日本語の途中に空白を入れない）
  )
    .replace(/\s+/g, " ")
    .trim();

function tag(block: string, name: string): string | null {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i"));
  return m ? m[1] : null;
}

export function parseFeed(xml: string): FeedItem[] {
  const blocks = [...xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].map((m) => m[2]);
  return blocks.slice(0, 500).map((b) => {
    const title = stripHtml(tag(b, "title") ?? "");
    let url = tag(b, "link");
    url = url && url.trim() ? stripHtml(url) : null;
    if (!url) {
      const atom = b.match(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*>/i);
      url = atom ? decode(atom[1]) : null;
    }
    const desc = tag(b, "description") ?? tag(b, "summary") ?? tag(b, "content:encoded") ?? tag(b, "content");
    const date = tag(b, "pubDate") ?? tag(b, "updated") ?? tag(b, "published") ?? tag(b, "dc:date");
    return { title, url, description: desc ? stripHtml(desc).slice(0, 4000) : null, date: date ? stripHtml(date) : null };
  }).filter((i) => i.title);
}

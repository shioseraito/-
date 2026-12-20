// CSV 取り込み用（API 仕様に依存しない）。調達ポータル等から手でダウンロードした CSV を案件 JSON に変換する。
// 純粋関数のみ。外部通信はしない。

/** RFC4180 準拠の簡易 CSV 解析。BOM・CRLF・引用符内の改行/カンマ/"" に対応。区切りはカンマ/タブ自動判定。 */
export function parseCsv(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, "");
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const delim = (firstLine.match(/\t/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else q = false;
      } else cell += c;
    } else if (c === '"' && cell === "") q = true;
    else if (c === delim) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      rows.push(row); row = [];
    } else cell += c;
  }
  if (cell !== "" || row.length > 0) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim() !== ""));
}

export interface CsvField { key: string; label: string; aliases: string[] }

/** 取り込める項目と、見出し名の候補（官公庁 CSV で使われがちな表記を含む） */
export const CSV_FIELDS: CsvField[] = [
  { key: "title", label: "案件名（必須）", aliases: ["案件名", "調達案件名", "件名", "調達件名", "名称", "タイトル", "title"] },
  { key: "client", label: "募集元（発注機関）", aliases: ["募集元", "調達機関", "発注機関", "機関名", "調達機関名", "発注者", "client"] },
  { key: "url", label: "案件URL", aliases: ["案件URL", "URL", "リンク", "詳細URL", "url"] },
  { key: "deadline", label: "締切日", aliases: ["締切日", "締切", "入札締切日", "提出期限", "入札書受領期限", "公告期限", "deadline"] },
  { key: "start_date", label: "公開日・開始日", aliases: ["募集開始日", "公告日", "公示日", "公開日", "掲載日", "start_date"] },
  { key: "reward", label: "契約報酬・予定価格", aliases: ["契約報酬", "報酬", "予定価格", "予算額", "契約金額", "金額", "reward"] },
  { key: "description", label: "概要・依頼内容", aliases: ["概要", "依頼内容", "調達概要", "仕様概要", "内容", "description"] },
  { key: "requirements", label: "応募条件・参加資格", aliases: ["応募条件", "参加資格", "資格要件", "入札参加資格", "requirements"] },
  { key: "category", label: "カテゴリ", aliases: ["カテゴリ", "調達区分", "種別", "category"] },
  { key: "h_total", label: "想定作業時間", aliases: ["想定作業時間", "総作業時間", "h_total"] },
];

const norm = (s: string) => s.replace(/[\s　"'“”]/g, "").toLowerCase();

/** 見出し行から項目→列番号を推測。見つからない項目は -1（未割当＝不明のまま） */
export function guessMapping(headers: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  const used = new Set<number>();
  for (const f of CSV_FIELDS) {
    let idx = headers.findIndex((h, i) => !used.has(i) && f.aliases.some((a) => norm(a) === norm(h)));
    if (idx < 0) idx = headers.findIndex((h, i) => !used.has(i) && f.aliases.some((a) => norm(h).includes(norm(a)) && norm(a).length >= 2));
    out[f.key] = idx;
    if (idx >= 0) used.add(idx);
  }
  return out;
}

export interface CsvDefaults { source: string; category?: string }

/** 割り当てに従って案件オブジェクトへ。空欄は項目ごと省略（=不明）。架空値は一切補わない。 */
export function rowsToJobs(rows: string[][], mapping: Record<string, number>, defaults: CsvDefaults): Record<string, unknown>[] {
  return rows.map((r) => {
    const o: Record<string, unknown> = { source: defaults.source };
    if (defaults.category) o.category = defaults.category;
    for (const f of CSV_FIELDS) {
      const i = mapping[f.key];
      if (i === undefined || i < 0) continue;
      const v = (r[i] ?? "").trim();
      if (v !== "") o[f.key] = v;
    }
    return o;
  });
}

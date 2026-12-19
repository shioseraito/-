export const yen = (n: number | null | undefined) =>
  n == null ? "不明" : `${n < 0 ? "−" : ""}${Math.abs(Math.round(n)).toLocaleString("ja-JP")}円`;
export const num = (n: number | null | undefined, unit = "") => (n == null ? "不明" : `${n}${unit}`);
export const dateJa = (d: string | null | undefined) => (d ? d.replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$1/$2/$3") : "不明");
export const dateTimeJa = (iso: string) =>
  new Date(iso).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });

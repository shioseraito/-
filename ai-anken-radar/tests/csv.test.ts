import { describe, expect, it } from "vitest";
import { guessMapping, parseCsv, rowsToJobs } from "../src/lib/csv";

describe("CSV 取り込み", () => {
  it("引用符内のカンマ・改行・\"\"、BOM、CRLF を解釈", () => {
    const r = parseCsv('\uFEFF件名,概要\r\n"A, B","行1\n行2 ""引用"""\r\nC,\r\n');
    expect(r).toEqual([["件名", "概要"], ["A, B", '行1\n行2 "引用"'], ["C", ""]]);
  });
  it("タブ区切りを自動判定", () => {
    expect(parseCsv("件名\tURL\nX\thttps://example.com")[1]).toEqual(["X", "https://example.com"]);
  });
  it("見出しから列を推測し、無い項目は -1", () => {
    const m = guessMapping(["調達件名", "調達機関名", "入札締切日", "備考"]);
    expect(m).toMatchObject({ title: 0, client: 1, deadline: 2, reward: -1, url: -1 });
  });
  it("空欄は項目ごと省略（不明のまま）で値を補わない", () => {
    const rows = [["a", "", "2026/12/31"]];
    const jobs = rowsToJobs(rows, { title: 0, client: 1, deadline: 2, reward: -1 }, { source: "政府調達ポータル" });
    expect(jobs[0]).toEqual({ source: "政府調達ポータル", title: "a", deadline: "2026/12/31" });
  });
});

// CSV 取り込み E2E: Shift_JIS の CSV を選び、列の自動推測→検証→取り込み→重複除外を実ブラウザで確認。
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const tmp = path.join(tmpdir(), `radar-e2e-csv-${process.pid}`);
mkdirSync(tmp, { recursive: true });
const iconv = new TextEncoder(); // UTF-8 版と、Shift_JIS 版は python で生成
const csvPath = path.join(tmp, "sjis.csv");
const { execFileSync } = require("node:child_process");
execFileSync("python3", ["-c", `open(${JSON.stringify(csvPath)},'wb').write('調達件名,調達機関名,入札締切日,概要\\r\\n【サンプル】AI問い合わせ対応の構築,架空市役所,2027/01/31,"FAQ, 要約"\\r\\n【サンプル】文書要約ツール,架空県庁,,\\r\\n'.encode('shift_jis'))`]);
const p = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", "3193"], {
  env: { ...process.env, NODE_NO_WARNINGS: "1", RADAR_DB_PATH: path.join(tmp, "t.db") }, stdio: ["ignore", "pipe", "pipe"] });
await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("timeout")), 60000); p.stdout.on("data", (d) => String(d).includes("Ready") && (clearTimeout(t), res())); });
const b = await chromium.launch();
try {
  const page = await b.newPage();
  await page.goto("http://127.0.0.1:3193/import");
  await page.locator('input[type=file][accept*=".csv"]').setInputFiles(csvPath);
  await page.getByText("2 行を読み込みました").waitFor();
  assert.equal(await page.getByLabel("案件名（必須）").inputValue(), "0");
  assert.equal(await page.getByLabel("契約報酬・予定価格").inputValue(), "-1");
  console.log("PASS 文字コード判定・列の自動推測（報酬は割り当てなし）");
  await page.getByRole("button", { name: "検証のみ（保存しない）" }).last().click();
  await page.getByText("まだ保存していません").waitFor();
  await page.getByRole("button", { name: "取り込む" }).last().click();
  await page.getByText("取り込み完了").waitFor();
  await page.getByText("追加 2 件").waitFor();
  console.log("PASS 取り込み 2件");
  await page.getByRole("button", { name: "取り込む" }).last().click();
  await page.getByText("重複除外 2 件").waitFor();
  console.log("PASS 再取り込みは重複除外");
  await page.goto("http://127.0.0.1:3193/jobs");
  await page.getByText("AI問い合わせ対応の構築").first().waitFor();
  console.log("PASS 一覧に反映（報酬不明＝未評価のまま）");
} finally { await b.close(); p.kill(); rmSync(tmp, { recursive: true, force: true }); }

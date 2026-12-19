// E2E 検証: 一時 DB で本番ビルドを起動し、Playwright で主要機能を実際に操作して確認する。
// 使い方: npm run build && npm run e2e   （スクリーンショットは e2e-output/ に保存）
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const OUT = path.resolve("e2e-output");
mkdirSync(OUT, { recursive: true });
const tmp = path.join(tmpdir(), `radar-e2e-${process.pid}`);
mkdirSync(tmp, { recursive: true });

const PORT = 3100, PORT_AUTH = 3101;
const results = [];
const ok = (name) => { results.push(name); console.log("PASS", name); };

function startServer(port, env = {}) {
  const p = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(port)], {
    env: { ...process.env, RADAR_DB_PATH: path.join(tmp, `db-${port}.db`), NODE_NO_WARNINGS: "1", ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("server start timeout")), 60000);
    p.stdout.on("data", (d) => { if (String(d).includes("Ready")) { clearTimeout(t); resolve(p); } });
    p.on("exit", (c) => reject(new Error("server exited " + c)));
  });
}

const servers = [];
try {
  servers.push(await startServer(PORT));
  servers.push(await startServer(PORT_AUTH, { APP_BASIC_AUTH_USER: "admin", APP_BASIC_AUTH_PASS: "s3cret-pass" }));
  const base = `http://127.0.0.1:${PORT}`;

  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "ja-JP" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

  // 1. 空のダッシュボード
  await page.goto(base + "/");
  await page.getByText("案件がまだありません").waitFor();
  await page.screenshot({ path: `${OUT}/01-dashboard-empty.png` });
  ok("空のダッシュボードが表示される");

  // 2. サンプル投入
  await page.goto(base + "/import");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "サンプルを投入" }).click();
  await page.waitForTimeout(800);
  await page.goto(base + "/");
  await page.getByText(/サンプル（架空）案件 10 件/).waitFor();
  const sCount = await page.locator("text=Sランク（対応中）").locator("xpath=following-sibling::div[1]").innerText();
  assert.match(sCount, /^[1-9]\d*件$/);
  await page.screenshot({ path: `${OUT}/02-dashboard-sample.png`, fullPage: true });
  ok(`サンプル投入→ダッシュボードに S ランク ${sCount} が反映`);

  // 3. 一覧のフィルタ（S,A）
  await page.goto(base + "/jobs?rank=S,A");
  const rows = await page.locator("ul > li.card").count();
  assert.ok(rows >= 3, "S/A が複数ある");
  const badges = await page.locator("ul > li.card span.num").allInnerTexts();
  assert.ok(badges.some((t) => t.trim() === "S") && badges.some((t) => t.trim() === "A"));
  await page.screenshot({ path: `${OUT}/03-jobs-sa.png`, fullPage: true });
  ok(`一覧: S・A 絞り込み ${rows} 件`);

  // 未評価と重大リスクの表示
  await page.goto(base + "/jobs?rank=%E6%9C%AA%E8%A9%95%E4%BE%A1");
  assert.equal(await page.locator("ul > li.card").count(), 2);
  await page.getByText("契約報酬が不明のため未評価").waitFor();
  ok("報酬不明の案件は『未評価』になり理由が表示される");
  await page.goto(base + "/jobs?q=%E3%82%B3%E3%83%B3%E3%83%9A");
  await page.getByText("重大リスク", { exact: true }).first().waitFor();
  ok("コンペ案件に『重大リスク』が表示される");

  // 4. 新規登録
  await page.goto(base + "/jobs/new");
  await page.getByLabel(/案件名/).fill("E2E検証用の案件");
  await page.getByLabel("案件URL").fill("https://example.com/e2e/1");
  await page.getByLabel("契約報酬（円）").fill("200000");
  await page.getByLabel("総作業時間(h)（直接入力）").fill("20");
  await page.getByRole("button", { name: "登録する" }).click();
  await page.waitForURL(/\/jobs\/\d+$/);
  const jobUrl = page.url();
  await page.getByRole("heading", { name: "E2E検証用の案件" }).waitFor();
  // 手数料不明 → 仮定率20% で (200000−40000)/20*8 = 64,000
  await page.getByText("64,000円").first().waitFor();
  await page.getByText("手数料が不明のため仮定率 20% を適用（仮定値）").waitFor();
  await page.screenshot({ path: `${OUT}/04-job-detail.png`, fullPage: true });
  ok("案件登録→実質日当 64,000円（手数料は仮定率として明示）");

  // 5. 重複登録の拒否
  await page.goto(base + "/jobs/new");
  await page.getByLabel(/案件名/).fill("同じURLの別名案件");
  await page.getByLabel("案件URL").fill("https://example.com/e2e/1?utm=x");
  await page.getByRole("button", { name: "登録する" }).click();
  await page.getByRole("alert").getByText(/既に登録されています/).waitFor();
  ok("同一URLの重複登録が拒否される");
  errors.length = 0; // 重複テストで意図的に出した 409 はエラー集計から除く

  // 6. 承認フロー
  const id = jobUrl.split("/").pop();
  const direct = await fetch(`${base}/api/jobs/${id}/status`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "応募済み" }) });
  assert.equal(direct.status, 403);
  ok("APIは承認なしの『応募済み』を 403 で拒否する");
  await page.goto(jobUrl);
  page.once("dialog", (d) => { assert.match(d.message(), /人間の承認/); d.dismiss(); });
  await page.getByRole("button", { name: /^応募済み/ }).click();
  await page.waitForTimeout(500);
  assert.equal(await page.getByRole("button", { name: /^応募済み/ }).getAttribute("aria-pressed"), "false");
  ok("確認ダイアログでキャンセルすると応募済みにならない");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: /^応募済み/ }).click();
  await page.waitForFunction(() => document.querySelector('button[aria-pressed="true"]')?.textContent?.startsWith("応募済み"));
  await page.getByText("人間の承認あり").waitFor();
  ok("承認ダイアログを承認すると応募済みになり、履歴に承認が記録される");

  // 7. 受注→納品→実績入力→ダッシュボード
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: /^受注/ }).click();
  await page.waitForFunction(() => document.querySelector('button[aria-pressed="true"]')?.textContent?.startsWith("受注"));
  await page.getByRole("button", { name: "納品済み", exact: true }).click();
  await page.waitForFunction(() => document.querySelector('button[aria-pressed="true"]')?.textContent === "納品済み");
  await page.getByLabel("売上（円）").fill("200000");
  await page.getByLabel("手数料（円）").fill("40000");
  await page.getByLabel("経費（円）").fill("10000");
  await page.getByLabel("実際の作業時間(h)").fill("25");
  await page.getByLabel("入金予定日").fill("2027-01-31");
  await page.getByRole("button", { name: "実績を保存" }).click();
  await page.getByText("保存しました").first().waitFor();
  await page.goto(base + "/");
  const text = await page.locator("main").innerText();
  assert.match(text, /月間売上[\s\S]*200,000円/);
  assert.match(text, /月間利益[\s\S]*150,000円/); // 200000-40000-10000
  assert.match(text, /48,000円/); // 150000/25*8
  assert.match(text, /2027\/01\/31/);
  await page.screenshot({ path: `${OUT}/05-dashboard-after.png`, fullPage: true });
  ok("実績入力→月間売上20万・利益15万・実質平均日当48,000円・入金予定が反映");

  // 8. ドラフト（実績の捏造なし）
  await page.goto(jobUrl);
  const ta = page.getByRole("textbox", { name: "応募用提案文" });
  const proposal = await ta.inputValue();
  assert.match(proposal, /【実績は設定画面で事実のみ入力してください/);
  assert.match(proposal, /自動送信しません/);
  await page.getByRole("tab", { name: /Claude Code用プロンプト/ }).click();
  assert.match(await page.getByRole("textbox", { name: "Claude Code用プロンプト" }).inputValue(), /架空のデータはサンプルと明記する/);
  await page.getByRole("tab", { name: /応募用提案文/ }).click();
  await ta.fill(proposal + "\n（手編集テスト）");
  await page.getByRole("button", { name: "編集内容を保存" }).click();
  await page.getByText("保存しました").first().waitFor();
  await page.reload();
  assert.match(await page.getByRole("textbox", { name: "応募用提案文" }).inputValue(), /手編集テスト/);
  ok("提案文は実績未入力なら捏造せず【要入力】、編集内容は保存される");

  // 9. JSON 取り込み（UI）: 検証のみ → 取り込み → 重複
  await page.goto(base + "/import");
  const payload = JSON.stringify([
    { 案件名: "E2E取込A", 掲載サイト: "ランサーズ", 案件URL: "https://example.com/e2e/imp-a", 契約報酬: "30万", 総作業時間: 30 },
    { 案件名: "E2E取込(URL重複)", 案件URL: "https://example.com/e2e/1" },
    { 契約報酬: 1000 },
  ]);
  await page.getByLabel("取り込むJSON").fill(payload);
  await page.getByRole("button", { name: "検証のみ（保存しない）" }).click();
  await page.getByText("検証結果（まだ保存していません）").waitFor();
  await page.getByText(/追加 1 件／重複除外 1 件／エラー 1 件/).waitFor();
  await page.getByRole("button", { name: "取り込む" }).click();
  await page.getByText("取り込み完了").waitFor();
  await page.screenshot({ path: `${OUT}/06-import.png`, fullPage: true });
  await page.goto(base + "/jobs?q=E2E%E5%8F%96%E8%BE%BC");
  assert.equal(await page.locator("ul > li.card").count(), 1);
  ok("JSON取り込み: 検証のみ→取り込み、重複・エラー行を除外");

  // 10. 設定変更でランク基準が連動
  await page.goto(base + "/settings");
  await page.getByLabel("目標日当（円）").fill("200000");
  await page.getByRole("button", { name: "設定を保存" }).click();
  await page.getByText(/保存しました/).waitFor();
  await page.goto(base + "/");
  assert.equal(await page.locator("text=Sランク（対応中）").locator("xpath=following-sibling::div[1]").innerText(), "0件");
  ok("目標日当を20万円に変更するとSランクが0件になる（基準が連動）");
  await page.goto(base + "/settings");
  await page.getByLabel("目標日当（円）").fill("50000");
  await page.getByRole("button", { name: "設定を保存" }).click();
  await page.getByText(/保存しました/).waitFor();

  // 11. 受注管理画面
  await page.goto(base + "/pipeline");
  await page.getByRole("region", { name: "納品済み" }).getByText("E2E検証用の案件").waitFor();
  await page.screenshot({ path: `${OUT}/07-pipeline.png`, fullPage: true });
  ok("受注管理: ステータス別に案件が並ぶ");

  // 12. スマホ表示
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, locale: "ja-JP" });
  const mp = await m.newPage();
  for (const [n, p] of [["dashboard", "/"], ["jobs", "/jobs"], ["detail", `/jobs/${id}`], ["pipeline", "/pipeline"]]) {
    await mp.goto(base + p);
    const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(overflow <= 1, `${n}: 横スクロールが発生 (${overflow}px)`);
    await mp.screenshot({ path: `${OUT}/m-${n}.png`, fullPage: n !== "pipeline" });
  }
  ok("スマホ幅(390px)で横はみ出しなし");

  // 13. 主要ページが 200・コンソールエラーなし
  for (const p of ["/", "/jobs", "/jobs/new", `/jobs/${id}/edit`, "/pipeline", "/import", "/settings"]) {
    const r = await page.goto(base + p);
    assert.equal(r.status(), 200, p);
  }
  assert.deepEqual(errors, [], "ブラウザのエラー: " + errors.join(" | "));
  ok("全ページ 200・ブラウザコンソールエラーなし");

  // 14. 存在しない案件・不正入力
  assert.equal((await fetch(`${base}/api/jobs/99999`, { method: "DELETE" })).status, 404);
  assert.equal((await fetch(`${base}/api/jobs`, { method: "POST", headers: { "content-type": "application/json" }, body: "{" })).status, 400);
  assert.equal((await fetch(`${base}/api/jobs`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: "x", url: "javascript:alert(1)" }) })).status, 400);
  const cross = await fetch(`${base}/api/samples`, { method: "DELETE", headers: { origin: "https://evil.example" } });
  assert.equal(cross.status, 403);
  assert.equal((await page.goto(base + "/jobs/99999")).status(), 404);
  ok("不正入力・存在しないID・別オリジンからの変更リクエストを拒否");

  // 15. Basic 認証
  const a = `http://127.0.0.1:${PORT_AUTH}/`;
  assert.equal((await fetch(a)).status, 401);
  assert.equal((await fetch(a, { headers: { authorization: "Basic " + Buffer.from("admin:wrong").toString("base64") } })).status, 401);
  assert.equal((await fetch(a, { headers: { authorization: "Basic " + Buffer.from("admin:s3cret-pass").toString("base64") } })).status, 200);
  ok("Basic認証: 未認証/誤りは 401、正しい資格情報は 200");

  await browser.close();
  console.log(`\n${results.length} 項目すべて合格`);
} catch (e) {
  console.error("FAIL:", e);
  process.exitCode = 1;
} finally {
  for (const s of servers) s.kill();
  rmSync(tmp, { recursive: true, force: true });
}

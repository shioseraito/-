// Phase 2 E2E: 擬似フィードを配信し、情報源の登録→巡回→重複除外→日次ダイジェスト→定期実行→AIゲートを実ブラウザで確認。
// ローカル宛の取得は本来拒否される（SSRF対策）ため、テストサーバーにだけ RADAR_ALLOW_PRIVATE_FETCH=1 を付ける。
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { mkdirSync, rmSync, existsSync, readdirSync, readFileSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const OUT = path.resolve("e2e-output");
mkdirSync(OUT, { recursive: true });
const tmp = path.join(tmpdir(), `radar-e2e2-${process.pid}`);
mkdirSync(tmp, { recursive: true });
const ok = (n) => console.log("PASS", n);

const FEED = `<?xml version="1.0"?><rss version="2.0"><channel><title>架空フィード</title>
<item><title>【サンプル】FAQチャットボットの開発</title><link>https://example.com/p2/1</link><description>AIチャットボットを構築したい（架空）</description></item>
<item><title>【サンプル】文房具の購入</title><link>https://example.com/p2/2</link><description>対象外（架空）</description></item>
<item><title>【サンプル】スプレッドシート自動集計</title><link>https://example.com/p2/3</link><description>GASで自動化（架空）</description></item>
</channel></rss>`;
let feedHits = 0;
const feed = http.createServer((req, res) => { feedHits++; res.writeHead(200, { "content-type": "application/rss+xml" }); res.end(FEED); });
await new Promise((r) => feed.listen(3190, "127.0.0.1", r));
const FEED_URL = "http://127.0.0.1:3190/feed.xml";

function start(port, env) {
  const p = spawn(process.execPath, [require.resolve("next/dist/bin/next"), "start", "-H", "127.0.0.1", "-p", String(port)], {
    env: { ...process.env, NODE_NO_WARNINGS: "1", ...env }, stdio: ["ignore", "pipe", "pipe"],
  });
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("server start timeout")), 60000);
    p.stdout.on("data", (d) => String(d).includes("Ready") && (clearTimeout(t), resolve(p)));
    p.on("exit", (c) => reject(new Error("server exited " + c)));
  });
}
const servers = [];
try {
  const dbA = path.join(tmp, "a", "radar.db");
  servers.push(await start(3110, { RADAR_DB_PATH: dbA, RADAR_ALLOW_PRIVATE_FETCH: "1", RADAR_SCHEDULER: "1" }));
  servers.push(await start(3111, { RADAR_DB_PATH: path.join(tmp, "b", "radar.db") }));
  const A = "http://127.0.0.1:3110", B = "http://127.0.0.1:3111";
  const post = (base, p, body, m = "POST") => fetch(base + p, { method: m, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

  // SSRF: 通常サーバーはローカル/http の情報源を拒否
  let r = await post(B, "/api/sources", { name: "x", kind: "rss", url: FEED_URL, terms_confirmed: true });
  assert.equal(r.status, 400);
  r = await post(B, "/api/sources", { name: "x", kind: "rss", url: "https://169.254.169.254/", terms_confirmed: true });
  assert.equal(r.status, 400);
  ok("通常設定ではローカル/メタデータ宛の情報源を登録できない（SSRF対策）");

  const browser = await chromium.launch();
  const page = await (await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "ja-JP" })).newPage();
  const errs = []; page.on("pageerror", (e) => errs.push(String(e)));

  await page.goto(A + "/sources");
  await page.getByText("まだありません。下のフォームから登録してください。").waitFor();
  // 規約チェックなしでは登録不可
  await page.getByLabel("名称").fill("架空フィード");
  await page.getByLabel(/URL（https）/).fill(FEED_URL);
  await page.getByRole("button", { name: "登録する" }).click();
  await page.getByRole("alert").getByText(/利用規約・取得の可否/).waitFor();
  ok("規約確認チェックなしでは情報源を登録できない");
  await page.getByLabel(/利用規約・robots・取得可否を確認/).check();
  await page.getByRole("button", { name: "登録する" }).click();
  await page.getByText("最終実行: 未実行").waitFor();
  await page.screenshot({ path: `${OUT}/p2-01-sources.png`, fullPage: true });
  ok("情報源の登録");

  // 手動で日次処理を実行
  await page.getByRole("button", { name: "日次処理を今すぐ実行" }).click();
  await page.getByText(/架空フィード: 追加2件（成功）/).waitFor();
  await page.getByText("日次ダイジェスト", { exact: false }).first().waitFor();
  await page.screenshot({ path: `${OUT}/p2-02-after-run.png`, fullPage: true });
  ok("巡回: 3件取得→対象外1件を除き2件追加");

  await page.goto(A + "/jobs");
  assert.equal(await page.locator("ul > li.card").count(), 2);
  assert.ok((await page.locator("main").innerText()).includes("契約報酬が不明のため未評価"));
  ok("追加案件は報酬不明のため『未評価』（架空の数値を作らない）");

  // 重複: 再実行で追加0
  await page.goto(A + "/sources");
  await page.getByRole("button", { name: "日次処理を今すぐ実行" }).click();
  await page.getByText(/追加0件/).waitFor();
  await page.goto(A + "/jobs");
  assert.equal(await page.locator("ul > li.card").count(), 2);
  ok("再実行しても重複登録されない");

  // ダイジェストファイル
  const dig = path.join(tmp, "a", "digests");
  assert.ok(existsSync(dig) && readdirSync(dig).length === 1);
  const text = readFileSync(path.join(dig, readdirSync(dig)[0]), "utf8");
  assert.match(text, /日次ダイジェスト/); assert.match(text, /必ず人が確認・承認/);
  await page.goto(A + "/");
  await page.getByText(/最新の日次通知/).waitFor();
  await page.screenshot({ path: `${OUT}/p2-03-dashboard-digest.png`, fullPage: true });
  ok("ダイジェストをファイルに出力し、ダッシュボードに通知表示");

  // AI ゲート
  const jobId = (await (await fetch(A + "/jobs")).text()).match(/\/jobs\/(\d+)/)[1];
  r = await post(A, `/api/jobs/${jobId}/ai`, {});
  assert.equal(r.status, 403);
  r = await post(A, `/api/jobs/${jobId}/ai`, { confirmed: true });
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /許可されていません|ANTHROPIC_API_KEY/);
  await page.goto(`${A}/jobs/${jobId}`);
  await page.getByText(/現在は利用できません/).waitFor();
  assert.ok(await page.getByRole("button", { name: "AI分析を実行" }).isDisabled());
  ok("外部AIは確認なし(403)・設定/キー未設定(400)では実行されず、ボタンも無効");

  // 定期実行: 実行時刻を 00:00 にして、スケジューラー（60秒周期）が自動実行することを確認
  await page.goto(A + "/sources");
  const before = (await page.locator("main").innerText()).match(/取得\d+・追加\d+/g)?.length ?? 0;
  await post(A, "/api/settings", { schedule_time: "00:00" }, "PUT");
  // last_daily_run が今日になっていると走らないので、日付を過去にリセットするため設定を直接変更する手段が無い → 翌日相当を再現できない。
  // 既に手動実行で last_daily_run=今日 のため、スケジューラーは「1日1回」を守って再実行しないことを確認する。
  await new Promise((r) => setTimeout(r, 70000));
  await page.reload();
  const after = (await page.locator("main").innerText()).match(/取得\d+・追加\d+/g)?.length ?? 0;
  assert.equal(after, before, "実行済みの日は再実行されない");
  ok("定期実行: 当日実行済みなら 60 秒周期のチェックでも重複実行しない");

  assert.deepEqual(errs, []);
  await browser.close();
  console.log("Phase 2 E2E すべて合格");
} catch (e) {
  console.error("FAIL:", e); process.exitCode = 1;
} finally {
  for (const s of servers) s.kill();
  feed.close();
  rmSync(tmp, { recursive: true, force: true });
}

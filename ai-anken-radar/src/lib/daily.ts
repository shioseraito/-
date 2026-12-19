// 毎日の処理: 巡回 → 重複除外（登録時に実施）→ 募集状況更新 → 評価 → S/A 抽出 → 提案文の下書き準備 → 通知（ファイル）
import fs from "node:fs";
import path from "node:path";
import { evaluateAll, getJob, getSettings, listJobs, saveDraft, getDrafts, saveSettings } from "./repo";
import { closeExpired, listSources, runSource, type RunSummary } from "./sources/runner";
import { generateDraft } from "./drafts";
import { jstDate } from "./dates";
import { yen } from "./format";

export interface DailyResult { date: string; runs: RunSummary[]; closed: number; digestPath: string | null; digest: string; prepared: number }

/** 指定時刻（JST の HH:MM）を過ぎていて、今日まだ実行していなければ true */
export function shouldRunNow(now: Date, scheduleTime: string, lastRunDate: string | undefined): boolean {
  const jst = new Date(now.getTime() + 9 * 3600_000);
  const hhmm = jst.toISOString().slice(11, 16);
  return hhmm >= scheduleTime && lastRunDate !== jstDate(now);
}

export function digestDir() {
  return path.join(path.dirname(process.env.RADAR_DB_PATH && process.env.RADAR_DB_PATH !== ":memory:" ? process.env.RADAR_DB_PATH : path.join(process.cwd(), "data", "x")), "digests");
}

export function latestDigest(): { name: string; text: string } | null {
  try {
    const dir = digestDir();
    const f = fs.readdirSync(dir).filter((x) => x.endsWith(".md")).sort().pop();
    return f ? { name: f, text: fs.readFileSync(path.join(dir, f), "utf8") } : null;
  } catch { return null; }
}

export async function runDaily(opts: { fetcher?: Parameters<typeof runSource>[1]; writeFile?: boolean } = {}): Promise<DailyResult> {
  const settings = getSettings();
  const date = jstDate();
  const runs: RunSummary[] = [];
  for (const s of listSources().filter((x) => x.enabled)) runs.push(await runSource(s, opts.fetcher));
  const closed = closeExpired();

  const newIds = new Set(runs.flatMap((r) => r.addedIds));
  const views = evaluateAll(listJobs(), settings);
  const fresh = views.filter((v) => newIds.has(v.job.id));
  const sa = views.filter((v) => (v.ev.rank === "S" || v.ev.rank === "A") && !v.expired && ["未応募", "提案準備"].includes(v.job.status));

  // 提案文の下書きを準備（S・A のみ。既に保存済みなら上書きしない。送信はしない）
  let prepared = 0;
  for (const v of sa) {
    if (!getDrafts(v.job.id).proposal) {
      saveDraft(v.job.id, "proposal", generateDraft("proposal", getJob(v.job.id)!, v.ev, settings));
      prepared++;
    }
  }

  const lines = [
    `# AI案件レーダー 日次ダイジェスト ${date}`,
    "",
    `- 巡回した情報源: ${runs.length} 件 ／ 新規 ${newIds.size} 件 ／ 募集終了に更新 ${closed} 件 ／ 提案文の下書き準備 ${prepared} 件`,
    "",
    "## 情報源ごとの結果",
    ...(runs.length ? runs.map((r) => `- ${r.source}: 取得${r.fetched}・追加${r.added}・重複${r.duplicates}・対象外${r.filtered}・エラー${r.errors}（${r.message}）`) : ["- 有効な情報源がありません（/sources で登録してください）"]),
    "",
    "## 注力すべき S・A ランク（対応中）",
    ...(sa.length ? sa.sort((a, b) => (b.ev.dailyRate ?? 0) - (a.ev.dailyRate ?? 0)).map((v) => `- [${v.ev.rank}${v.ev.provisional ? "・暫定" : ""}] ${v.job.title}（実質日当 ${yen(v.ev.dailyRate)}／締切 ${v.job.deadline ?? "不明"}）`) : ["- なし"]),
    "",
    "## 新着（報酬・工数が未入力のものは未評価です。原文を確認して入力してください）",
    ...(fresh.length ? fresh.slice(0, 30).map((v) => `- [${v.ev.rank}] ${v.job.title}（${v.job.source}）${v.job.url ?? ""}`) : ["- なし"]),
    "",
    "> 応募・メール送信・契約・正式見積書の提出は、必ず人が確認・承認して行ってください。",
  ];
  const digest = lines.join("\n");

  let digestPath: string | null = null;
  if (settings.notify_channel !== "none" && opts.writeFile !== false) {
    const dir = digestDir();
    fs.mkdirSync(dir, { recursive: true });
    digestPath = path.join(dir, `${date}.md`);
    fs.writeFileSync(digestPath, digest);
  }
  saveSettings({ last_daily_run: date });
  return { date, runs, closed, digestPath, digest, prepared };
}

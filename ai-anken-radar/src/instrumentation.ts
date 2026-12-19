// サーバー起動中、設定した時刻（既定 日本時間 7:00）に 1 日 1 回だけ日次処理を実行する。
// 有効化: 環境変数 RADAR_SCHEDULER=1（未設定なら何もしない）。
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.RADAR_SCHEDULER !== "1") return;
  const { shouldRunNow, runDaily } = await import("./lib/daily");
  const { getSettings } = await import("./lib/repo");
  const { logError } = await import("./lib/logger");
  let running = false;
  setInterval(async () => {
    if (running) return;
    try {
      const s = getSettings();
      if (!shouldRunNow(new Date(), s.schedule_time, s.last_daily_run)) return;
      running = true;
      const r = await runDaily();
      console.log(`[scheduler] 日次処理完了 ${r.date}: 新規${r.runs.reduce((a, x) => a + x.added, 0)}件`);
    } catch (e) {
      logError("scheduler", e);
    } finally {
      running = false;
    }
  }, 60_000).unref?.();
  console.log("[scheduler] 有効（毎日の指定時刻に実行）");
}

// エラーログ（data/logs/error.log に追記）。個人情報・認証情報は書かない。
import fs from "node:fs";
import path from "node:path";

export function logError(where: string, err: unknown) {
  const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const line = `${new Date().toISOString()} [${where}] ${msg}\n`;
  console.error(line.trim());
  try {
    const dir = path.join(process.cwd(), "data", "logs");
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, "error.log"), line);
  } catch {
    /* ログ書き込み失敗は握りつぶす */
  }
}

// DB のバックアップ: data/backups/radar-YYYYMMDD-HHMMSS.db を作成（直近30世代を保持）
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

const src = process.env.RADAR_DB_PATH || path.join(process.cwd(), "data", "radar.db");
if (!fs.existsSync(src)) { console.error("DB がありません:", src); process.exit(1); }
const dir = path.join(path.dirname(src), "backups");
fs.mkdirSync(dir, { recursive: true });
const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14).replace(/^(\d{8})(\d{6})$/, "$1-$2");
const dest = path.join(dir, `radar-${stamp}.db`);
const db = new DatabaseSync(src);
db.exec(`VACUUM INTO '${dest.replace(/'/g, "''")}'`);
db.close();
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".db")).sort();
for (const f of files.slice(0, Math.max(0, files.length - 30))) fs.rmSync(path.join(dir, f));
console.log("バックアップ作成:", dest);

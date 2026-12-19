import { NextResponse } from "next/server";
import { guard } from "@/lib/api";
import { exportAll } from "@/lib/repo";

/** 全データの JSON バックアップ（顧客情報を含むため取り扱い注意） */
export const GET = guard("GET /api/export", async () => {
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(exportAll(), null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="ai-anken-radar-backup-${stamp}.json"`,
      "cache-control": "no-store",
    },
  });
});

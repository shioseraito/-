import { NextResponse } from "next/server";
import { logError } from "./logger";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

const MAX_BODY = 5 * 1024 * 1024; // 5MB

export async function readJson(req: Request): Promise<{ ok: true; body: unknown } | { ok: false; res: NextResponse }> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_BODY) return { ok: false, res: bad("リクエストが大きすぎます（上限 5MB）", 413) };
  try {
    const text = await req.text();
    if (text.length > MAX_BODY) return { ok: false, res: bad("リクエストが大きすぎます（上限 5MB）", 413) };
    return { ok: true, body: JSON.parse(text) };
  } catch {
    return { ok: false, res: bad("JSON を解釈できません") };
  }
}

/** 例外をログに記録し、利用者には詳細を出さず 500 を返す */
export function guard<A extends unknown[]>(where: string, fn: (...a: A) => Promise<NextResponse>) {
  return async (...a: A): Promise<NextResponse> => {
    try {
      return await fn(...a);
    } catch (e) {
      logError(where, e);
      return bad("サーバーでエラーが発生しました（data/logs/error.log を確認してください）", 500);
    }
  };
}

export function parseId(s: string): number | null {
  const n = Number(s);
  return Number.isInteger(n) && n > 0 ? n : null;
}

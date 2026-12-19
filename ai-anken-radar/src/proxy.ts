// アクセス管理: (1) APP_BASIC_AUTH_USER/PASS が設定されていれば Basic 認証を必須にする
//               (2) 変更系リクエストは同一オリジンのみ許可（CSRF 対策）
import { NextResponse, type NextRequest } from "next/server";

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export function proxy(req: NextRequest) {
  const user = process.env.APP_BASIC_AUTH_USER;
  const pass = process.env.APP_BASIC_AUTH_PASS;
  if (user && pass) {
    const h = req.headers.get("authorization") ?? "";
    let ok = false;
    if (h.startsWith("Basic ")) {
      try {
        const [u, ...rest] = atob(h.slice(6)).split(":");
        ok = timingSafeEqual(u, user) && timingSafeEqual(rest.join(":"), pass);
      } catch {
        ok = false;
      }
    }
    if (!ok)
      return new NextResponse("認証が必要です", {
        status: 401,
        headers: { "WWW-Authenticate": 'Basic realm="AI Anken Radar", charset="UTF-8"' },
      });
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    const origin = req.headers.get("origin");
    if (origin && new URL(origin).host !== req.headers.get("host"))
      return NextResponse.json({ ok: false, error: "不正なオリジンです" }, { status: 403 });
  }
  const res = NextResponse.next();
  res.headers.set("X-Frame-Options", "DENY");
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "same-origin");
  return res;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };

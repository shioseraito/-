// 外部取得の安全な fetch。https のみ・私的/ループバック宛を拒否（SSRF 対策）・サイズ/時間制限・リダイレクト再検証。
import dns from "node:dns/promises";
import net from "node:net";

export const USER_AGENT = "ai-anken-radar/0.2 (feed reader; personal use)";
const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 15000;

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const l = ip.toLowerCase();
  return l === "::1" || l === "::" || l.startsWith("fc") || l.startsWith("fd") || l.startsWith("fe80") || l.startsWith("::ffff:127.") || l.startsWith("::ffff:10.") || l.startsWith("::ffff:192.168.");
}

/** テスト専用: RADAR_ALLOW_PRIVATE_FETCH=1 でローカル宛・http を許可する */
const allowPrivate = () => process.env.RADAR_ALLOW_PRIVATE_FETCH === "1";

export async function assertSafeUrl(raw: string): Promise<URL> {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error("URL の形式が正しくありません"); }
  if (allowPrivate()) return u;
  if (u.protocol !== "https:") throw new Error("https の URL のみ取得できます");
  if (u.username || u.password) throw new Error("認証情報つき URL は使えません");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  const ips = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map((r) => r.address);
  if (ips.length === 0 || ips.some(isPrivateIp)) throw new Error("私的ネットワーク宛の URL は取得できません");
  return u;
}

export type Fetcher = (url: string) => Promise<string>;

export const safeFetchText: Fetcher = async (raw) => {
  let url = raw;
  for (let hop = 0; hop < 4; hop++) {
    const u = await assertSafeUrl(url);
    const res = await fetch(u, {
      redirect: "manual",
      headers: { "user-agent": USER_AGENT, accept: "application/rss+xml, application/atom+xml, application/xml, application/json, text/xml;q=0.9, */*;q=0.1" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = new URL(res.headers.get("location")!, u).toString();
      continue;
    }
    if (!res.ok) throw new Error(`取得に失敗しました（HTTP ${res.status}）`);
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > MAX_BYTES) throw new Error("レスポンスが大きすぎます（上限 2MB）");
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_BYTES) throw new Error("レスポンスが大きすぎます（上限 2MB）");
    return buf.toString("utf8");
  }
  throw new Error("リダイレクトが多すぎます");
};

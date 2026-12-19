import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI案件レーダー",
  description: "案件検索・採算評価・提案準備・受注管理を一元化する自社専用システム",
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

const NAV = [
  { href: "/", label: "ダッシュボード" },
  { href: "/jobs", label: "案件" },
  { href: "/pipeline", label: "受注管理" },
  { href: "/sources", label: "自動巡回" },
  { href: "/import", label: "取り込み" },
  { href: "/settings", label: "設定" },
];

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body className="min-h-screen">
        <header className="sticky top-0 z-20 bg-navy text-white shadow-sm">
          <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 pt-3 md:flex-row md:items-center md:justify-between md:py-3">
            <Link href="/" className="flex items-baseline gap-2">
              <span className="font-serif text-xl font-bold tracking-wide">AI案件レーダー</span>
              <span className="hidden text-xs text-[#c9b27a] sm:inline">PROFIT-FIRST DEAL RADAR</span>
            </Link>
            <nav className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0 md:pb-0" aria-label="メイン">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} className="whitespace-nowrap rounded-lg px-3 py-2 text-sm text-[#dfe6ee] hover:bg-white/10 hover:text-white">
                  {n.label}
                </Link>
              ))}
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 md:py-8">{children}</main>
        <footer className="mx-auto max-w-6xl px-4 pb-10 text-xs text-muted">
          応募・メール送信・契約・正式見積書の提出は、必ず人が内容を確認・承認して行います（本システムは自動実行しません）。
        </footer>
      </body>
    </html>
  );
}

import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // node:sqlite は Node 標準モジュールなのでバンドル対象外にする
  serverExternalPackages: ["node:sqlite"],
  poweredByHeader: false,
};

export default nextConfig;

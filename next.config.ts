import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["postgres", "@stellar/stellar-sdk"],
  async rewrites() {
    return [{ source: "/campaigns/:slug", destination: "/c/:slug" }];
  },
};

export default nextConfig;

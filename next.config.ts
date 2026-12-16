import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["postgres", "@stellar/stellar-sdk"],
};

export default nextConfig;

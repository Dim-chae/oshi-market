import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async redirects() {
    return [{
      source: "/:path*",
      has: [
        { type: "host", value: "oshi\\.market" },
        { type: "header", key: "x-forwarded-proto", value: "http" },
      ],
      destination: "https://oshi.market/:path*",
      permanent: true,
    }];
  },
  async headers() {
    return [{
      source: "/:path*",
      has: [
        { type: "host", value: "oshi\\.market" },
        { type: "header", key: "x-forwarded-proto", value: "https" },
      ],
      headers: [{ key: "Strict-Transport-Security", value: "max-age=86400" }],
    }];
  },
};

export default nextConfig;

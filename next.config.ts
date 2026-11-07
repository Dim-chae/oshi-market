import type { NextConfig } from "next";

const productionHosts = ["oshi.market", "oshi-market.oshi-market.workers.dev"];

const nextConfig: NextConfig = {
  async rewrites() {
    const project = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
    if (process.env.NODE_ENV !== "development" || !project) return [];
    return ["auth/v1", "rest/v1", "storage/v1"].map(path => ({
      source: `/__dev/supabase/${path}/:path*`,
      destination: `${project}/${path}/:path*`,
    }));
  },
  async redirects() {
    return productionHosts.map((host) => ({
      source: "/:path*",
      has: [
        { type: "host" as const, value: host.replace(/\./g, "\\.") },
        { type: "header" as const, key: "x-forwarded-proto", value: "http" },
      ],
      destination: `https://${host}/:path*`,
      permanent: true,
    }));
  },
  async headers() {
    return productionHosts.map((host) => ({
      source: "/:path*",
      has: [
        { type: "host" as const, value: host.replace(/\./g, "\\.") },
        { type: "header" as const, key: "x-forwarded-proto", value: "https" },
      ],
      headers: [{ key: "Strict-Transport-Security", value: "max-age=86400" }],
    }));
  },
};

export default nextConfig;

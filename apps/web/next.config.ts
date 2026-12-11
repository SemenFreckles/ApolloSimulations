import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@apollo/config", "@apollo/db", "@apollo/infra", "@apollo/bundle"],
  serverExternalPackages: ["@prisma/client", "bullmq", "ioredis"],
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  // /principles renders the repository's own document.
  outputFileTracingIncludes: { "/principles": ["../../docs/principles.md"], "/og/**": ["./src/assets/fonts/*.ttf"] },
  // The section used to live under /worlds. Old links keep working.
  async redirects() {
    return [
      { source: "/worlds", destination: "/s", permanent: true },
      { source: "/worlds/p/:id", destination: "/s/:id", permanent: true },
      { source: "/worlds/:path*", destination: "/s/:path*", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // The app itself is never framed; games live on a different origin entirely.
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default config;

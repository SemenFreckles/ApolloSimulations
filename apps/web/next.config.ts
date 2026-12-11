import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@apollo/config", "@apollo/db", "@apollo/infra", "@apollo/bundle"],
  serverExternalPackages: ["@prisma/client", "bullmq", "ioredis"],
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  poweredByHeader: false,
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
          // Pages get their full Content-Security-Policy, with a nonce, from the middleware.
          // This one covers everything the middleware does not run on (API routes, media, images).
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
          // Browsers ignore this over plain http, so it is harmless in local development.
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
        ],
      },
    ];
  },
};

export default config;

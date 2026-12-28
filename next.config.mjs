import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  output: "standalone",
  outputFileTracingRoot: rootDir,
  outputFileTracingExcludes: {
    "/*": ["./.rexyl-data/**/*"],
    "/**": ["./.rexyl-data/**/*"],
  },
  images: { unoptimized: true },
  serverExternalPackages: ["postgres"],
  env: {
    NEXT_PUBLIC_EXPERIMENT: process.env.NEXT_PUBLIC_EXPERIMENT ?? "1",
  },
  async redirects() {
    return [
      { source: "/desk", destination: "/admin", permanent: false },
      { source: "/desk/:path*", destination: "/admin/:path*", permanent: false },
      { source: "/login", destination: "/admin/login", permanent: false },
      { source: "/staff/login", destination: "/admin/login", permanent: false },
      { source: "/staff/dashboard", destination: "/admin", permanent: false },
      { source: "/staff/inquiries", destination: "/admin/queue", permanent: false },
      { source: "/staff/finance", destination: "/admin/finance", permanent: false },
      { source: "/staff/administration/users", destination: "/admin/settings", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/images/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" },
        ],
      },
      {
        source: "/products/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" },
        ],
      },
      {
        source: "/media/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=86400" },
        ],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
    ];
  },
};

export default nextConfig;

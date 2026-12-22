import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  allowedDevOrigins: ["100.91.99.2"],
  // Standalone output is only enabled for the Docker image (see Dockerfile).
  // Vercel builds keep the default output.
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  images: {
    // AVIF first (~30% smaller than WebP). Qualities must be allow-listed in Next 16, otherwise 75 is used.
    formats: ["image/avif", "image/webp"],
    qualities: [40, 60, 75]
  },
  reactStrictMode: true,
  // Browser calls to /api/* stay same-origin (first-party cookies, no CORS) and are forwarded to FastAPI (spec 008 FR-003).
  async rewrites() {
    const backend = (process.env.BACKEND_INTERNAL_URL ?? "http://localhost:8000").replace(/\/$/, "");
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  }
};

export default withNextIntl(nextConfig);

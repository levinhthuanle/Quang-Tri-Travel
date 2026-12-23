import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  allowedDevOrigins: ["100.91.99.2"],
  // Standalone output is only enabled for the Docker image (see Dockerfile).
  // Vercel builds keep the default output.
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  images: {
    // WebP only: AVIF is ~10x slower to encode on demand (1–4 s per photo on the server), which made a cold homepage
    // wait tens of seconds for its images. Qualities must be allow-listed in Next 16, otherwise 75 is used.
    formats: ["image/webp"],
    qualities: [40, 60, 75, 85],
    // 2560/3840 exist for the full-bleed hero on retina screens (2880 px wide on a 1440 px laptop); other images
    // declare smaller `sizes`, so they never pick these.
    deviceSizes: [640, 750, 828, 1080, 1200, 1600, 1920, 2560, 3840],
    minimumCacheTTL: 2592000,
    loaderFile: "./src/lib/image-loader.ts"
  },
  reactStrictMode: true,
  // Browser calls to /api/* stay same-origin (first-party cookies, no CORS) and are forwarded to FastAPI (spec 008 FR-003).
  async rewrites() {
    const backend = (process.env.BACKEND_INTERNAL_URL ?? "http://localhost:8000").replace(/\/$/, "");
    return [{ source: "/api/:path*", destination: `${backend}/api/:path*` }];
  }
};

export default withNextIntl(nextConfig);

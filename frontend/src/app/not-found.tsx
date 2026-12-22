import "./globals.css";
import { brand } from "@/config/brand";

/** Fallback 404 for URLs outside the localized routes. Localized 404 lives in [locale]/not-found.tsx. */
export default function GlobalNotFound() {
  return (
    <html lang="vi">
      <body className="grid min-h-screen place-items-center bg-canvas p-6 text-content">
        <main className="w-full max-w-md rounded-[24px] bg-surface-elevated p-6 text-center shadow-panel">
          <p className="text-sm font-semibold text-brand-strong">404</p>
          <h1 className="mt-2 text-section-title">Không tìm thấy trang · Page not found</h1>
          {/* Outside the localized tree there is no next-intl context, so a plain full-page link is intended. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="mt-5 inline-flex min-h-11 items-center rounded-app bg-brand px-4 font-semibold text-white" href="/">
            {brand.name}
          </a>
        </main>
      </body>
    </html>
  );
}

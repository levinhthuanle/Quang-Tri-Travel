import type { ReactNode } from "react";

/**
 * The real root layout (with <html lang>) is src/app/[locale]/layout.tsx. This pass-through exists so that
 * src/app/not-found.tsx can handle requests that never reach a locale (next-intl App Router setup).
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}

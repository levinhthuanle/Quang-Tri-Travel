import { NextIntlClientProvider } from "next-intl";
import { getMessages } from "next-intl/server";
import type { ReactNode } from "react";
import type { Messages } from "../../messages";

type Namespace = keyof Messages;

/**
 * Namespaces shipped to the browser on every page: small and used by shared client components
 * (shell, switcher, music player, error boundary, favorite/review widgets, map, auth forms).
 * Server-only namespaces (home, meta, catalog) are never sent.
 */
export const BASE_CLIENT_NAMESPACES = [
  "common",
  "nav",
  "errors",
  "enums",
  "music",
  "auth",
  "favorites",
  "reviews",
  "map",
  "dashboard"
] as const satisfies readonly Namespace[];

/** Heavy namespaces used by a single area of the app; the page opts in via <ClientMessages extra={[...]}> or AppShell. */
export type ExtraClientNamespace = "admin" | "tours" | "profile";

function pick(messages: Record<string, unknown>, namespaces: readonly string[]) {
  return Object.fromEntries(namespaces.filter((ns) => ns in messages).map((ns) => [ns, messages[ns]]));
}

/**
 * Provides client components with only the messages they need (spec 001 SC-005, tasks T047).
 * A nested NextIntlClientProvider *replaces* its parent's messages, so the base set is always included.
 */
export async function ClientMessages({ extra = [], children }: { extra?: readonly ExtraClientNamespace[]; children: ReactNode }) {
  const messages = (await getMessages()) as Record<string, unknown>;
  return (
    <NextIntlClientProvider messages={pick(messages, [...BASE_CLIENT_NAMESPACES, ...extra])}>{children}</NextIntlClientProvider>
  );
}

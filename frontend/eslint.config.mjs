import coreWebVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

// Module boundaries (constitution, principle II; specs/001-platform-foundation/research.md R6).
const moduleEntryOnly = {
  group: ["@/modules/*/*", "!@/modules/*/shared"],
  message:
    'Import a module through its entry point: "@/modules/<name>" (server) or "@/modules/<name>/shared" (client-safe). Inside a module, use relative imports.'
};
const removedPaths = {
  group: ["@/services/*", "@/lib/auth/*", "@/lib/assets/*", "@/lib/music/*", "@/lib/db", "@/lib/db/*", "@prisma/client"],
  message: "Removed. Data and business rules live in the FastAPI backend (spec 008); read it through @/lib/api/backend."
};

// Navigation must be locale-aware (spec 001 FR-005, tasks T033).
const localeAwareNavigation = [
  { name: "next/link", message: 'Use Link from "@/i18n/navigation" so URLs keep the locale and localized pathnames.' },
  {
    name: "next/navigation",
    importNames: ["redirect", "permanentRedirect", "usePathname", "useRouter"],
    message: 'Use redirect/usePathname/useRouter from "@/i18n/navigation". (notFound, useParams, useSearchParams are fine.)'
  }
];

const eslintConfig = [
  ...coreWebVitals,
  ...nextTypescript,
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        { paths: localeAwareNavigation, patterns: [moduleEntryOnly, removedPaths] }
      ]
    }
  },
  {
    files: ["src/modules/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": ["error", { paths: localeAwareNavigation, patterns: [moduleEntryOnly, removedPaths] }]
    }
  }
];

export default eslintConfig;

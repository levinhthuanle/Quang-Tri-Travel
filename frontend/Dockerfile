# syntax=docker/dockerfile:1.7
# Multi-stage image for the Next.js frontend (standalone output). Data comes from the FastAPI backend (spec 008).

ARG NODE_VERSION=22

FROM node:${NODE_VERSION}-bookworm-slim AS base
WORKDIR /app

# ---- deps: install all dependencies ----
FROM base AS deps
COPY package.json package-lock.json ./
# --foreground-scripts runs install scripts one at a time. Without it, esbuild's postinstall can hit
# "spawnSync ... ETXTBSY" (its binary is executed while still being written) on Docker overlay filesystems.
RUN npm ci --foreground-scripts

# ---- builder: build the app ----
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
# The /api/* rewrite target is resolved at build time (next.config.ts) and baked into the routes manifest.
ARG BACKEND_INTERNAL_URL=http://backend:8000
ENV NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL} \
    BACKEND_INTERNAL_URL=${BACKEND_INTERNAL_URL} \
    NEXT_TELEMETRY_DISABLED=1 \
    NEXT_OUTPUT=standalone
RUN npm run build

# ---- runner: minimal production image ----
FROM base AS runner
ARG BACKEND_INTERNAL_URL=http://backend:8000
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0 \
    BACKEND_INTERNAL_URL=${BACKEND_INTERNAL_URL}
RUN groupadd --system --gid 1001 nodejs && useradd --system --uid 1001 --gid nodejs nextjs

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder --chown=nextjs:nodejs /app/public ./public
# Optimized-image cache; compose mounts a named volume here so it survives rebuilds.
RUN mkdir -p .next/cache && chown -R nextjs:nodejs .next/cache

USER nextjs
EXPOSE 3000
# Checks this process only (a static asset), so a backend outage does not restart the frontend.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/icon.svg').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]

# Multi-stage production image (GHCR SHA tags; deployed by Flux on k3s, see docs/deploy.md).
# Build: docker buildx build --builder vamelivo -t ghcr.io/jaakkos/wind-sport-planner:<sha> .
# Runtime: DATABASE_URL + Auth/SMTP env; entrypoint runs prisma migrate then Next standalone.

# Keep the Node version in step with mise.toml.
FROM node:26.15.1-alpine AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS builder
# Prisma generate and the build do not need a live DB.
ENV DATABASE_URL=postgresql://build:build@127.0.0.1:5432/build?schema=public
COPY package.json package-lock.json .npmrc ./
# postinstall runs ensure-node-version + prisma generate
COPY scripts ./scripts
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci
COPY . .
RUN npm run build && node scripts/trace-prisma-cli.mjs /migrate

# The Node image without npm, headers and debug symbols. Copied into an empty image below,
# because deleting files in a later layer would not make the image smaller.
FROM base AS rootfs
RUN apk add --no-cache --virtual .strip binutils \
  && strip /usr/local/bin/node \
  && apk del .strip \
  && rm -rf /usr/local/lib/node_modules /usr/local/include /usr/local/share \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/docker-entrypoint.sh \
    /usr/local/CHANGELOG.md /usr/local/README.md /root/.npm \
  && addgroup -S -g 1001 nodejs \
  && adduser -S -u 1001 -G nodejs nextjs

FROM scratch AS runner
COPY --from=rootfs / /
WORKDIR /app
ENV PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \
  NODE_ENV=production \
  NEXT_TELEMETRY_DISABLED=1 \
  PORT=3000 \
  HOSTNAME=0.0.0.0

# Prisma CLI (only what migrate deploy uses), migrations and config
COPY --from=builder /migrate ./
# Fail the build if the trimmed CLI cannot get as far as connecting to a database.
RUN DATABASE_URL=postgresql://build:build@127.0.0.1:1/build \
    node node_modules/prisma/build/index.js migrate deploy 2>&1 | grep -q P1001

# Standalone server + static assets. Next writes its image cache under .next.
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --chmod=755 docker-entrypoint.sh ./

USER nextjs
EXPOSE 3000
ENTRYPOINT ["./docker-entrypoint.sh"]

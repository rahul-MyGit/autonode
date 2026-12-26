FROM node:22-bookworm-slim AS source
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates \
    && rm -rf /var/lib/apt/lists/* && npm install -g bun@1.3.14
COPY . .
RUN --mount=type=cache,target=/root/.bun/install/cache bun install --frozen-lockfile
RUN cd packages/db && ../../node_modules/.bin/prisma generate

FROM source AS backend
USER node
CMD ["bun", "apps/backend/src/index.ts"]

FROM source AS engine
USER node
CMD ["bun", "apps/engine/src/index.ts"]

FROM source AS web
ENV NEXT_PUBLIC_API_URL="" NEXT_TELEMETRY_DISABLED=1
RUN bun --cwd apps/web build --webpack
RUN chown -R node:node apps/web/.next
USER node
CMD ["node", "node_modules/next/dist/bin/next", "start", "apps/web", "-p", "3001"]

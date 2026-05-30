FROM node:20-alpine

RUN npm install -g pnpm@10 --quiet

WORKDIR /monorepo

# Workspace root files
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json tsconfig.base.json ./

# Shared packages needed by hmi-web
COPY packages/types packages/types
COPY packages/utils packages/utils
COPY packages/ui-configs packages/ui-configs

# App
COPY apps/hmi-web apps/hmi-web

RUN pnpm install --frozen-lockfile

# Build shared packages first, then app
RUN pnpm --filter @scada/types build && \
    pnpm --filter @scada/utils build && \
    pnpm --filter @scada/ui-configs build

ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter hmi-web build

WORKDIR /monorepo/apps/hmi-web
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "-p", "3000"]
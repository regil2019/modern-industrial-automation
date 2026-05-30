FROM node:20-alpine

RUN npm install -g pnpm@10 --quiet

WORKDIR /monorepo

# Workspace root files
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json tsconfig.base.json ./

# Shared packages needed by scada-server
COPY packages/types packages/types
COPY packages/utils packages/utils
COPY packages/protocol packages/protocol
COPY packages/domain packages/domain

# App
COPY apps/scada-server apps/scada-server

RUN pnpm install --frozen-lockfile

# Build shared packages first, then app
RUN pnpm --filter @scada/types build && \
    pnpm --filter @scada/utils build && \
    pnpm --filter @scada/protocol build && \
    pnpm --filter @scada/domain build && \
    pnpm --filter scada-server build

WORKDIR /monorepo/apps/scada-server
EXPOSE 3001
CMD ["node", "dist/main"]
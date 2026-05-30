FROM node:20-alpine

RUN npm install -g pnpm@10 --quiet

WORKDIR /monorepo

# Workspace root files
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json tsconfig.base.json ./

# Shared packages needed by simulator
COPY packages/types packages/types
COPY packages/utils packages/utils

# App
COPY apps/simulator apps/simulator

RUN pnpm install --frozen-lockfile

# Build shared packages first, then app
RUN pnpm --filter @scada/types build && \
    pnpm --filter @scada/utils build && \
    pnpm --filter simulator build

WORKDIR /monorepo/apps/simulator
CMD ["node", "dist/index.js"]
# Goal Jar agent worker. Build from the repo root:
#   docker build -f apps/worker/Dockerfile -t goaljar-worker .
FROM node:24-slim
WORKDIR /app
RUN npm i -g pnpm@12.3.4

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/core/package.json packages/core/
COPY apps/worker/package.json apps/worker/
RUN pnpm install --frozen-lockfile --filter @goaljar/worker...

COPY packages/core packages/core
COPY apps/worker apps/worker

WORKDIR /app/apps/worker
ENV NODE_ENV=production PORT=8787 STORE_PATH=/data/store.json
# Goals and encrypted jar keys live here; mount a volume so they survive redeploys.
VOLUME /data
EXPOSE 8787
CMD ["pnpm", "start"]

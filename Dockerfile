# syntax=docker/dockerfile:1
#
#   docker build -t strand .
#
# Published for linux/amd64 and linux/arm64 as ghcr.io/seanmcgary/strand:<commit sha>
# by .github/workflows/ci.yaml.

# ---- Build -----------------------------------------------------------------
# Runs on the build host's own platform: its output is JavaScript, which does
# not depend on the CPU. Only the runtime stage runs on the target platform.
FROM --platform=$BUILDPLATFORM node:24 AS build
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# The pnpm version comes from package.json `packageManager`, so it is set in one place.
RUN npm install -g "pnpm@$(node -p "require('./package.json').packageManager.split('+')[0].split('@')[1]")"
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build && pnpm build:server

# ---- Runtime ---------------------------------------------------------------
FROM node:24-slim
LABEL org.opencontainers.image.source="https://github.com/seanmcgary/strand"
LABEL org.opencontainers.image.description="Strand for WLED: a self-hosted web UI for WLED controllers"
WORKDIR /app
ENV NODE_ENV=production
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN npm install -g "pnpm@$(node -p "require('./package.json').packageManager.split('+')[0].split('@')[1]")"
# No production dependency needs an install script.
RUN pnpm install --prod --frozen-lockfile --ignore-scripts
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server
ENV DATA_DIR=/data
RUN mkdir -p /data && chown node:node /data
VOLUME /data
# uid 1000 is `node` in the official image. Numeric, so Kubernetes can check runAsNonRoot.
USER 1000:1000
EXPOSE 3000
CMD ["node", "dist-server/server.js"]

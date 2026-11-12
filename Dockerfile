# Crew, hosted: the server, the web app and Chromium (for the Bots' browsers) in one image.
#   docker build -t crew .
# See DEPLOY.md for running it on a server with HTTPS.

# ---- build: install everything, build the web app and the server ----
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY server server
COPY web web
RUN npm run build -w web && npm run build -w server

# ---- deps: production packages for the server only ----
FROM node:24-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci --omit=dev -w server --ignore-scripts --no-audit --no-fund

# ---- runtime ----
FROM node:24-bookworm-slim
RUN apt-get update \
  && apt-get install -y --no-install-recommends chromium fonts-noto-core fonts-noto-color-emoji ca-certificates tini \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /data && chown node:node /data
WORKDIR /app
ENV NODE_ENV=production \
    CREW_CLOUD=1 \
    PORT=8787 \
    CREW_DATA_DIR=/data \
    CREW_WEB_DIST=/app/web/dist \
    CREW_BROWSER_PATH=/usr/bin/chromium \
    CREW_BROWSER_NO_SANDBOX=1
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/server/package.json ./server/package.json
COPY --from=build /app/server/dist ./server/dist
COPY --from=build /app/web/dist ./web/dist
USER node
VOLUME ["/data"]
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:8787/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["node", "server/dist/index.js"]

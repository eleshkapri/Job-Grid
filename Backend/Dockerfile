# Multi-stage production Dockerfile for Job Grid Backend (Node 24 Alpine, non-root)
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev || npm install --omit=dev --no-audit --no-fund

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3001

RUN addgroup -S jobgrid && adduser -S jobgrid -G jobgrid && mkdir -p /app/data /app/uploads && chown -R jobgrid:jobgrid /app

COPY --from=deps --chown=jobgrid:jobgrid /app/node_modules ./node_modules
COPY --chown=jobgrid:jobgrid package.json server.js cluster.js ./
COPY --chown=jobgrid:jobgrid src ./src
COPY --chown=jobgrid:jobgrid mcp ./mcp
COPY --chown=jobgrid:jobgrid scripts ./scripts

USER jobgrid
EXPOSE 3001

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3001/api/health || exit 1

CMD ["node", "server.js"]

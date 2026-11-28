# Multi-stage Dockerfile for BreatheWise AI (Google Cloud Run ready)
FROM node:24-alpine AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:24-alpine AS runtime
WORKDIR /app/backend
ENV NODE_ENV=production
ENV PORT=8080

COPY backend/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --chown=node:node backend/ ./
COPY --chown=node:node --from=frontend-builder /app/frontend/dist /app/frontend/dist

USER node
EXPOSE 8080
CMD ["node", "server.js"]

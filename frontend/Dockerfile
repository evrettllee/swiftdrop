FROM node:24-bookworm-slim AS builder
WORKDIR /app/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/index.html frontend/vite.config.ts frontend/tsconfig.json frontend/tsconfig.app.json frontend/tsconfig.node.json ./
COPY frontend/public ./public
COPY frontend/src ./src

ARG VITE_MAPBOX_TOKEN=""
ENV VITE_MAPBOX_TOKEN=${VITE_MAPBOX_TOKEN}

RUN npm run build

FROM nginx:1.28-alpine AS runner

COPY --from=builder /app/frontend/dist /usr/share/nginx/html
COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx/snippets /etc/nginx/snippets
COPY nginx/templates /etc/nginx/site-templates
COPY nginx/docker-entrypoint.d/25-select-mode.sh /docker-entrypoint.d/25-select-mode.sh

RUN chmod +x /docker-entrypoint.d/25-select-mode.sh \
  && mkdir -p /var/www/certbot /etc/letsencrypt

EXPOSE 80 443
STOPSIGNAL SIGQUIT

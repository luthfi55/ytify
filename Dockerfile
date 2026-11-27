# syntax=docker/dockerfile:1

# ytify web: build the PWA with Bun, serve dist/ with Caddy.
# The host Caddy (shared, on the host) proxies 127.0.0.1:32000 to this container.

FROM oven/bun:1 AS build
WORKDIR /app

COPY package.json ./
RUN bun install

COPY . .

# Self-hosting override: the "/api" prefix routes every client API call
# same-origin through the shared host Caddy (mirrors netlify.toml).
ARG VITE_API="/api"
ENV VITE_API=${VITE_API}
# Self-hosted fast-saavn (deploy/fallback/server.ts serves /saavn/api).
ARG VITE_SAAVN_URL="https://ytify.161-97-88-73.sslip.io/saavn"
ENV VITE_SAAVN_URL=${VITE_SAAVN_URL}
# Instance pool mirrors upstream n-ce/ytify main (2026-11): chocolatemoo53
# serves browsers directly but blocks datacenter egress; the same-origin
# relay to echostreamz remains the datacenter-safe path.
ARG VITE_INSTANCES="https://yt.chocolatemoo53.com,https://eu.yt.chocolatemoo53.com,https://ytify.161-97-88-73.sslip.io/instance"
ENV VITE_INSTANCES=${VITE_INSTANCES}
RUN bun run build

FROM caddy:alpine
COPY deploy/Caddyfile.web /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
EXPOSE 8080

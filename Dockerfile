# --- Build stage: compile the PWA ---
# glibc (Debian) base: subset-font's native addon ships prebuilt glibc binaries.
FROM oven/bun:1 AS build
WORKDIR /app

# Install dependencies first so Docker caches them between rebuilds.
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY . .
# Same-origin API path, mirroring netlify.toml's VITE_API="/api" build env.
ENV VITE_API=/api
RUN bun run build

# --- Runtime stage: serve dist/ and proxy /api/* to the worker ---
FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
EXPOSE 80 443

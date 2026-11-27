# Self-Hosting Specification (Docker + Shared Caddy)

> Deployment follows the `feat/sounddesk-rebrand` branch: the client's
> `VITE_API` env override is native there, and the backend worker includes the
> bounded media proxy route (`/stream`).

## Purpose

Fully self-host SoundDesk on a single public VPS with Docker, behind a shared
host-level Caddy — zero dependency on Cloudflare or Netlify. The frontend build
calls the API **same-origin** under the `/api` prefix, mirroring the Netlify
deployment design in `netlify.toml`, so CORS and the worker's
`ALLOWED_ORIGINS` list are not in play.

---

## Architecture

```
Internet ──> shared Caddy on host (:80/:443, auto-HTTPS)
              │  ytify.161-97-88-73.sslip.io        ← sslip.io wildcard DNS
              ├─ /api/*  ───────────> 127.0.0.1:32001 ┐
              │   (handle_path strips /api)           │
              └─ everything else ───> 127.0.0.1:32000 │
                                                       │
  Docker:  ytify-web (32000)      caddy:alpine, serves dist/ + SPA fallback
           ytify-api (32001)     node:22-slim + wrangler dev --local (workerd)
                                   UserSyncDO + SQLite + /stream media proxy,
                                   state in volume /data
           ytify-fallback (32002) oven/bun:slim, Innertube resolver — deployed
                                   but INERT (see Playback below)
```

## Components

| File | Role |
| --- | --- |
| `Dockerfile` | Web image: bun build (`VITE_API="/api"`) → caddy:alpine serving `dist/` |
| `Dockerfile.api` | API image: node:22-slim (glibc, workerd needs it; install `ca-certificates`) + `wrangler@4 dev --local --persist-to /data` |
| `Dockerfile.fallback` | Resolver image: `oven/bun:slim` + `deploy/fallback/server.ts` (youtubei.js only) |
| `deploy/fallback/server.ts` | Innertube (youtubei.js) resolver with a logged-in cookie, burst-bucket gate, subnet wall, `/api/stream?u=…` media URLs |
| `docker-compose.yml` | Services `ytify-web` (32000→8080), `ytify-api` (32001), `ytify-fallback` (32002), volume `ytify-api-data` |
| `deploy/Caddyfile.web` | In-container web config: `file_server` + `try_files {path} /index.html` SPA fallback |
| `deploy/Caddyfile.ytify` | Host Caddy site block (snippet to install) |

## Playback status (final 2026-11-27)

Search, lists, hubs, CloudSync, PWA install/offline, and share links work
fully. **Playback is layered (each tier backs up the next):**

| Tier | Path | Notes |
| --- | --- | --- |
| 1 | JioSaavn `/saavn/api` (self-hosted) | Topic tracks; audio direct from `aac.saavncdn.com`. Strong Indian catalog, thin international, near-zero Indonesian. Upstream's shared `fast-saavn.vercel.app` is quota-dead (402) — this self-host beats official. |
| 2 | `yt.chocolatemoo53.com` + `eu.yt.chocolatemoo53.com` **direct from the browser** | Upstream's 2026-11 instance additions; they block datacenter egress (relay cannot proxy them) but serve browsers — keep them OUT of any server-side relay. |
| 3 | Same-origin `/instance` relay → echostreamz | 3× retry + 5-min cache + media URLs rewritten to same-origin (its duplicate CORS headers break browsers; its media serving oscillates). A media-failure falls back internally: media-id map → RapidAPI resolve → 302 to a raw yt-api URL the browser fetches itself. |
| 4 | Emergency `/s/:id` → RapidAPI yt-api (`RKEYS`, cgeo `ID`) | Raw googlevideo URLs + `&fallback` to the browser. Free plan ≈ 150 resolutions/month, guarded by per-IP burst bucket + 15-min cache. Browser-fetchability of fresh yt-api URLs is **per-resolution epoch and not guaranteed** — treat this tier as best-effort. |

The instance list is a **deployment env, not code**: update `VITE_INSTANCES`
in `docker-compose.yml`, then `docker compose up -d --build ytify-web`. No
branch merge needed when upstream churns instances again.

### Why the original ytify ran smoothly while this deployment struggled

Upstream `n-ce/ytify` main updated its instance list after this fork's base
date (removed dead `yt.omada.cafe`, added both `chocolatemoo53` entries).
**Lesson: before fighting a playback war, `git fetch` upstream and diff the
streaming files** (`getStreamData.ts`, `jioSaavn.ts`,
`netlify/edge-functions/*`). The env overrides (`VITE_API`,
`VITE_SAAVN_URL`, `VITE_INSTANCES`) decouple the churn-prone parts so most
upstream fixes land without touching the rebrand branch.

⚠️ If the branch later merges upstream's `getStreamData`, note that upstream
changed the emergency fallback path from `/s/:id` to `/${id[0]}/${id.slice(1)}`
— the Caddy `@sjson` matcher must be updated to follow.

### Known branch bugs worth filing upstream

- `audioErrorHandler` cascade: `url.origin === proxy` is never true (`proxy`
  contains a path), so every retry prepends another proxy segment
  (`/instance/instance/instance/…`). The relay tolerates it by normalizing
  repeated prefixes, but the handler itself should compare against the full
  proxy URL or strip the prefix before re-applying.
- `share-modal.js` `TypeError: Cannot read properties of null (reading
  'addEventListener')` — a null element when the share modal opens.
- The env overrides (`VITE_API`, `VITE_SAAVN_URL`, `VITE_INSTANCES`) would
  make clean upstream contributions.

### Operational runbook

```sh
# update the instance pool (most common maintenance)
nano docker-compose.yml          # edit VITE_INSTANCES
docker compose up -d --build ytify-web

# sync streaming fixes from upstream
git fetch https://github.com/n-ce/ytify main:upstream-main
git diff feat/sounddesk-rebrand upstream-main -- src/modules/getStreamData.ts src/modules/jioSaavn.ts

# backup CloudSync (Durable Object SQLite)
docker run --rm -v ytify_ytify-api-data:/data -v $PWD:/backup alpine \
  tar czf /backup/ytify-api-data.tgz /data

# diagnostics
curl 127.0.0.1:32001/search?q=test          # workerd API healthy
curl -H 'Accept: application/json' 127.0.0.1:32002/s/<VIDEO_ID>   # RapidAPI tier
open https://<host>/instance/audio-test     # browser-side fetch test page
docker compose logs ytify-fallback --tail 50
```

### Verified dead ends for this VPS's egress (2026-11-27)

| Path | Result |
| --- | --- |
| Public Invidious instances server-side | Datacenter-gated (chocolatemoo53 403) or dead |
| RapidAPI yt-api URLs from the VPS | Mostly 403 (extraction-pool lock; some epochs open) |
| Innertube direct (cookie, poToken, all clients) | SABR-gated; URLs stripped |
| yt-dlp 2026.11.23 + cookies | Storyboards only |
| `api.ytify.workers.dev/stream` | 404 — official worker never deployed `/stream` |

### Clean-egress upgrade path (optional, permanent)

With a residential proxy or `ssh -R` home tunnel, resolution can move fully
on-VPS (Innertube + session cookie; media via `/api/stream`). The retired
resolver code lives in git history; practical need drops to near zero while
tier 2 serves browsers directly.

## Deploy

```sh
docker compose build
docker compose up -d
# install deploy/Caddyfile.ytify into the host Caddy, then:
sudo vps-caddy-reload
```

Smoke test: `curl 127.0.0.1:32000/` (HTML), `curl 127.0.0.1:32001/search?q=x`
(JSON), and through the domain `curl https://<host>/api/search?q=x`.

## Persistence & backup

- CloudSync state lives in the Docker volume `ytify_ytify-api-data` (real
  SQLite files written by workerd's Durable Objects).
- Backup: `docker run --rm -v ytify-api-data:/data -v $PWD:/backup alpine tar czf /backup/ytify-api-data.tgz /data`
- A fresh instance starts with no sync users; local (on-device) library data
  is unaffected by hosting.

## Security notes

- **Session cookies must never be committed or pasted into chats** — they are
  account-equivalent. `.env` is gitignored; use the paste-safe `while read`
  block in the deploy notes. Rotate the session after any exposure.
- The resolver trusts the LAST `x-forwarded-for` hop (appended by the host
  Caddy); the first hop is client-spoofable.

## Known caveats

- **sslip.io certificate budget is shared worldwide** (not on the Public
  Suffix List). If renewal fails with a rate-limit error, switch hostnames
  (e.g. nip.io, DuckDNS, or an owned domain) — only the host Caddy site block
  changes.
- **`bun install` runs without a lockfile** (`bun.lock` is gitignored);
  `youtubei.js` is pinned exact, everything else may drift within semver.
- **`wrangler dev --local` is a dev-server used as runtime.** Mitigated with
  `restart: unless-stopped`, the healthcheck, and persisted state; workerd
  underneath is the production Cloudflare runtime.
- **`bun run build` dirties `src/styles/remixicon.css`** with a timestamp
  comment on every run; restore with `git checkout --` before committing.
- **`bun run lint` is broken upstream** (`"lint": "bun lint"` recursively
  resolves to itself on any Bun version; Bun has no built-in lint subcommand).

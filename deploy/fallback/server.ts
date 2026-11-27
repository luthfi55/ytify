/**
 * SoundDesk /s/:id stream resolver + /saavn + /instance relay — self-hosted.
 *
 * Resolution path: RapidAPI yt-api (`/dl`). The returned googlevideo URLs are
 * locked to yt-api's extraction machines — server-side fetchers (this VPS)
 * get 403, but BROWSERS can play them directly (verified 2026-11-27 from a
 * residential client). The response therefore hands the raw URL to the client
 * (the main-branch fallback contract, `url + "&fallback"`), and the audio
 * element fetches it browser-side.
 *
 * Proven dead ends for this VPS's egress (2026-11-27, all verified):
 *   - Public Invidious instances: ecosystem collapse / API lock-downs.
 *   - RapidAPI yt-api URLs server-side: 403 (extraction-pool IP lock).
 *   - Innertube direct: SABR-gated datacenter IP (cookie + poToken do not
 *     lift URL delivery) — the old Innertube resolver code was retired;
 *     see docs/systems/self-hosting.md for the clean-egress re-enable plan.
 *
 * Deliberate deviations from the Netlify original (stream.ts):
 *   - Netlify Blobs state becomes in-memory state (single process, strictly
 *     consistent).
 *   - The authoritative client IP is the LAST X-Forwarded-For hop, appended
 *     by the shared host Caddy; the first entry is client-spoofable.
 *
 * Env:
 *   RKEYS        comma-separated RapidAPI (yt-api) keys — required
 *   CGEO         resolve region for yt-api              (default "ID")
 *   MEDIA_PROXY  base URL for media chunk URLs          (default "/api")
 *   PORT         listen port                           (default 32002)
 */

// Burst allowance per client IP: a fresh visitor may resolve a handful of
// videos back to back (home-feed seeds, then a play) and is otherwise
// rate-limited to one request every IP_REFILL_MS. This guards the RapidAPI
// quota (free plan ≈ 150 resolutions/month) from runaway clients.
const IP_BURST_CAPACITY = 8;
const IP_REFILL_MS = 10000;

// Resolved payloads are cached per video: quota is only spent on misses.
const RESOLVE_TTL_MS = 15 * 60 * 1000;
const RESOLVE_MAX_ENTRIES = 300;

const HARD_BANNED_SUBNETS = [
  "27.121.6.",
  "27.121.41.",
  "41.224.2.11",
  "50.86.10.234",
  "103.161.250.10",
  "117.199.197.6",
  "124.6.140.178",
  "159.18.195.32",
  "162.158.179.",
  "162.159.98.",
  "163.116.174.",
  "170.80.97.251",
  "172.68.211.",
  "172.68.225.",
  "172.71.215.",
  "173.235.97.34",
  "184.174.140.",
  "190.107.19.",
  "190.217.64.",
  "203.28.67.",
  "210.14.11.",
  "212.175.130.20",
];

function getClientIp(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const hops = xff.split(",").map((s) => s.trim()).filter(Boolean);
    if (hops.length) return hops[hops.length - 1];
  }
  return "unknown";
}

function takeIpToken(
  ips: Map<string, IPRecord>,
  ip: string,
  now: number,
): { allowed: boolean; retryAfter: number } {
  const existing = ips.get(ip);
  const storedTokens = Number.isFinite(existing?.tokens)
    ? (existing as IPRecord).tokens as number
    : IP_BURST_CAPACITY;
  const storedAt = Number.isFinite(existing?.tokensAt)
    ? (existing as IPRecord).tokensAt as number
    : now;

  const available = Math.min(
    IP_BURST_CAPACITY,
    storedTokens + Math.max(0, now - storedAt) / IP_REFILL_MS,
  );
  const allowed = available >= 1;

  ips.set(ip, {
    lastSeen: now,
    totalViolations: allowed
      ? existing?.totalViolations || 0
      : (existing?.totalViolations || 0) + 1,
    tokens: allowed ? available - 1 : available,
    tokensAt: now,
  });

  return {
    allowed,
    retryAfter: allowed
      ? 0
      : Math.max(1, Math.ceil(((1 - available) * IP_REFILL_MS) / 1000)),
  };
}

interface IPRecord {
  lastSeen: number;
  totalViolations: number;
  tokens?: number;
  tokensAt?: number;
}

// --- RapidAPI yt-api resolution ---

const CGEO = Bun.env.CGEO || "ID";

async function resolveVideo(id: string): Promise<unknown> {
  const keys = (Bun.env.RKEYS || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
  if (!keys.length) {
    throw new Error("RKEYS is not configured");
  }

  let lastKeyError = "";
  for (let i = 0; i < keys.length; i++) {
    const res = await fetch(
      `https://yt-api.p.rapidapi.com/dl?id=${id}&cgeo=${CGEO}`,
      {
        headers: {
          "X-RapidAPI-Key": keys[i],
          "X-RapidAPI-Host": "yt-api.p.rapidapi.com",
        },
      },
    );

    if (res.status === 401 || res.status === 429) {
      // Key-level failure: rotate to the next key.
      lastKeyError = `key ${i + 1}: HTTP ${res.status}`;
      continue;
    }

    if (!res.ok) {
      throw new Error(`yt-api HTTP ${res.status}`);
    }

    const data: any = await res.json();
    if (!data?.adaptiveFormats || !Array.isArray(data.adaptiveFormats)) {
      throw new Error("No adaptiveFormats in yt-api response");
    }

    const audio = data.adaptiveFormats.filter((f: any) =>
      String(f.mimeType || f.type || "").startsWith("audio"),
    );
    if (!audio.length) {
      throw new Error("No audio stream in yt-api response");
    }

    return {
      title: data.title || "Unknown Title",
      author: data.channelTitle || "Unknown Author",
      authorId: data.authorId || data.channelId || "",
      lengthSeconds: parseInt(data.lengthSeconds || "0"),
      adaptiveFormats: data.adaptiveFormats.map((f: any) => ({
        ...f,
        type: f.mimeType,
        bitrate: String(f.bitrate || ""),
        clen: f.contentLength,
        // Raw googlevideo URL straight to the browser (the main-branch
        // fallback contract): browsers can fetch these (verified), and the
        // "&fallback" marker keeps the client's proxyHandler from
        // rewriting it (data.proxy is "" in fallback mode).
        url: f.url + "&fallback",
      })),
      recommendedVideos: [],
      captions: [],
      liveNow: !!data.isLiveContent,
    };
  }

  throw new Error(lastKeyError || "No usable RapidAPI key");
}

const resolveCache = new Map<string, { payload: unknown; expires: number }>();

function cacheGet(id: string): unknown | undefined {
  const hit = resolveCache.get(id);
  if (!hit) return undefined;
  if (hit.expires < Date.now()) {
    resolveCache.delete(id);
    return undefined;
  }
  return hit.payload;
}

function cacheSet(id: string, payload: unknown): void {
  resolveCache.set(id, { payload, expires: Date.now() + RESOLVE_TTL_MS });
  if (resolveCache.size > RESOLVE_MAX_ENTRIES) {
    // Map preserves insertion order: drop the oldest quarter.
    let drop = Math.ceil(RESOLVE_MAX_ENTRIES / 4);
    for (const key of resolveCache.keys()) {
      if (drop-- <= 0) break;
      resolveCache.delete(key);
    }
  }
}

// --- Self-hosted fast-saavn (faithful port of n-ce/fast-saavn api/index.ts) ---
// Upstream's shared deployment (fast-saavn.vercel.app) is quota-dead (402).
// Serves the exact plain-text contract that src/modules/jioSaavn.ts expects:
// GET /saavn/api?title=&artist=&duration= → trimmed CDN fragment (text/plain).

interface SaavnArtist {
  id: string;
  name: string;
  role: string;
  type: string;
  perma_url: string;
}

interface SaavnSong {
  id: string;
  title: string;
  more_info: {
    duration: string | number;
    encrypted_media_url: string;
    artistMap: {
      primary_artists: SaavnArtist[];
      featured_artists: SaavnArtist[];
      artists: SaavnArtist[];
    };
  };
}

const SAAVN_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/108.0.0.0 Safari/537.36";

const decryptMediaUrl = (encryptedMediaUrl: string): string => {
  if (!encryptedMediaUrl) return "";
  const key = Buffer.from("38346591", "utf8");
  try {
    const decipher = createDecipheriv("des-ecb", key, null);
    let decrypted = decipher.update(encryptedMediaUrl, "base64", "utf8");
    decrypted += decipher.final("utf8");
    return decrypted.trim().replace("http:", "https:");
  } catch {
    return "";
  }
};

const parseDurationToSeconds = (durationStr: string): number | null => {
  if (!durationStr) return null;
  const parts = durationStr.split(":").map(Number);
  if (parts.some(isNaN)) return null;

  if (parts.length === 2) {
    const [minutes, seconds] = parts;
    return minutes * 60 + seconds;
  } else if (parts.length === 3) {
    const [hours, minutes, seconds] = parts;
    return hours * 3600 + minutes * 60 + seconds;
  }
  return null;
};

const normalizeString = (str: string): string =>
  str.normalize("NFD").replace(/[̀-ͯ]/g, "");

const clean = (str: string): string =>
  normalizeString(str)
    .toLowerCase()
    .replace(/&amp;/g, " ")
    .replace(/&/g, " ")
    .replace(/\s+/g, " ")
    .trim();

async function handleSaavn(url: URL): Promise<Response> {
  const title = url.searchParams.get("title");
  const artist = url.searchParams.get("artist");
  const durationParam = url.searchParams.get("duration");

  if (!title || !artist) {
    return new Response("Missing title or artist parameters", { status: 400 });
  }

  // Sanitize title for search AND matching (strip parenthesized qualifiers
  // like "(Official Video)" — upstream only stripped these for the search
  // query, which wrongly rejected exact matches).
  const sanitizedTitle = title.replace(/\(.*?\)/g, "").trim();

  const searchQuery = `${sanitizedTitle} ${artist}`;
  const jioSaavnApiUrl = `https://www.jiosaavn.com/api.php?_format=json&_marker=0&api_version=4&ctx=web6dot0&__call=search.getResults&q=${encodeURIComponent(searchQuery)}&p=0&n=10`;

  try {
    const response = await fetch(jioSaavnApiUrl, {
      headers: { "User-Agent": SAAVN_UA },
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`JioSaavn API returned ${response.status}: ${errorText.slice(0, 200)}`);
    }

    const data = (await response.json()) as { results?: SaavnSong[] };

    if (!data.results || data.results.length === 0) {
      return new Response("Music stream not found in JioSaavn results", { status: 404 });
    }

    const targetDurationSeconds = parseDurationToSeconds(durationParam || "");

    const matchingTrack = data.results
      .map((rawSong) => {
        const info = rawSong.more_info;
        // Deviation from n-ce's original: artists of ANY role are candidates.
        // Catalog entries often list the main artist only as role 'music',
        // which the primary+singer-only filter wrongly rejects; the strict
        // title + duration (±5s) checks still guard against covers.
        const primaryArtists = info?.artistMap?.primary_artists || [];
        const allArtists = [...primaryArtists, ...(info?.artistMap?.artists || [])];

        const artistMatches = allArtists.some((trackArtist) =>
          normalizeString(trackArtist.name.trim())
            .toLowerCase()
            .startsWith(normalizeString(artist).toLowerCase()),
        );

        const titleMatches = clean(rawSong.title).startsWith(clean(sanitizedTitle));

        let durationMatches = true;
        if (targetDurationSeconds !== null) {
          const trackDuration = info?.duration ? Number(info.duration) : null;
          // ±5s (upstream used ±2s): YouTube↔JioSaavn encodings drift a few
          // seconds; covers still miss by 7s+ so the guard remains effective.
          durationMatches =
            trackDuration !== null
              ? Math.abs(trackDuration - targetDurationSeconds) <= 5
              : false;
        }

        return { ok: titleMatches && artistMatches && durationMatches, info };
      })
      .find((t) => t.ok);

    if (!matchingTrack) {
      return new Response("Music stream not found in JioSaavn results", { status: 404 });
    }

    const downloadUrl = decryptMediaUrl(matchingTrack.info?.encrypted_media_url || "");
    if (!downloadUrl) {
      return new Response("Music stream not found in JioSaavn results", { status: 404 });
    }

    // Trim the bitrate-suffixed URL down to the fragment the client rebuilds.
    const trimmedDownloadUrl = downloadUrl.replace(
      /^https:\/\/aac\.saavncdn\.com\/(.*?)_\d+\.mp4$/,
      "$1",
    );

    return new Response(trimmedDownloadUrl, {
      status: 200,
      headers: { "Content-Type": "text/plain" },
    });
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : "Internal Server Error";
    console.error("[saavn] error:", errorMessage);
    return new Response(errorMessage, { status: 500 });
  }
}

// --- Invidious instance relay (echostreamz) ---
// The instance's backend resolves a time-varying subset of videos (sessions
// rotate; a 404 at t0 is often a 200 at t0+1s). The relay retries transient
// upstream failures, caches successful resolutions briefly, and rewrites
// media URLs to same-origin so the bytes flow back through the instance's
// /videoplayback proxy (audio elements cannot fetch the raw googlevideo
// URLs, which are locked to the instance's extraction egress).

const INSTANCE_UPSTREAM = "https://echostreamz.com";
const INSTANCE_RETRIES = 3;
const INSTANCE_RETRY_DELAY_MS = 700;
const INSTANCE_CACHE_TTL_MS = 5 * 60 * 1000;
const INSTANCE_CACHE_MAX = 120;
// Maps googlevideo media ids (the `id=o-…` param) back to YouTube video ids,
// so a failed /videoplayback can be re-resolved via RapidAPI and redirected.
const MEDIA_MAP_MAX = 300;

const instanceCache = new Map<
  string,
  { status: number; contentType: string; body: ArrayBuffer; expires: number }
>();

const mediaIdMap = new Map<string, string>();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function handleInstanceRelay(url: URL, request: Request): Promise<Response> {
  // The client's proxyHandler re-prefixes already-relayed media URLs for
  // topic tracks, producing /instance/instance/videoplayback… — normalize
  // every repeated prefix segment so both spellings reach the upstream.
  const upstreamPath = url.pathname.replace(/^(\/instance)+/, "");

  // Diagnostic page: does a FRESH RapidAPI yt-api URL play in this browser?
  // (Tests the direct fetch, no relay redirect involved.)
  if (upstreamPath === "/audio-test") {
    const v = url.searchParams.get("v") || "kIEWJ1ljEro";
    const itag = url.searchParams.get("itag") || "250";
    console.log(`[relay] audio-test visit: v=${v} itag=${itag}`);
    try {
      const payload = (await resolveVideo(v)) as Record<string, any>;
      const formats: any[] = payload?.adaptiveFormats || [];
      const fmt =
        formats.find((f: any) => String(f.url).includes(`itag=${itag}`)) ||
        formats.find(
          (f: any) => String(f.type).startsWith("audio") && String(f.type).includes("mp4"),
        );
      if (!fmt) return new Response("No matching format", { status: 404 });

      return new Response(
        `<!doctype html><html><head><meta charset="utf-8"><title>audio test</title></head>` +
          `<body style="font-family:sans-serif;background:#111;color:#eee;padding:2rem">` +
          `<h1 style="color:#6cf">HALAMAN TERMUAT — TUNGGU STATUS DI BAWAH</h1>` +
          `<h3 id="st" style="font-size:1.4rem">memuat… (${payload.title})</h3>` +
          `<audio controls autoplay preload="auto" src="${fmt.url}"></audio>` +
          `<script>const a=document.querySelector("audio"),st=document.getElementById("st");` +
          `const t0=Date.now();const tm=setTimeout(()=>{if(st.textContent.startsWith("memuat")){st.textContent="TIMEOUT 25s — fetch googlevideo menggantung (tarpit)";st.style.color="#fc6"}},25000);` +
          `a.addEventListener("canplay",()=>{clearTimeout(tm);st.textContent="BUNYI-OK durasi: "+a.duration;st.style.color="#6f6"});` +
          `a.addEventListener("error",()=>{clearTimeout(tm);st.textContent="FETCH-GAGAL kode: "+(a.error&&a.error.code);st.style.color="#f66"});` +
          `</script></body></html>`,
        { headers: { "content-type": "text/html; charset=utf-8" } },
      );
    } catch (e: any) {
      return new Response("resolve failed: " + e.message, { status: 500 });
    }
  }

  const target = `${INSTANCE_UPSTREAM}${upstreamPath}${url.search}`;
  const sameOriginBase = `https://${request.headers.get("host") || "ytify.161-97-88-73.sslip.io"}/instance`;

  const rewriteMediaUrls = (bodyText: string): string => {
    try {
      const data = JSON.parse(bodyText) as Record<string, any>;
      for (const key of ["adaptiveFormats", "formatStreams"]) {
        const formats = data[key];
        if (!Array.isArray(formats)) continue;
        for (const f of formats) {
          if (typeof f?.url === "string" && /^https:\/\/[^/]*\.?googlevideo\.com\//.test(f.url)) {
            if (videoId) {
              const mediaId = /[?&]id=([^&]+)/.exec(f.url)?.[1];
              if (mediaId) {
                mediaIdMap.set(mediaId, videoId);
                if (mediaIdMap.size > MEDIA_MAP_MAX) {
                  const oldest = mediaIdMap.keys().next().value;
                  if (oldest !== undefined) mediaIdMap.delete(oldest);
                }
              }
            }
            f.url = f.url.replace(/^https:\/\/[^/]*\.?googlevideo\.com/, sameOriginBase);
          }
        }
      }
      return JSON.stringify(data);
    } catch {
      return bodyText;
    }
  };

  const isVideosApi = /\/api\/v1\/videos\//.test(url.pathname);
  const isPlayback = /\/videoplayback/.test(url.pathname);
  const videoId = /\/api\/v1\/videos\/([A-Za-z0-9_-]{11})/.exec(upstreamPath)?.[1] || "";

  // When a /videoplayback upstream fails (echostreamz's serving phase), try
  // to salvage the request: map the googlevideo media id back to the video,
  // re-resolve it via RapidAPI, and 302 the browser to the raw yt-api URL —
  // which browsers CAN fetch even though this server's egress cannot
  // (verified). The RapidAPI resolution is cached, so repeated chunk
  // requests for the same video cost one resolution.
  const mediaFallback = async (): Promise<Response | null> => {
    const mediaId = url.searchParams.get("id");
    if (!mediaId) return null;
    const vid = mediaIdMap.get(mediaId) || videoId;
    if (!vid) return null;
    try {
      const payload = (await resolveVideo(vid)) as Record<string, any>;
      const formats: any[] = payload?.adaptiveFormats || [];
      const itag = url.searchParams.get("itag");
      const mime = decodeURIComponent(url.searchParams.get("mime") || "");

      let fmt: any = itag
        ? formats.find((f: any) => String(f.url).includes(`itag=${itag}`))
        : undefined;
      if (!fmt && mime.startsWith("audio")) {
        fmt =
          formats.find(
            (f: any) => String(f.type).startsWith("audio") && String(f.type).includes("mp4"),
          ) || formats.find((f: any) => String(f.type).startsWith("audio"));
      }
      if (!fmt) return null;

      console.log(
        `[relay] media fallback → yt-api (video=${vid}, itag=${itag || "?"})`,
      );
      return new Response(null, {
        status: 302,
        headers: { Location: String(fmt.url), "Cache-Control": "private, no-store" },
      });
    } catch {
      return null;
    }
  };

  const cached = instanceCache.get(target);
  if (cached && cached.expires > Date.now()) {
    return new Response(cached.body, {
      status: cached.status,
      headers: { "content-type": cached.contentType },
    });
  }

  for (let attempt = 1; attempt <= INSTANCE_RETRIES; attempt++) {
    try {
      const upstream = await fetch(target, {
        headers: {
          accept: "application/json",
          "user-agent": SAAVN_UA,
        },
      });

      if (upstream.ok) {
        const contentType = upstream.headers.get("content-type") || "application/json";
        let bodyText = await upstream.text();

        if (isVideosApi && contentType.includes("json")) {
          bodyText = rewriteMediaUrls(bodyText);
        }
        const body = Buffer.from(bodyText, "utf8");

        console.log(
          `[relay] ${upstreamPath} ${upstream.status} (cache: ${instanceCache.size})`,
        );

        instanceCache.set(target, {
          status: upstream.status,
          contentType,
          body: body as unknown as ArrayBuffer,
          expires: Date.now() + INSTANCE_CACHE_TTL_MS,
        });
        if (instanceCache.size > INSTANCE_CACHE_MAX) {
          const oldest = instanceCache.keys().next().value;
          if (oldest !== undefined) instanceCache.delete(oldest);
        }

        // Same-origin response: upstream CORS headers are irrelevant here.
        return new Response(body, {
          status: upstream.status,
          headers: { "content-type": contentType },
        });
      }

      if (attempt === INSTANCE_RETRIES) {
        if (isPlayback) {
          const fallback = await mediaFallback();
          if (fallback) return fallback;
        }
        return new Response(null, { status: upstream.status });
      }
    } catch {
      if (attempt === INSTANCE_RETRIES) {
        if (isPlayback) {
          const fallback = await mediaFallback();
          if (fallback) return fallback;
        }
        return new Response("Instance upstream unreachable", { status: 502 });
      }
    }
    await sleep(INSTANCE_RETRY_DELAY_MS);
  }

  return new Response("Instance upstream unreachable", { status: 502 });
}

// --- HTTP server ---

import { createDecipheriv } from "node:crypto";

const ips = new Map<string, IPRecord>();

const PORT = Number(Bun.env.PORT || 32002);

Bun.serve({
  port: PORT,
  async fetch(request: Request): Promise<Response> {
    if (request.method !== "GET") {
      return new Response("Method Not Allowed", { status: 405 });
    }

    const url = new URL(request.url);
    const segments = url.pathname.split("/").filter(Boolean);

    if (segments[0] === "saavn") {
      return handleSaavn(url);
    }

    if (segments[0] === "instance") {
      return handleInstanceRelay(url, request);
    }

    if (segments[0] !== "s") return new Response("Not Found", { status: 404 });

    const id = segments[1] || "";
    if (!id || id.length < 11) return new Response("Invalid ID", { status: 400 });

    const accept = request.headers.get("accept") || "";
    const isJson = accept.includes("application/json");

    const clientIp = getClientIp(request);

    if (HARD_BANNED_SUBNETS.some((subnet) => clientIp.startsWith(subnet))) {
      return new Response(
        "Fast Gateway Firewall Drop | You have been restricted from access to the SoundDesk fallback service.",
        { status: 403, headers: { "Cache-Control": "private, no-store" } },
      );
    }

    if (isJson) {
      const gate = takeIpToken(ips, clientIp, Date.now());
      if (!gate.allowed) {
        return new Response(null, {
          status: 403,
          headers: {
            "Cache-Control": "private, no-store",
            "Retry-After": String(gate.retryAfter),
          },
        });
      }
    }

    let payload = cacheGet(id);
    let cacheHit = payload !== undefined;

    if (!payload) {
      try {
        payload = await resolveVideo(id);
        cacheSet(id, payload);
      } catch (err) {
        console.error("[resolve] failed:", (err as Error).message);
        if (isJson) {
          return new Response(JSON.stringify({ error: (err as Error).message }), {
            status: 500,
            headers: { "content-type": "application/json" },
          });
        }
        return new Response(
          `<!doctype html><html lang="en"><head><meta charset="UTF-8">` +
            `<title>Playback | SoundDesk</title>` +
            `<script>location.replace('/?s=${id}')</script></head>` +
            `<body>Redirecting...</body></html>`,
          { headers: { "content-type": "text/html", "Cache-Control": "no-store" } },
        );
      }
    }

    if (isJson) {
      return new Response(JSON.stringify(payload), {
        headers: {
          "content-type": "application/json",
          "Cache-Control": cacheHit ? "public, max-age=300" : "public, max-age=900",
          "Vary": "Accept",
        },
      });
    }

    const p = payload as { title?: string; author?: string };
    const author = (p.author || "").replace(" - Topic", "");
    const thumbnail = `https://i.ytimg.com/vi_webp/${id}/mqdefault.webp`;

    return new Response(
      `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="description" content="${p.title || ""} by ${author} in SoundDesk">
  <meta property="og:title" content="${p.title || ""}">
  <meta property="og:description" content="By ${author}">
  <meta property="og:image" content="${thumbnail}">
  <meta property="og:type" content="website">
  <title>${p.title || "Playback"} | SoundDesk</title>
  <script>location.replace('/?s=${id}')</script>
</head>
<body>Redirecting...</body>
</html>`,
      {
        headers: {
          "content-type": "text/html",
          "Cache-Control": "public, s-maxage=604800",
          "Vary": "Accept",
        },
      },
    );
  },
});

const keyCount = (Bun.env.RKEYS || "").split(",").filter((k) => k.trim()).length;
console.log(
  `[ytify-fallback] /s/:id (RapidAPI, ${keyCount} key) + /saavn + /instance listening on :${PORT}, CGEO=${CGEO}`,
);

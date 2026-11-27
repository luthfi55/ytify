import { playerStore, setPlayerStore } from '@stores';
import { shuffle } from "@utils";
import { streamCache } from './audioCache';

// Self-hosting override: route instance traffic through the shared host
// Caddy relay (same-origin, so broken/duplicate CORS headers on public
// instances cannot block the browser — echostreamz sends ACAO twice).
const instances = shuffle(
  (
    import.meta.env.VITE_INSTANCES?.split(",") || [
      "https://yt.omada.cafe",
      "https://invidious.schenkel.eti.br",
      "https://invidious.kemonomimi.nl",
      "https://echostreamz.com",
    ]
  )
    .map((s) => s.trim())
    .filter(Boolean),
);

export default async function(
  id: string,
  signal?: AbortSignal,
  options?: { sideEffects?: boolean }
): Promise<Invidious | Record<'error' | 'message', string>> {

  const fetchData = async (proxy: string): Promise<Invidious> => {
    const path = proxy ? '/api/v1/videos/' : '/s/';
    // Bump when the fallback payload shape changes (for example, when format
    // URLs switch to the bounded media proxy). The query string keeps stale
    // edge-cached JSON from serving direct RapidAPI URLs for up to s-maxage.
    // v3: earlier builds cached per-IP 403s for 24h under v2; the gate no
    // longer caches rejections, and the new key skips those poisoned entries.
    const cacheBuster = proxy ? '' : '?v=3';
    const res = await fetch(proxy + path + id + cacheBuster, {
      headers: { 'Accept': 'application/json' },
      signal
    });
    if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
    const data = await res.json();

    if (!data || !('adaptiveFormats' in data) || !Array.isArray(data.adaptiveFormats)) {
      throw new Error(data?.error || 'Invalid response: adaptiveFormats missing or not an array');
    }

    if (!data.adaptiveFormats.every((f: { type: string }) => typeof f.type === 'string')) {
      throw new Error('Invalid response: formats missing type property');
    }

    if (!data.adaptiveFormats.some((f: { type: string }) => f.type.startsWith('audio'))) {
      throw new Error('Invalid response: no audio streams found');
    }

    return data;
  };

  async function getData() {
    // 1. Try current proxy first if available
    if (playerStore.proxy) {
      const p = playerStore.proxy || instances[0];
      try {
        const data = await fetchData(p);
        data.proxy = p;
        return data;
      } catch (e) {
        console.warn(`Prefetch failed with error ${(e as Error).message} on ${p}, starting retries...`);
      }
    }

    // 2. One by one retry through all instances
    for (const proxy of instances) {
      if (proxy === playerStore.proxy) continue;
      try {
        const data = await fetchData(proxy);
        data.proxy = proxy;
        return data;
      } catch (e) {
        console.warn(`Proxy ${proxy} failed, trying next...`);
      }
    }

    // 3. Last resort: Emergency Fallback (Local Edge Function)
    try {
      console.warn('All proxies failed, attempting emergency fallback...');
      const data = await fetchData('');
      data.proxy = '';
      // reset proxy to use local fallback
      return data;
    } catch (e) {
      console.error('Emergency fallback failed:', e);
    }
  }
  const cached = streamCache.get(id) as Invidious;

  const data = cached || await getData();

  if (data) {
    if (options?.sideEffects !== false) {
      streamCache.set(id, data);
      setPlayerStore('proxy', data.proxy || '');
    }
    return data;
  }

  return { error: 'All proxies failed', message: 'Failed to fetch stream data from all available instances' };
}

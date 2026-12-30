/**
 * Folio TMDB proxy.
 * Holds the TMDB read-access token server-side, exposes only the endpoints the app
 * needs (search, details, batch), validates input, and caches upstream responses.
 */
export interface Env {
  TMDB_TOKEN: string; // TMDB "API Read Access Token" (v4 bearer)
  ALLOWED_ORIGIN: string;
}

const TMDB = 'https://api.themoviedb.org/3';
const CACHE_TTL = { search: 300, details: 86_400 };

/** Lookups in one /batch request. Each is a subrequest (two if retried), and the free plan allows 50 per request. */
const BATCH_MAX = 20;
const RETRY_AFTER_MS = 1000;

const json = (body: unknown, status: number, headers: HeadersInit = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  });

async function fromTmdb(
  env: Env,
  ctx: ExecutionContext,
  path: string,
  params: Record<string, string>,
  ttl: number,
): Promise<Response> {
  const upstream = new URL(TMDB + path);
  Object.entries(params).forEach(([k, v]) => upstream.searchParams.set(k, v));

  const cache = caches.default;
  const cacheKey = new Request(upstream.toString()); // contains no secrets
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  const res = await fetch(upstream.toString(), {
    headers: { Authorization: `Bearer ${env.TMDB_TOKEN}`, Accept: 'application/json' },
  });
  if (!res.ok) return json({ error: 'Upstream TMDB error' }, res.status === 404 ? 404 : 502);

  const out = new Response(res.body, {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${ttl}` },
  });
  ctx.waitUntil(cache.put(cacheKey, out.clone()));
  return out;
}

type Kind = 'movie' | 'tv' | 'collection';
type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any -- TMDB's response, picked apart below

/** Only what the app uses, so that a batch stays small. */
const PICK: Record<Kind, (d: Json) => Json> = {
  movie: (d) => ({ collectionId: d.belongs_to_collection?.id ?? null }),
  tv: (d) => ({
    seasons: (d.seasons ?? []).map((s: Json) => ({ season: s.season_number, episodes: s.episode_count })),
    lastAired: d.last_episode_to_air
      ? { season: d.last_episode_to_air.season_number, episode: d.last_episode_to_air.episode_number }
      : null,
  }),
  collection: (d) => ({
    name: d.name,
    parts: (d.parts ?? []).map((p: Json) => ({
      id: p.id, title: p.title, poster_path: p.poster_path, release_date: p.release_date,
    })),
  }),
};

/**
 * Looks up several titles at once: { "603": {...}, "604": null }. Null means TMDB doesn't know the id.
 * An id that could not be looked up is left out, and then the response is not cached.
 */
async function batchFromTmdb(env: Env, ctx: ExecutionContext, kind: Kind, ids: number[]): Promise<Response> {
  const cache = caches.default;
  const cacheKey = new Request(`${TMDB}/batch/${kind}?ids=${ids.join(',')}`);
  const hit = await cache.match(cacheKey);
  if (hit) return hit;

  const lookup = async (id: number) => {
    const get = () =>
      fetch(`${TMDB}/${kind}/${id}?language=en-US`, {
        headers: { Authorization: `Bearer ${env.TMDB_TOKEN}`, Accept: 'application/json' },
        cf: { cacheTtlByStatus: { '200-299': CACHE_TTL.details }, cacheEverything: true },
      });
    let res = await get();
    if (res.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
      res = await get();
    }
    if (res.status === 404) return [id, null] as const;
    if (!res.ok) throw new Error(`TMDB answered ${res.status}`);
    return [id, PICK[kind](await res.json())] as const;
  };

  const results = await Promise.allSettled(ids.map(lookup));
  const found = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  if (found.length === 0) return json({ error: 'Upstream TMDB error' }, 502);

  const complete = found.length === ids.length;
  const out = json(Object.fromEntries(found), 200, {
    'Cache-Control': complete ? `public, max-age=${CACHE_TTL.details}` : 'no-store',
  });
  if (complete) ctx.waitUntil(cache.put(cacheKey, out.clone()));
  return out;
}

/** "603,604" as sorted, unique ids, or null when the list is empty, too long or malformed. */
function idsParam(url: URL): number[] | null {
  const raw = (url.searchParams.get('ids') ?? '').split(',');
  if (raw.length > BATCH_MAX || !raw.every((id) => /^\d{1,9}$/.test(id))) return null;
  return [...new Set(raw.map(Number))].sort((a, b) => a - b);
}

/** TMDB pages run 1 to 500. */
const pageParam = (url: URL) =>
  String(Math.min(Math.max(parseInt(url.searchParams.get('page') ?? '1', 10) || 1, 1), 500));

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const allowed = env.ALLOWED_ORIGIN.split(',').map((s) => s.trim());
    const origin = req.headers.get('Origin');
    // The Firefox extension calls from moz-extension://<random-per-install-id>, which can't be listed in advance.
    // Everything served here is public TMDB data, so any extension origin is accepted.
    const isExtension = !!origin && origin.startsWith('moz-extension://');
    // The dev server moves to another port when 5173 is taken.
    const isLocal = !!origin && /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);
    const originAllowed = !origin || allowed.includes(origin) || isExtension || isLocal;
    const cors: Record<string, string> = {
      'Access-Control-Allow-Origin': origin && originAllowed ? origin : allowed[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      Vary: 'Origin',
    };

    if (!originAllowed) return json({ error: 'Origin not allowed' }, 403, cors);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (req.method !== 'GET') return json({ error: 'Method not allowed' }, 405, cors);

    const url = new URL(req.url);
    let upstream: Response;

    try {
      if (url.pathname === '/search') {
        const query = (url.searchParams.get('query') ?? '').trim().slice(0, 100);
        if (query.length < 2) return json({ error: 'query must be at least 2 characters' }, 400, cors);
        upstream = await fromTmdb(
          env, ctx, '/search/multi',
          { query, page: pageParam(url), include_adult: 'false', language: 'en-US' },
          CACHE_TTL.search,
        );
      } else if (/^\/details\/(movie|tv)\/\d{1,9}$/.test(url.pathname)) {
        // /details/tv/1622 -> TMDB /tv/1622 (title, poster, dates)
        const [, , type, id] = url.pathname.split('/');
        upstream = await fromTmdb(env, ctx, `/${type}/${id}`, { language: 'en-US' }, CACHE_TTL.details);
      } else if (/^\/batch\/(movie|tv|collection)$/.test(url.pathname)) {
        // /batch/movie?ids=603,604 -> what the app needs from TMDB /movie/603 and /movie/604
        const ids = idsParam(url);
        if (!ids) return json({ error: `ids must be 1 to ${BATCH_MAX} TMDB ids` }, 400, cors);
        upstream = await batchFromTmdb(env, ctx, url.pathname.split('/')[2] as Kind, ids);
      } else {
        return json({ error: 'Not found' }, 404, cors);
      }
    } catch {
      return json({ error: 'Proxy failure' }, 502, cors);
    }

    const res = new Response(upstream.body, upstream);
    Object.entries(cors).forEach(([k, v]) => res.headers.set(k, v));
    return res;
  },
};

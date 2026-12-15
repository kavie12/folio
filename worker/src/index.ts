/**
 * Folio TMDB proxy.
 * Holds the TMDB read-access token server-side, exposes only the endpoints
 * the app needs (search, movie/TV details, collections, TV seasons),
 * validates input, and caches upstream responses.
 */
export interface Env {
  TMDB_TOKEN: string; // TMDB "API Read Access Token" (v4 bearer)
  ALLOWED_ORIGIN: string;
}

const TMDB = 'https://api.themoviedb.org/3';
const CACHE_TTL = { search: 300, details: 86_400, season: 3_600 };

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
    const originAllowed = !origin || allowed.includes(origin) || isExtension;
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
      } else if (/^\/collection\/\d{1,9}$/.test(url.pathname)) {
        // /collection/10 -> TMDB /collection/10 (name and its parts, i.e. its movies)
        const id = url.pathname.split('/')[2];
        upstream = await fromTmdb(env, ctx, `/collection/${id}`, { language: 'en-US' }, CACHE_TTL.details);
      } else if (/^\/season\/\d{1,9}\/\d{1,3}$/.test(url.pathname)) {
        // /season/1622/2 -> TMDB /tv/1622/season/2 (its episodes)
        const [, , tvId, season] = url.pathname.split('/');
        upstream = await fromTmdb(env, ctx, `/tv/${tvId}/season/${season}`, { language: 'en-US' }, CACHE_TTL.season);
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

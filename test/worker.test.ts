import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/src/index.ts';

let calls: string[];
let answer: (path: string) => Response;
let cache: Map<string, Response>;

beforeEach(() => {
  calls = [];
  cache = new Map();
  answer = () => Response.json({});
  Object.assign(globalThis, {
    caches: {
      default: {
        match: async (r: Request) => cache.get(r.url)?.clone(),
        put: async (r: Request, res: Response) => void cache.set(r.url, res),
      },
    },
    fetch: async (url: string) => {
      const path = String(url).replace('https://api.themoviedb.org/3', '');
      calls.push(path);
      return answer(path);
    },
  });
});

const get = (path: string, origin?: string) =>
  worker.fetch(
    new Request(`https://proxy.test${path}`, origin ? { headers: { Origin: origin } } : {}),
    { TMDB_TOKEN: 'secret', ALLOWED_ORIGIN: 'https://folio.test' },
    { waitUntil() {} } as never,
  );

test('batch: one trimmed answer per id, null for unknown ones, cached as a whole', async () => {
  answer = (path) =>
    path.startsWith('/movie/604')
      ? new Response('{}', { status: 404 })
      : Response.json({ title: 'The Matrix', overview: 'long', belongs_to_collection: { id: 2344, name: 'x' } });

  const res = await get('/batch/movie?ids=604,603,603');
  assert.deepEqual(await res.json(), { 603: { collectionId: 2344 }, 604: null });
  assert.match(res.headers.get('Cache-Control')!, /max-age=86400/);
  assert.equal(calls.length, 2);

  await get('/batch/movie?ids=603,604'); // the same ids in another order
  assert.equal(calls.length, 2);
});

test('batch: an id that fails is left out and the answer is not cached', async () => {
  answer = (path) => (path.startsWith('/tv/2') ? new Response('', { status: 500 }) : Response.json({ seasons: [{ season_number: 1, episode_count: 8 }] }));
  const res = await get('/batch/tv?ids=1,2');
  assert.deepEqual(await res.json(), { 1: { seasons: [{ season: 1, episodes: 8 }], lastAired: null } });
  assert.equal(res.headers.get('Cache-Control'), 'no-store');
  assert.equal(cache.size, 0);
});

test('batch: a rate-limited lookup is tried once more', async () => {
  answer = () => (calls.length === 1 ? new Response('', { status: 429 }) : Response.json({ name: 'C', parts: [] }));
  assert.deepEqual(await (await get('/batch/collection?ids=9')).json(), { 9: { name: 'C', parts: [] } });
  assert.equal(calls.length, 2);
});

test('batch: fails when nothing could be looked up, and refuses bad id lists', async () => {
  answer = () => new Response('', { status: 500 });
  assert.equal((await get('/batch/movie?ids=1,2')).status, 502);
  const tooMany = Array.from({ length: 21 }, (_, i) => i + 1).join(',');
  for (const ids of ['', 'x', '1,', '1,../2', tooMany]) assert.equal((await get(`/batch/movie?ids=${ids}`)).status, 400);
  assert.equal((await get('/batch/person?ids=1')).status, 404);
});

test('only the app, the extension and local dev servers may call it', async () => {
  for (const origin of ['https://folio.test', 'moz-extension://abc', 'http://localhost:5174', 'http://127.0.0.1:4173']) {
    const res = await get('/details/movie/603', origin);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), origin);
  }
  for (const origin of ['https://evil.test', 'http://localhost.evil.test:80', 'https://folio.test.evil.test']) {
    assert.equal((await get('/details/movie/603', origin)).status, 403);
  }
});

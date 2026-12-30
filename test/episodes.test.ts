import test from 'node:test';
import assert from 'node:assert/strict';
import { nextEpisode } from '../src/lib/episodes.ts';

const counts = { 1: 10, 2: 8 };
const at = (season: number, episode: number | null) => ({ season, episode });

test('the next episode of the same season', () => {
  assert.deepEqual(nextEpisode(at(1, 4), counts, at(2, 8) as never), at(1, 5));
});

test('episode 1 of the next season after the last episode, or a finished season', () => {
  assert.deepEqual(nextEpisode(at(1, 10), counts, null), at(2, 1));
  assert.deepEqual(nextEpisode(at(1, null), counts, null), at(2, 1));
});

test('nothing after the end, for an unknown season, or before it airs', () => {
  assert.equal(nextEpisode(at(2, 8), counts, null), null);
  assert.equal(nextEpisode(at(2, null), counts, null), null);
  assert.equal(nextEpisode(at(7, 1), counts, null), null);
  assert.equal(nextEpisode(at(2, 3), counts, { season: 2, episode: 3 }), null);
  assert.equal(nextEpisode(at(1, 10), counts, { season: 1, episode: 10 }), null);
});

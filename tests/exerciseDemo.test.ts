import assert from 'node:assert/strict';
import test from 'node:test';
import { demoMatches, exerciseDemo } from '../src/services/exerciseDemo';
import { recovery, weeklyPlan } from '../src/utils/challenge';

test('every scheduled movement has a reviewed online match or uses the local guide only', () => {
  const names = [...weeklyPlan.flat().map(exercise => exercise.name), ...recovery];
  assert.deepEqual(new Set(demoMatches.keys()), new Set(names));
  assert.deepEqual(names.filter(name => !demoMatches.get(name)).sort(), ['Dumbbell floor press', 'Planks', 'Walking']);
  const ids = new Set<string>();
  for (const [name, match] of demoMatches) {
    if (!match) continue;
    assert.equal(match[2], ['Push-ups', 'Gentle stretching'].includes(name) ? 'bodyweight' : 'dumbbell');
    assert(!ids.has(match[0]));
    ids.add(match[0]);
  }
});

test('V1 requests reject mismatched movements, equipment and URLs and respect rate-limit cooldowns', async t => {
  const signal = new AbortController().signal;
  const data = { exerciseId: 'I4hDWkc', name: 'push-up', equipments: ['bodyweight'], gifUrl: 'https://static.exercisedb.dev/media/test.gif' };
  const responses = [
    data, { ...data, name: 'pike push-up' }, { ...data, equipments: ['dumbbell'] },
    { ...data, gifUrl: 'https://example.com/demo.gif' },
  ];
  let requests = 0;
  t.mock.method(globalThis, 'fetch', async (url: string, options: RequestInit) => {
    assert.equal(url, 'https://oss.exercisedb.dev/api/v1/exercises/I4hDWkc');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.credentials, 'omit');
    const response = responses[requests++];
    return response ? Response.json({ success: true, data: response })
      : new Response(null, { status: 429, headers: { 'Retry-After': '120' } });
  });
  assert.equal(await exerciseDemo('Walking', signal), null);
  assert.equal(await exerciseDemo('Push-ups', AbortSignal.abort()), null);
  assert.equal(requests, 0);
  assert.equal(await exerciseDemo('Push-ups', signal), data.gifUrl);
  for (let i = 0; i < 5; i++) assert.equal(await exerciseDemo('Push-ups', signal), null);
  assert.equal(requests, 5);
});

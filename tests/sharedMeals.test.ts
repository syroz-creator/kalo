import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { Capacitor } from '@capacitor/core';
import { createApp } from '../server';
import type { SharedMealOptions } from '../server/sharedMeals';
import { createScanUsage } from '../server/scanUsage';
import { analyzeMealDescription, analyzeMealPhoto, hasMealAccess, MealAgeError, saveGeminiKey } from '../src/services/mealApi';
import { hasSharedMealConsent, saveSharedMealConsent } from '../src/services/sharedMealApi';
import { normalizeMealAnalysis } from '../src/utils/mealAnalysis';
import { defaultServer } from '../src/services/serverConnection';

const entries = new Map<string, string>();
beforeEach(() => {
  entries.clear();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
    removeItem: (key: string) => entries.delete(key),
  } });
});
afterEach(() => mock.restoreAll());
const food = { dishName: 'Eggs', items: [{ name: 'Eggs', portion: '2 pieces', calories: 180, protein: 15, carbs: 2, fat: 12, isPlainWater: false }] };
const result = normalizeMealAnalysis(food);
const input = { consent: true, adult: true, language: 'en', description: '2 eggs' };
const photo = 'data:image/png;base64,aGVsbG8=';
const generation = (meal: unknown = food) => Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(meal) }] }] });
const request = (body: unknown = input): RequestInit => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

async function withServer(options: SharedMealOptions, run: (url: string) => Promise<void>) {
  const server = createApp({ meals: { apiKey: 'private-shared-key', usageFile: null, ...options } }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  assert(address && typeof address !== 'string');
  try { await run(`http://127.0.0.1:${address.port}/api/meals/analyze`); }
  finally { server.closeAllConnections(); await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}

test('shared photo and text estimates use the private server key, fixed schema and selected language', async () => {
  let calls = 0;
  await withServer({ fetch: async (url, init) => {
    calls++;
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(new Headers(init!.headers).get('Authorization'), 'Bearer private-shared-key');
    const body = JSON.parse(String(init!.body));
    assert.equal(body.model, 'gpt-4.1-mini');
    assert.equal(body.store, false);
    assert.equal(body.max_output_tokens, 3000);
    assert.equal(body.text.format.strict, true);
    assert.equal(body.text.format.schema.additionalProperties, false);
    const itemSchema = body.text.format.schema.properties.items.items;
    assert.equal(itemSchema.additionalProperties, false);
    assert.deepEqual(itemSchema.required, Object.keys(itemSchema.properties));
    assert.match(body.instructions, /Hebrew/);
    assert.match(body.instructions, /prioritize legible nutrition labels/);
    assert.doesNotMatch(String(init!.body), /private-profile|history-secret/);
    if (calls === 1) {
      assert.deepEqual(body.input[0].content[0], { type: 'input_image', image_url: photo, detail: 'auto' });
      assert.match(body.input[0].content[1].text, /only one egg/);
    } else assert.equal(body.input[0].content[0].type, 'input_text');
    return generation();
  } }, async url => {
    for (const data of [
      { consent: true, adult: true, language: 'he', image: { mimeType: 'image/png', data: 'aGVsbG8=' }, portionDetails: 'only one egg' },
      { ...input, language: 'he' },
    ]) {
      const response = await fetch(url, request({ ...data, model: 'expensive-model', apiKey: 'attacker-key', history: 'history-secret', profile: 'private-profile' }));
      assert.equal(response.status, 200);
      const body = await response.json();
      assert.deepEqual(body, { success: true, result });
      assert.doesNotMatch(JSON.stringify(body), /private-shared-key|attacker-key/);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
    }
  });
  assert.equal(calls, 2);
});

test('invalid, unconsented and oversized requests never reach OpenAI', async () => {
  await withServer({ fetch: async () => { assert.fail('No provider request'); } }, async url => {
    for (const data of [null, [], { ...input, consent: false }, { ...input, adult: false }, { ...input, description: '' }, { ...input, language: 'xx' },
      { ...input, description: 'x'.repeat(2001) }, { ...input, image: { data: 'aGVsbG8=', mimeType: 'image/png' } },
      { consent: true, adult: true, language: 'en', image: { data: 'https://example.com/pic.jpg', mimeType: 'image/jpeg' } },
      { consent: true, adult: true, language: 'en', image: { data: 'aGVsbG8=', mimeType: 'image/heic' } },
      { consent: true, adult: true, language: 'en', image: { data: 'abc', mimeType: 'image/png' } },
    ]) assert.equal((await fetch(url, request(data))).status, 400);
    assert.equal((await fetch(url, { ...request(), body: '{' })).status, 400);
    assert.equal((await fetch(url, request({ ...input, description: 'x'.repeat(1_100_000) }))).status, 413);
  });
});

test('missing credentials, upstream errors and malformed results fail without exposing provider details', async () => {
  await withServer({ apiKey: '', fetch: async () => { assert.fail('Missing key'); } }, async url => {
    assert.equal((await fetch(url, request())).status, 503);
  });
  for (const [provider, expected] of [
    [async () => Response.json({ error: 'private-shared-key' }, { status: 401 }), 503],
    [async () => Response.json({ error: 'private-shared-key' }, { status: 429 }), 429],
    [async () => Response.json({ error: { type: 'insufficient_quota', code: 'credit_balance_exhausted', message: 'private-details' } }, { status: 429 }), 503],
    [async () => generation({ ...food, items: [{ ...food.items[0], calories: -1 }] }), 502],
    [async () => Response.json({ status: 'incomplete', output: [] }), 502],
    [async () => generation({ dishName: 'No food', items: [] }), 422],
    [async () => Response.json({ status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'private-details' }] }] }), 422],
    [async () => { throw new Error('private-shared-key'); }, 502],
  ] as const) {
    await withServer({ fetch: provider }, async url => {
      const response = await fetch(url, request());
      assert.equal(response.status, expected);
      assert.doesNotMatch(await response.text(), /private-shared-key|private-details/);
    });
  }
});

test('a timed out provider is aborted without paid retries', async () => {
  let calls = 0;
  let signal: AbortSignal;
  await withServer({ timeoutMs: 20, fetch: async (_url, init) => { calls++; signal = init!.signal!; return new Promise<Response>(() => {}); } }, async url => {
    assert.equal((await fetch(url, request())).status, 504);
    assert.equal(signal.aborted, true);
    assert.equal(calls, 1);
  });
});

test('native preflights work and unrelated web origins are rejected', async () => {
  await withServer({ fetch: async () => generation() }, async url => {
    const native = await fetch(url, { method: 'OPTIONS', headers: { Origin: 'capacitor://localhost' } });
    assert.equal(native.status, 204);
    assert.equal(native.headers.get('Access-Control-Allow-Origin'), 'capacitor://localhost');
    assert.equal((await fetch(url, { ...request(), headers: { ...request().headers, Origin: 'https://unrelated.example' } })).status, 403);
  });
});

test('daily and total limits bound paid calls, even when callers spoof forwarded addresses', async () => {
  for (const options of [{ dailyLimit: 1, totalLimit: 5 }, { dailyLimit: 5, totalLimit: 1 }, { totalLimit: 0 }]) {
    let calls = 0;
    await withServer({ ...options, fetch: async () => { calls++; return generation(); } }, async url => {
      if (options.totalLimit !== 0) assert.equal((await fetch(url, request())).status, 200);
      const blocked = await fetch(url, { ...request(), headers: { ...request().headers, 'X-Forwarded-For': '203.0.113.200' } });
      assert.equal(blocked.status, 429);
      assert.equal((await blocked.json()).code, options.dailyLimit === 1 ? 'daily' : 'total');
      assert.equal(calls, options.totalLimit === 0 ? 0 : 1);
    });
  }
});

test('provider failures also consume allowance', async () => {
  let calls = 0;
  await withServer({ totalLimit: 1, fetch: async () => { calls++; throw new Error('Network'); } }, async url => {
    assert.equal((await fetch(url, request())).status, 502);
    assert.equal((await fetch(url, request())).status, 429);
    assert.equal(calls, 1);
  });
});

test('usage survives router restarts, rolls daily limits over, and fails closed on damaged storage', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'kalo-scans-'));
  const file = path.join(directory, 'usage.json');
  try {
    const today = Date.UTC(2026, 10, 4);
    const reserve = createScanUsage(file, 3, 1);
    assert.equal(await reserve('192.0.2.1', today), null);
    assert.equal(await reserve('192.0.2.1', today), 'daily');
    assert.equal(await reserve('192.0.2.1', today + 86400000), null);
    assert.doesNotMatch(await readFile(file, 'utf8'), /192\.0\.2\.1/);
    const restarted = createScanUsage(file, 3, 1);
    assert.equal(await restarted('192.0.2.1', today + 86400000), 'daily');
    assert.equal(await restarted('192.0.2.2', today), null);
    assert.equal(await createScanUsage(file, 3, 10)('192.0.2.3', today), 'total');
    await writeFile(file, '{invalid');
    await withServer({ usageFile: file, fetch: async () => { assert.fail('Damaged storage must stop paid calls'); } }, async url => {
      assert.equal((await fetch(url, request())).status, 502);
      assert.equal((await fetch(url, request())).status, 502);
    });
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('concurrent reservations cannot overspend the total allowance', async () => {
  const reserve = createScanUsage(null, 1, 10);
  const results = await Promise.all(Array.from({ length: 5 }, () => reserve('192.0.2.1', Date.now())));
  assert.equal(results.filter(value => value === null).length, 1);
  assert.equal(results.filter(value => value === 'total').length, 4);
});

test('at most two shared provider requests can run at once', async () => {
  let release!: () => void;
  let ready!: () => void;
  let calls = 0;
  const held = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { ready = resolve; });
  await withServer({ fetch: async () => {
    calls++; if (calls === 2) ready();
    await held;
    return generation();
  } }, async url => {
    const running = [fetch(url, request()), fetch(url, request())];
    try {
      await started;
      assert.equal((await fetch(url, request())).status, 429);
      assert.equal(calls, 2);
    } finally { release(); await Promise.all(running); }
  });
});

test('cancelling a shared estimate settles even when transport ignores cancellation', async () => {
  saveSharedMealConsent(true);
  mock.method(globalThis, 'fetch', async () => new Promise<Response>(() => {}));
  const controller = new AbortController();
  const rejected = assert.rejects(analyzeMealDescription('2 eggs', controller.signal), { name: 'AbortError' });
  controller.abort();
  await rejected;
});

test('consent enables shared photo and text scans without storing or transmitting a key or profile', async () => {
  assert.equal(hasMealAccess(), false);
  saveSharedMealConsent(true);
  assert.equal(hasMealAccess(), true);
  entries.set('kalo_user_profile_v2', JSON.stringify({ age: 25, weightKg: 70 }));
  mock.method(globalThis, 'fetch', async (url: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(url, '/api/meals/analyze');
    assert.equal(init!.method, 'POST');
    assert.equal(new Headers(init!.headers).get('Authorization'), null);
    const body = JSON.parse(String(init!.body));
    assert.equal(body.adult, true);
    assert.equal(body.consent, true);
    assert.equal(body.language, 'en');
    assert.equal(body.profile, undefined);
    assert.equal(body.apiKey, undefined);
    return Response.json({ success: true, result });
  });
  assert.deepEqual(await analyzeMealPhoto(photo), result);
  assert.deepEqual(await analyzeMealDescription('2 eggs'), result);
  saveSharedMealConsent(false);
  assert.equal(hasSharedMealConsent(), false);
  await assert.rejects(analyzeMealDescription('2 eggs'), /Allow meal processing/);
});

test('age restrictions apply to shared estimates before any upload', async () => {
  saveSharedMealConsent(true);
  entries.set('kalo_user_profile_v2', JSON.stringify({ age: 17 }));
  mock.method(globalThis, 'fetch', async () => { assert.fail('No upload'); });
  await assert.rejects(analyzeMealPhoto(photo), MealAgeError);
});

test('native shared scans target the hosted server', async () => {
  saveSharedMealConsent(true);
  mock.method(Capacitor, 'isNativePlatform', () => true);
  mock.method(globalThis, 'fetch', async (url: RequestInfo | URL) => {
    assert.equal(url, `${defaultServer}/api/meals/analyze`);
    return Response.json({ success: true, result });
  });
  await analyzeMealDescription('2 eggs');
});

test('a personal Gemini key takes precedence over shared consent', async () => {
  saveSharedMealConsent(true); saveGeminiKey('personal-test-key');
  mock.method(globalThis, 'fetch', async (url: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(url, init);
    assert.equal(new URL(req.url).origin, 'https://generativelanguage.googleapis.com');
    return Response.json({ candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(food) }] }, finishReason: 'STOP' }] });
  });
  assert.equal((await analyzeMealDescription('2 eggs')).totalCalories, 180);
});

test('shared errors are useful without passing through provider messages', async () => {
  saveSharedMealConsent(true);
  for (const [status, code, expected] of [[429, 'total', /testing allowance/], [429, 'daily', /daily scan limit/], [429, 'busy', /busy/], [503, 'credits', /out of credit/], [503, 'unavailable', /unavailable/], [422, 'no_food', /No food/], [504, 'failed', /too long/]] as const) {
    mock.method(globalThis, 'fetch', async () => Response.json({ success: false, code, error: 'private-provider-details' }, { status }));
    await assert.rejects(analyzeMealDescription('2 eggs'), error => error instanceof Error && expected.test(error.message) && !error.message.includes('private-provider-details'));
  }
});

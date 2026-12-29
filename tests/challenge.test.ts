import test from 'node:test';
import assert from 'node:assert/strict';
import { challengeKey, loadChallenge, saveChallenge } from '../src/services/challenge';
import { changePlan, currentIndex, displayWeight, habits, isComplete, resumeChallenge, startChallenge, strengthHistory, updateDay, workoutHistory, type ChallengeDay } from '../src/utils/challenge';
import { addDaysToKey, parseDateKey } from '../src/utils/date';
import { translate } from '../src/i18n/core';

const start = '2028-02-28';
const first = startChallenge(start);
function finish(day: ChallengeDay): ChallengeDay {
  return { ...day, lifts: day.lifts.map(lift => ({ ...lift, done: true })), recovered: !day.lifts.length, meals: true, sleep: true, water: true };
}

test('calendar spans 100 local dates including leap day and tracks today through day 100', () => {
  const { days } = first;
  assert.equal(days.length, 100);
  assert.equal(days[1].date, '2028-02-29');
  days.forEach((day, i) => {
    assert.equal(day.date, addDaysToKey(start, i));
    assert.equal(currentIndex(first, day.date), i);
    assert.equal(day.lifts.length > 0, [0, 2, 4].includes(i % 7));
    for (const lift of day.lifts) {
      assert.ok(lift.reps > 0 && lift.sets > 0);
      for (const lang of ['ar', 'he'] as const) assert.notEqual(translate(lift.name, lang), lift.name);
    }
  });
  assert.equal(currentIndex(first, '2029-01-01'), 99);
  assert.equal(days.filter(isComplete).length, 0);
  assert.equal(days.map(finish).filter(isComplete).length, 100);
});

test('all exercises or recovery plus three habits count once and can be undone', () => {
  const [workout, rest] = first.days;
  assert.equal(isComplete({ ...finish(workout), lifts: workout.lifts }), false);
  assert.equal(isComplete({ ...finish(rest), recovered: false }), false);
  for (const key of habits) assert.equal(isComplete({ ...finish(rest), [key]: false }), false);
  assert.equal(updateDay(first, start, 1, finish(rest)), first);
  const logged = updateDay(first, start, 0, finish(workout));
  const both = updateDay(logged, rest.date, 1, finish(rest));
  assert.equal(both.days.filter(isComplete).length, 2);
  assert.equal(updateDay(both, rest.date, 0, workout).days.filter(isComplete).length, 1);
  assert.equal(workoutHistory(both.days).length, 1);
  assert.equal(first.days[7].lifts[0].done, undefined);
});

test('weekly edits retain past days, logged sessions, and habit checks while changing unlogged days', () => {
  const plan = first.plan.slice();
  const custom = [{ name: 'My row', sets: 1, reps: 8, custom: true }];
  plan[parseDateKey(start).getDay()] = [];
  plan[parseDateKey(first.days[1].date).getDay()] = custom;
  const logged = updateDay(first, start, 0, finish(first.days[0]));
  const edited = changePlan(logged, start, plan);
  assert.deepEqual(edited.days[0], logged.days[0]);
  assert.deepEqual(edited.days[1].lifts, custom);
  assert.deepEqual(edited.days[7].lifts, []);
  assert.deepEqual(edited.days[8].lifts, custom);
  const day = first.days[1];
  const partial = updateDay(first, day.date, 1, { ...day, water: true });
  const modified = changePlan(partial, day.date, plan);
  assert.deepEqual(modified.days[0], first.days[0]);
  assert.equal(modified.days[1].water, true);
  assert.deepEqual(modified.days[1].lifts, custom);
  const restarted = startChallenge(day.date, edited.plan);
  assert.deepEqual(restarted.days[0].lifts, custom);
  assert.equal(restarted.days.filter(isComplete).length, 0);
  assert.deepEqual(workoutHistory(restarted.days), []);
});

test('pausing freezes the active day and resuming across dates preserves completed and partial work', () => {
  const logged = updateDay(first, start, 0, finish(first.days[0]));
  const paused = { ...logged, pausedOn: start };
  const later = '2028-03-15';
  assert.equal(currentIndex(paused, later), 0);
  assert.equal(updateDay(paused, later, 0, first.days[0]), paused);
  assert.deepEqual(resumeChallenge(paused, start), logged);
  const resumed = resumeChallenge(paused, later);
  assert.equal(currentIndex(resumed, later), 1);
  assert.deepEqual(resumed.days[0], logged.days[0]);
  assert.equal(resumed.days[1].date, later);
  const partial = { ...logged, pausedOn: first.days[1].date };
  const after = resumeChallenge(partial, later);
  assert.equal(currentIndex(after, later), 1);
  assert.equal(after.days[99].date, addDaysToKey(later, 98));
  const part = updateDay(first, start, 0, { ...finish(first.days[0]), sleep: false });
  const same = resumeChallenge({ ...part, pausedOn: start }, later);
  assert.equal(currentIndex(same, later), 0);
  assert.equal(same.days[0].sleep, false);
  assert.deepEqual(same.days[0].lifts, part.days[0].lifts);
});

test('resuming a partially logged session keeps its original date in history and strength trends', () => {
  const day = finish(first.days[0]);
  day.water = false;
  day.lifts[0].weight = { amount: 3, unit: 'kg' };
  const paused = { ...updateDay(first, start, 0, day), pausedOn: start };
  const later = '2028-03-10';
  const resumed = resumeChallenge(paused, later);
  assert.equal(resumed.days[0].date, later);
  assert.equal(workoutHistory(resumed.days)[0].date, start);
  assert.equal(strengthHistory(resumed.days, 'kg').get('Goblet squat')?.[0].date, start);
  const cleared = updateDay(resumed, later, 0, { ...resumed.days[0], lifts: first.days[0].lifts });
  assert.equal(cleared.days[0].workoutDate, undefined);
});

test('history includes only checked lifts and compares entries in the selected unit in date order', () => {
  const entries = [first.days[0], first.days[7]].map((day, i) => ({
    ...day, lifts: [
      { ...day.lifts[0], done: true, weight: i ? { amount: 11, unit: 'lb' as const } : { amount: 4, unit: 'kg' as const } },
      { ...day.lifts[1], weight: { amount: 5, unit: 'kg' as const } },
      { ...day.lifts[2], done: true },
    ],
  }));
  const history = workoutHistory(entries);
  assert.equal(history[0].date, entries[1].date);
  assert.equal(history[0].lifts.length, 2);
  assert.equal(displayWeight(history[1].lifts[0], 'lb'), 8.8);
  const series = strengthHistory(entries, 'kg');
  assert.equal(series.size, 1);
  assert.deepEqual(series.get('Goblet squat')?.map(point => point.amount), [4, 5]);
});

test('progress round trips independently of Kalo records and rejects stale or damaged saves', t => {
  const map = new Map<string, string>([['kalo_workouts_v2', 'existing']]);
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => map.set(key, value),
  } });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
  assert.equal(loadChallenge(), null);
  saveChallenge(null, first);
  const paused = { ...updateDay(first, start, 0, finish(first.days[0])), pausedOn: start };
  saveChallenge(loadChallenge(), paused);
  assert.deepEqual(loadChallenge(), paused);
  assert.throws(() => saveChallenge(first, first));
  assert.deepEqual(loadChallenge(), paused);
  for (const raw of ['oops', '{}', JSON.stringify({ ...first, days: first.days.slice(1) })]) {
    map.set(challengeKey, raw);
    assert.throws(loadChallenge);
    assert.throws(() => saveChallenge(null, first));
    assert.equal(map.get(challengeKey), raw);
  }
  assert.equal(map.get('kalo_workouts_v2'), 'existing');
});

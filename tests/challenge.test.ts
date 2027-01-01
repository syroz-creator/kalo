import test from 'node:test';
import assert from 'node:assert/strict';
import { challengeKey, loadChallenge, saveChallenge } from '../src/services/challenge';
import { restSeconds, progression, suggestedTarget, isPlank, upgradeSchedule, hasTrainingLog, changePlan, currentIndex, displayWeight, habits, isComplete, resumeChallenge, startChallenge, strengthHistory, updateDay, workoutHistory, type ChallengeDay } from '../src/utils/challenge';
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
    assert.equal(day.lifts.length > 0, [0, 3, 4, 5].includes(i % 7));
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
  const [workout, , rest] = first.days;
  assert.equal(isComplete({ ...finish(workout), lifts: workout.lifts }), false);
  assert.equal(isComplete({ ...finish(rest), recovered: false }), false);
  for (const key of habits) assert.equal(isComplete({ ...finish(rest), [key]: false }), false);
  assert.equal(updateDay(first, start, 2, finish(rest)), first);
  const logged = updateDay(first, start, 0, finish(workout));
  const both = updateDay(logged, rest.date, 2, finish(rest));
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
  assert.equal(strengthHistory(resumed.days, 'kg').get('Bent-over dumbbell rows')?.[0].date, start);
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
  assert.deepEqual(series.get('Bent-over dumbbell rows')?.map(point => point.amount), [4, 5]);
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

test('the split follows local weekdays regardless of start date, and custom logging stays separate', async () => {
  const { sessionName, upgradeSchedule } = await import('../src/utils/challenge');
  const challenge = startChallenge('2026-12-30');
  assert.deepEqual(challenge.days.slice(0, 7).map(sessionName),
    ['Rest', 'Legs & Core', 'Chest & Triceps', 'Shoulders & Traps', 'Rest', 'Back & Biceps', 'Light technique & mobility']);
  for (const day of challenge.days) {
    assert.deepEqual(day.lifts, first.plan[parseDateKey(day.date).getDay()]);
    assert.equal(hasTrainingLog(day), false);
    for (const lift of day.lifts) {
      if (isPlank(lift)) assert.deepEqual([lift.sets, lift.reps, restSeconds(lift)], [3,30,45]);
      else {
        assert.ok(lift.range ? lift.sets === 2 && lift.reps === 10 : lift.sets === 1 && lift.reps === 8);
        assert.ok([60,90].includes(restSeconds(lift)));
      }
    }
  }
  const day = finish(challenge.days[2]);
  day.lifts[0] = { ...day.lifts[0], done: false, skipped: true };
  day.lifts[1].substitute = 'Wall press';
  assert.equal(isComplete(day), true);
  assert.deepEqual(workoutHistory([day])[0].lifts.map(l => l.name), ['Wall press', 'Overhead triceps extensions']);
  const old = (names: string[]) => names.map(name => ({ name, sets: 2, reps: 10 }));
  const plan = [[], old(['Goblet squat','Dumbbell floor press','Bent-over row','Dead bug']), [],
    old(['Dumbbell Romanian deadlift','Seated shoulder press','Hammer curl','Calf raise']), [],
    old(['Goblet squat','Bent-over row','Dumbbell floor press','Glute bridge','Dead bug']), old(['My exercise'])];
  const legacy = startChallenge(start, plan);
  delete legacy.schedule;
  legacy.days[0] = finish(legacy.days[0]);
  legacy.days[1].water = true;
  const upgraded = upgradeSchedule(legacy, legacy.days[1].date);
  assert.deepEqual(upgraded.days[0], legacy.days[0]);
  assert.equal(upgraded.days[1].water, true);
  assert.equal(upgraded.days[1].lightSession, true);
  assert.deepEqual(upgraded.days[5].lifts, plan[6]);
  assert.deepEqual(upgraded.days[7].lifts, first.days[0].lifts);
  assert.equal(upgradeSchedule(upgraded, start), upgraded);
});

test('milestone journal stores notes and photos independently and deletes photos without losing notes', async () => {
  const { indexedDB } = await import('fake-indexeddb');
  const { milestones, addEntry, journalEntries, deleteEntryPhoto, deleteEntry } = await import('../src/services/challengeJournal');
  Object.defineProperty(globalThis, 'indexedDB', { value: indexedDB, configurable: true });
  try {
    assert.deepEqual(milestones, [1, 20, 40, 60, 80, 100]);
    await assert.rejects(addEntry(19, 'test'));
    await assert.rejects(addEntry(20, ''));
    const a = await addEntry(1, 'Energy', 'photo');
    const b = await addEntry(20, '', 'photo');
    await deleteEntryPhoto(a.id);
    await deleteEntryPhoto(b.id);
    const entries = await journalEntries();
    assert.equal(entries.length, 1);
    assert.equal(entries[0].note, 'Energy');
    assert.equal(entries[0].photo, undefined);
    await deleteEntry(a.id);
    assert.deepEqual(await journalEntries(), []);
  } finally { Reflect.deleteProperty(globalThis, 'indexedDB'); }
});

test('only untouched legacy planks migrate, leaving past, partial and customized holds alone', () => {
  const plan = first.plan.map(day => day.map(l => isPlank(l) ? { ...l, sets: 2, reps: 10, range: true } : l));
  const saved = startChallenge(start, plan);
  const today = saved.days[10].date;
  const upgraded = upgradeSchedule(saved, today);
  assert.equal(upgraded.days[3].lifts[3].reps, 10);
  assert.equal(upgraded.days[10].lifts[3].reps, 30);
  assert.equal(upgraded.plan[4][3].sets, 3);
  assert.equal(upgradeSchedule(upgraded, today), upgraded);
  saved.days[10] = finish(saved.days[10]);
  assert.equal(upgradeSchedule(saved, today).days[10].lifts[3].reps, 10);
  plan[4][3] = { ...plan[4][3], range: false, reps: 15 };
  assert.equal(upgradeSchedule(startChallenge(start,plan), today).plan[4][3].reps, 15);
});

test('difficulty proposals require approval and change only future matching unlogged slots', () => {
  const challenge = startChallenge(start);
  const day = finish(challenge.days[3]);
  day.lifts[3].feedback = 'Too Easy';
  challenge.days[3] = day;
  const shortened = { ...day, lifts: day.lifts.map((l,i) => i === 3 ? { ...l, reps: 20, edited: true } : l) };
  assert.equal(progression(updateDay(challenge, day.date, 3, shortened), day.date, 3, 3)?.target, 25);
  const suggestion = progression(challenge, day.date, 3, 3)!;
  assert.equal(suggestion.target, 35);
  assert.equal(challenge.days[10].lifts[3].reps, 30);
  assert.equal(challenge.plan[4][3].reps, 30);
  const accepted = suggestion.apply();
  assert.equal(accepted.days[3], day);
  assert.equal(accepted.days[10].lifts[3].reps, 35);
  assert.equal(accepted.days[10].lifts[3].done, undefined);
  assert.equal(accepted.days[10].lifts[0], challenge.days[10].lifts[0]);
  assert.equal(accepted.plan[4][3].reps, 35);
  assert.equal(progression(accepted, day.date, 3, 3), undefined);
  assert.equal(progression(challenge, challenge.days[4].date, 3, 3), undefined);
  assert.equal(progression({ ...challenge, pausedOn: day.date }, day.date, 3, 3), undefined);
  assert.equal(suggestedTarget({ ...day.lifts[3], feedback: 'Too Hard' }), 25);
  assert.equal(suggestedTarget({ ...day.lifts[0], feedback: 'Just Right' }), 10);
  assert.equal(suggestedTarget({ ...day.lifts[0], feedback: 'Too Easy' }), 11);
  assert.equal(suggestedTarget({ ...day.lifts[0], feedback: 'Too Easy', reps: 12 }), undefined);
  assert.equal(suggestedTarget({ ...day.lifts[3], substitute: 'Stretch' }), undefined);
  assert.equal(suggestedTarget({ ...day.lifts[3], skipped: true }), undefined);
});

test('v2 migration preserves recorded sessions, custom settings, habits and the 100-day calendar', async () => {
  const { sessionName } = await import('../src/utils/challenge');
  const oldPlan = [0,5,1,3,4,6,0].map(w => first.plan[w].map(l => ({ ...l, sets: 2, reps: 10, range: true })));
  oldPlan[2][0] = { ...oldPlan[2][0], reps: 9, range: false };
  const saved = startChallenge(start, oldPlan);
  saved.schedule = 2;
  saved.days.forEach(d => delete d.lightSession);
  saved.days[0] = finish(saved.days[0]);
  saved.days[1].water = true;
  const next = upgradeSchedule(saved,start);
  assert.equal(next.days.length, 100);
  assert.equal(next.days[0],saved.days[0]);
  assert.equal(sessionName(next.days[0]),'Chest & Triceps');
  assert.equal(next.days[1].water,true);
  assert.equal(next.days[7].lifts[0].reps,9);
  assert.equal(next.days[3].lifts[3].reps,30);
  assert.deepEqual(next.days.slice(7,14).map(sessionName),['Back & Biceps','Light technique & mobility','Rest','Legs & Core','Chest & Triceps','Shoulders & Traps','Rest']);
  assert.deepEqual(workoutHistory(next.days),workoutHistory(saved.days));
  assert.equal(upgradeSchedule(next,start),next);
});

test('version 2 upgrades only untouched defaults and keeps workout records', async () => {
  const { upgradeSchedule } = await import('../src/utils/challenge');
  const custom = [{ name: 'My row', sets: 1, reps: 8, custom: true }];
  const p = first.plan;
  const saved = startChallenge(start, [[], p[5], p[1], [], custom, p[6], []]);
  saved.schedule = 2;
  saved.days[0] = finish(saved.days[0]);
  saved.days[1] = finish(saved.days[1]);
  const upgraded = upgradeSchedule(saved, saved.days[1].date);
  assert.deepEqual(workoutHistory(upgraded.days), workoutHistory(saved.days));
  assert.deepEqual(upgraded.plan, [[], p[1], [], [], custom, p[5], p[6]]);
  assert.deepEqual(upgraded.days[8].lifts, []);
  assert.equal(upgradeSchedule(upgraded, start), upgraded);
});

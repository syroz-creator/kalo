import { addDaysToKey, parseDateKey } from './date';
import { kgToLbs, lbsToKg } from './calculator';

export type Unit = 'kg' | 'lb';
// Keep the existing per-set number in saved plans. Its unit depends on the exercise.
export function isPlank(lift: Exercise & { substitute?: string }) {
  return !lift.custom && !lift.substitute && lift.name === 'Planks';
}

export type Exercise = { name: string; sets: number; reps: number; custom?: boolean; range?: boolean };
export const difficulties = ['Too Easy', 'Just Right', 'Too Hard'] as const;
export type Difficulty = typeof difficulties[number];
export type Lift = Exercise & { feedback?: Difficulty; edited?: boolean; done?: boolean; skipped?: boolean; substitute?: string; weight?: { amount: number; unit: Unit } };
export const habits = ['meals', 'water', 'sleep'] as const;
export type ChallengeDay = {
  date: string;
  workoutDate?: string;
  lifts: Lift[];
  recovered?: boolean;
  lightSession?: boolean;
  meals?: boolean;
  water?: boolean;
  sleep?: boolean;
};
export type Challenge = {
  schedule?: 2 | 3;
  plan: Exercise[][]; // Indexed by local weekday, Sunday first. An empty list means recovery.
  days: ChallengeDay[];
  pausedOn?: string;
};

function session(...names: string[]): Exercise[] {
  return names.map(name => ({ name, sets: 2, reps: 10 }));
}

export const split = ['Rest', 'Back & Biceps', 'Light technique & mobility', 'Rest', 'Legs & Core', 'Chest & Triceps', 'Shoulders & Traps'];
export const recovery = ['Gentle stretching', 'Walking'];
export const weeklyPlan: Exercise[][] = [
  [],
  session('Bent-over dumbbell rows', 'Single-arm dumbbell rows', 'Bicep curls', 'Hammer curls'),
  [],
  [],
  session('Goblet squats', 'Romanian deadlifts', 'Calf raises', 'Planks'),
  session('Dumbbell floor press', 'Push-ups', 'Overhead triceps extensions'),
  session('Dumbbell shoulder press', 'Lateral raises', 'Dumbbell shrugs', 'Reverse flys'),
].map((day, weekday) => day.map(lift => {
  if (isPlank(lift)) return { ...lift, sets: 3, reps: 30, range: false };
  // Keep Saturday low volume after Friday's pressing. One set for duplicate patterns.
  const light = weekday === 6 || ['Hammer curls', 'Single-arm dumbbell rows', 'Push-ups'].includes(lift.name);
  return light ? { ...lift, sets: 1, reps: 8, range: false } : { ...lift, range: true };
}));

const compound = new Set(['Dumbbell floor press', 'Push-ups', 'Bent-over dumbbell rows',
  'Single-arm dumbbell rows', 'Goblet squats', 'Romanian deadlifts', 'Dumbbell shoulder press']);

export function restSeconds(lift: Lift) {
  if (isPlank(lift)) return 45;
  return lift.custom || lift.substitute || compound.has(lift.name) ? 90 : 60;
}

function oldPlank(lift: Lift) {
  return isPlank(lift) && lift.range && lift.sets === 2 && lift.reps === 10 && !lift.edited;
}

function upgradePlanks(saved: Challenge, today: string): Challenge {
  if (!saved.plan.some(rows => rows.some(oldPlank))) return saved;
  const upgrade = <T extends Lift>(lift: T) => oldPlank(lift)
    ? { ...lift, sets: 3, reps: 30, range: false } : lift;
  const plan = saved.plan.map(rows => rows.map(upgrade));
  const days = saved.days.map(day => day.date < (saved.pausedOn ?? today) || hasTrainingLog(day)
    ? day : { ...day, lifts: day.lifts.map(upgrade) });
  return { ...saved, plan, days };
}

export function sessionName(day: ChallengeDay) {
  if (!day.lifts.length) return day.lightSession ? 'Light technique & mobility' : 'Rest';
  // Match the actual session so historical workouts retain their original titles.
  const index = weeklyPlan.findIndex(rows => rows.length === day.lifts.length
    && rows.every((item, i) => item.name === day.lifts[i].name));
  return index < 0 ? 'Dumbbells' : split[index];
}

// Former Sunday-first slots. Move edited sets and reps with their exercise,
// leave custom days in place and never rewrite a recorded session.
function migrateSplit(saved: Challenge, today: string): Challenge {
  const previous = [0, 5, 1, 3, 4, 6, 0];
  const source = [0, 2, 3, 3, 4, 1, 5];
  const standard = saved.plan.map((rows, i) => {
    const expected = weeklyPlan[previous[i]];
    return rows.length === expected.length && rows.every((row,j) => !row.custom && row.name === expected[j].name);
  });
  const plan = saved.plan.map((rows, i) => {
    if (!standard[i]) return rows;
    return weeklyPlan[i].map(item => {
      const prior = saved.plan[source[i]].find(row => !row.custom && row.name === item.name);
      if (!prior || oldPlank(prior) || (prior.range && prior.sets === 2 && prior.reps === 10)) return item;
      return prior;
    });
  });
  const days = saved.days.map(day => {
    const weekday = parseDateKey(day.date).getDay();
    if (day.date < (saved.pausedOn ?? today) || hasTrainingLog(day) || !standard[weekday]) return day;
    return { ...day, ...scheduledDay(day.date, plan) };
  });
  return { ...saved, schedule: 3, plan, days };
}

// The original schedule rotated with the start date. Only replace matching defaults.
export function upgradeSchedule(saved: Challenge, today: string): Challenge {
  if (saved.schedule === 3) {
    // Early version 3 saves identified Tuesday by weekday alone.
    if (!saved.days.some(day => day.lightSession === undefined && !day.lifts.length && parseDateKey(day.date).getDay() === 2))
      return upgradePlanks(saved, today);
    const days = saved.days.map(day => day.lightSession === undefined && !day.lifts.length && parseDateKey(day.date).getDay() === 2
      ? { ...day, lightSession: true } : day);
    return upgradePlanks({ ...saved, days }, today);
  }
  if (saved.schedule === 2) return migrateSplit(saved, today);
  const legacy = [
    session('Goblet squat', 'Dumbbell floor press', 'Bent-over row', 'Dead bug'), [],
    session('Dumbbell Romanian deadlift', 'Seated shoulder press', 'Hammer curl', 'Calf raise'), [],
    session('Goblet squat', 'Bent-over row', 'Dumbbell floor press', 'Glute bridge', 'Dead bug'), [], [],
  ];
  // A restart may have kept the old weekly plan but changed day one's weekday.
  let first = parseDateKey(saved.days[0].date).getDay();
  for (const [weekday, rows] of saved.plan.entries()) {
    if (!rows.length) continue;
    const offset = legacy.findIndex(original => JSON.stringify(original) === JSON.stringify(rows));
    if (offset >= 0) { first = (weekday - offset + 7) % 7; break; }
  }
  const plan = saved.plan.map((rows, i) => {
    const original = legacy[(i - first + 7) % 7];
    return JSON.stringify(rows) === JSON.stringify(original) ? weeklyPlan[i] : rows;
  });
  return { ...changePlan(saved, saved.pausedOn ?? today, plan), schedule: 3 };
}

function scheduledDay(date: string, plan: Exercise[][]): ChallengeDay {
  const weekday = parseDateKey(date).getDay();
  return { date, lifts: plan[weekday], lightSession: weekday === 2 && !plan[weekday].length };
}

export function startChallenge(today: string, plan: Exercise[][] = weeklyPlan): Challenge {
  return { schedule: 3, plan, days: Array.from({ length: 100 }, (_, i) => scheduledDay(addDaysToKey(today, i), plan)) };
}

export function currentIndex(challenge: Challenge, today: string) {
  const next = challenge.days.findIndex(day => day.date > (challenge.pausedOn ?? today));
  return next < 0 ? 99 : Math.max(0, next - 1);
}

export function isComplete(day: ChallengeDay) {
  return habits.every(key => day[key]) && (day.lifts.length ? day.lifts.every(lift => lift.done || lift.skipped) : !!day.recovered);
}

export function hasTrainingLog(day: ChallengeDay) {
  return day.recovered || day.lifts.some(lift => lift.done || lift.weight || lift.skipped || lift.substitute || lift.edited || (lift.range && lift.reps !== 10));
}

export function updateDay(challenge: Challenge, today: string, index: number, day: ChallengeDay): Challenge {
  if (challenge.pausedOn || day.date > today || challenge.days[index]?.date !== day.date) return challenge;
  const days = challenge.days.slice();
  if (day.workoutDate && !day.lifts.some(lift => lift.done)) {
    day = { ...day, workoutDate: undefined };
  }
  days[index] = day;
  return { ...challenge, days };
}

export function changePlan(challenge: Challenge, today: string, plan: Exercise[][]): Challenge {
  // Retain the exact exercise list for previous and already logged sessions.
  const days = challenge.days.map(day => day.date < today || hasTrainingLog(day)
    ? day : { ...day, ...scheduledDay(day.date, plan) });
  return { ...challenge, plan, days };
}

export function resumeChallenge(challenge: Challenge, today: string): Challenge {
  const { pausedOn, days, plan } = challenge;
  if (!pausedOn || today <= pausedOn || pausedOn > days[99].date) return { days, plan, schedule: challenge.schedule };
  const index = currentIndex(challenge, pausedOn);
  // Keep finished days on their original dates. Resume an unfinished day with its checkmarks intact.
  const first = isComplete(days[index]) ? index + 1 : index;
  return { plan, schedule: challenge.schedule, days: days.map((day, i) => {
    if (i < first) return day;
    const date = addDaysToKey(today, i - first);
    if (i === index && hasTrainingLog(day)) {
      // A workout already logged before the pause still belongs to its original date.
      const workoutDate = day.lifts.some(lift => lift.done) ? day.workoutDate ?? day.date : undefined;
      return { ...day, date, workoutDate };
    }
    return { ...day, ...scheduledDay(date, plan) };
  }) };
}

export function displayWeight(lift: Lift, unit: Unit) {
  const weight = lift.weight;
  if (!weight || weight.unit === unit) return weight?.amount;
  return unit === 'kg' ? lbsToKg(weight.amount) : kgToLbs(weight.amount);
}

function recordedLift(lift: Lift): Lift {
  return lift.substitute ? { ...lift, name: lift.substitute, custom: true } : lift;
}

export function workoutHistory(days: ChallengeDay[]) {
  return days.map((day, index) => ({ index, date: day.workoutDate ?? day.date, lifts: day.lifts.filter(lift => lift.done).map(recordedLift) }))
    .filter(entry => entry.lifts.length).reverse();
}

export function strengthHistory(days: ChallengeDay[], unit: Unit) {
  const series = new Map<string, { date: string; amount: number; sets: number; reps: number; timed?: boolean }[]>();
  for (const day of days) {
    for (const original of day.lifts) {
      const lift = recordedLift(original);
      const amount = displayWeight(lift, unit);
      if (!lift.done || amount === undefined) continue;
      const points = series.get(lift.name) ?? [];
      points.push({ date: day.workoutDate ?? day.date, amount, sets: lift.sets, reps: lift.reps, ...(isPlank(lift) && { timed: true }) });
      series.set(lift.name, points);
    }
  }
  return series;
}


// Only propose a single small change. Never increase load, sets or frequency.
export function suggestedTarget(lift: Lift) {
  if (!lift.done || lift.skipped || lift.substitute || !lift.feedback) return;
  const timed = isPlank(lift);
  if (lift.feedback === 'Just Right') return lift.reps;
  if (lift.feedback === 'Too Hard') return Math.max(1, lift.reps - (timed ? 5 : 1));
  const next = lift.reps + (timed ? 5 : 1);
  return next <= (timed ? 45 : 12) ? next : undefined;
}

// An approval changes only the matching weekly slot and future untouched sessions.
export function progression(challenge: Challenge, today: string, index: number, slot: number) {
  const day = challenge.days[index];
  if (challenge.pausedOn || !day || day.date !== today || day.workoutDate) return;
  const lift = day.lifts[slot];
  if (!lift) return;
  const target = suggestedTarget(lift);
  const weekday = parseDateKey(today).getDay();
  const planned = challenge.plan[weekday][slot];
  if (!target || !planned || planned.name !== lift.name || !!planned.custom !== !!lift.custom
    || (planned.reps === target && !planned.range)
    || (lift.feedback === 'Too Hard' && target > planned.reps)) return;
  const future = (d: ChallengeDay) => d.date > today && parseDateKey(d.date).getDay() === weekday
    && !hasTrainingLog(d) && d.lifts[slot]?.name === planned.name;
  if (!challenge.days.some(future)) return;
  const apply = (): Challenge => {
    const updated = { ...planned, reps: target, range: false };
    const plan = challenge.plan.map((rows, w) => w !== weekday ? rows :
      rows.map((row, i) => i === slot ? updated : row));
    const days = challenge.days.map(d => !future(d) ? d : { ...d,
      lifts: d.lifts.map((row, i) => i === slot ? { ...row, reps: target, range: false } : row) });
    return { ...challenge, plan, days };
  }
  return { target, apply };
}

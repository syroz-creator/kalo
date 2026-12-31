import { addDaysToKey, parseDateKey } from './date';
import { kgToLbs, lbsToKg } from './calculator';

export type Unit = 'kg' | 'lb';
// Keep the existing per-set number in saved plans. Its unit depends on the exercise.
export function isPlank(lift: Exercise & { substitute?: string }) {
  return !lift.custom && !lift.substitute && lift.name === 'Planks';
}

export type Exercise = { name: string; sets: number; reps: number; custom?: boolean; range?: boolean };
export type Lift = Exercise & { done?: boolean; skipped?: boolean; substitute?: string; weight?: { amount: number; unit: Unit } };
export const habits = ['meals', 'water', 'sleep'] as const;
export type ChallengeDay = {
  date: string;
  workoutDate?: string;
  lifts: Lift[];
  recovered?: boolean;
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
const previousPlan = [
  [],
  session('Dumbbell floor press', 'Push-ups', 'Overhead triceps extensions'),
  session('Bent-over dumbbell rows', 'Single-arm dumbbell rows', 'Bicep curls', 'Hammer curls'),
  [],
  session('Goblet squats', 'Romanian deadlifts', 'Calf raises', 'Planks'),
  session('Dumbbell shoulder press', 'Lateral raises', 'Dumbbell shrugs', 'Reverse flys'),
  [],
].map(day => day.map(lift => ({ ...lift, range: true })));

export const weeklyPlan = [[], previousPlan[2], [], [], previousPlan[4], previousPlan[1], previousPlan[5]];

export function sessionName(day: ChallengeDay) {
  const weekday = parseDateKey(day.date).getDay();
  if (!day.lifts.length) return weekday === 2 ? split[2] : 'Rest';
  const expected = weeklyPlan[weekday];
  return expected.length === day.lifts.length && expected.every((item, i) => item.name === day.lifts[i].name)
    ? split[weekday] : 'Dumbbells';
}

// The original schedule rotated with the start date. Only replace matching defaults.
export function upgradeSchedule(saved: Challenge, today: string): Challenge {
  if (saved.schedule === 3) return saved;
  if (saved.schedule === 2) {
    const plan = saved.plan.map((rows, i) =>
      JSON.stringify(rows) === JSON.stringify(previousPlan[i]) ? weeklyPlan[i] : rows);
    return { ...changePlan(saved, saved.pausedOn ?? today, plan), schedule: 3 };
  }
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
  return { date, lifts: plan[parseDateKey(date).getDay()] };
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
  return day.recovered || day.lifts.some(lift => lift.done || lift.weight || lift.skipped || lift.substitute || ((lift.range || isPlank(lift)) && lift.reps !== 10));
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

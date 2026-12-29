import { addDaysToKey, parseDateKey } from './date';
import { kgToLbs, lbsToKg } from './calculator';

export type Unit = 'kg' | 'lb';
export type Exercise = { name: string; sets: number; reps: number; custom?: boolean };
export type Lift = Exercise & { done?: boolean; weight?: { amount: number; unit: Unit } };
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
  plan: Exercise[][]; // Indexed by local weekday, Sunday first. An empty list means recovery.
  days: ChallengeDay[];
  pausedOn?: string;
};

function session(...names: string[]): Exercise[] {
  return names.map(name => ({ name, sets: 2, reps: 10 }));
}

function defaultPlan(start: string) {
  const plan = Array.from({ length: 7 }, (): Exercise[] => []);
  const first = parseDateKey(start).getDay();
  plan[first] = session('Goblet squat', 'Dumbbell floor press', 'Bent-over row', 'Dead bug');
  plan[(first + 2) % 7] = session('Dumbbell Romanian deadlift', 'Seated shoulder press', 'Hammer curl', 'Calf raise');
  plan[(first + 4) % 7] = session('Goblet squat', 'Bent-over row', 'Dumbbell floor press', 'Glute bridge', 'Dead bug');
  return plan;
}

function scheduledDay(date: string, plan: Exercise[][]): ChallengeDay {
  return { date, lifts: plan[parseDateKey(date).getDay()] };
}

export function startChallenge(today: string, plan = defaultPlan(today)): Challenge {
  return { plan, days: Array.from({ length: 100 }, (_, i) => scheduledDay(addDaysToKey(today, i), plan)) };
}

export function currentIndex(challenge: Challenge, today: string) {
  const next = challenge.days.findIndex(day => day.date > (challenge.pausedOn ?? today));
  return next < 0 ? 99 : Math.max(0, next - 1);
}

export function isComplete(day: ChallengeDay) {
  return habits.every(key => day[key]) && (day.lifts.length ? day.lifts.every(lift => lift.done) : !!day.recovered);
}

export function hasTrainingLog(day: ChallengeDay) {
  return day.recovered || day.lifts.some(lift => lift.done || lift.weight);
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
  if (!pausedOn || today <= pausedOn || pausedOn > days[99].date) return { days, plan };
  const index = currentIndex(challenge, pausedOn);
  // Keep finished days on their original dates. Resume an unfinished day with its checkmarks intact.
  const first = isComplete(days[index]) ? index + 1 : index;
  return { plan, days: days.map((day, i) => {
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

export function workoutHistory(days: ChallengeDay[]) {
  return days.map((day, index) => ({ index, date: day.workoutDate ?? day.date, lifts: day.lifts.filter(lift => lift.done) }))
    .filter(entry => entry.lifts.length).reverse();
}

export function strengthHistory(days: ChallengeDay[], unit: Unit) {
  const series = new Map<string, { date: string; amount: number; sets: number; reps: number }[]>();
  for (const day of days) {
    for (const lift of day.lifts) {
      const amount = displayWeight(lift, unit);
      if (!lift.done || amount === undefined) continue;
      const points = series.get(lift.name) ?? [];
      points.push({ date: day.workoutDate ?? day.date, amount, sets: lift.sets, reps: lift.reps });
      series.set(lift.name, points);
    }
  }
  return series;
}

import type { Challenge, ChallengeDay, Lift } from '../utils/challenge';
import { difficulties, habits } from '../utils/challenge';
import { formatDateKey, parseDateKey } from '../utils/date';

export const challengeKey = 'kalo_100_day_challenge_v1';

function validDate(date: string) {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) && formatDateKey(parseDateKey(date)) === date;
}

function validLifts(lifts: Lift[]) {
  return Array.isArray(lifts) && lifts.every(lift => lift && typeof lift.name === 'string' && lift.name.trim()
    && Number.isInteger(lift.sets) && lift.sets > 0 && Number.isInteger(lift.reps) && lift.reps > 0
    && (lift.feedback === undefined || difficulties.includes(lift.feedback))
    && (lift.edited === undefined || typeof lift.edited === 'boolean')
    && (lift.skipped === undefined || typeof lift.skipped === 'boolean')
    && (lift.substitute === undefined || typeof lift.substitute === 'string')
    && (lift.done === undefined || typeof lift.done === 'boolean')
    && (lift.weight === undefined || (Number.isFinite(lift.weight?.amount) && lift.weight.amount > 0
      && ['kg', 'lb'].includes(lift.weight.unit))));
}

function validDay(day: ChallengeDay, i: number, days: ChallengeDay[]) {
  return day && validDate(day.date) && (!i || day.date > days[i - 1].date) && validLifts(day.lifts)
    && (day.workoutDate === undefined || (validDate(day.workoutDate) && day.workoutDate <= day.date))
    && (['recovered', 'lightSession', ...habits] as const).every(key => day[key] === undefined || typeof day[key] === 'boolean');
}

export function loadChallenge(): Challenge | null {
  const raw = localStorage.getItem(challengeKey);
  if (raw === null) return null;
  const data = JSON.parse(raw);
  if (!Array.isArray(data?.days) || data.days.length !== 100 || !data.days.every(validDay)
    || !Array.isArray(data.plan) || data.plan.length !== 7 || !data.plan.every(validLifts)
    || (data.pausedOn !== undefined && !validDate(data.pausedOn))) throw new Error('Invalid challenge data');
  return data;
}

export function saveChallenge(previous: Challenge | null, next: Challenge) {
  // Decline stale writes if a second window has changed or restarted this challenge.
  if (localStorage.getItem(challengeKey) !== (previous && JSON.stringify(previous))) throw new Error('Challenge changed');
  localStorage.setItem(challengeKey, JSON.stringify(next));
}

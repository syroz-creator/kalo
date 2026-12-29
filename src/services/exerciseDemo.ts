import { withRequestDeadline } from './requestDeadline';

// Stable V1 identifiers only. Resolve rotating media URLs when a guide opens.
// Pin the reviewed variant, since similarly named exercises can use different equipment.
type Match = [id: string, movement: string, equipment: 'dumbbell' | 'bodyweight'];
export const demoMatches = new Map<string, Match | null>([
  ['Dumbbell floor press', null],
  ['Push-ups', ['I4hDWkc', 'push-up', 'bodyweight']],
  ['Overhead triceps extensions', ['PdmaD0N', 'dumbbell standing triceps extension', 'dumbbell']],
  ['Bent-over dumbbell rows', ['BJ0Hz5L', 'dumbbell bent over row', 'dumbbell']],
  ['Single-arm dumbbell rows', ['C0MA9bC', 'dumbbell single-arm bent-over row', 'dumbbell']],
  ['Bicep curls', ['3s4NnTh', 'dumbbell standing biceps curl', 'dumbbell']],
  ['Hammer curls', ['2NpxjC1', 'dumbbell hammer curl', 'dumbbell']],
  ['Gentle stretching', ['xifhB5W', 'rear deltoid stretch', 'bodyweight']],
  ['Walking', null],
  ['Goblet squats', ['yn8yg1r', 'dumbbell goblet squat', 'dumbbell']],
  ['Romanian deadlifts', ['rR0LJzx', 'dumbbell romanian deadlift', 'dumbbell']],
  ['Calf raises', ['dPmaUaU', 'dumbbell standing calf raise', 'dumbbell']],
  ['Planks', null],
  ['Dumbbell shoulder press', ['A6wtbuL', 'dumbbell standing overhead press', 'dumbbell']],
  ['Lateral raises', ['DsgkuIt', 'dumbbell lateral raise', 'dumbbell']],
  ['Dumbbell shrugs', ['NJzBsGJ', 'dumbbell shrug', 'dumbbell']],
  ['Reverse flys', ['v1qBec9', 'dumbbell rear lateral raise', 'dumbbell']],
]);

// A small burst for opening a workout, then one request per four seconds.
// Store only timing information, never responses, GIFs or media URLs.
let allowance = 6;
let last = Date.now();
let blockedUntil = 0;

export async function exerciseDemo(name: string, signal: AbortSignal): Promise<string | null> {
  const match = demoMatches.get(name);
  const now = Date.now();
  if (!match || signal.aborted || now < blockedUntil) return null;
  allowance = Math.min(6, allowance + Math.max(0, now - last) / 4000);
  last = now;
  if (allowance < 1) return null;
  allowance--;
  const [id, movement, equipment] = match;
  return withRequestDeadline(async requestSignal => {
    const response = await fetch(`https://oss.exercisedb.dev/api/v1/exercises/${id}`, {
      cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', signal: requestSignal,
    });
    if (response.status === 429) {
      const retry = response.headers.get('Retry-After');
      const until = retry && /^\d+$/.test(retry) ? Date.now() + Number(retry) * 1000 : Date.parse(retry ?? '');
      blockedUntil = Math.max(blockedUntil, Date.now() + 60000, until || 0);
    }
    if (!response.ok) return null;
    const { success, data } = await response.json();
    if (!success || data?.exerciseId !== id || data.name?.toLowerCase() !== movement
      || data.equipments?.length !== 1 || data.equipments[0] !== equipment) return null;
    const url = new URL(data.gifUrl);
    return url.origin === 'https://static.exercisedb.dev' && url.pathname.endsWith('.gif') ? url.href : null;
  }, 10000, signal);
}

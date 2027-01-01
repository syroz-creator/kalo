import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Droplets, Dumbbell, Ellipsis, Leaf, Moon, Pause, Pencil, Play, RotateCcw, Trophy, Utensils, X } from 'lucide-react';
import { getLocale, t } from '../i18n';
import { challengeKey, loadChallenge, saveChallenge } from '../services/challenge';
import { difficulties, progression, restSeconds, isPlank, changePlan, currentIndex, displayWeight, habits, isComplete, resumeChallenge, startChallenge,
  strengthHistory, updateDay, workoutHistory, upgradeSchedule, sessionName, recovery, type Challenge, type ChallengeDay, type Unit } from '../utils/challenge';
import { parseDateKey } from '../utils/date';
import { useDialogFocus } from '../utils/useDialogFocus';
import { ExerciseGuide } from './ExerciseGuide';
import { ChallengeJournal } from './ChallengeJournal';
import { ChallengePlan, exerciseTitle } from './ChallengePlan';

const views = ['Day plan', 'Calendar', 'History'] as const;
const habitLabels = {
  meals: { icon: Utensils, label: 'Ate regular meals' },
  water: { icon: Droplets, label: 'Drank water throughout the day' },
  sleep: { icon: Moon, label: 'Got enough sleep' },
};
function shortDate(key: string) {
  return parseDateKey(key).toLocaleDateString(getLocale(), { weekday: 'short', month: 'short', day: 'numeric' });
}
function readSaved() {
  try { return loadChallenge(); } catch { return undefined; }
}

type DayProps = { proposal: (i: number) => ReturnType<typeof progression>; approve: (c: Challenge) => void; day: ChallengeDay; disabled: boolean; unit: Unit; onChange: (day: ChallengeDay) => void };

function SetTimer({ seconds, rest = false }: { seconds: number; rest?: boolean }) {
  const [left, setLeft] = useState(seconds);
  const [end, setEnd] = useState<number | null>(null);
  useEffect(() => {
    if (end === null) return;
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(remaining);
      if (!remaining) setEnd(null);
    }, 100);
    return () => window.clearInterval(timer);
  }, [end]);
  return <div className="challenge-line">
    <strong role="timer">{t('{seconds} sec', { seconds: left })}</strong>
    <button type="button" className="challenge-link" onClick={() => {
      if (end !== null) { setEnd(null); return; }
      setLeft(left || seconds);
      setEnd(Date.now() + (left || seconds) * 1000);
    }}>{end !== null ? t(rest ? 'Pause rest' : 'Pause hold') : left && left < seconds ? t(rest ? 'Resume rest' : 'Resume hold') : t(rest ? 'Start rest' : 'Start hold')}</button>
    <button type="button" className="challenge-link" onClick={() => {
      setEnd(null); setLeft(seconds);
    }}>{t('Reset timer')}</button>
  </div>;
}

function DayChecklist({ day, disabled, unit, onChange, proposal, approve }: DayProps) {
  const training = !!day.lifts.length;
  function patchLift(index: number, patch: Partial<ChallengeDay['lifts'][number]>) {
    onChange({ ...day, lifts: day.lifts.map((lift, i) => index === i ? { ...lift, ...patch } : lift) });
  }

  return <fieldset disabled={disabled} className="challenge-checklist">
    <div className="challenge-line">
      <h3>{training ? <Dumbbell size={18} /> : <Leaf size={18} />}{t(sessionName(day))}</h3>
      {training && <small>{t('Weight ({unit}), optional', { unit: t(unit) })}</small>}
    </div>
    {training && <p className="challenge-note">{t('Warm up with 5 minutes of easy walking, arm circles and unweighted practice. Use the two 6 kg dumbbells only when comfortable, or go lighter or use bodyweight.')}
      {' '}{t('Stop if you feel pain or exhaustion.')}
      {sessionName(day) === 'Shoulders & Traps' && <> {t('After chest day, keep shoulders light. Skip pressing or rest today if your shoulders are tired.')}</>}
    </p>}
    {training ? <>
      {day.lifts.map((lift, i) => {
        const suggestion = proposal(i);
        const timed = isPlank(lift);
        return <div key={i}>
          <div className="challenge-row">
            <label>
              <input type="checkbox" checked={!!lift.done} onChange={event => patchLift(i, { done: event.target.checked, skipped: false, feedback: undefined })} />
              <span><bdi>{lift.substitute || exerciseTitle(lift)}</bdi><small>{lift.skipped ? t('Skipped') : isPlank(lift) ? t('{sets} sets × {seconds} sec', { sets: lift.sets, seconds: lift.reps }) : t('{sets} sets × {reps} reps', { sets: lift.sets, reps: lift.range ? '8–12' : lift.reps })}</small>
                {!lift.skipped && lift.sets > 1 && <small>{t('Rest {seconds} sec between sets', { seconds: restSeconds(lift) })}</small>}
              </span>
            </label>
            <input disabled={lift.skipped} type="number" inputMode="decimal" min="0" step="any" placeholder="—"
              aria-label={t('{name} weight ({unit})', { name: lift.substitute || exerciseTitle(lift), unit: t(unit) })}
              defaultValue={displayWeight(lift, unit) ?? ''} onChange={event => {
                const amount = event.target.valueAsNumber;
                patchLift(i, { weight: amount > 0 && Number.isFinite(amount) ? { amount, unit } : undefined });
              }} onBlur={event => { if (!(event.target.valueAsNumber > 0)) event.target.value = ''; }} />
          </div>
          {isPlank(lift) && !disabled && !lift.skipped && <SetTimer key={lift.reps} seconds={lift.reps} />}
          {lift.done && <fieldset className="meal-segments">
            <legend>{t('How did it feel?')}</legend>
            <div>{difficulties.map(value => <button type="button" key={value}
              className={lift.feedback === value ? 'is-selected' : ''} aria-pressed={lift.feedback === value}
              onClick={() => patchLift(i, { feedback: value })}>{t(value)}</button>)}</div>
            {lift.feedback === 'Too Hard' && <p className="challenge-note">{t('Rest and use an easier variation next time. Stop for pain or exhaustion.')}</p>}
            {lift.feedback === 'Just Right' && <p className="challenge-note">{t('Keep this pace while it feels comfortable.')}</p>}
            {lift.feedback === 'Too Easy' && <p className="challenge-note">{t('Only progress when rested, pain-free and in control.')}</p>}
            {suggestion && <button type="button" className="challenge-link" onClick={() => approve(suggestion.apply())}>
              {t(timed ? 'Use {target} sec per hold in future sessions' : 'Use {target} reps per set in future sessions', { target: suggestion.target })}
            </button>}
          </fieldset>}
          <details className="exercise-info">
            <summary>{t('Guide & options')}</summary>
            {!lift.custom && <ExerciseGuide name={lift.name} />}
            <label className="app-field">{t('Substitute for {name}', { name: exerciseTitle(lift) })}
              <input type="text" maxLength={80} dir="auto" disabled={lift.done || lift.skipped}
                value={lift.substitute ?? ''} onChange={event => patchLift(i, { substitute: event.target.value.trimStart() })} />
            </label>
            <label className="app-field">{t('Sets')}
              <input type="number" min="1" max="99" inputMode="numeric" defaultValue={lift.sets}
                onChange={event => { if (event.target.value && event.target.validity.valid) patchLift(i, { sets: event.target.valueAsNumber, edited: true }); }}
                onBlur={event => { event.target.value = String(lift.sets); }} />
            </label>
            <label className="app-field">{timed ? t('Seconds per hold') : t('Reps per set')}
              <input type="number" min="1" max="999" inputMode="numeric" defaultValue={lift.reps}
                onChange={event => { if (event.target.value && event.target.validity.valid) patchLift(i, { reps: event.target.valueAsNumber, edited: true, range: false }); }}
                onBlur={event => { event.target.value = String(lift.reps); }} />
            </label>
            {lift.sets > 1 && !disabled && !lift.skipped && <SetTimer rest key={restSeconds(lift)} seconds={restSeconds(lift)} />}
            <button type="button" className="challenge-link" aria-pressed={!!lift.skipped} disabled={lift.done}
              onClick={() => patchLift(i, { skipped: !lift.skipped })}>{lift.skipped ? t('Undo skip') : t('Skip exercise')}</button>
          </details>
        </div>;
      })}
      <p className="challenge-note">{t('Keep 2–3 reps in reserve. Rest 90 seconds between exercises or longer if needed. Take an extra day off when needed. Practice with a qualified coach.')}</p>
    </> : <>
      {day.lightSession && <p className="challenge-note">{t('Walk easily for 5 minutes. Without weights, practice 6 slow squats and 6 hip hinges. Rest 30–60 seconds between movements. Finish with 6 shoulder circles each way and a gentle 15-second stretch per side. Rest instead if sore or tired.')}</p>}
      {day.lightSession && recovery.map(name => <details className="exercise-info" key={name}>
        <summary>{t(name)}</summary><ExerciseGuide name={name} />
      </details>)}
      <div className="challenge-row"><label>
      <input type="checkbox" checked={!!day.recovered} onChange={event => onChange({ ...day, recovered: event.target.checked })} />
      <span>{day.lightSession ? t('Finished light practice or rested') : t('Took time to recover')}</span>
    </label></div></>}
    <h3>{t('Daily habits')}</h3>
    {habits.map(key => {
      const { icon: Icon, label } = habitLabels[key];
      return <div key={key} className="challenge-row"><label>
        <Icon className={`challenge-${key}`} size={18} /><span>{t(label)}</span>
        <input type="checkbox" checked={!!day[key]} onChange={event => onChange({ ...day, [key]: event.target.checked })} />
      </label></div>;
    })}
    <p className="challenge-note" role="status">{isComplete(day) ? t('Day complete') : t('Check all items to complete this day.')}</p>
  </fieldset>;
}

function History({ days, unit, select }: { days: ChallengeDay[]; unit: Unit; select: (i: number) => void }) {
  const history = workoutHistory(days);
  const series = strengthHistory(days, unit);
  const [selected, setSelected] = useState('');
  const name = series.has(selected) ? selected : Array.from(series.keys())[0];
  const points = series.get(name) ?? [];
  const max = Math.max(...points.map(point => point.amount));
  const titles = new Map(history.flatMap(item => item.lifts.map(lift => [lift.name, exerciseTitle(lift)] as const)));
  return <section className="challenge-history">
    <ChallengeJournal />
    <h2>{t('Strength progression')}</h2>
    {points.length ? <>
      <label className="app-field">{t('Exercise')}
        <select value={name} onChange={event => setSelected(event.target.value)}>
          {Array.from(series.keys(), key => <option key={key} value={key}>{titles.get(key)}</option>)}
        </select>
      </label>
      <div className="calorie-trend__chart">
        {points.map((point, i) => <div className={i === points.length - 1 ? 'is-selected' : ''} key={i}>
          <small>{shortDate(point.date)}<br />{point.sets} × {point.timed ? t('{seconds} sec', { seconds: point.reps }) : point.reps}</small>
          <div className="calorie-trend__track"><span style={{ width: `${100 * point.amount / max}%` }} /></div>
          <strong>{point.amount} {t(unit)}</strong>
        </div>)}
      </div>
    </> : <p className="challenge-note">{t('Enter a weight and check off an exercise to track it here.')}</p>}
    <h2>{t('Workout history')}</h2>
    {!history.length && <p className="challenge-note">{t('No workouts logged yet')}</p>}
    {history.map(entry => <button className="workout-row" type="button" key={entry.date} onClick={() => select(entry.index)}>
      <Dumbbell size={20} /><span className="workout-row__copy">
        <strong>{t('Day {day}', { day: entry.index + 1 })} · {shortDate(entry.date)}</strong>
        {entry.lifts.map((lift, i) => <small key={i}><bdi>{exerciseTitle(lift)}</bdi> · {lift.sets} × {isPlank(lift) ? t('{seconds} sec', { seconds: lift.reps }) : lift.reps}
          {lift.feedback && <> · {t(lift.feedback)}</>}
          {lift.weight && <> · {displayWeight(lift, unit)} {t(unit)}</>}</small>)}
      </span><ChevronRight size={17} />
    </button>)}
  </section>;
}

function Controls({ paused, onClose, onToggle, restart, finished, failed }: {
  paused: boolean; onClose: () => void; onToggle: () => void; restart: () => void; finished: boolean; failed: boolean;
}) {
  const [confirm, setConfirm] = useState(false);
  const ref = useDialogFocus<HTMLDivElement>(true, onClose);
  return <div className="workout-overlay" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div className="workout-dialog" role="dialog" aria-modal="true" aria-labelledby="challenge-options" ref={ref}>
      <header><h2 id="challenge-options">{confirm ? t('Restart challenge?') : t('Challenge options')}</h2>
        <button type="button" className="icon-command" aria-label={t('Close')} onClick={onClose}><X size={21} /></button>
      </header>
      {confirm ? <>
        <p className="challenge-note">{t('This clears challenge checklists and strength history. Your weekly plan and other Kalo data stay saved.')}</p>
        <button className="primary-command" type="button" onClick={restart}>{t('Restart challenge')}</button>
        <button className="challenge-link" type="button" onClick={onClose}>{t('Cancel')}</button>
      </> : <>
        {!finished && <button type="button" className="settings-row" onClick={onToggle}>
          {paused ? <Play size={20} /> : <Pause size={20} />}{paused ? t('Resume challenge') : t('Pause challenge')}
        </button>}
        <button type="button" className="settings-row" onClick={() => setConfirm(true)}>
          <RotateCcw size={20} />{t('Restart challenge')}
        </button>
      </>}
      {failed && <p role="alert">{t('Could not save. Check device storage and try again.')}</p>}
    </div>
  </div>;
}

export function ChallengeTab({ today, unit }: { today: string; unit: Unit }) {
  const [saved, setSaved] = useState(readSaved);
  const preview = useMemo(() => startChallenge(today), [today]);
  const challenge = useMemo(() => saved ? upgradeSchedule(saved, today) : preview, [saved, today, preview]);
  const { days, pausedOn, plan } = challenge;
  const [view, setView] = useState<typeof views[number]>('Day plan');
  const [selected, setSelected] = useState<number | null>(null);
  const [dialog, setDialog] = useState<'options' | 'plan' | null>(null);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const current = currentIndex(challenge, today);
  const index = selected ?? current;
  const day = days[index];
  const completed = days.filter(isComplete).length;
  const week = Math.floor(index / 7);
  const full = view === 'Calendar';
  const offset = full ? 0 : week * 7;

  useEffect(() => {
    const reload = (event: StorageEvent) => {
      if (event.key && event.key !== challengeKey) return;
      setSaved(readSaved());
      setRevision(n => n + 1);
      setDialog(null);
      setFailed(false);
    };
    window.addEventListener('storage', reload);
    return () => window.removeEventListener('storage', reload);
  }, []);

  function select(i: number) {
    setSelected(i === current ? null : i);
    setView('Day plan');
  }
  function commit(next: Challenge) {
    if (saved === undefined) return false;
    try {
      saveChallenge(saved, next);
      setSaved(next);
      setFailed(false);
      setDialog(null);
      return true;
    } catch {
      setFailed(true);
      setRevision(n => n + 1);
      return false;
    }
  }
  function begin() {
    if (commit(saved ? startChallenge(today, plan) : preview)) {
      setSelected(null);
      setView('Day plan');
      setRevision(n => n + 1);
    }
  }
  function togglePause() {
    if (commit(pausedOn ? resumeChallenge(challenge, today) : { ...challenge, pausedOn: today })) {
      setSelected(null);
      setView('Day plan');
    }
  }
  return <>
    <div className="app-scroll challenge-page" inert={!!dialog}>
      <header className="progress-heading"><h1>{t('100 Day Challenge')}</h1>
        {saved && <button type="button" className="icon-command" aria-label={t('Challenge options')} onClick={() => setDialog('options')}><Ellipsis /></button>}
      </header>
      <div className="challenge-line challenge-count">
        <span><strong>{completed}</strong> {t('of 100 days complete')}</span><Trophy size={26} />
      </div>
      <div className="journal-energy" role="progressbar" aria-label={t('Completed days')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={completed}>
        <span style={{ width: `${completed}%` }} />
      </div>
      {saved === undefined ? <p role="alert">{t('Unable to open your saved challenge. Your data has not been replaced.')}</p>
        : !saved ? <button type="button" className="primary-command" onClick={begin}><Play size={17} />{t('Start challenge')}</button>
        : pausedOn ? <button type="button" className="primary-command" onClick={togglePause}><Play size={17} />{t('Resume challenge')}</button>
        : completed === 100 && <p role="status">{t('Challenge complete')}</p>}
      {failed && !dialog && <p role="alert">{t('Could not save. Check device storage and try again.')}</p>}
      <fieldset className="meal-segments"><legend className="sr-only">{t('100 Day Challenge')}</legend><div>
        {views.map(item => <button type="button" key={item} aria-pressed={item === view}
          className={item === view ? 'is-selected' : ''} onClick={() => setView(item)}>{t(item)}</button>)}
      </div></fieldset>
      {view === 'History' ? <History days={days} select={select} unit={unit} /> : <>
        <div className="challenge-line">
          <h2>{full ? t('All 100 days') : t('Week {week}', { week: week + 1 })}</h2>
          <div className="challenge-actions">
            {(full || index !== current) && <button className="challenge-link" type="button" onClick={() => select(current)}>
              {days[current].date === today ? t('Today') : t('Day {day}', { day: current + 1 })}
            </button>}
            {!full && <>
              <button type="button" className="icon-command" aria-label={t('Previous week')} disabled={!week} onClick={() => select(offset - 7)}><ChevronLeft size={18} /></button>
              <button type="button" className="icon-command" aria-label={t('Next week')} disabled={offset + 7 >= 100} onClick={() => select(offset + 7)}><ChevronRight size={18} /></button>
            </>}
          </div>
        </div>
        {full && <div className="challenge-legend">
          <span><Check size={14} />{t('Complete')}</span><span><Dumbbell size={14} />{t('Dumbbells')}</span><span><Leaf size={14} />{t('Recovery')}</span>
        </div>}
        <div className={`challenge-grid${full ? ' challenge-grid--full' : ''}`}>
          {days.slice(offset, full ? 100 : offset + 7).map((item, n) => {
            const i = offset + n;
            const done = isComplete(item);
            const status = done ? t('Complete') : item.date > (pausedOn ?? today) ? t('Upcoming') : t('Incomplete');
            const label = [t('Day {day}', { day: i + 1 }), shortDate(item.date), t(sessionName(item)), status].join(', ');
            return <button type="button" key={i} aria-label={label} title={label} aria-pressed={index === i}
              aria-current={!pausedOn && item.date === today ? 'date' : undefined} data-complete={done} data-upcoming={item.date > (pausedOn ?? today)}
              onClick={() => select(i)}>
              {!full && <small>{parseDateKey(item.date).toLocaleDateString(getLocale(), { weekday: 'short' })}</small>}
              {i + 1}
              {done ? <Check size={15} /> : item.lifts.length ? <Dumbbell size={15} /> : <Leaf size={15} />}
            </button>;
          })}
        </div>
        {!full && <>
          <div className="challenge-line">
            <h2>{t('Day {day}', { day: index + 1 })} <small>· {shortDate(day.date)}</small></h2>
            {saved && !pausedOn && <button type="button" className="challenge-link" onClick={() => setDialog('plan')}>
              <Pencil size={14} />{t('Weekly plan')}</button>}
          </div>
          {pausedOn ? <p className="challenge-note">{t('Challenge paused')}</p> : day.date > today && <p className="challenge-note">{t('Upcoming')}</p>}
          <DayChecklist proposal={slot => progression(challenge, today, index, slot)} approve={commit} key={`${index}-${day.date}-${unit}-${revision}`} day={day} unit={unit} disabled={!saved || !!pausedOn || day.date > today}
            onChange={changed => commit(updateDay(challenge, today, index, changed))} />
          {saved && !pausedOn && day.date <= today && <ChallengeJournal key={index} day={index + 1} />}
        </>}
      </>}
    </div>
    {dialog === 'options' && <Controls paused={!!pausedOn} finished={(!pausedOn && days[99].date < today) || completed === 100}
      onClose={() => setDialog(null)} onToggle={togglePause} restart={begin} failed={failed} />}
    {dialog === 'plan' && <ChallengePlan plan={plan} weekday={parseDateKey(day.date).getDay()} failed={failed}
      onClose={() => setDialog(null)} onSave={next => { if (commit(changePlan(challenge, today, next))) setRevision(n => n + 1); }} />}
  </>;
}

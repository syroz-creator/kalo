import { useState } from 'react';
import { Dumbbell, Leaf, Plus, Trash2, X } from 'lucide-react';
import { getLocale, t } from '../i18n';
import { isPlank, type Exercise } from '../utils/challenge';
import { useDialogFocus } from '../utils/useDialogFocus';

type PlanProps = {
  plan: Exercise[][];
  weekday: number;
  onSave: (plan: Exercise[][]) => void;
  onClose: () => void;
  failed: boolean;
};

export function exerciseTitle(exercise: Exercise) {
  return exercise.custom ? exercise.name : t(exercise.name);
}

const blank = (): Exercise => ({ name: '', sets: 2, reps: 10, custom: true });

export function ChallengePlan({ plan, weekday, onSave, onClose, failed }: PlanProps) {
  const [draft, setDraft] = useState(plan);
  const [active, setActive] = useState(weekday);
  const [rest, setRest] = useState(() => plan.map(day => day.length === 0));
  const ref = useDialogFocus<HTMLFormElement>(true, onClose);
  const names = Array.from({ length: 7 }, (_, i) => new Date(2026, 0, 4 + i)); // Sunday first
  const dayName = (i: number, weekday: 'short' | 'long') => names[i].toLocaleDateString(getLocale(), { weekday });
  const exercises = draft[active];
  const replace = (rows: Exercise[]) => setDraft(draft.map((day, i) => i === active ? rows : day));
  function update(row: number, patch: Partial<Exercise>) {
    replace(exercises.map((item, i) => i === row ? { ...item, ...patch } : item));
  }
  const invalid = draft.findIndex((rows, i) => !rest[i] && rows.some(row =>
    !row.name.trim() || !Number.isInteger(row.sets) || row.sets < 1 || row.sets > 99
    || !Number.isInteger(row.reps) || row.reps < 1 || row.reps > 999));
  return <div className="workout-overlay" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <form className="workout-dialog challenge-editor" role="dialog" aria-modal="true" aria-labelledby="plan-title" ref={ref}
      onSubmit={event => {
        event.preventDefault();
        if (invalid >= 0) { setActive(invalid); return; }
        onSave(draft.map((rows, i) => rest[i] ? [] : rows.map(row => ({ ...row, name: row.name.trim() }))));
      }}>
      <header><h2 id="plan-title">{t('Weekly plan')}</h2>
        <button type="button" className="icon-command" aria-label={t('Close')} onClick={onClose}><X size={21} /></button>
      </header>
      <p className="challenge-note">{t('Choose a weekday to edit. Changes apply to unlogged workouts from today onward.')}</p>
      <div className="challenge-grid">
        {[1, 2, 3, 4, 5, 6, 0].map(i => <button type="button" key={i} aria-pressed={i === active}
          aria-label={dayName(i, 'long')} onClick={() => setActive(i)}>
          {dayName(i, 'short')}{rest[i] ? <Leaf size={15} /> : <Dumbbell size={15} />}
        </button>)}
      </div>
      <fieldset className="meal-segments"><legend>{dayName(active, 'long')}</legend><div>
        {[false, true].map(value => <button key={String(value)} type="button" aria-pressed={value === rest[active]}
          className={value === rest[active] ? 'is-selected' : ''} onClick={() => {
            if (!value && !exercises.length) replace([blank()]);
            setRest(rest.map((item, i) => i === active ? value : item));
          }}>{value ? (active === 2 ? t('Light technique & mobility') : t('Rest & recovery')) : t('Dumbbells')}</button>)}
      </div></fieldset>
      {!rest[active] && <>
        {exercises.map((item, row) => <div className="challenge-fields" key={row}>
          <label className="app-field">{t('Exercise')}
            <input required maxLength={80} value={exerciseTitle(item)} dir="auto"
              onChange={event => update(row, { name: event.target.value, custom: true })} />
          </label>
          {(['sets', 'reps'] as const).map(field => <label className="app-field" key={field}>
            {field === 'sets' ? t('Sets') : isPlank(item) ? t('Seconds') : t('Reps')}
            <input type="number" inputMode="numeric" required min={1} max={field === 'sets' ? 99 : 999}
              value={item[field] || ''} onChange={event => update(row, { [field]: Number(event.target.value), ...(field === 'reps' && { range: false }) })} />
          </label>)}
          <button type="button" className="icon-command" aria-label={t('Remove {name}', { name: exerciseTitle(item) })}
            onClick={() => {
              replace(exercises.filter((_, i) => i !== row));
              if (exercises.length === 1) setRest(rest.map((item, i) => i === active || item));
            }}><Trash2 size={17} /></button>
        </div>)}
        <button type="button" className="challenge-link" onClick={() => replace([...exercises, blank()])}>
          <Plus size={16} />{t('Add exercise')}
        </button>
      </>}
      {invalid >= 0 && <p className="challenge-note" role="alert">{t('Check the exercises for {day}.', { day: dayName(invalid, 'long') })}</p>}
      {failed && <p role="alert">{t('Could not save. Check device storage and try again.')}</p>}
      <button className="primary-command" type="submit">{t('Save changes')}</button>
    </form>
  </div>;
}

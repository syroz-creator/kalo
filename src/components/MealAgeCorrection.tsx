import { useId, useState } from 'react';
import { t } from '../i18n';
import { saveProfileAge } from '../services/storage';
import { getUserErrorMessage } from '../utils/userFacingError';

export function MealAgeCorrection({ savedAge, onSaved }: { savedAge: number; onSaved: () => void }) {
  const id = useId();
  const [age, setAge] = useState(Number.isInteger(savedAge) ? String(savedAge) : '');
  const [error, setError] = useState('');
  const numericAge = Number(age);
  const valid = age.trim() !== '' && Number.isInteger(numericAge) && numericAge >= 18 && numericAge <= 100;
  const save = () => {
    if (!valid) return;
    try { saveProfileAge(numericAge); }
    catch (failure) { setError(getUserErrorMessage(failure, 'Your age could not be saved. Free some device storage and try again.')); return; }
    onSaved();
  };
  return <div className="meal-age-correction" role="group" aria-labelledby={`${id}-label`}>
    <p>{Number.isInteger(savedAge) ? t('Your saved age is {age}.', { age: savedAge }) : t('Your saved age could not be read.')}</p>
    <p>{t('Meal estimates require age 18 or over. If your saved age is incorrect, update it below to retry.')}</p>
    <label className="app-field" htmlFor={id} id={`${id}-label`}>{t('Age')}</label>
    <input id={id} type="number" inputMode="numeric" min={10} max={100} step={1} value={age} onChange={event => { setAge(event.target.value); setError(''); }} onKeyDown={event => {
      if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); save(); }
    }} />
    {error && <p role="alert">{t(String(error))}</p>}
    <button type="button" className="primary-command" disabled={!valid} onClick={save}>{t('Save age & retry')}</button>
  </div>;
}

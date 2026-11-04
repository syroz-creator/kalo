import { useState } from 'react';
import { Check, ChevronLeft, Trash2 } from 'lucide-react';
import { t } from '../i18n';
import { getGeminiKey } from '../services/mealApi';
import { hasSharedMealConsent, saveSharedMealConsent } from '../services/sharedMealApi';
import { getUserErrorMessage } from '../utils/userFacingError';
import { GeminiKeySettings } from './GeminiKeySettings';

export function MealEstimateSettings({ onBack, inline = false, onConnected }: { onBack: () => void; inline?: boolean; onConnected?: () => void }) {
  const [personal, setPersonal] = useState(false);
  const [saved, setSaved] = useState(hasSharedMealConsent);
  const [consent, setConsent] = useState(hasSharedMealConsent);
  const [error, setError] = useState('');
  const hasPersonalKey = !!getGeminiKey();
  if (personal) return <GeminiKeySettings inline={inline} onBack={() => setPersonal(false)} onConnected={onConnected} />;
  const save = (allowed: boolean) => {
    try { saveSharedMealConsent(allowed); setSaved(allowed); setConsent(allowed); setError(''); if (allowed) onConnected?.(); }
    catch (failure) { setError(getUserErrorMessage(failure, 'Your preference could not be saved. Check device storage and try again.')); }
  };
  return <div className={inline ? 'gemini-key-setup' : 'app-scroll settings-page'}>
    <button type="button" className="text-back" onClick={onBack}><ChevronLeft size={18} />{inline ? t('Back') : t('Settings')}</button>
    <h1>{t('Meal estimates')}</h1>
    <p className="settings-note">{t('Try meal estimates without an API key. Shared scans are available while the testing allowance lasts.')}</p>
    <p className="settings-note">{t('When you request an estimate, your meal photo or description, portion notes and language go through Kalo to OpenAI. Your history and progress photos stay on this device. Estimates are for adults aged 18 and over.')}</p>
    {hasPersonalKey && <p className="settings-note">{t('Your saved personal Gemini key is currently used for estimates. Remove it below to use shared scans.')}</p>}
    <label className="gemini-key-consent"><input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} /><span>{t('Allow Kalo and OpenAI to process my meal photos and descriptions for estimates.')}</span></label>
    <button type="button" className="primary-command" disabled={!consent} onClick={() => save(true)}><Check size={18} />{saved ? t('Continue') : t('Enable meal estimates')}</button>
    {saved && <button type="button" className="text-back" onClick={() => save(false)}><Trash2 size={18} />{t('Turn off shared meal processing')}</button>}
    {error && <p role="alert" className="settings-note">{t(String(error))}</p>}
    {!inline && <button type="button" className="text-back" onClick={() => setPersonal(true)}>{t('Personal Gemini key (optional)')}</button>}
    <a className="text-back" href="/privacy.html" target="_blank" rel="noreferrer">{t('Privacy')}</a>
  </div>;
}

import { useEffect, useState } from 'react';
import { getLocale, t } from '../i18n';
import { addEntry, deleteEntry, deleteEntryPhoto, journalEntries, milestones, type JournalEntry } from '../services/challengeJournal';
import { prepareProgressPhoto } from '../services/progressPhoto';

function readPhoto(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
}

export function ChallengeJournal({ day }: { day?: number }) {
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (day) return;
    journalEntries().then(setEntries).catch(() => setFailed(true));
  }, [day]);
  if (day && !milestones.includes(day)) return null;

  async function perform(operation: () => Promise<void>) {
    setBusy(true);
    setFailed(false);
    setSaved(false);
    try { await operation(); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  }
  function remove(entry: JournalEntry, photoOnly: boolean) {
    if (!window.confirm(photoOnly ? t('Delete photo?') : t('Delete journal entry?'))) return;
    void perform(async () => {
      if (photoOnly) await deleteEntryPhoto(entry.id);
      else await deleteEntry(entry.id);
      setEntries(await journalEntries());
    });
  }

  return <details className="exercise-info challenge-journal">
    <summary>{t('Private progress journal')}</summary>
    <p className="challenge-note">{t('Stored on this device only. Add entries on days 1, 20, 40, 60, 80 and 100.')}</p>
    {day ? <form onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      void perform(async () => {
        const photo = file ? await prepareProgressPhoto(await readPhoto(file), new AbortController().signal) : undefined;
        await addEntry(day, note, photo);
        setNote('');
        setFile(undefined);
        form.reset();
        setSaved(true);
      });
    }}>
      <fieldset disabled={busy}>
        <label className="app-field">{t('Strength, energy or technique')}
          <textarea maxLength={3000} dir="auto" value={note} onChange={event => { setNote(event.target.value); setSaved(false); }} />
        </label>
        <label className="app-field">{t('Optional workout, equipment or milestone photo')}
          <input type="file" accept="image/*" onChange={event => { setFile(event.target.files?.[0]); setSaved(false); }} />
        </label>
        <button type="submit" className="primary-command" disabled={!file && !note.trim()}>{t('Save entry')}</button>
        {saved && <p role="status">{t('Saved')}</p>}
      </fieldset>
    </form> : <>
      {!entries.length && !failed && <p className="challenge-note">{t('No journal entries yet')}</p>}
      {entries.map(entry => <article key={entry.id}>
        <strong>{t('Day {day}', { day: entry.day })} · {new Date(entry.created).toLocaleDateString(getLocale())}</strong>
        {entry.photo && <img loading="lazy" src={entry.photo} alt={t('Milestone photo')} />}
        <p dir="auto">{entry.note}</p>
        {entry.photo && <button className="challenge-link" disabled={busy} type="button" onClick={() => remove(entry, true)}>{t('Delete photo')}</button>}
        {entry.note && <button className="challenge-link" disabled={busy} type="button" onClick={() => remove(entry, false)}>{t('Delete entry')}</button>}
      </article>)}
    </>}
    {failed && <p role="alert">{t('Journal unavailable. Check the photo and device storage, then try again.')}</p>}
  </details>;
}

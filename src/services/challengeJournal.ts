export const milestones = [1, 20, 40, 60, 80, 100];
export type JournalEntry = { id: string; created: number; day: number; note: string; photo?: string };

// Keep private entries outside meal, body-progress, sharing and backup stores.
function transaction<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('kalo-challenge-journal', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('entries', { keyPath: 'id' });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction('entries', mode);
        const request = run(tx.objectStore('entries'));
        tx.oncomplete = () => resolve(request.result);
        tx.onabort = () => reject(tx.error);
      } catch (error) { reject(error); }
      finally { db.close(); }
    };
  });
}

export async function journalEntries(): Promise<JournalEntry[]> {
  const entries = await transaction<JournalEntry[]>('readonly', store => store.getAll());
  return entries.sort((a, b) => a.created - b.created);
}

export async function addEntry(day: number, note: string, photo?: string) {
  if (!milestones.includes(day) || (!note.trim() && !photo)) throw new Error('Invalid milestone');
  const entry: JournalEntry = { day, note: note.trim(), photo, id: crypto.randomUUID(), created: Date.now() };
  await transaction('readwrite', store => store.add(entry));
  return entry;
}

export function deleteEntry(id: string) {
  return transaction('readwrite', store => store.delete(id));
}

export function deleteEntryPhoto(id: string) {
  return transaction('readwrite', store => {
    const request = store.get(id);
    request.onsuccess = () => {
      const entry = request.result as JournalEntry | undefined;
      if (!entry) return;
      if (!entry.note) store.delete(id);
      else { delete entry.photo; store.put(entry); }
    };
    return request;
  });
}

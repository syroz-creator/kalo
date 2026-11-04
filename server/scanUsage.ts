import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';

interface Usage { total: number; day: string; clients: Record<string, number> }

// One Node process owns this ledger. Reserve before calling the provider so even
// failed or disconnected requests count against the small beta allowance.
export function createScanUsage(file: string | null, totalLimit: number, dailyLimit: number) {
  let usage: Usage | undefined;
  let queue = Promise.resolve();
  return (ip: string, now: number): Promise<'total' | 'daily' | null> => {
    const operation = queue.then(async () => {
      if (!usage) {
        try { usage = file ? JSON.parse(await readFile(file, 'utf8')) as Usage : { total: 0, day: '', clients: {} }; }
        catch (error) {
          if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
          usage = { total: 0, day: '', clients: {} };
        }
        if (!Number.isSafeInteger(usage.total) || usage.total < 0 || typeof usage.day !== 'string'
          || !usage.clients || Array.isArray(usage.clients) || typeof usage.clients !== 'object'
          || Object.values(usage.clients).some(count => !Number.isSafeInteger(count) || count < 0)) throw new Error('Invalid scan ledger');
      }
      const day = new Date(now).toISOString().slice(0, 10);
      const client = createHash('sha256').update(`${day}:${ip}`).digest('hex');
      const clients = usage.day === day ? usage.clients : {};
      if (usage.total >= totalLimit) return 'total';
      if ((clients[client] ?? 0) >= dailyLimit) return 'daily';
      const next = { total: usage.total + 1, day, clients: { ...clients, [client]: (clients[client] ?? 0) + 1 } };
      if (file) {
        await mkdir(path.dirname(file), { recursive: true });
        await writeFile(`${file}.tmp`, JSON.stringify(next), { mode: 0o600 });
        await rename(`${file}.tmp`, file);
      }
      usage = next;
      return null;
    });
    queue = operation.then(() => {}, () => { usage = undefined; });
    return operation;
  };
}

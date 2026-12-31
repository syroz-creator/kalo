import { mkdir, writeFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { menuLoader, providers } from '../server/restaurants';
import type { Restaurant } from '../src/data/restaurants';

const root = process.argv[2] === 'public' ? 'public' : 'dist';
const load = menuLoader();
await mkdir(root + '/restaurants/photos', { recursive: true });
async function photo(src: string) {
  const path = '/restaurants/photos/' + createHash('sha256').update(src).digest('hex').slice(0,24) + '.png';
  try { await access(root + path); return path; } catch {}
  const response = await fetch(src, {signal: AbortSignal.timeout(8000), redirect:'error'});
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/png')) return src;
  await writeFile(root + path, Buffer.from(await response.arrayBuffer()));
  return path;
}
await Promise.all((Object.keys(providers) as Restaurant[]).map(async id => {
  const file = root + '/restaurants/' + id + '.json';
  try {
    const menu = await load(id);
    if (id === 'burgerking') {
      const queue = [...new Set(menu.items.map(item => item.image).filter((src): src is string => !!src && src.endsWith('.png')))];
      const photos = new Map<string,string>();
      await Promise.all(Array.from({length:4}, async () => {
        while (queue.length) {
          const src = queue.pop()!;
          photos.set(src, await photo(src).catch(() => src));
        }
      }));
      for (const item of menu.items) if (item.image) item.image = photos.get(item.image) ?? item.image;
      console.log('Local photos', [...photos.values()].filter(v=>v.startsWith('/')).length);
    }
    await writeFile(file, JSON.stringify(menu));
    console.log(id, menu.items.length);
  } catch (error) {
    console.warn('Using saved menu', id, error);
    await access(file);
  }
}));

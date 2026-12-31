import { Router } from 'express';
import { restaurants, menuTTL, type Restaurant, type RestaurantMenu, type MenuItem } from '../../src/data/restaurants';
import { parseBurgerKing, parseKfc, parseMcDonalds, type McResponse } from './sources';

async function get(url: string, body?: URLSearchParams) {
  const response = await fetch(url, { method: body ? 'POST' : 'GET', body, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error('Menu source failed');
  return response.text();
}

export const providers: Record<Restaurant, () => Promise<MenuItem[]>> = {
  async mcdonalds() {
    // Public menu used by the iframe on McDonald's Israel's meals page.
    const languages = ['he', 'en', 'ar'] as const;
    const menus: Partial<Record<typeof languages[number], McResponse>> = {};
    await Promise.all(languages.map(async (language, i) => {
      try {
        const body = new URLSearchParams({ lang_id: String(i + 1), menu_name: 'menu_super' });
        const menu = JSON.parse(await get('https://mapi.mcdonalds.co.il/api/website/9.9/getSuperMenu', body));
        if (menu.status === 1 && menu.data?.itemsArr) menus[language] = menu;
      } catch { /* Retain source-language names when one translation is unavailable. */ }
    }));
    if (!menus.he) throw new Error('Missing source menu');
    return parseMcDonalds(menus);
  },
  async burgerking() { return parseBurgerKing(await get(restaurants.burgerking.menu)); },
  async kfc() { return parseKfc(await get(restaurants.kfc.menu + 'en')); },
};

export function menuLoader(sources = providers, now = Date.now) {
  const cache = new Map<Restaurant, RestaurantMenu>();
  const pending = new Map<Restaurant, Promise<RestaurantMenu>>();
  const retryAfter = new Map<Restaurant, number>();
  return async (key: Restaurant) => {
    const previous = cache.get(key);
    if (previous && now() - previous.updated < menuTTL) return previous;
    if (pending.has(key)) return pending.get(key)!;
    if ((retryAfter.get(key) ?? 0) > now()) {
      if (previous) return previous;
      throw new Error('Retry later');
    }
    const request = sources[key]().then(items => {
      if (!items.length) throw new Error('Menu unavailable');
      const menu = { restaurant: key, updated: now(), items };
      cache.set(key, menu);
      return menu;
    }).catch(error => {
      retryAfter.set(key, now() + 60000);
      if (previous) return previous;
      throw error;
    }).finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
  };
}

export function restaurantRouter() {
  const router = Router();
  const load = menuLoader();
  router.get('/:restaurant', async (req, res) => {
    const key = req.params.restaurant as Restaurant;
    res.set('Access-Control-Allow-Origin', '*');
    if (!Object.hasOwn(restaurants, key)) return res.sendStatus(404);
    try { res.json(await load(key)); }
    catch { res.status(503).json({ error: 'Menu unavailable' }); }
  });
  router.get('/burgerking/photo', async (req, res) => {
    try {
      const menu = await load('burgerking');
      const src = menu.items.find(item => item.image === req.query.src)?.image;
      if (!src || !src.startsWith('https://www.burgerking.co.il/wp-content/uploads/')) return res.sendStatus(404);
      const photo = await fetch(src, { redirect: 'error', signal: AbortSignal.timeout(9000) });
      const type = photo.headers.get('content-type')?.split(';')[0] ?? '';
      if (!photo.ok || !/^image\/(png|jpeg|webp|avif)$/i.test(type)) return res.sendStatus(502);
      res.set('Cache-Control', 'public, max-age=86400').type(type).send(Buffer.from(await photo.arrayBuffer()));
    } catch { res.sendStatus(502); }
  });
  return router;
}

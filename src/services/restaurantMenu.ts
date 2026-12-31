import { menuTTL, type Restaurant, type RestaurantMenu } from '../data/restaurants';
import { apiUrl } from './serverConnection';
import { withRequestDeadline } from './requestDeadline';

const cacheKey = (id: Restaurant) => 'kalo_menu_il_v1_' + id;

function valid(menu: RestaurantMenu, id: Restaurant) {
  return menu?.restaurant === id && Number.isFinite(menu.updated) && menu.updated > 0 &&
    Array.isArray(menu.items) && menu.items.length > 0 && menu.items.every(item =>
      typeof item?.id === 'string' && typeof item.category === 'string' &&
      typeof item.name?.he === 'string' && (!item.image || item.image.startsWith('https://')));
}

export function cachedMenu(id: Restaurant): RestaurantMenu | null {
  try {
    const menu = JSON.parse(localStorage.getItem(cacheKey(id)) || 'null');
    return valid(menu, id) ? menu : null;
  } catch { return null; }
}

export async function loadMenu(id: Restaurant, signal: AbortSignal) {
  const cached = cachedMenu(id);
  if (cached && Date.now() >= cached.updated && Date.now() - cached.updated < menuTTL) return cached;
  try {
    const menu = await withRequestDeadline(async requestSignal => {
      const response = await fetch(apiUrl('/api/restaurants/' + id), { signal: requestSignal });
      if (!response.ok) throw new Error('Menu unavailable');
      const menu: RestaurantMenu = await response.json();
      if (!valid(menu, id)) throw new Error('Invalid menu');
      return menu;
    }, 22000, signal);
    try { localStorage.setItem(cacheKey(id), JSON.stringify(menu)); } catch { /* Browsing still works without storage. */ }
    return menu;
  } catch (error) {
    if (cached && !signal.aborted) return cached;
    throw error;
  }
}

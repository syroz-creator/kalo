import { restaurants, menuTTL, type Restaurant, type RestaurantMenu } from '../data/restaurants';
import { apiUrl } from './serverConnection';
import { withRequestDeadline } from './requestDeadline';

const cacheKey = (id: Restaurant) => 'kalo_menu_il_v1_' + id;

function valid(menu: RestaurantMenu, id: Restaurant) {
  return menu?.restaurant === id && Number.isFinite(menu.updated) && menu.updated > 0 &&
    Array.isArray(menu.items) && menu.items.length > 0 && menu.items.every(item =>
      typeof item?.id === 'string' && typeof item.category === 'string' &&
      typeof item.name?.he === 'string' && (!item.image || item.image.startsWith('https://') || /^\/restaurants\/photos\/[a-f0-9]{24}\.png$/.test(item.image)));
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
      let response = await fetch(apiUrl('/api/restaurants/' + id), { signal: requestSignal }).catch(() => null);
      if (!response?.ok || !response.headers.get('content-type')?.includes('application/json')) {
        response = await fetch('/restaurants/' + id + '.json', { signal: requestSignal });
      }
      if (!response.ok) throw new Error('Menu unavailable');
      const menu: RestaurantMenu = await response.json();
      if (!valid(menu, id)) throw new Error('Invalid menu');
      return menu;
    }, 22000, signal);
    if (cached && cached.updated > menu.updated) return cached;
    try { localStorage.setItem(cacheKey(id), JSON.stringify(menu)); } catch { /* Browsing still works without storage. */ }
    return menu;
  } catch (error) {
    if (cached && !signal.aborted) return cached;
    throw error;
  }
}

export function restaurantPhoto(src?: string) {
  return src?.startsWith('https://www.burgerking.co.il/wp-content/uploads/')
    ? apiUrl('/api/restaurants/burgerking/photo?src=' + encodeURIComponent(src))
    : src;
}

// Older restaurant diary entries saved the menu ID but no image URL.
export function cachedMealPhoto(foodId: string) {
  for (const id of Object.keys(restaurants) as Restaurant[]) {
    const prefix = 'restaurant-' + id + '-';
    if (foodId.startsWith(prefix)) {
      const key = foodId.slice(prefix.length);
      return cachedMenu(id)?.items.find(item => item.id === key)?.image;
    }
  }
}

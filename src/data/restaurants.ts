import type { Nutrition } from '../types';
import type { Language } from '../i18n/core';

export const restaurants = {
  mcdonalds: {
    name: "McDonald's", logo: '/restaurants/mcdonalds.svg',
    menu: 'https://www.mcdonalds.co.il/מה_בתפריט/תפריט_ארוחות',
    allergens: 'https://www.mcdonalds.co.il/מהפיכת_התזונה/מידע_בדבר_אלרגנים',
    nutrition: 'https://www.mcdonalds.co.il/מהפיכת_התזונה/מחשבון_תזונה',
  },
  burgerking: {
    name: 'Burger King', logo: '/restaurants/burgerking.png',
    menu: 'https://www.burgerking.co.il/menu/',
    allergens: 'https://www.burgerking.co.il/allergans-2/', nutrition: '',
  },
  kfc: {
    name: 'KFC', logo: '/restaurants/kfc.svg',
    menu: 'https://www.kfc.co.il/', allergens: '', nutrition: '',
  },
} as const;
export type Restaurant = keyof typeof restaurants;
export type LocalText = Partial<Record<Language, string>>;
export type MenuItem = {
  estimated?: boolean;
  calorieBasis?: string;
  id: string;
  name: LocalText;
  description?: LocalText;
  ingredients?: LocalText;
  warnings?: { contains: string[]; possible: string[] };
  category: string;
  image?: string;
  price?: number;
  nutrition?: Partial<Nutrition> & { grams?: number; sodium?: number; sugars?: number };
};
export type RestaurantMenu = { restaurant: Restaurant; updated: number; items: MenuItem[] };
export const menuTTL = 6 * 60 * 60 * 1000;
export const localized = (value: LocalText | undefined, language: Language) =>
  value?.[language] || value?.he || value?.en || value?.ar || '';

export function searchMenu(items: MenuItem[], query: string, category: string) {
  const normalize = (text: string) => text.toLowerCase().normalize('NFKD').replace(/[\s\p{M}\p{P}]/gu, '');
  const term = normalize(query);
  return items.filter(item => (!category || item.category === category) && (!term ||
    [item.name, item.description, item.ingredients].some(field =>
      Object.values(field ?? {}).some(value => normalize(value).includes(term)))));
}

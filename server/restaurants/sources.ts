import { burgerWarnings, listedIngredients } from './burgerInfo';
import { restaurants, type MenuItem, type LocalText } from '../../src/data/restaurants';
import { burgerTitle } from './burgerTitle';
import facts from './mcNutrition.json';

const clean = (value: string) => value.replace(/<[^>]*>/g, ' ').replace(/&(?:apos|#0*39);/g, "'")
  .replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

function image(value: string | undefined, host: string) {
  if (!value) return;
  try {
    const url = new URL(value, 'https://' + host);
    if (url.origin === 'https://' + host) return url.href;
  } catch { /* An unavailable photo should not hide an item. */ }
}

function text(value?: LocalText) {
  return { he: value?.he?.trim(), en: value?.en?.trim(), ar: value?.ar?.trim() };
}

export function parseKfc(html: string): MenuItem[] {
  // The public Next.js page splits its localized menu between streamed text chunks.
  const stream = Array.from(html.matchAll(/self\.__next_f\.push\((\[1,.*?\])\)<\/script>/gs),
    match => JSON.parse(match[1])[1]).join('');
  const categories = stream.match(/"categories":(\[.*?\]),"orderUrl"/s)?.[1];
  if (!categories) throw new Error('Missing KFC menu');
  type Product = { slug: string; isActive: boolean; name: LocalText; desc: LocalText; imageUrl?: string; price?: number };
  const groups: { slug: string; items: Product[] }[] = JSON.parse(categories);
  const labels: Record<string, string> = { burgers: 'Burgers', twisters: 'Wraps', salads: 'Salads',
    sides: 'Sides', drinks: 'Drinks', desserts: 'Desserts', kids: 'Kids', lunchbox: 'Meals' };
  return groups.flatMap(group => group.items.filter(item => item.isActive && !/beer|בירה|(?:^| )بيرة/i.test([item.slug,item.name.he,item.name.ar].join(' ')))
    .map(item => ({
      id: item.slug, category: labels[group.slug] ?? (group.slug.endsWith('-meals') ? 'Meals' : 'Chicken'),
      name: text(item.name), description: text(item.desc), image: image(item.imageUrl, 'www.kfc.co.il'),
      price: typeof item.price === 'number' && item.price > 0 ? item.price : undefined,
    })));
}

function burgerCategory(name: string) {
  if (/ילדים|קינג ג׳וניור/.test(name)) return 'Kids';
  if (/ארוחת| \+ שתיה/.test(name)) return 'Meals';
  if (/בקבוק|כוס|מיץ/.test(name)) return 'Drinks';
  if (/שוקולד|גלידה/.test(name)) return 'Desserts';
  if (/סלט/.test(name)) return 'Salads';
  if (/טורטי/.test(name)) return 'Wraps';
  if (/נאגטס|כנפיים/.test(name)) return 'Chicken';
  if (/צ'יפס|פוטטוס|טבעות|מוצרלה|חטיפים|דיפ|רוטב|קטשופ/.test(name)) return 'Sides';
  return 'Burgers';
}

export function parseBurgerKing(html: string): MenuItem[] {
  const items = new Map<string, MenuItem>();
  for (const card of html.split('<div class="elementor-cta">').slice(1)) {
    const title = clean(card.match(/<h2 class="elementor-cta__title[^>]*>(.*?)<\/h2>/s)?.[1] ?? '');
    if (!title || /תיק בד|גרביים|פריזבי|כדור ים|רב פעמית|בירה/.test(title)) continue;
    const description = clean(card.match(/<div class="elementor-cta__description[^>]*>(.*?)<\/div>/s)?.[1] ?? '');
    const src = card.split('</h2>')[0].match(/<img\s[^>]*?\ssrc="([^"]+)"/)?.[1];
    const id = 'bk-' + title;
    if (!items.has(id)) items.set(id, { id, name: burgerTitle(title), description: { he: description },
      ingredients: listedIngredients(description), warnings: burgerWarnings(title),
      category: burgerCategory(title), image: image(src, 'www.burgerking.co.il') });
  }
  return [...items.values()];
}

type McNode = {
  GroupName?: string; sub_title?: string; image?: string; MEIT_Number?: string | number;
  itemsArr?: Record<string, McNode>;
};
export type McResponse = { data: { itemsArr: Record<string, McNode> } };
const categories: Record<string, string> = {
  '2': 'Meals', '1080': 'Delivery meals', '616': 'Desserts', '12': 'Meals', '4': 'Kids', '3007': 'Kids delivery',
  '3': 'Gluten-free menu', '5': 'Meals', '13': 'Burgers', '15': 'Sides', '18': 'Drinks',
  '11': 'Salads', '17': 'Sauces', '325': 'Café',
};
type Fact = NonNullable<MenuItem['nutrition']> & { name: string };

export function parseMcDonalds(menus: Partial<Record<'he' | 'en' | 'ar', McResponse>>): MenuItem[] {
  const result = new Map<string, MenuItem>();
  for (const language of ['he', 'en', 'ar'] as const) {
    const menu = menus[language];
    if (!menu) continue;
    for (const [group, parent] of Object.entries(menu.data.itemsArr)) {
      if (!categories[group]) continue;
      function visit(node: McNode, id: string) {
        const children = Object.entries(node.itemsArr ?? {});
        if (children.length) {
          for (const [key, child] of children) visit(child, id + '/' + key);
          return;
        }
        const name = node.GroupName?.trim();
        if (!name || /בירה|beer|(?:^| )بيرة/i.test(name)) return;
        const number = String(node.MEIT_Number ?? '');
        const item: MenuItem = result.get(id) ?? { id, name: {}, description: {}, category: categories[group],
          image: image(node.image, 'newcdnmedia.mcdonalds.co.il') };
        item.name[language] = name;
        if (node.sub_title) item.description![language] = clean(node.sub_title);
        if (group === '13' && language === 'he') {
          if (/נאגטס|קרנצ|קראנצ|מקלוני/.test(name)) item.category = 'Chicken';
          if (/טורטי/.test(name)) item.category = 'Wraps';
        }
        const fact = (facts as Record<string, Fact>)[number];
        // Only match calculator portions by BOTH product code and exact name, never a combo by its main.
        if (language === 'he' && fact?.name === name && ['13','15','18','616','11','17','325','3'].includes(group)) {
          const { name: _, ...nutrition } = fact;
          item.nutrition = nutrition;
        }
        result.set(id, item);
      }
      visit(parent, group);
    }
  }
  return [...result.values()].filter(item => item.name.he);
}

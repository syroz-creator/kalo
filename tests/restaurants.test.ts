import test from 'node:test';
import assert from 'node:assert/strict';
import { menuLoader, providers } from '../server/restaurants';
import { parseMcDonalds, parseKfc, parseBurgerKing } from '../server/restaurants/sources';
import { menuTTL, searchMenu } from '../src/data/restaurants';

test('calculator values require the exact product and serving, never a combo', () => {
  const burger = { GroupName: 'ביג מק', MEIT_Number: '1110' };
  const menu = parseMcDonalds({ he: { data: { itemsArr: {
    '13': { itemsArr: { burger, changed: { ...burger, GroupName: 'New' } } },
    '2': { itemsArr: { burger } },
  } } } });
  assert.equal(menu.length, 3);
  assert.equal(menu.find(item => item.id === '13/burger')?.nutrition?.calories, 434);
  assert.equal(menu.filter(item => item.nutrition).length, 1);
});

test('Burger King titles are searchable across languages and warnings stay item-specific', () => {
  const card = (title: string) => `<div class="elementor-cta"><img src="https://example.com/x"><h2 class="elementor-cta__title">${title}</h2></div>`;
  const menu = parseBurgerKing(card('וופר') + card('וופר') + card('ארוחת וופר'));
  assert.equal(menu.length, 2);
  for (const query of ['WHOPPER', 'וופר', 'ووبر']) assert.equal(searchMenu(menu, query, 'Burgers').length, 1);
  assert.ok(menu[0].warnings?.contains.includes('Sesame'));
  assert.equal(menu[1].warnings, undefined);
  assert.equal(menu[0].image, undefined);
});

test('KFC streamed data keeps official prices and excludes inactive items', () => {
  const item = { name: { he: 'מנה', ar: 'وجبة كبيرة' }, slug: 'large', isActive: true, price: 22 };
  const data = JSON.stringify({ categories: [{ slug: 'sides', items: [item, { ...item, isActive: false }] }], orderUrl: '' });
  const html = [data.slice(0,40),data.slice(40)].map(chunk => `<script>self.__next_f.push(${JSON.stringify([1,chunk])})</script>`).join('');
  const menu = parseKfc(html);
  assert.equal(menu.length, 1);
  assert.equal(menu[0].price, 22);
  assert.equal(menu[0].nutrition, undefined);
});

test('menu refreshes coalesce, expire and retain the last good data during outages', async () => {
  let time = 1, calls = 0;
  const load = menuLoader({ ...providers, kfc: async () => {
    if (++calls > 1) throw new Error('unavailable');
    return [{ id: '1', name: { he: 'מנה' }, category: 'Meals' }];
  } }, () => time);
  const [first, second] = await Promise.all([load('kfc'), load('kfc')]);
  assert.equal(first, second);
  assert.equal(calls, 1);
  time += menuTTL;
  assert.equal(await load('kfc'), first);
  assert.equal(await load('kfc'), first);
  assert.equal(calls, 2);
});

import { withCalories } from '../src/data/restaurantCalories';
import { readFileSync } from 'node:fs';
import type { Restaurant, MenuItem } from '../src/data/restaurants';

test('each saved menu entry has a calorie value and estimates retain their basis', () => {
  for (const id of ['burgerking','mcdonalds','kfc'] as Restaurant[]) {
    const items: MenuItem[] = JSON.parse(readFileSync('public/restaurants/'+id+'.json','utf8')).items;
    const enriched = withCalories(id,items);
    enriched.forEach((item,index) => {
      const calories = item.nutrition?.calories;
      assert.ok(typeof calories === 'number' && Number.isFinite(calories) && calories >= 0, item.id);
      if (items[index].nutrition) assert.deepEqual(item, items[index]);
      if (item.estimated) {
        assert.ok(item.calorieBasis);
        assert.equal(item.nutrition?.protein,undefined);
      }
    });
    const get = (name:string) => enriched.find(item=>item.name.en===name)!;
    if (id === 'burgerking') {
      assert.equal(get('Whopper').estimated,true);
      assert.equal(get('Bucket Nuggets').calorieBasis,'Per nugget');
      assert.equal(get('Cup Coca-Cola Zero Large').nutrition?.calories,0);
    }
    if (id === 'kfc') {
      assert.equal(get('Classic Burger').nutrition?.calories,509);
      assert.equal(get('Classic Burger Large Meal').estimated,true);
      assert.equal(get('Mix Bucket XXL').calorieBasis,'Per 100 g');
    }
    if (id === 'mcdonalds') assert.deepEqual(enriched.filter(i=>i.name.en==='Big Mac').map(i=>i.nutrition?.calories),[900,434,900]);
    assert.equal(withCalories(id,[{id:'unknown',category:'Meals',name:{en:'New seasonal special'}}])[0].nutrition,undefined);
  }
});

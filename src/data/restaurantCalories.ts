import type { MenuItem, Restaurant } from './restaurants';

// KFC Israel 28068_Allergic_Table_e2.pdf (Aug 2025), serving column, not per 100 g.
// Only exact single servings are shown without an approximation mark.
const chart: Record<string,number> = {
  'Classic Burger':509, 'Tower Classic Burger':744, 'Grand Crispy Burger':657,
  'Twister Classic':521, 'Boxmaster Classic':820, 'I-Twister':288,
  'Coleslaw Salad':135,
};

// Estimates use comparable portions. BK benchmarks: https://origin.bk.com/pdfs/nutrition.pdf
// US values are never treated as verified Israeli nutrition.
const bk: Record<string,number> = {
  Whopper:660, 'Whopper Jr.':310, Hamburger:250, 'Cheesy Whopper*':900,
  'Spicy Whopper':680,'Rodeo Whopper':750,'Hash Brown Whopper':810,
  'Whopper Garlic':700,'Whopper French':740,'XT Classic':780,'XT BBQ':800,
  'XT French':850,'Rodeo XT':880,'XT Rodeo':880,'XT Spicy':810,'Spicy XT':810,
  'Bacon King':780,'Big King':530,'Big King XXL':980,
  'Mountain Burger Triple':990,'Mountain Burger Quattro':1190,
  'Schnitzel BBQ':610,'Schnitzel Burger Garlic':640,'Schnitzel Burger':590,
  'Schnitzel Hash Brown':740,'Schnitzel French':670,
  'Hamburger Veggie':350,'Tortilla Veggie':460,'Mix Snacks':490,
  'Tortilla Schnitzel Smoked':520,'Tortilla BBQ':480,'Tortilla Schnitzel Smoked Hot':540,
  'Tortilla BBQ Hot':500,'Tortilla Crispy Chicken':530,'Green salad':70,
  'Green salad with Schnitzel':400,'Fries Large':430,'Fries Regular':320,
  'Potato wedges':340,'9 Onion rings':320,'Fries Mix':390,
  'Mozzarella sticks | 3 pcs *':280,'Mozzarella sticks | 5 pcs *':470,
  'Angry Fries Fried onion and kosher turkey bacon':610,'Angry Fries Fried onion':540,
  'Angry Fries':470,'Hot dogs King & Fries':650,'Sauce Thousand Island':100,
  '3 Mayonnaise + 3 Ketchup':270,'Dip Sweet chili':50,'Dip Olive oil & lemon':100,
  'Dip Vinaigrette':80,"Sensei's Horse":60,
  'Cup Coca-Cola Zero Small':0,'Cup Coca-Cola Zero Large':0,'Cup Coca-Cola Small':140,
  'Cup Coca-Cola Large':210,'Cup Fanta Orange Small':140,'Cup Fanta Orange Large':210,
  'Cup Sprite Small':130,'Cup Sprite Large':200,'Bottle Fuze Tea Peach':170,
  'Bottle Glass Kinley Soda':0,'Bottle Mineral water':0,'Bottle Sprite':200,
  'Bottle Coca-Cola Zero':0,'Bottle Coca-Cola':210,'Bottle Orange':220,'Bottle Grape':270,
  'Bottle Fanta Orange':210,'Juice Apple':100,'Juice Pineapple':110,'Chocolate roll':330,
  '4 pcs Onion rings + Hamburger Kids':390,'4 pcs Onion rings + Drink Small':280,
  'Fries Small + Drink Small':370,'4 pcs Nuggets Chicken + Drink Small':310,
  '6 pcs Nuggets Corn + Fries Small':510,'Hamburger Kids + Drink Small':390,
  'King Jr. Hamburger':250,'King Jr. Nuggets Vegan 4 pcs':180,
  'King Jr. Nuggets Chicken 4 pcs':170,'King Jr. Nuggets Corn 6 pcs':280,
};

const chicken: Record<string,number> = {
  ...chart, Chickenburger:442,'Double Tower Classic Burger':1064,'Double Down':610,
  'Solo':265,'Bucket Duet':1156,'Strips Bucket':1348,'All Star Bucket':488,
  'Colonel Bucket':2125,'Crispy Bucket':1262,
  'Bucket for One — 1 pc Chicken + 2 Strips':300+2*90,
  'Bucket for One — 2 Strips + 3 Nuggets':2*90+3*67,'Bucket for One — 4 Strips':360,
  'Mini Chickenburger':366,'Twister':521,'Boxmaster':820,'Tower Burger':744,
  'Chicken Burger':442,Strips:180,'Kids Combo with 4 Nuggets':268,
  'Caesar Salad':111,'Caesar Salad with Chicken':548,
  'Fries Small':220,'Fries Medium':320,'Fries Large':440,
  'Potato Wedges Large (200g)':500,'Potato Wedges Medium (100g)':250,
  'Hash Brown':150,'Onion Rings':300,'Mozzarella Sticks':350,
  'Soda Drink Small':130,'Soda Drink Medium':170,'Soda Drink Large':210,
  'Orange / Grape Juice':130,'Fuze Ice Tea 500ml':180,'Flavoured Water 500ml':100,
  'Mineral Water':0,'Vanilla Ice Cream Cone':216,Donuts:320,
};

function main(id: Restaurant, name: string, singles: Map<string,number>): number | undefined {
  if (id === 'mcdonalds') {
    const aliases: Record<string,string> = {
      'Tortilla':'Tortilla Crispy Chicken','McNuggets':'4 McNuggets',
      'Corn Sticks':'6 Corn Sticks','McDouble Royal':'Double McRoyal',
    };
    if (name === '10 Corn Sticks') return 417 * 10 / 6;
    if (name === '2 Tortilla') return 291 * 2;
    return singles.get((aliases[name] ?? name).toLowerCase());
  }
  const count = Number(name.match(/\d+/)?.[0]);
  if (id === 'kfc') {
    if (/^Chicken \d+ pcs?$/.test(name)) return count*300;
    if (/^\d+ Hot Wings$/.test(name)) return count*137;
    if (/^(Nuggets \d+ pcs|\d+ Nuggets)$/.test(name)) return count*67;
    if (/^\d+ Crispy Strips$/.test(name)) return count*90;
    return chicken[name];
  }
  if (/^Wings \d+ pcs$/.test(name)) return count*110;
  if (/^(Nuggets (Chicken -|Veggie \|) \d+ pcs|\d+ pcs Nuggets( Corn| Veggie)?)$/.test(name))
    return count * (name.includes('Corn') ? 47 : 43);
  const base = name.replace(/^(Double|Triple) /,'');
  const extra = base.includes('Jr.') ? 110 : base.includes('XT') ? 320 : base.includes('Veggie') ? 150 : 240;
  return bk[base] + (name.startsWith('Double ') ? extra : name.startsWith('Triple ') ? extra*2 : 0);
}

function estimate(id: Restaurant, item: MenuItem, singles: Map<string,number>): MenuItem {
  const title = item.name.en?.trim();
  if (!title || item.nutrition?.calories !== undefined) return item;
  if (id === 'kfc' && Object.hasOwn(chart,title)) return {...item, calorieBasis:'KFC Israel · 2025', nutrition:{...item.nutrition, calories:chart[title]}};
  // A shared pack has no reliable count. Use an explicit logging unit.
  const portions: Record<string,[number,string]> = {
    'Party Nuggets':[43,'Per nugget'], 'Bucket Nuggets':[43,'Per nugget'],
    'Colonel Bucket XXL':[230,'Per 100 g'], 'Strips Bucket XXL':[214,'Per 100 g'],
    'Mix Bucket XXL':[240,'Per 100 g'],
    'McRoyal Plus Meal':[584+471+311+219,'XL fries, cola and 5 nuggets'],
    '2 McRoyal Meal plus':[2*(584+471+311+219),'Two XL meals with 5 nuggets each'],
    'McRoyal Extra Meal':[584+471+311+219,'XL fries, cola and 5 nuggets'],
  };
  if (Object.hasOwn(portions,title)) {
    const [calories,calorieBasis] = portions[title];
    return {...item,estimated:true,calorieBasis,nutrition:{...item.nutrition,calories}};
  }
  const kids = /Kids|Happy meal|King Jr/.test(title+' '+item.category);
  const lunch = title.startsWith('Lunch Box');
  const drinkOnly = /\+\s*small drink/i.test(title);
  const combo = (kids && !title.includes(' + ')) || lunch || drinkOnly || /\bmeal\b/i.test(title) || (id === 'mcdonalds' && item.category.endsWith('Meals')) || item.category === 'Delivery meals';
  const name = title.replace(/^(Happy meal |Meal |Lunch Box — )/,'')
    .replace(/\s*\+\s*small drink$/i,'').replace(/ with (Fries|Onion Rings)$/,'')
    .replace(/ Kids' Meal$| (Regular|Large) Meal$| meal$/i,'')
    .replace(/^(.+) (Regular|Large)$/, (full,base) => combo ? base : full);
  const value = main(id,name,singles);
  if (value === undefined || !Number.isFinite(value)) return item;
  const large = /\bLarge\b/.test(title);
  const mc = id === 'mcdonalds';
  const cola = kids || drinkOnly ? (mc ? 106 : 130) : large ? 210 : mc ? 169 : 170;
  const side = drinkOnly ? 0 : kids || lunch ? 220 : large ? 430 : mc ? 294 : 320;
  const calories = Math.round((value + (combo ? side + cola : 0))/10)*10;
  const calorieBasis = drinkOnly ? 'Includes a small cola' : combo ? 'Includes one side and a regular soda' : 'Estimated serving';
  return {...item, estimated:true, calorieBasis, nutrition:{...item.nutrition,calories}};
}

export function withCalories(id: Restaurant, items: MenuItem[]) {
  const singles = new Map<string,number>();
  for (const item of items) if (item.name.en && item.nutrition?.calories !== undefined && !item.estimated)
    singles.set(item.name.en.toLowerCase(), item.nutrition.calories);
  return items.map(item => estimate(id,item,singles));
}

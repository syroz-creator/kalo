import type { MenuItem } from '../../src/data/restaurants';

// Exact standalone rows in Burger King Israel's September 2025 allergen chart.
// Never extend a sandwich's row to a meal, size variant or a similar product.
// https://www.burgerking.co.il/wp-content/uploads/sites/106/2025/09/10080651429_alergenim_A3_1-1.pdf
export function burgerWarnings(title: string): MenuItem['warnings'] {
  const base = ['Eggs', 'Soy', 'Sesame', 'Gluten'];
  if (/^(?:(?:דאבל|טריפל) )?(?:ספייסי )?וופר$/.test(title) ||
      /^(?:(?:דאבל|טריפל) )?וופר שום$/.test(title) ||
      ["וופר ג'וניור", "דאבל וופר ג'וניור", 'XT קלאסיק', 'ספייסי XT', 'דאבל ספייסי XT', 'רודאו XT', 'ביג קינג', 'ביג קינג XXL'].includes(title)) {
    return { contains: base, possible: ['Tree nuts'] };
  }
  if (/^(?:(?:דאבל|טריפל) )?רודאו וופר$/.test(title) || title === 'XT ברביקיו') {
    return { contains: base, possible: ['Tree nuts','Celery'] };
  }
  if (['וופר צרפתי','XT צרפתי'].includes(title)) return { contains: [...base,'Mustard'], possible: ['Tree nuts'] };
  if (title === 'המבורגר') return { contains: ['Soy','Sesame','Gluten'], possible: ['Eggs','Tree nuts'] };
  if (/^צ'יפס (רגיל|גדול)$/.test(title)) return { contains: [], possible: ['Gluten','Celery','Sesame'] };
  if (title === 'רול שוקולד') return { contains: ['Soy','Gluten'], possible: ['Milk','Eggs','Tree nuts','Peanuts','Sesame'] };
}

// Only list ingredients explicitly named in the Hebrew description.
const ingredients = [
  ['בשר בקר','Beef','لحم بقر'], ['חסה','Lettuce','خس'], ['עגבניה','Tomato','بندورة'],
  ['מלפפון חמוץ','Pickles','مخلل خيار'], ['בצל','Onion','بصل'], ['מיונז','Mayonnaise','مايونيز'],
  ['קטשופ','Ketchup','كاتشب'], ['רוטב ברביקיו','BBQ sauce','صلصة باربكيو'], ['חלפניו','Jalapeño','هالبينو'],
  ['שניצל','Schnitzel','شنيتسل'], ['עוף','Chicken','دجاج'], ['תירס','Corn','ذرة'],
  ['שום','Garlic','ثوم'], ['גבינה','Cheese','جبنة'], ['חרדל','Mustard','خردل'],
];
export function listedIngredients(description: string) {
  const listed = ingredients.filter(([word]) => description.includes(word));
  if (!listed.length) return;
  return { he: listed.map(row => row[0]).join(', '), en: listed.map(row => row[1]).join(', '), ar: listed.map(row => row[2]).join('، ') };
}

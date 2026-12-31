// Burger King Israel publishes Hebrew titles only. Keep the source text for
// search and display, and translate known menu phrases without guessing new ones.
const terms = [
  ["ובייקון הודו כשר","and kosher turkey bacon","وبيكون ديك رومي كوشير"],
  ["בגודל רגיל","Regular","عادية"],["בגודל גדול","Large","كبيرة"],["קינג ג׳וניור","King Jr.","كينغ جونيور"],
  ["ארוחת","Meal","وجبة"],["הסוס של הסנסיי","Sensei's Horse","حصان السينسي"],["ביג קינג","Big King","بيغ كينغ"],
  ["האש בראון","Hash Brown","هاش براون"],["וופר","Whopper","ووبر"],["ג'וניור","Jr.","جونيور"],
  ["דאבל","Double","دبل"],["טריפל","Triple","تريبل"],["קואטרו","Quattro","كواترو"],["רודאו","Rodeo","روديو"],
  ["המבורגר","Hamburger","هامبرغر"],["בורגר","Burger","برغر"],["ברגר","Burger","برغر"],["ווג'י","Veggie","نباتي"],
  ["הר","Mountain","جبل"],["צ'יזי","Cheesy","بالجبنة"],["ספייסי","Spicy","حار"],["שום","Garlic","ثوم"],
  ["צרפתי","French","فرنسي"],["בייקון","Bacon","بيكون"],["קינג","King","كينغ"],["קלאסיק","Classic","كلاسيك"],
  ["ברביקיו","BBQ","باربكيو"],["טורטייה","Tortilla","تورتيلا"],["טורטיה","Tortilla","تورتيلا"],
  ["קריספי","Crispy","كرسبي"],["צ'יקן","Chicken","دجاج"],["שניצל","Schnitzel","شنيتسل"],["מעושן","Smoked","مدخّن"],
  ["נאגטס","Nuggets","ناغتس"],["כנפיים","Wings","أجنحة"],["תירס","Corn","ذرة"],["עוף","Chicken","دجاج"],
  ["טבעוני","Vegan","نباتي"],["מיקס","Mix","مشكل"],["חטיפים","Snacks","سناكات"],["סלט ירוק","Green salad","سلطة خضراء"],
  ["עם","with","مع"],["ילדים","Kids","أطفال"],["צ'יפס","Fries","بطاطا مقلية"],["טבעות בצל","Onion rings","حلقات البصل"],
  ["פוטטוס","Potato wedges","بطاطا ودجز"],["סטיק מוצרלה","Mozzarella sticks","أصابع موزاريلا"],["אנגרי","Angry","أنغري"],
  ["בצל מטוגן","Fried onion","بصل مقلي"],["ובייקון הודו כשר","and kosher turkey bacon","وبيكون ديك رومي كوشير"],
  ["נקניקיות","Hot dogs","نقانق"],["דיפ","Dip","غموس"],["חרדל דבש","Honey mustard","خردل وعسل"],["חריף","Hot","حار"],
  ["רוטב","Sauce","صلصة"],["אלף האיים","Thousand Island","ألف جزيرة"],["מיונז","Mayonnaise","مايونيز"],
  ["קטשופ","Ketchup","كاتشب"],["צ'ילי מתוק","Sweet chili","تشيلي حلو"],["שמן זית לימון","Olive oil & lemon","زيت زيتون وليمون"],
  ["ויניגרט","Vinaigrette","فينغريت"],["קוקה קולה","Coca-Cola","كوكا كولا"],["זירו","Zero","زيرو"],
  ["פאנטה אורנג'","Fanta Orange","فانتا برتقال"],["ספרייט","Sprite","سبرايت"],["פיוז טי אפרסק","Fuze Tea Peach","فيوز تي خوخ"],
  ["קינלי סודה","Kinley Soda","كينلي صودا"],["זכוכית","Glass","زجاج"],["בקבוק","Bottle","زجاجة"],["כוס","Cup","كوب"],
  ["מים מינרליים","Mineral water","مياه معدنية"],["ענבים","Grape","عنب"],["תפוזים","Orange","برتقال"],
  ["תפוח","Apple","تفاح"],["אננס","Pineapple","أناناس"],["מיץ","Juice","عصير"],["רול שוקולד","Chocolate roll","رول شوكولاتة"],
  ["יחידות","pcs","قطع"],["יח'","pcs","قطع"],["שתיה","Drink","مشروب"],["גדולה","Large","كبيرة"],["גדול","Large","كبير"],
  ["קטנה","Small","صغيرة"],["קטן","Small","صغير"],["רגיל","Regular","عادي"],["באקט","Bucket","باكت"],["פארטי","Party","بارتي"],
];
export function burgerTitle(he: string) {
  function translate(column: number) {
    let value = he.replaceAll('׳', "'").replaceAll("ג'וניור", 'ג׳וניור').replace("וופר ג׳וניור", "וופר ג'וניור");
    for (const term of terms) value = value.replaceAll(term[0], term[column]);
    return /[א-ת]/.test(value) ? undefined : value;
  }
  return { he, en: translate(1), ar: translate(2) };
}

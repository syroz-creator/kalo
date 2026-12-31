import { withCalories } from '../data/restaurantCalories';
import { apiUrl } from '../services/serverConnection';
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, ExternalLink, Loader2, Search, Utensils, X } from 'lucide-react';
import { localized, menuTTL, restaurants, searchMenu, type MenuItem, type Restaurant, type RestaurantMenu } from '../data/restaurants';
import { getLocale, t, useLanguage } from '../i18n';
import { cachedMenu, loadMenu } from '../services/restaurantMenu';
import type { LoggedItem, MealType } from '../types';
import { parseDateKey } from '../utils/date';
import { useDialogFocus } from '../utils/useDialogFocus';
import './restaurants.css';

type Props = {
  date: string;
  onClose: () => void;
  onLog: (entry: Omit<LoggedItem, 'id' | 'createdAt'>) => Promise<boolean>;
};

function Photo({ src, large = false }: { src?: string; large?: boolean }) {
  if (src?.startsWith("https://www.burgerking.co.il/wp-content/uploads/")) {
    src = apiUrl("/api/restaurants/burgerking/photo?src=" + encodeURIComponent(src));
  }
  const [failed, setFailed] = useState(false);
  return <span className={large ? 'restaurant-photo restaurant-hero' : 'restaurant-photo'}>
    {src && !failed ? <img alt="" src={src} loading={large ? "eager" : "lazy"} referrerPolicy="no-referrer" onError={() => setFailed(true)} /> : <Utensils size={24} />}
  </span>;
}

const money = (price?: number) => price === undefined ? t('Price unavailable') :
  new Intl.NumberFormat(getLocale(), { currency: 'ILS', style: 'currency', minimumFractionDigits: 0 }).format(price);

function Details({ item, id }: { item: MenuItem; id: Restaurant }) {
  const lang = useLanguage();
  const brand = restaurants[id];
  const unavailable = t('Unavailable');
  const nutrition = item.nutrition;
  const description = localized(item.description, lang);
  return <article className="restaurant-details">
    <Photo src={item.image} large />
    <p className="restaurant-brand">{brand.name} · {t(item.category)}</p>
    <h1 dir="auto">{localized(item.name, lang)}</h1>
    {lang !== 'he' && <p dir="auto">{item.name.he}</p>}
    <strong>{money(item.price)}</strong>
    <h2>{t('Description')}</h2><p dir="auto">{description || unavailable}</p>
    <h2>{item.ingredients ? t('Ingredients mentioned') : t('Ingredients')}</h2><p dir="auto">{localized(item.ingredients, lang) || (description ? t('See description. A full ingredient list is unavailable.') : unavailable)}</p>
    <h2>{t('Nutrition per serving')}</h2>
    {nutrition ? <>
      <dl>{([['calories','Calories','kcal'], ['protein','Protein','g'], ['carbs','Carbs','g'], ['fat','Fat','g'],
        ['grams','Serving weight','g'], ['sugars','Sugars','g'], ['sodium','Sodium','mg']] as const).map(([key,label,unit]) =>
        <div key={key}><dt>{t(label)}</dt><dd>{nutrition[key] === undefined ? unavailable : (item.estimated && key === 'calories' ? '≈ ' : '') + nutrition[key] + ' ' + t(unit)}</dd></div>)}</dl>
      {item.estimated ? <p>{t('Estimated calories. Portions and recipes vary.')} {t(item.calorieBasis!)}</p>
        : id === 'kfc' ? <p>{t('KFC Israel · 2025')}</p>
        : id === 'mcdonalds' && <p>{t('Source: McDonald’s Israel calculator, December 2026.')}</p>}
    </> : <p>{t('Unavailable. Missing values are excluded from diary totals.')}</p>}
    <h2>{t('Allergens')}</h2>
    <div>
      {item.warnings ? <>
        {!!item.warnings.contains.length && <p>{t('Contains {items}', { items: item.warnings.contains.map(name => t(name)).join(', ') })}</p>}
        <p>{t('May contain {items}', { items: item.warnings.possible.map(name => t(name)).join(', ') })}</p>
        <p>{t('Check the September 2025 chart and confirm with the restaurant.')}</p>
      </> : <p>{t('Item details unavailable. Check with the restaurant before ordering.')}</p>}
    </div>
    {id === 'mcdonalds' && <p>{t('McDonald’s Israel reports gluten in its kitchens and possible nut and peanut cross-contact.')}</p>}
    {[[brand.menu, 'Official menu'], [id === 'mcdonalds' ? 'https://www.mcdonalds.co.il/מהפיכת_התזונה/רכיבי_המזון' : '', 'Ingredients'], [brand.nutrition, 'Nutrition calculator'], [brand.allergens, 'Allergen information']].map(([url, label]) =>
      url && <a key={url} target="_blank" rel="noreferrer" href={url}>{t(label)} <ExternalLink size={14} /></a>)}
  </article>;
}

export function RestaurantMode({ date, onClose, onLog }: Props) {
  const lang = useLanguage();
  const [id, setId] = useState<Restaurant>();
  const [menu, setMenu] = useState<RestaurantMenu | null>(null);
  const [selected, setSelected] = useState<MenuItem>();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [retry, setRetry] = useState(0);
  const [failure, setFailure] = useState(false);
  const [saving, setSaving] = useState(false);
  const [meal, setMeal] = useState<MealType>('lunch');
  const scroll = useRef<HTMLDivElement>(null);
  const position = useRef(0);
  function back() {
    if (saving) return;
    if (selected) setSelected(undefined);
    else if (id) { setId(undefined); setMenu(null); setQuery(''); setFilter(''); setFailure(false); position.current = 0; }
    else onClose();
  }
  const dialog = useDialogFocus<HTMLDivElement>(true, back);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setFailure(false);
    setMenu(cachedMenu(id));
    loadMenu(id, controller.signal).then(data => {
      if (!controller.signal.aborted) setMenu(data);
    }).catch(() => { if (!controller.signal.aborted) setFailure(true); });
    return () => controller.abort();
  }, [id, retry]);
  useEffect(() => { if (scroll.current) scroll.current.scrollTop = selected ? 0 : position.current; }, [selected, id]);

  const items = menu ? withCalories(menu.restaurant, menu.items) : [];
  const categories = [...new Set(items.map(item => item.category))];
  const results = searchMenu(items, query, filter);
  async function log() {
    if (!id || !selected || saving) return;
    setSaving(true);
    const brand = restaurants[id].name;
    const nutrition = selected.nutrition;
    const missing = (['calories','protein','carbs','fat'] as const).filter(key => nutrition?.[key] === undefined);
    try {
      const ok = await onLog({
        date, meal, source: 'custom', quantity: 1, unit: 'serving', brand,
        name: brand + ' · ' + localized(selected.name, lang) + ' · ' + t(selected.category) + (selected.estimated ? ' · ≈ ' + t(selected.calorieBasis!) : ''),
        foodId: 'restaurant-' + id + '-' + selected.id,
        // Existing diary arithmetic and backup format require numeric contributions.
        // Missing fields contribute nothing and are marked unknown throughout the diary.
        missingNutrition: missing, calories: nutrition?.calories ?? 0, protein: nutrition?.protein ?? 0,
        fat: nutrition?.fat ?? 0, carbs: nutrition?.carbs ?? 0,
      });
      if (ok) onClose();
    } finally { setSaving(false); }
  }

  return <div ref={dialog} className="detail-page manual-page restaurant-mode" role="dialog" aria-modal="true" aria-label={t('Restaurant Mode')}>
    <header><button className="text-back" disabled={saving} onClick={back}><ChevronLeft size={18} />
      {selected && id ? restaurants[id].name : id ? t('Restaurants') : t('Today')}</button>
      <button className="icon-command" aria-label={t('Close')} disabled={saving} onClick={onClose}><X size={20} /></button></header>
    <div ref={scroll} className="detail-scroll">
      {!id ? <>
        <h1>{t('Restaurant Mode')}</h1>
        <p className="settings-note">{t('Choose an Israeli menu')}</p>
        {(Object.keys(restaurants) as Restaurant[]).map(key => <button key={key} className="restaurant-row" onClick={() => setId(key)}>
          <span className="restaurant-logo"><img src={restaurants[key].logo} alt="" /></span>
          <strong>{restaurants[key].name}</strong><ChevronRight size={18} />
        </button>)}
      </> : selected ? <Details item={selected} id={id} /> : <>
        <h1><span className="restaurant-logo"><img src={restaurants[id].logo} alt="" /></span>{restaurants[id].name}</h1>
        {failure ? <div role="alert"><p>{t('Menu unavailable. Please try again.')}</p>
          <button className="manual-log" onClick={() => setRetry(n => n + 1)}>{t('Try again')}</button></div>
          : !menu ? <div className="workouts-empty" role="status"><Loader2 className="animate-spin" />{t('Loading menu…')}</div> : <>
            <div className="restaurant-tools">
              <label className="recipe-search"><Search size={18} /><input type="search" dir="auto" value={query}
                aria-label={t('Search menu')} placeholder={t('Search menu')} onChange={event => {setQuery(event.target.value); scroll.current?.scrollTo(0,0);}} /></label>
              <select aria-label={t('Category')} value={filter} onChange={event => {setFilter(event.target.value); scroll.current?.scrollTo(0,0);}}>
                <option value="">{t('All items')}</option>
                {categories.map(key => <option key={key} value={key}>{t(key)}</option>)}
              </select>
            </div>
            <p className="settings-note">{Date.now() - menu.updated >= menuTTL && t('Saved menu · ')}
              {t('Updated {date}', { date: new Date(menu.updated).toLocaleString(getLocale(), { dateStyle: 'short', timeStyle: 'short' }) })}</p>
            {!results.length && <p role="status">{t('No menu items found')}</p>}
            {categories.map(category => {
              const group = results.filter(item => item.category === category);
              return group.length > 0 && <section key={category}><h2>{t(category)}</h2>
                {group.map(item => <button key={item.id} className="restaurant-row" onClick={() => {
                  position.current = scroll.current?.scrollTop ?? 0; setSelected(item);
                }}>
                  <Photo src={item.image} />
                  <span><strong dir="auto">{localized(item.name,lang)}</strong><small>{money(item.price)}
                    {item.nutrition?.calories !== undefined && <> · {item.estimated && '≈ '}{item.nutrition.calories} {t('kcal')}{item.calorieBasis?.startsWith('Per ') && ' · ' + t(item.calorieBasis)}</>}</small></span>
                  <ChevronRight size={16} />
                </button>)}
              </section>;
            })}
          </>}
      </>}
    </div>
    {selected && <footer className="detail-footer">
      <fieldset className="meal-segments"><legend>{t('Meal type')} · {parseDateKey(date).toLocaleDateString(getLocale())}</legend>
        <div>{(['breakfast','lunch','dinner','snacks'] as const).map(value => <button key={value} disabled={saving}
          aria-pressed={meal === value} className={meal === value ? 'is-selected' : ''} onClick={() => setMeal(value)}>
          {t(value.charAt(0).toUpperCase() + value.slice(1))}</button>)}</div></fieldset>
      <button className="primary-command" disabled={saving} onClick={log}>{saving ? <Loader2 className="animate-spin" /> : <Check size={18} />}{t('Log meal')}</button>
    </footer>}
  </div>;
}

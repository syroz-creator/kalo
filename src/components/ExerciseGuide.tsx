import { useEffect, useRef, useState } from 'react';
import { getLanguage, t } from '../i18n';
import { LocalExercise } from './LocalExercise';
import { demoMatches, exerciseDemo } from '../services/exerciseDemo';

type Guide = [en: string, ar: string, he: string];
const guides = new Map<string, Guide>(Object.entries({
  'Dumbbell floor press': [
    'Practice empty-handed first. Lie on your back, knees bent and feet flat. Keep elbows 30–45° from your sides, wrists straight above elbows. Press both hands up over your chest. Slowly lower until your upper arms gently touch the floor. Pause without bouncing. Stop if it hurts.',
    'جرّب أولاً بدون أوزان. استلقِ على ظهرك مع ثني الركبتين والقدمين على الأرض. أبعد المرفقين عن جسمك بزاوية 30–45° وخلي الرسغين مستقيمين فوق المرفقين. ادفع إيديك فوق صدرك ثم نزّل ببطء حتى يلمس أعلى ذراعيك الأرض برفق. توقّف لحظة بدون ارتداد. توقّف إذا شعرت بألم.',
    'מתרגלים קודם בלי משקולות. שוכבים על הגב בברכיים כפופות וכפות רגליים על הרצפה. המרפקים בזווית 30–45° מהגוף ושורשי כפות הידיים ישרים מעל המרפקים. לוחצים מעלה מעל החזה ומורידים לאט עד שהזרועות נוגעות בעדינות ברצפה. עוצרים לרגע בלי להקפיץ. אם כואב מפסיקים.'],
  'Push-ups': [
    'Keep your trunk straight, lower your chest and press back up. Try a wall for less resistance.',
    'خلّي جسمك مستقيم، نزّل صدرك وادفع لفوق. جرّب على الحيط لتخفيف المقاومة.',
    'שומרים על גוף ישר, מורידים את החזה ודוחפים בחזרה. אפשר להקל בעזרת קיר.'],
  'Overhead triceps extensions': [
    'Hold one light weight with both hands. Keep elbows steady, lower behind your head and straighten your arms.',
    'امسك وزن خفيف بإيديك الثنتين. ثبّت المرفقين، نزّل خلف راسك ومدّ ذراعيك.',
    'אוחזים במשקולת קלה בשתי ידיים. מקבעים מרפקים, מורידים מאחורי הראש ומיישרים זרועות.'],
  'Bent-over dumbbell rows': [
    'Hinge at the hips with a neutral back. Draw both elbows toward your hips and slowly lower.',
    'انحنِ من الورك وخلّي ظهرك مستقيم. اسحب المرفقين باتجاه الوركين ونزّل ببطء.',
    'מטים את הגוף מהירכיים בגב ניטרלי. מושכים מרפקים לכיוון האגן ומורידים לאט.'],
  'Single-arm dumbbell rows': [
    'Brace the free hand on your thigh. Pull toward your hip without twisting. Repeat on both sides.',
    'اسند إيدك الفاضية على فخذك. اسحب باتجاه الورك بدون لفّ جسمك وبدّل الجهة.',
    'תומכים ביד הפנויה על הירך. מושכים לכיוון האגן בלי לסובב את הגוף ומחליפים צד.'],
  'Bicep curls': [
    'Face palms forward. Keep elbows by your sides, curl toward your shoulders and slowly lower.',
    'وجّه الكفوف لقدّام. ثبّت المرفقين جنب جسمك وارفع للكتفين ونزّل ببطء.',
    'כפות הידיים לפנים. מצמידים מרפקים לגוף, מכופפים לכיוון הכתפיים ומורידים לאט.'],
  'Hammer curls': [
    'Face palms inward with thumbs up. Bend your elbows without swinging and lower slowly.',
    'وجّه الكفوف لجوا والإبهام لفوق. اثنِ المرفقين بدون تأرجح ونزّل ببطء.',
    'כפות הידיים פנימה ואגודלים למעלה. מכופפים מרפקים בלי תנופה ומורידים לאט.'],
  'Gentle stretching': [
    'Bring one arm gently across your chest. Breathe normally, avoid bouncing and switch sides.',
    'حرّك ذراعك برفق عبر صدرك، تنفّس طبيعي وبدّل الجهة بدون نطّ.',
    'מקרבים זרוע לרוחב החזה בעדינות, נושמים כרגיל ומחליפים צד בלי ניעות.'],
  'Walking': [
    'Walk at a comfortable pace with relaxed shoulders and a natural arm swing.',
    'امشِ بسرعة مريحة وارخِ كتافك وحرّك ذراعيك بشكل طبيعي.',
    'הולכים בקצב נוח בכתפיים רפויות ובתנועות ידיים טבעיות.'],
  'Goblet squats': [
    'Keep one weight close to your chest. Sit back with heels down, knees tracking toes, then stand.',
    'قرّب وزن واحد من صدرك. ارجع للخلف والكعبين عالأرض والركب باتجاه أصابع القدم، ثم قف.',
    'מחזיקים משקולת קרוב לחזה. מתיישבים לאחור, עקבים על הקרקע וברכיים בכיוון האצבעות, וקמים.'],
  'Romanian deadlifts': [
    'Soften your knees and push your hips back. Keep weights near your legs and back neutral. Stand by extending your hips.',
    'اثنِ الركب شوي وادفع الورك للخلف. خلّي الأوزان قريبة من رجليك والظهر مستقيم وارجع وقف.',
    'מכופפים מעט ברכיים ושולחים אגן לאחור. שומרים על גב ניטרלי ומשקולות קרובות לרגליים וחוזרים לעמידה.'],
  'Calf raises': [
    'Use support for balance. Rise onto the balls of your feet, pause and slowly lower your heels.',
    'استند للتوازن. ارفع كعبيك، توقّف لحظة ونزّلهم ببطء.',
    'נעזרים בתמיכה לשיווי משקל. עולים על כריות כף הרגל, עוצרים ומורידים עקבים לאט.'],
  'Planks': [
    'Start on your forearms and knees, elbows under shoulders. Keep a straight line from head to knees and breathe normally. Try 5 seconds, then rest. Stop if your hips sag or anything hurts. When comfortable, try 10 seconds or lift your knees and balance on your toes.',
    'ابدأ على الساعدين والركبتين والمرفقين تحت الكتفين. حافظ على خط مستقيم من الرأس للركبتين وتنفس طبيعي. جرّب 5 ثواني وارتاح. توقّف إذا نزل الحوض أو حسّيت بألم. لما ترتاح للحركة جرّب 10 ثواني أو ارفع ركبتيك واستند على أصابع القدمين.',
    'מתחילים על האמות והברכיים, מרפקים מתחת לכתפיים. שומרים על קו ישר מהראש עד הברכיים ונושמים רגיל. מנסים 5 שניות ונחים. אם האגן שוקע או כואב, עוצרים. כשנוח אפשר לנסות 10 שניות או להרים את הברכיים ולהישען על בהונות הרגליים.'],
  'Dumbbell shoulder press': [
    'Start at shoulder level. Press up without arching your back, then lower slowly.',
    'ابدأ عند الكتفين وارفع لفوق بدون تقويس ظهرك، ثم نزّل ببطء.',
    'מתחילים בגובה הכתפיים, לוחצים מעלה בלי להקשית את הגב ומורידים לאט.'],
  'Lateral raises': [
    'Use very light weights or empty hands. With soft elbows raise sideways up to shoulder height, then lower.',
    'استخدم أوزان خفيفة جداً أو بدون أوزان. اثنِ المرفقين شوي وارفع جانبياً لحد الكتفين ونزّل.',
    'במשקל קל מאוד או בידיים ריקות, מרימים לצדדים עד גובה הכתפיים במרפקים מעט כפופים ומורידים.'],
  'Dumbbell shrugs': [
    'Keep arms straight. Lift shoulders toward your ears without rolling, then release slowly.',
    'خلّي ذراعيك مستقيمة وارفع الكتفين باتجاه الأذنين بدون تدوير ونزّل ببطء.',
    'בידיים ישרות מרימים כתפיים לכיוון האוזניים בלי לסובב ומורידים לאט.'],
  'Reverse flys': [
    'Hinge at the hips with a neutral back. Open slightly bent arms sideways with little or no weight, then lower.',
    'انحنِ من الورك بظهر مستقيم. افتح ذراعيك جانبياً مع ثني بسيط ووزن خفيف أو بدونه ثم نزّل.',
    'מטים גוף מהאגן בגב ניטרלי. פותחים זרועות מעט כפופות לצדדים במשקל קל או בלעדיו ומורידים.'],
} satisfies Record<string, Guide>));

function Demo({ name }: { name: string }) {
  const [online, setOnline] = useState(() => Boolean(demoMatches.get(name)));
  const fallback = () => setOnline(false);
  return <>
    {online ? <OnlineDemo name={name} fallback={fallback} /> : <LocalExercise name={name} />}
    {demoMatches.get(name) && <small className="guide-source">
      <button type="button" onClick={() => setOnline(!online)}>{t(online ? 'Local guide' : 'Online demo')}</button>
      <a href="https://ascendapi.com" target="_blank" rel="noopener noreferrer">{t('ExerciseDB by AscendAPI')}</a>
    </small>}
  </>;
}

function OnlineDemo({ name, fallback }: { name: string; fallback: () => void }) {
  const [src, setSrc] = useState<string>();
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timeout = window.setTimeout(() => setState(current => current === 'loading' ? 'unavailable' : current), 6000);
    exerciseDemo(name, signal).then(url => {
      if (signal.aborted) return;
      if (url) setSrc(url);
      else setState('unavailable');
    }).catch(() => { if (!signal.aborted) setState('unavailable'); });
    return () => { controller.abort(); window.clearTimeout(timeout); };
  }, [name]);

  useEffect(() => { if (state === 'unavailable') fallback(); }, [state, fallback]);
  return <>
    <div className="exercise-demo" aria-busy={state === 'loading'}>
      {state !== 'ready' && <span role="status">{state === 'loading' ? t('Loading animation…') : t('Animation unavailable')}</span>}
      {src && state !== 'unavailable' && <img src={src} alt={t(name)} hidden={state !== 'ready'} referrerPolicy="no-referrer"
        onLoad={() => setState('ready')} onError={() => setState('unavailable')} />}
    </div>
    {state === 'ready' && name === 'Single-arm dumbbell rows' && <small>{t('Bench support shown. ')}</small>}
    {state === 'ready' && name === 'Calf raises' && <small>{t('Step shown. ')}</small>}
  </>;
}

export function ExerciseGuide({ name }: { name: string }) {
  const guide = guides.get(name);
  const instructions = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const parent = instructions.current?.closest('details');
    if (!parent) return;
    const toggle = () => setOpen(parent.open);
    toggle();
    parent.addEventListener('toggle', toggle);
    return () => parent.removeEventListener('toggle', toggle);
  }, [guide]);
  if (!guide) return null;
  const [en, ar, he] = guide;
  return <>
    {open && <Demo key={name} name={name} />}
    <p ref={instructions} className="challenge-note">{{ en, ar, he }[getLanguage()]}</p>
  </>;
}

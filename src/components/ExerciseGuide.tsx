import { getLanguage, t } from '../i18n';

// Each pose uses a 120 × 120 frame. The last point of each arm anchors the dumbbell.
type Pose = [headX: number, headY: number, body: string, arms: string[], grip?: number];
const upright = 'M60 32V69L46 108M60 69L74 108';
const side = 'M55 32L53 70L55 108';
const hinge = 'M76 50L43 70L55 86L48 108';
const standing: Pose = [60, 20, upright, ['60,35 43,55 40,78', '60,35 77,55 80,78']];
const bent: Pose = [86, 43, hinge, ['76,50 76,72 76,94']];
const curl: Pose = [56, 20, side, ['55,34 56,57 60,79']];
const curled: Pose = [56, 20, side, ['55,34 59,57 70,37']];
const overhead: Pose = [60, 31, 'M60 43V74L46 108M60 74L74 108', ['60,45 43,27 43,8','60,45 77,27 77,8']];
const push = 'M86 66L46 85L9 106';
type Guide = [start: Pose, end: Pose, en: string, ar: string, he: string];
const guides = new Map<string, Guide>(Object.entries({
  'Dumbbell floor press': [
    [18,98,'M30 104H69L88 77L105 106',['34,103 56,103 56,81']],
    [18,98,'M30 104H69L88 77L105 106',['34,103 34,81 34,59']],
    'Lie on your back, knees bent. Press above your chest and lower until your upper arms gently touch the floor.',
    'استلقِ على ظهرك واثنِ ركبك. ارفع فوق صدرك ونزّل بهدوء لحد ما يلمس أعلى ذراعيك الأرض.',
    'שוכבים על הגב בברכיים כפופות. לוחצים מעלה מעל החזה ומורידים בעדינות עד שהזרועות נוגעות ברצפה.'],
  'Push-ups': [
    [98,60,push,['86,66 86,87 86,108'],0],
    [102,87,'M90 90L47 98L9 106',['90,90 70,91 81,108'],0],
    'Keep your trunk straight, lower your chest and press back up. Try a wall for less resistance.',
    'خلّي جسمك مستقيم، نزّل صدرك وادفع لفوق. جرّب على الحيط لتخفيف المقاومة.',
    'שומרים על גוף ישר, מורידים את החזה ודוחפים בחזרה. אפשר להקל בעזרת קיר.'],
  'Overhead triceps extensions': [
    [58,34,'M55 46V74L55 108',['55,47 43,25 30,44']],
    [58,34,'M55 46V74L55 108',['55,47 44,26 45,6']],
    'Hold one light weight with both hands. Keep elbows steady, lower behind your head and straighten your arms.',
    'امسك وزن خفيف بإيديك الثنتين. ثبّت المرفقين، نزّل خلف راسك ومدّ ذراعيك.',
    'אוחזים במשקולת קלה בשתי ידיים. מקבעים מרפקים, מורידים מאחורי הראש ומיישרים זרועות.'],
  'Bent-over dumbbell rows': [bent,[86,43,hinge,['76,50 52,47 59,68']],
    'Hinge at the hips with a neutral back. Draw both elbows toward your hips and slowly lower.',
    'انحنِ من الورك وخلّي ظهرك مستقيم. اسحب المرفقين باتجاه الوركين ونزّل ببطء.',
    'מטים את הגוף מהירכיים בגב ניטרלי. מושכים מרפקים לכיוון האגן ומורידים לאט.'],
  'Single-arm dumbbell rows': [
    [86,43,hinge+'M76 50L53 85',['76,50 76,72 76,94']],
    [86,43,hinge+'M76 50L53 85',['76,50 52,47 59,68']],
    'Brace the free hand on your thigh. Pull toward your hip without twisting. Repeat on both sides.',
    'اسند إيدك الفاضية على فخذك. اسحب باتجاه الورك بدون لفّ جسمك وبدّل الجهة.',
    'תומכים ביד הפנויה על הירך. מושכים לכיוון האגן בלי לסובב את הגוף ומחליפים צד.'],
  'Bicep curls': [curl,curled,'Face palms forward. Keep elbows by your sides, curl toward your shoulders and slowly lower.',
    'وجّه الكفوف لقدّام. ثبّت المرفقين جنب جسمك وارفع للكتفين ونزّل ببطء.',
    'כפות הידיים לפנים. מצמידים מרפקים לגוף, מכופפים לכיוון הכתפיים ומורידים לאט.'],
  'Hammer curls': [[56,20,side,curl[3],90],[56,20,side,curled[3],90],
    'Face palms inward with thumbs up. Bend your elbows without swinging and lower slowly.',
    'وجّه الكفوف لجوا والإبهام لفوق. اثنِ المرفقين بدون تأرجح ونزّل ببطء.',
    'כפות הידיים פנימה ואגודלים למעלה. מכופפים מרפקים בלי תנופה ומורידים לאט.'],
  'Gentle stretching': [[60,20,upright,standing[3],0],[60,20,upright,['60,35 38,37 20,40','60,35 43,49 40,30'],0],
    'Bring one arm gently across your chest. Breathe normally, avoid bouncing and switch sides.',
    'حرّك ذراعك برفق عبر صدرك، تنفّس طبيعي وبدّل الجهة بدون نطّ.',
    'מקרבים זרוע לרוחב החזה בעדינות, נושמים כרגיל ומחליפים צד בלי ניעות.'],
  'Walking': [[60,20,'M60 32V70L40 107M60 70L74 86L72 108',['60,35 78,57 93,45','60,35 41,55 47,70'],0],
    [60,20,'M60 32V70L82 108M60 70L50 90L31 99',['60,35 39,51 45,65','60,35 71,56 88,47'],0],
    'Walk at a comfortable pace with relaxed shoulders and a natural arm swing.',
    'امشِ بسرعة مريحة وارخِ كتافك وحرّك ذراعيك بشكل طبيعي.',
    'הולכים בקצב נוח בכתפיים רפויות ובתנועות ידיים טבעיות.'],
  'Goblet squats': [[56,20,side,['55,35 65,55 70,35']],[70,42,'M63 52L36 79L68 82L58 108',['63,52 72,72 79,52']],
    'Keep one weight close to your chest. Sit back with heels down, knees tracking toes, then stand.',
    'قرّب وزن واحد من صدرك. ارجع للخلف والكعبين عالأرض والركب باتجاه أصابع القدم، ثم قف.',
    'מחזיקים משקולת קרוב לחזה. מתיישבים לאחור, עקבים על הקרקע וברכיים בכיוון האצבעות, וקמים.'],
  'Romanian deadlifts': [curl,[76,41,'M67 49L36 71L55 86L50 108',['67,49 65,71 63,93']],
    'Soften your knees and push your hips back. Keep weights near your legs and back neutral. Stand by extending your hips.',
    'اثنِ الركب شوي وادفع الورك للخلف. خلّي الأوزان قريبة من رجليك والظهر مستقيم وارجع وقف.',
    'מכופפים מעט ברכיים ושולחים אגן לאחור. שומרים על גב ניטרלי ומשקולות קרובות לרגליים וחוזרים לעמידה.'],
  'Calf raises': [[56,20,side+'H69',curl[3]],[56,12,'M55 24L53 62L55 100L69 108',['55,26 56,49 60,71']],
    'Use support for balance. Rise onto the balls of your feet, pause and slowly lower your heels.',
    'استند للتوازن. ارفع كعبيك، توقّف لحظة ونزّلهم ببطء.',
    'נעזרים בתמיכה לשיווי משקל. עולים על כריות כף הרגל, עוצרים ומורידים עקבים לאט.'],
  'Planks': [[91,75,'M79 80L45 91L21 107H8',['79,80 79,107 103,107'],0],
    [91,75,'M79 80L45 93L8 107',['79,80 79,107 103,107'],0],
    'Place elbows under shoulders. Hold a straight line, breathing freely. Use knees or toes and stop before form slips.',
    'خلّي المرفقين تحت الكتفين والجسم مستقيم، وتنفس براحة. ارتكز على الركب أو أصابع القدم ووقّف قبل ما تتغيّر الوضعية.',
    'מניחים מרפקים מתחת לכתפיים. שומרים על קו ישר ונושמים. נשענים על הברכיים או האצבעות ועוצרים לפני איבוד היציבה.'],
  'Dumbbell shoulder press': [[60,31,overhead[2],['60,45 36,50 36,29','60,45 84,50 84,29']],overhead,
    'Start at shoulder level. Press up without arching your back, then lower slowly.',
    'ابدأ عند الكتفين وارفع لفوق بدون تقويس ظهرك، ثم نزّل ببطء.',
    'מתחילים בגובה הכתפיים, לוחצים מעלה בלי להקשית את הגב ומורידים לאט.'],
  'Lateral raises': [standing,[60,20,upright,['60,35 36,35 14,40','60,35 84,35 106,40']],
    'Use very light weights or empty hands. With soft elbows raise sideways up to shoulder height, then lower.',
    'استخدم أوزان خفيفة جداً أو بدون أوزان. اثنِ المرفقين شوي وارفع جانبياً لحد الكتفين ونزّل.',
    'במשקל קל מאוד או בידיים ריקות, מרימים לצדדים עד גובה הכתפיים במרפקים מעט כפופים ומורידים.'],
  'Dumbbell shrugs': [standing,[60,20,upright,['60,35 43,29 40,70','60,35 77,29 80,70']],
    'Keep arms straight. Lift shoulders toward your ears without rolling, then release slowly.',
    'خلّي ذراعيك مستقيمة وارفع الكتفين باتجاه الأذنين بدون تدوير ونزّل ببطء.',
    'בידיים ישרות מרימים כתפיים לכיוון האוזניים בלי לסובב ומורידים לאט.'],
  'Reverse flys': [[60,38,'M60 50V73L43 108M60 73L77 108',['60,52 49,73 54,93','60,52 71,73 66,93']],
    [60,38,'M60 50V73L43 108M60 73L77 108',['60,52 36,51 14,56','60,52 84,51 106,56']],
    'Hinge at the hips with a neutral back. Open slightly bent arms sideways with little or no weight, then lower.',
    'انحنِ من الورك بظهر مستقيم. افتح ذراعيك جانبياً مع ثني بسيط ووزن خفيف أو بدونه ثم نزّل.',
    'מטים גוף מהאגן בגב ניטרלי. פותחים זרועות מעט כפופות לצדדים במשקל קל או בלעדיו ומורידים.'],
} satisfies Record<string, Guide>));

function Figure({ pose: [x, y, body, arms, grip] }: { pose: Pose }) {
  return <g stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" fill="none">
    <path d="M5 113H115" stroke="var(--border)" strokeWidth="2" />
    <circle cx={x} cy={y} r="9" fill="currentColor" stroke="none" />
    <path d={body} />
    {arms.map((points, i) => <g key={i} stroke="var(--gold)" strokeWidth="5">
      <polyline points={points} />
      {grip !== 0 && <path transform={`translate(${points.split(' ').at(-1)}) rotate(${grip ?? 0})`}
        d="M-7 0H7M-7 -4V4M7 -4V4" strokeWidth="3" stroke="var(--water)" />}
    </g>)}
  </g>;
}

export function ExerciseGuide({ name }: { name: string }) {
  const guide = guides.get(name);
  if (!guide) return null;
  const [start, end, en, ar, he] = guide;
  return <>
    <svg viewBox="0 0 255 120" role="img" aria-label={t(name)} className="exercise-demo">
      <Figure pose={start} />
      <path d="M119 60H135L130 55M135 60L130 65" fill="none" stroke="currentColor" strokeWidth="2" />
      <g transform="translate(135 0)"><Figure pose={end} /></g>
    </svg>
    <p className="challenge-note">{{ en, ar, he }[getLanguage()]}</p>
  </>;
}

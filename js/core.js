/* core.js — utilities, persistent store, categories and finance math */
(function (global) {
  'use strict';

  // ---------- formatting ----------
  const nf0 = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 1 });
  const ils = (n) => {
    const v = Math.round(Number(n) || 0);
    return (v < 0 ? '-' : '') + '₪' + nf0.format(Math.abs(v));
  };
  const ilsShort = (n) => {
    const v = Number(n) || 0, a = Math.abs(v), s = v < 0 ? '-' : '';
    if (a >= 1e6) return s + '₪' + nf1.format(a / 1e6) + 'M';
    if (a >= 1e4) return s + '₪' + nf0.format(a / 1e3) + 'K';
    if (a >= 1e3) return s + '₪' + nf1.format(a / 1e3) + 'K';
    return s + '₪' + nf0.format(a);
  };
  const pct = (n, d = 0) => (Number.isFinite(n) ? n.toFixed(d) : '0') + '%';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  const HEB_MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];
  const HEB_MONTHS_SHORT = ['ינו׳', 'פבר׳', 'מרץ', 'אפר׳', 'מאי', 'יוני', 'יולי', 'אוג׳', 'ספט׳', 'אוק׳', 'נוב׳', 'דצמ׳'];
  const pad = (n) => String(n).padStart(2, '0');
  const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const monthKey = (iso) => String(iso).slice(0, 7);
  const curMonth = () => todayISO().slice(0, 7);
  const monthLabel = (mk, short) => { const [y, m] = mk.split('-').map(Number); return (short ? HEB_MONTHS_SHORT : HEB_MONTHS)[m - 1] + (short ? ' ' + String(y).slice(2) : ' ' + y); };
  const fmtDate = (iso) => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}.${m}.${y.slice(2)}`; };
  const addMonths = (mk, n) => { let [y, m] = mk.split('-').map(Number); m += n; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return `${y}-${pad(m)}`; };
  const lastMonths = (n, end = curMonth()) => { const out = []; for (let i = n - 1; i >= 0; i--) out.push(addMonths(end, -i)); return out; };
  const daysInMonth = (mk) => { const [y, m] = mk.split('-').map(Number); return new Date(y, m, 0).getDate(); };
  const dateFromMonths = (months) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + months); return d; };
  const fmtMonthYear = (d) => HEB_MONTHS[d.getMonth()] + ' ' + d.getFullYear();

  // ---------- categories ----------
  const CATEGORIES = [
    { id: 'food', name: 'אוכל', icon: '🍽' },
    { id: 'car', name: 'רכב ודלק', icon: '⛽' },
    { id: 'shopping', name: 'שופינג וטיפוח', icon: '🛍' },
    { id: 'business', name: 'הוצאות עסק', icon: '💼' },
    { id: 'subs', name: 'מנויים ובילויים', icon: '🎬' },
    { id: 'bills', name: 'חשבונות ודיור', icon: '🏠' },
    { id: 'transport', name: 'תחבורה', icon: '🚌' },
    { id: 'health', name: 'בריאות', icon: '🩺' },
    { id: 'other', name: 'אחר', icon: '•' }
  ];
  const catName = (id) => (CATEGORIES.find((c) => c.id === id) || CATEGORIES[CATEGORIES.length - 1]).name;

  // Keyword dictionary — the longest matching keyword wins (so "סופר פארם" beats "סופר").
  const KEYWORDS = {
    car: ['פז', 'דלק', 'סונול', 'דור אלון', 'אלון', 'ten', 'yellow', 'סדש', 'דלקן', 'חניה', 'חניון', 'חנייה', 'פנגו', 'pango', 'cellopark', 'סלופארק', 'אחוזות החוף', 'כביש 6', 'כביש חוצה', 'דרך ארץ', 'מוסך', 'צמיגים', 'טסט', 'רישוי רכב', 'ביטוח רכב', 'שטיפת רכב', 'easy park', 'gas station'],
    food: ['שופרסל', 'רמי לוי', 'ויקטורי', 'יוחננוף', 'מגה', 'טיב טעם', 'אושר עד', 'חצי חינם', 'יינות ביתן', 'קרפור', 'carrefour', 'am:pm', 'ampm', 'סופר', 'מכולת', 'מינימרקט', 'מאפיית', 'מאפייה', 'מאפה', 'wolt', 'וולט', 'תן ביס', '10bis', 'cibus', 'סיבוס', 'מסעד', 'קפה', 'cafe', 'coffee', 'ארומה', 'aroma', 'גרג', 'לנדוור', 'מקדונלד', 'mcdonald', 'burger', 'בורגר', 'פיצה', 'pizza', 'domino', 'דומינו', 'סושי', 'sushi', 'שווארמה', 'פלאפל', 'ג\'פניקה', 'japanika', 'bakery', 'גלידה', 'גלידריה', 'ביסטרו', 'bistro', 'בר ', 'פאב', 'starbucks', 'kfc', 'מזון', 'ירקות', 'פירות', 'קצביה', 'אטליז', 'פרי', 'פודס', 'foods'],
    shopping: ['סופר פארם', 'superpharm', 'super pharm', 'ניו פארם', 'גוד פארם', 'פארם', 'iherb', 'shein', 'שיין', 'aliexpress', 'עלי אקספרס', 'asos', 'zara', 'זארה', 'h&m', 'קסטרו', 'castro', 'רנואר', 'renuar', 'fox', 'פוקס', 'terminal x', 'טרמינל איקס', 'american eagle', 'אמריקן איגל', 'sephora', 'ספורה', 'mac cosmetics', 'מספרה', 'מספרת', 'קוסמטיק', 'ציפורניים', 'מניקור', 'גבות', 'nike', 'נייקי', 'adidas', 'אדידס', 'pull&bear', 'bershka', 'mango', 'מנגו', 'next', 'kiko', 'לאליין', 'laline', 'golf', 'גולף', 'הוניגמן', 'honigman', 'אורבניקה', 'urbanica', 'טוונטי פור סבן', 'tfs', 'אופנה', 'בגדי', 'נעלי', 'תכשיט', 'temu', 'טמו', 'amazon', 'אמזון', 'ebay', 'איביי', 'ikea', 'איקאה', 'אייס', 'ace', 'הום סנטר', 'מקס סטוק', 'max stock', 'יוניקלו'],
    business: ['canva', 'קנבה', 'adobe', 'אדובי', 'capcut', 'google workspace', 'gsuite', 'google ads', 'openai', 'chatgpt', 'claude', 'anthropic', 'notion', 'figma', 'microsoft', 'zoom', 'dropbox', 'wix', 'וויקס', 'shopify', 'godaddy', 'mailchimp', 'facebk', 'facebook ads', 'meta ads', 'meta platforms', 'tiktok ads', 'linkedin', 'ksp', 'קיי אס פי', 'באג', 'bug ', 'איווי', 'ivory', 'מחשבים', 'ציוד צילום', 'תאורה', 'רואה חשבון', 'רו"ח', 'הנהלת חשבונות', 'חשבונית ירוקה', 'greeninvoice', 'morning', 'icount', 'ביטוח לאומי', 'מס הכנסה', 'רשות המסים', 'אגרה', 'אגרות', 'envato', 'epidemic sound', 'artlist', 'later.com', 'linktree', 'squarespace', 'שילוח', 'דואר ישראל', 'משרד', 'קורס', 'סדנה', 'b&h', 'ugc'],
    subs: ['netflix', 'נטפליקס', 'spotify', 'ספוטיפיי', 'apple.com', 'icloud', 'itunes', 'disney', 'youtube', 'יוטיוב', 'קולנוע', 'סינמה', 'cinema', 'yes planet', 'לב סינמה', 'eventim', 'איוונטים', 'לאן', 'תיאטרון', 'הופעה', 'כרטיס', 'steam', 'playstation', 'xbox', 'נינטנדו', 'חדר כושר', 'holmes', 'הולמס', 'סטודיו', 'פילאטיס', 'יוגה', 'גו אקטיב', 'duolingo', 'chatgpt plus', 'patreon'],
    bills: ['חברת החשמל', 'חשמל', 'מקורות', 'תאגיד מים', 'מי ', 'ארנונה', 'עירית', 'עיריית', 'ועד בית', 'גז', 'סופרגז', 'אמישראגז', 'פזגז', 'בזק', 'פרטנר', 'partner', 'סלקום', 'cellcom', 'פלאפון', 'pelephone', 'hot ', 'הוט', 'yes ', 'גולן טלקום', 'רמי לוי תקשורת', 'we4g', '019', '012', 'שכר דירה', 'שכירות', 'ביטוח', 'הראל', 'מגדל', 'כלל ביטוח', 'הפניקס', 'מנורה', 'איילון', 'ליברה', 'ביטוח ישיר', 'aig'],
    transport: ['רב קו', 'רב-קו', 'rav kav', 'ravkav', 'moovit', 'מוביט', 'gett', 'גט טקסי', 'yango', 'יאנגו', 'uber', 'אובר', 'רכבת ישראל', 'רכבת', 'אגד', 'דן ', 'קווים', 'מטרופולין', 'אפיקים', 'bird', 'lime', 'מונית', 'taxi', 'אל על', 'el al', 'ישראייר', 'ארקיע', 'wizz', 'ryanair', 'booking', 'airbnb'],
    health: ['מכבי', 'כללית', 'מאוחדת', 'לאומית', 'בית מרקחת', 'רופא', 'מרפאה', 'מרפאת', 'שיניים', 'אופטיקה', 'משקפ', 'קופת חולים', 'פיזיותרפ', 'פסיכולוג', 'בית חולים', 'הדסה', 'איכילוב', 'שיבא']
  };

  const normalizeMerchant = (s) => String(s || '')
    .toLowerCase()
    .replace(/[‎‏‪-‮]/g, '')
    .replace(/["'״׳`]/g, '').replace(/[-_/*]/g, ' ')
    .replace(/\d{3,}/g, ' ')
    .replace(/[^\p{L}\p{N}&.\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  function categorize(merchant, memory) {
    const norm = normalizeMerchant(merchant);
    if (!norm) return { category: 'other', source: 'none' };
    if (memory && memory[norm]) return { category: memory[norm], source: 'memory' };
    // partial memory match (merchant names with a varying branch suffix)
    if (memory) {
      let best = null;
      for (const k in memory) {
        if (k.length >= 4 && (norm.startsWith(k) || k.startsWith(norm)) && (!best || k.length > best.length)) best = k;
      }
      if (best) return { category: memory[best], source: 'memory' };
    }
    const padded = ' ' + norm + ' ';
    let bestCat = null, bestLen = 0;
    for (const cat in KEYWORDS) {
      for (const kw0 of KEYWORDS[cat]) {
        const kw = kw0.toLowerCase();
        let hit;
        if (kw.trim().length <= 3) {
          // short keywords must start a word (avoid "פז" inside unrelated words)
          const k = kw.trim();
          hit = padded.includes(' ' + k + ' ') || padded.includes(' ' + k);
          if (hit && k.length <= 2) hit = padded.includes(' ' + k + ' ') || norm.startsWith(k + ' ') || norm === k;
        } else {
          hit = padded.includes(kw);
        }
        if (hit && kw.length > bestLen) { bestLen = kw.length; bestCat = cat; }
      }
    }
    return bestCat ? { category: bestCat, source: 'keyword' } : { category: 'other', source: 'none' };
  }

  // ---------- default state ----------
  const INCOME_SOURCES = [
    { id: 'ugc', name: 'UGC', business: true },
    { id: 'social', name: 'ניהול סושיאל', business: true },
    { id: 'workshops', name: 'סדנאות', business: true },
    { id: 'salary', name: 'משכורת / הכנסה קבועה', business: false },
    { id: 'other', name: 'אחר', business: true }
  ];
  const sourceName = (id) => (INCOME_SOURCES.find((s) => s.id === id) || { name: id }).name;

  const CHANNELS = [
    { id: 'brokerage', name: 'תיק השקעות (בלינק)', short: 'תיק השקעות', color: 'var(--c-brokerage)', hex: '#3A5FA8', desc: 'שוק ההון — נזיל' },
    { id: 'hishtalmut', name: 'קרן השתלמות לעצמאים', short: 'קרן השתלמות', color: 'var(--c-hishtalmut)', hex: '#1E8A6E', desc: 'פטורה ממס רווחי הון' },
    { id: 'cash', name: 'קופת מזומן / חירום והון לדירה', short: 'מזומן וחירום', color: 'var(--c-cash)', hex: '#D0662B', desc: 'קרן חירום + הון עצמי' },
    { id: 'realestate', name: 'הון עצמי בנדל"ן', short: 'נדל"ן', color: 'var(--c-realestate)', hex: '#B0568A', desc: 'שווי נכס פחות משכנתא' }
  ];

  const T = (text, done = false) => ({ id: uid(), text, done });
  const defaultMilestones = () => [
    {
      id: 's1', n: 1, age: 'גיל 19–20', auto: 'emergency',
      title: 'בניית תזרים מרובה מקורות ומשמעת הוצאות',
      desc: 'שילוב הכנסות מעסק ה-UGC וניהול הסושיאל יחד עם הכנסה קבועה נוספת, אורח חיים מחושב ללא בזבוזים מיותרים ובניית קרן חירום בסיסית.',
      tasks: [T('לפתוח תיק עוסק פטור / עסק זעיר ולהוציא חשבונית על כל עבודה'), T('להגדיר לפחות 2 מקורות הכנסה פעילים (UGC + ניהול סושיאל) + הכנסה קבועה'), T('להזין כל הכנסה דרך מפצל ההכנסות'), T('לייבא פירוט אשראי בכל חודש ולסווג הוצאות'), T('לקבוע תקציב חודשי ולעמוד בו 3 חודשים ברציפות'), T('לבנות קרן חירום של 3 חודשי מחיה בחשבון נזיל')],
      metrics: [T('שיעור חיסכון של 30% ומעלה, 3 חודשים ברציפות'), T('קרן חירום = 3 חודשי הוצאות'), T('2+ מקורות הכנסה פעילים')]
    },
    {
      id: 's2', n: 2, age: 'גיל 20–23', auto: 'brokerage100',
      title: 'פריצת מחסום ה-100,000 ש"ח הראשונים',
      desc: 'השלב הקריטי: הפקדה חודשית אוטומטית ועקבית לתיק ההשקעות עד חציית רף ה-100,000 ש"ח — הנקודה שבה הריבית דריבית מתחילה להאיץ את הצמיחה.',
      tasks: [T('לפתוח חשבון מסחר עם עמלות נמוכות (בלינק)'), T('להגדיר הפקדה חודשית קבועה בתאריך קבוע — אוטומטית'), T('לבחור קרנות מחקות מדד רחבות (S&P 500 / MSCI World) ולהיצמד לאסטרטגיה'), T('להגדיל את ההפקדה בכל העלאת מחיר ללקוחות'), T('לא למכור בירידות — להמשיך להפקיד')],
      metrics: [T('12 חודשי הפקדה ברציפות'), T('תיק ההשקעות חוצה ₪100,000')]
    },
    {
      id: 's3', n: 3, age: 'מגיל 20 — כל שנה', auto: 'hishtalmut',
      title: 'מקסום הטבות מס — קרן השתלמות לעצמאים',
      desc: 'פתיחת קרן השתלמות לעצמאים והגעה להפקדה שנתית מלאה עד לתקרה הפטורה ממס, כדי ליהנות מצמיחה בשוק ההון עם פטור ממס רווחי הון.',
      tasks: [T('לפתוח קרן השתלמות לעצמאים במסלול מנייתי / מחקה מדד'), T('להשוות דמי ניהול ולמקח (שאיפה: עד 0.5% מהצבירה)'), T('להגדיר הפקדה חודשית של כ-₪1,710'), T('להשלים את התקרה השנתית לפני סוף דצמבר'), T('לבדוק עם רו"ח את הניכוי בגין ההפקדה')],
      metrics: [T('הפקדה מלאה עד התקרה השנתית'), T('דמי ניהול נמוכים ממסלול ברירת המחדל')]
    },
    {
      id: 's4', n: 4, age: 'גיל 23–26', auto: 'equity',
      title: 'צבירת 150–250 אלף ש"ח הון עצמי וכניסה לנדל"ן',
      desc: 'מחקר שוק לאיתור נכס מתחת למחיר השוק, בדיקת מינוף חכם (משכנתא / מימון), השבחה קלה והשכרה שמכסה את ההחזרים.',
      tasks: [T('לצבור ₪150,000–250,000 הון עצמי נזיל'), T('לקבל אישור עקרוני למשכנתא ולבדוק יחס החזר מול הכנסה'), T('לחקור 2–3 אזורים עם פוטנציאל השבחה ומחיר מתחת לממוצע'), T('לבנות תחשיב: שכירות צפויה מול החזר חודשי'), T('השבחה קלה (צבע, מטבח, חלוקה) לפני השכרה'), T('לבדוק מול רו"ח זכאות לפטור ממס שבח, כולל תנאי ההחזקה (18 חודשים)')],
      metrics: [T('הון עצמי של ₪150K+ מוכן'), T('שכירות שמכסה 100% מההחזר החודשי')]
    },
    {
      id: 's5', n: 5, age: 'גיל 26–30', auto: 'networth',
      title: 'גלגול הון והגעה למיליון הראשון',
      desc: 'מימוש או מינוף עליית הערך, העברת הרווח העודף להשקעה בשוק ההון, רכישת נכס נוסף ואיחוד שווי נקי של 1,000,000 ש"ח על פני כלל האפיקים.',
      tasks: [T('שמאות / שערוך לנכס ובחינת מימוש מול מינוף'), T('העברת הרווח העודף לתיק ההשקעות'), T('בחינת רכישת נכס נוסף'), T('איחוד שווי נקי של ₪1,000,000 על פני 4 האפיקים')],
      metrics: [T('שווי נקי ₪1,000,000'), T('פיזור בין 4 אפיקים — אף אחד לא מעל 60%')]
    }
  ];

  const defaultState = () => ({
    version: 1,
    settings: {
      name: '',
      birthYear: new Date().getFullYear() - 19,
      goal: 1000000,
      businessType: 'patur',
      revenueCeiling: 120000,
      hishtalmutCap: 20520,
      monthlyBudget: 4000,
      expectedReturn: 7,
      splits: { invest: 45, taxes: 20, living: 35 },
      investSplit: { brokerage: 60, hishtalmut: 40 },
      autoBalances: true
    },
    assets: { brokerage: 0, hishtalmut: 0, cash: 0, propertyValue: 0, mortgage: 0 },
    snapshots: {},
    incomes: [],
    deposits: [],
    expenses: [],
    memory: {},
    milestones: defaultMilestones(),
    calc: { extraDeposit: 0, cutExpenses: 0, rate: null, deposit: null },
    onboarded: false,
    updatedAt: 0,      // last local change (ms) — used for sync merge
    deleted: {}        // tombstones: record id -> deletion time (ms)
  });

  // ---------- store ----------
  const KEY = 'derech-lamillion-v1';
  const Store = {
    state: null,
    load() {
      try {
        const raw = localStorage.getItem(KEY);
        if (raw) {
          const s = JSON.parse(raw);
          const d = defaultState();
          this.state = Object.assign(d, s);
          this.state.settings = Object.assign(d.settings, s.settings || {});
          this.state.settings.splits = Object.assign({ invest: 45, taxes: 20, living: 35 }, (s.settings || {}).splits);
          this.state.settings.investSplit = Object.assign({ brokerage: 60, hishtalmut: 40 }, (s.settings || {}).investSplit);
          this.state.assets = Object.assign(d.assets, s.assets || {});
          this.state.calc = Object.assign(d.calc, s.calc || {});
          this.state.deleted = s.deleted || {};
        } else this.state = defaultState();
      } catch (e) { console.error(e); this.state = defaultState(); }
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      return this.state;
    },
    /** persist locally; `silent` = state came from sync (don't bump the clock or push back) */
    save(opts = {}) {
      const s = this.state;
      s.snapshots[curMonth()] = Math.round(Fin.netWorth(s));
      if (!opts.silent) s.updatedAt = Date.now();
      try { localStorage.setItem(KEY, JSON.stringify(s)); }
      catch (e) { console.error(e); global.UI && UI.toast('שגיאה בשמירה — ייתכן שהאחסון מלא'); }
      if (!opts.silent && this.onChange) this.onChange();
    },
    /** replace the whole state with a merged one coming from the cloud */
    replace(next) {
      this.state = next;
      this.save({ silent: true });
    },
    markDeleted(...ids) { const now = Date.now(); ids.forEach((id) => { if (id) this.state.deleted[id] = now; }); },
    reset() {
      // keep tombstones for everything that existed, so other devices drop it too
      const old = this.state || defaultState();
      const deleted = Object.assign({}, old.deleted);
      const now = Date.now();
      ['incomes', 'deposits', 'expenses'].forEach((k) => (old[k] || []).forEach((r) => { deleted[r.id] = now; }));
      this.state = defaultState();
      this.state.deleted = deleted;
      this.save();
    },
    exportJSON() { return JSON.stringify(this.state, null, 2); },
    importJSON(txt) {
      const s = JSON.parse(txt);
      if (!s || typeof s !== 'object' || !s.settings) throw new Error('bad file');
      localStorage.setItem(KEY, JSON.stringify(s));
      this.load();
      this.save();
    }
  };

  // ---------- finance ----------
  const sum = (arr, f) => arr.reduce((a, x) => a + (Number(f ? f(x) : x) || 0), 0);
  const Fin = {
    netWorth(s) {
      const a = s.assets;
      return (+a.brokerage || 0) + (+a.hishtalmut || 0) + (+a.cash || 0) + Math.max(0, (+a.propertyValue || 0) - (+a.mortgage || 0)) - 0;
    },
    channelValues(s) {
      const a = s.assets;
      return {
        brokerage: +a.brokerage || 0,
        hishtalmut: +a.hishtalmut || 0,
        cash: +a.cash || 0,
        realestate: (+a.propertyValue || 0) - (+a.mortgage || 0)
      };
    },
    incomeIn(s, mk) { return sum(s.incomes.filter((i) => monthKey(i.date) === mk), (i) => i.amount); },
    businessIncomeIn(s, mk) { return sum(s.incomes.filter((i) => i.business && monthKey(i.date) === mk), (i) => i.amount); },
    expensesIn(s, mk, cat) { return sum(s.expenses.filter((e) => monthKey(e.date) === mk && (!cat || e.category === cat)), (e) => e.amount); },
    depositsIn(s, mk, ch) { return sum(s.deposits.filter((d) => monthKey(d.date) === mk && (!ch || d.channel === ch)), (d) => d.amount); },
    savingsRate(s, mk) {
      const inc = this.incomeIn(s, mk); if (!inc) return null;
      return ((inc - this.expensesIn(s, mk)) / inc) * 100;
    },
    yearBusinessIncome(s, y) { return sum(s.incomes.filter((i) => i.business && i.date.slice(0, 4) === String(y)), (i) => i.amount); },
    yearHishtalmut(s, y) { return sum(s.deposits.filter((d) => d.channel === 'hishtalmut' && d.date.slice(0, 4) === String(y)), (d) => d.amount); },
    avgMonthlyExpenses(s, n = 3) {
      const months = lastMonths(n, addMonths(curMonth(), -1)).filter((m) => s.expenses.some((e) => monthKey(e.date) === m));
      if (!months.length) { const c = this.expensesIn(s, curMonth()); return c || s.settings.monthlyBudget; }
      return sum(months, (m) => this.expensesIn(s, m)) / months.length;
    },
    avgMonthlyDeposits(s, n = 3) {
      const months = lastMonths(n).filter((m) => s.deposits.some((d) => monthKey(d.date) === m));
      if (!months.length) return 0;
      return sum(months, (m) => this.depositsIn(s, m)) / months.length;
    },
    avgMonthlyIncome(s, n = 3) {
      const months = lastMonths(n).filter((m) => s.incomes.some((i) => monthKey(i.date) === m));
      if (!months.length) return 0;
      return sum(months, (m) => this.incomeIn(s, m)) / months.length;
    },
    /** months until `goal` with monthly compounding; returns {months, series} */
    project(start, monthly, annualRate, goal, maxMonths = 720) {
      const r = annualRate / 100 / 12;
      let v = start, m = 0; const series = [v];
      if (v >= goal) return { months: 0, series };
      while (v < goal && m < maxMonths) { v = v * (1 + r) + monthly; m++; series.push(v); }
      return { months: v >= goal ? m : Infinity, series };
    },
    futureValue(amount, years = 10, rate = 8) { return amount * Math.pow(1 + rate / 100, years); },
    /** split an income amount by the configured buckets */
    split(s, amount, business, hishtalmutUsedThisYear) {
      const sp = s.settings.splits, is = s.settings.investSplit;
      const total = (+sp.invest || 0) + (+sp.taxes || 0) + (+sp.living || 0) || 100;
      let invest = amount * (sp.invest / total);
      let taxes = business ? amount * (sp.taxes / total) : 0;
      if (!business) invest += amount * (sp.taxes / total);
      const living = amount * (sp.living / total);
      const isTot = (+is.brokerage || 0) + (+is.hishtalmut || 0) || 100;
      let hishtalmut = invest * (is.hishtalmut / isTot);
      let brokerage = invest - hishtalmut;
      let overflow = 0;
      const room = Math.max(0, s.settings.hishtalmutCap - (hishtalmutUsedThisYear || 0));
      if (hishtalmut > room) { overflow = hishtalmut - room; hishtalmut = room; brokerage += overflow; }
      const r = (x) => Math.round(x * 100) / 100;
      return { invest: r(invest), brokerage: r(brokerage), hishtalmut: r(hishtalmut), taxes: r(taxes), living: r(living), overflow: r(overflow) };
    }
  };

  global.U = { ils, ilsShort, pct, esc, uid, clamp, nf0, nf1, HEB_MONTHS, monthKey, curMonth, todayISO, monthLabel, fmtDate, addMonths, lastMonths, daysInMonth, dateFromMonths, fmtMonthYear, sum, pad };
  global.CATEGORIES = CATEGORIES;
  global.catName = catName;
  global.categorize = categorize;
  global.normalizeMerchant = normalizeMerchant;
  global.INCOME_SOURCES = INCOME_SOURCES;
  global.sourceName = sourceName;
  global.CHANNELS = CHANNELS;
  global.Store = Store;
  global.Fin = Fin;
  global.defaultMilestones = defaultMilestones;
})(window);

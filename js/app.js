/* app.js — views, actions and wiring */
(function () {
  'use strict';
  const { ils, ilsShort, pct, esc, uid, clamp, monthKey, curMonth, todayISO, monthLabel, fmtDate, addMonths, lastMonths, daysInMonth, dateFromMonths, fmtMonthYear, sum } = U;
  const S = () => Store.state;
  const save = () => Store.save();
  const ilsc = (n) => (Number.isInteger(+n) ? ils(n) : (n < 0 ? '-' : '') + '₪' + Math.abs(+n).toLocaleString('he-IL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
  const num = (v) => { const n = Number(String(v == null ? '' : v).replace(/[^\d.\-]/g, '')); return Number.isFinite(n) ? n : 0; };

  const App = { view: 'dashboard', expMonth: curMonth(), expFilter: 'all', insMonth: curMonth(), open: { s1: true }, review: null };

  // ---------- icons ----------
  const I = {
    dashboard: '<circle cx="12" cy="12" r="9"/><path d="M12 12l4.5-4.5"/><circle cx="12" cy="12" r="1.4"/><path d="M12 3v2M21 12h-2M3 12h2"/>',
    roadmap: '<path d="M5 21V4"/><path d="M5 4h12l-2.5 4L17 12H5"/>',
    income: '<path d="M12 3v7"/><path d="M12 10l-6 6v5"/><path d="M12 10l6 6v5"/><path d="M12 10v11"/>',
    expenses: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18"/><path d="M7 15h3"/>',
    insights: '<path d="M4 20V11"/><path d="M10 20V5"/><path d="M16 20v-7"/><path d="M21 20H3"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    upload: '<path d="M12 16V4"/><path d="M7 9l5-5 5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>',
    chev: '<path d="M6 9l6 6 6-6"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    up: '<path d="M7 17L17 7M9 7h8v8"/>',
    down: '<path d="M7 7l10 10M17 9v8H9"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
    cloud: '<path d="M7 18h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.4 9.2 4.5 4.5 0 0 0 7 18z"/>',
    wallet: '<path d="M3 7h15a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7z"/><path d="M3 7l12-3v3"/><circle cx="16.5" cy="13.5" r="1.2"/>'
  };
  const icon = (n, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${I[n]}</svg>`;

  const NAV = [
    { id: 'dashboard', name: 'הדרך למיליון', short: 'דשבורד', icon: 'dashboard' },
    { id: 'roadmap', name: 'מפת דרכים', short: 'מפת דרכים', icon: 'roadmap' },
    { id: 'income', name: 'פיצול הכנסות', short: 'הכנסות', icon: 'income' },
    { id: 'expenses', name: 'הוצאות ואשראי', short: 'הוצאות', icon: 'expenses' },
    { id: 'insights', name: 'תובנות חודשיות', short: 'תובנות', icon: 'insights' }
  ];

  // ---------- UI helpers ----------
  const UI = window.UI = {
    toast(msg) {
      let t = document.querySelector('.toast');
      if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
      t.textContent = msg; t.classList.add('show');
      clearTimeout(UI._tt); UI._tt = setTimeout(() => t.classList.remove('show'), 2600);
    },
    modal(html, { wide = false, onMount } = {}) {
      UI.close();
      const bg = document.createElement('div'); bg.className = 'modal-bg'; bg.id = 'modal-bg';
      bg.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true">${html}</div>`;
      bg.addEventListener('click', (e) => { if (e.target === bg) UI.close(); });
      document.body.appendChild(bg);
      document.body.style.overflow = 'hidden';
      if (onMount) onMount(bg.querySelector('.modal'));
      const f = bg.querySelector('[autofocus]'); if (f && window.innerWidth > 700) f.focus();
    },
    close() { const m = document.getElementById('modal-bg'); if (m) m.remove(); document.body.style.overflow = ''; Charts.hideTip(); }
  };
  const mh = (title) => `<div class="modal-h"><h2>${title}</h2><button class="iconbtn" data-action="close" aria-label="סגירה">${icon('x')}</button></div>`;
  const barHTML = (frac, cls = 'fill-gold', size = '') => `<div class="bar ${size}"><i class="${cls}" style="width:${clamp(frac * 100, 0, 100).toFixed(1)}%"></i></div>`;
  const statusCls = (f) => (f >= 1 ? 'fill-good' : 'fill-gold');
  const monthOptions = (sel, n = 18) => {
    const months = new Set(lastMonths(n));
    S().expenses.forEach((e) => months.add(monthKey(e.date)));
    S().incomes.forEach((e) => months.add(monthKey(e.date)));
    return [...months].sort().reverse().map((m) => `<option value="${m}" ${m === sel ? 'selected' : ''}>${monthLabel(m)}</option>`).join('');
  };

  // ======================================================================
  // DASHBOARD
  // ======================================================================
  function calcDefaults() {
    const s = S();
    const avgDep = Fin.avgMonthlyDeposits(s);
    const avgInc = Fin.avgMonthlyIncome(s);
    const base = s.calc.deposit != null ? s.calc.deposit : Math.round((avgDep || avgInc * (s.settings.splits.invest / 100) || 2000) / 100) * 100;
    return { deposit: base, extra: s.calc.extraDeposit || 0, cut: s.calc.cutExpenses || 0, rate: s.calc.rate != null ? s.calc.rate : s.settings.expectedReturn };
  }

  function viewDashboard() {
    const s = S(), goal = s.settings.goal;
    const nw = Fin.netWorth(s), ch = Fin.channelValues(s);
    const progress = nw / goal;
    const mk = curMonth();
    const inc = Fin.incomeIn(s, mk), exp = Fin.expensesIn(s, mk), dep = Fin.depositsIn(s, mk);
    const sr = Fin.savingsRate(s, mk);
    const prevSr = Fin.savingsRate(s, addMonths(mk, -1));
    const srs = lastMonths(3).map((m) => Fin.savingsRate(s, m)).filter((x) => x != null);
    const avgSr = srs.length ? sum(srs) / srs.length : null;
    const c = calcDefaults();
    const empty = !s.onboarded && !s.incomes.length && !s.expenses.length && nw === 0;

    const channels = CHANNELS.map((c) => {
      const v = ch[c.id];
      const share = nw > 0 ? (Math.max(0, v) / nw) * 100 : 0;
      return `<button class="channel" data-action="edit-assets">
        <div class="ch-name"><i class="dot" style="background:${c.color}"></i>${c.name}</div>
        <div class="ch-val"><span class="num">${ils(v)}</span></div>
        <div class="ch-sub">${c.desc} · ${pct(share)} מהשווי</div>
      </button>`;
    }).join('');

    return `
    ${topbar('הדרך למיליון', s.settings.name ? `שלום, ${esc(s.settings.name)}` : 'דשבורד', `
      <button class="btn" data-action="edit-assets">${icon('edit')}<span class="lbl">עדכון יתרות</span></button>
      <button class="btn primary" data-action="new-income">${icon('plus')}<span class="lbl">הכנסה חדשה</span></button>`)}
    ${empty ? `<div class="card welcome" style="margin-bottom:18px;background:var(--gold-soft);border-color:#E3D3B6">
      <div class="row between wrap"><div class="grow"><h3 style="font-size:22px">ברוכה הבאה לדרך שלך למיליון</h3>
      <div class="muted small" style="margin-top:4px">התחילי בעדכון היתרות הנוכחיות בכל אפיק, הזיני הכנסה ראשונה או ייבאי פירוט אשראי. רוצה לראות איך זה נראה עם נתונים? טעני נתוני דוגמה (אפשר למחוק בהגדרות).</div></div>
      <div class="row"><button class="btn" data-action="demo">נתוני דוגמה</button><button class="btn primary" data-action="edit-assets">עדכון יתרות</button></div></div></div>` : ''}

    <div class="card">
      <div class="hero">
        <div class="ring-wrap">
          <div id="ring" style="width:100%;height:100%"></div>
          <div class="ring-center">
            <div class="pct"><span class="num">${(progress * 100).toFixed(progress < 0.1 ? 1 : 0)}</span><small>%</small></div>
            <div class="nw"><span class="num">${ils(nw)}</span></div>
            <div class="of">מתוך <span class="num">${ilsShort(goal)}</span></div>
          </div>
        </div>
        <div>
          <div class="label">שווי נקי נוכחי</div>
          <div class="huge"><span class="num">${ils(nw)}</span></div>
          <div class="muted" style="margin:6px 0 18px">נותרו <b class="num">${ils(Math.max(0, goal - nw))}</b> ליעד · פיזור על פני 4 אפיקים</div>
          <div class="channels">${channels}</div>
        </div>
      </div>
    </div>

    <div class="grid g4 keep2" style="margin-top:18px">
      <div class="card kpi">
        <div class="label">שיעור חיסכון החודש</div>
        <div class="big"><span class="num">${sr == null ? '—' : pct(sr)}</span></div>
        <div style="margin-top:10px">${barHTML(sr == null ? 0 : Math.max(0, sr) / 100, sr != null && sr >= 30 ? 'fill-good' : 'fill-gold', 'thin')}</div>
        <div class="delta muted">${avgSr != null ? `ממוצע 3 חודשים: <span class="num">${pct(avgSr)}</span>` : 'הזיני הכנסות והוצאות לחישוב'}${prevSr != null && sr != null ? ` · ${sr >= prevSr ? '▲' : '▼'} <span class="num">${pct(Math.abs(sr - prevSr))}</span> מחודש קודם` : ''}</div>
      </div>
      <div class="card kpi"><div class="label">הכנסות החודש</div><div class="big"><span class="num">${ils(inc)}</span></div><div class="delta muted">${s.incomes.filter((i) => monthKey(i.date) === mk).length} תקבולים</div></div>
      <div class="card kpi"><div class="label">הוצאות החודש</div><div class="big"><span class="num">${ils(exp)}</span></div><div class="delta muted">תקציב: <span class="num">${ils(s.settings.monthlyBudget)}</span></div></div>
      <div class="card kpi"><div class="label">הופקד להשקעות החודש</div><div class="big"><span class="num">${ils(dep)}</span></div><div class="delta muted">${inc ? `<span class="num">${pct((dep / inc) * 100)}</span> מההכנסות` : '—'}</div></div>
    </div>

    <div class="section-title">מחשבון זמן למיליון</div>
    <div class="grid g2">
      <div class="card">
        <div class="card-h"><h3>הנחות החישוב</h3><span class="hint">ריבית דריבית חודשית</span></div>
        <div class="stack">
          <div class="slider-row"><span class="label">נקודת התחלה (שווי נקי)</span><span class="val num">${ils(nw)}</span></div>
          <div class="slider-row"><label class="label" for="r-dep">הפקדה חודשית נוכחית</label><span class="val num" id="v-dep">${ils(c.deposit)}</span>
            <input type="range" id="r-dep" min="0" max="20000" step="100" value="${c.deposit}" data-input="calc"></div>
          <div class="slider-row"><label class="label" for="r-extra">הגדלת הפקדה חודשית</label><span class="val num" id="v-extra">+${ils(c.extra)}</span>
            <input type="range" id="r-extra" min="0" max="10000" step="100" value="${c.extra}" data-input="calc"></div>
          <div class="slider-row"><label class="label" for="r-cut">צמצום הוצאות חודשי (מופנה להשקעה)</label><span class="val num" id="v-cut">+${ils(c.cut)}</span>
            <input type="range" id="r-cut" min="0" max="5000" step="50" value="${c.cut}" data-input="calc"></div>
          <div class="slider-row"><label class="label" for="r-rate">תשואה שנתית ממוצעת</label><span class="val num" id="v-rate">${c.rate}%</span>
            <input type="range" id="r-rate" min="2" max="12" step="0.5" value="${c.rate}" data-input="calc"></div>
        </div>
      </div>
      <div class="card">
        <div id="calc-out"></div>
        <div class="legend"><span><i class="dot" style="background:#8A8F9A"></i>מסלול נוכחי</span><span><i class="dot" style="background:var(--gold)"></i>עם השינויים</span></div>
        <div class="chart" id="calc-chart"></div>
      </div>
    </div>
    <div class="card" style="margin-top:18px">
      <div class="card-h"><h3>כמה כל שקל נוסף מקצר את הדרך</h3><span class="hint">לפי התשואה שנבחרה</span></div>
      <div class="table-wrap"><table class="speedups" id="speedups"></table></div>
    </div>
    <div class="disclaimer">המידע באפליקציה הוא כלי תכנון אישי בלבד ואינו מהווה ייעוץ השקעות, פנסיוני או מס. תקרות ומספרים ניתנים לעדכון בהגדרות.</div>`;
  }

  function afterDashboard() {
    const s = S(), ch = Fin.channelValues(s);
    Charts.ring(document.getElementById('ring'), {
      goal: s.settings.goal,
      segments: CHANNELS.map((c) => ({ name: c.name, value: Math.max(0, ch[c.id]), hex: c.hex }))
    });
    updateCalc();
  }

  function updateCalc() {
    const s = S(), goal = s.settings.goal, nw = Fin.netWorth(s);
    const g = (id) => Number(document.getElementById(id).value);
    const dep = g('r-dep'), extra = g('r-extra'), cut = g('r-cut'), rate = g('r-rate');
    document.getElementById('v-dep').textContent = ils(dep);
    document.getElementById('v-extra').textContent = '+' + ils(extra);
    document.getElementById('v-cut').textContent = '+' + ils(cut);
    document.getElementById('v-rate').textContent = rate + '%';
    const nc = { deposit: dep, extraDeposit: extra, cutExpenses: cut, rate };
    if (JSON.stringify(nc) !== JSON.stringify(s.calc)) { s.calc = nc; clearTimeout(updateCalc._t); updateCalc._t = setTimeout(save, 400); }

    const base = Fin.project(nw, dep, rate, goal);
    const scen = Fin.project(nw, dep + extra + cut, rate, goal);
    const out = document.getElementById('calc-out');
    const fmtDur = (m) => { if (!Number.isFinite(m)) return 'מעל 60 שנה'; const y = Math.floor(m / 12), mm = m % 12; const ys = y === 1 ? 'שנה' : y === 2 ? 'שנתיים' : `${y} שנים`; const ms = mm === 1 ? 'חודש' : mm === 2 ? 'חודשיים' : `${mm} חודשים`; return (y ? ys : '') + (y && mm ? ' ו' : '') + (mm ? ms : '') || 'כבר שם!'; };
    const date = Number.isFinite(scen.months) ? dateFromMonths(scen.months) : null;
    const age = date ? date.getFullYear() - s.settings.birthYear : null;
    const saved = Number.isFinite(base.months) && Number.isFinite(scen.months) ? base.months - scen.months : null;
    out.innerHTML = `<div class="calc-out">
      <div class="box hl"><div class="label">תאריך המיליון</div><div class="big">${date ? fmtMonthYear(date) : '—'}</div></div>
      <div class="box"><div class="label">זמן ליעד</div><div class="big" style="font-size:22px">${fmtDur(scen.months)}</div><div class="tiny muted">${age ? `בגיל ${age}` : ''}</div></div>
      <div class="box"><div class="label">קיצור הדרך</div><div class="big" style="font-size:22px">${saved ? `<span class="num">${saved}</span> חודשים` : '—'}</div><div class="tiny muted">${saved ? `לעומת ${Number.isFinite(base.months) ? fmtMonthYear(dateFromMonths(base.months)) : 'המסלול הנוכחי'}` : 'הזיזי את הסליידרים'}</div></div>
    </div>`;

    // chart: yearly points until the later of the two
    const horizon = Math.min(600, Math.max(Number.isFinite(base.months) ? base.months : 600, Number.isFinite(scen.months) ? scen.months : 600, 12));
    const full = (st, m) => { const r = rate / 100 / 12; const arr = [nw]; let v = nw; for (let i = 1; i <= horizon; i++) { v = v * (1 + r) + m; arr.push(v); } return arr; };
    const fb = full(nw, dep), fs = full(nw, dep + extra + cut);
    const stepM = horizon > 120 ? 12 : horizon > 36 ? 6 : 1;
    const idx = []; for (let i = 0; i <= horizon; i += stepM) idx.push(i); if (idx[idx.length - 1] !== horizon) idx.push(horizon);
    const startYear = new Date().getFullYear();
    const labels = idx.map((i) => String(dateFromMonths(i).getFullYear()));
    const cap = (v) => Math.min(v, goal * 1.15);
    Charts.lines(document.getElementById('calc-chart'), {
      id: 'calc', labels, goal, height: 230,
      xLabel: (i) => fmtMonthYear(dateFromMonths(idx[i])) + (s.settings.birthYear ? ` · גיל ${dateFromMonths(idx[i]).getFullYear() - s.settings.birthYear}` : ''),
      series: [
        { name: 'מסלול נוכחי', color: '#8A8F9A', values: idx.map((i) => cap(fb[i])), dashed: true },
        { name: 'עם השינויים', color: '#A8834A', values: idx.map((i) => cap(fs[i])), area: true, endLabel: true }
      ]
    });
    void startYear;

    // speed-up table
    const rows = [0, 500, 1000, 2000, 3000, 5000].map((add) => {
      const p = Fin.project(nw, dep + add, rate, goal);
      const d = Number.isFinite(p.months) ? dateFromMonths(p.months) : null;
      const diff = Number.isFinite(base.months) && Number.isFinite(p.months) ? base.months - p.months : null;
      return `<tr><td>${add ? `+<span class="num">${ils(add)}</span>` : 'ללא שינוי'}</td><td class="num">${ils(dep + add)}</td><td>${d ? fmtMonthYear(d) : '—'}</td><td>${d ? `גיל ${d.getFullYear() - s.settings.birthYear}` : ''}</td><td>${diff ? `<span class="chip good">−${diff} חודשים</span>` : ''}</td></tr>`;
    }).join('');
    document.getElementById('speedups').innerHTML = `<tr><th>תוספת חודשית</th><th>הפקדה</th><th>מגיעה למיליון</th><th>גיל</th><th>חיסכון בזמן</th></tr>${rows}`;
  }

  // ======================================================================
  // ROADMAP
  // ======================================================================
  function autoMetric(stage) {
    const s = S(), a = s.assets, y = new Date().getFullYear();
    switch (stage.auto) {
      case 'emergency': { const target = 3 * Fin.avgMonthlyExpenses(s); return { label: 'קרן חירום (3 חודשי הוצאות)', cur: +a.cash || 0, target }; }
      case 'brokerage100': return { label: 'תיק ההשקעות מול רף ה-100K', cur: +a.brokerage || 0, target: 100000 };
      case 'hishtalmut': return { label: `הפקדות לקרן השתלמות ${y}`, cur: Fin.yearHishtalmut(s, y), target: s.settings.hishtalmutCap };
      case 'equity': return { label: 'הון עצמי נזיל (תיק + מזומן) מול 150K', cur: (+a.brokerage || 0) + (+a.cash || 0), target: 150000 };
      case 'networth': return { label: 'שווי נקי מול היעד', cur: Fin.netWorth(s), target: s.settings.goal };
      default: return null;
    }
  }

  function taskList(stage, list, title) {
    const items = stage[list] || [];
    return `<div class="label" style="margin-bottom:4px">${title}</div>
      ${items.map((t) => `<div class="task ${t.done ? 'done' : ''}">
        <input type="checkbox" ${t.done ? 'checked' : ''} data-change="task-toggle" data-stage="${stage.id}" data-list="${list}" data-id="${t.id}" aria-label="סימון">
        <div class="t" contenteditable="true" spellcheck="false" data-blur="task-edit" data-stage="${stage.id}" data-list="${list}" data-id="${t.id}">${esc(t.text)}</div>
        <button class="del" data-action="task-del" data-stage="${stage.id}" data-list="${list}" data-id="${t.id}" aria-label="מחיקה">×</button>
      </div>`).join('')}
      <div class="add-row"><input class="input" placeholder="${list === 'tasks' ? 'משימה חדשה…' : 'מדד הצלחה חדש…'}" id="add-${stage.id}-${list}" data-enter="task-add" data-stage="${stage.id}" data-list="${list}">
      <button class="btn sm" data-action="task-add" data-stage="${stage.id}" data-list="${list}">${icon('plus')}</button></div>`;
  }

  function viewRoadmap() {
    const s = S(), y = new Date().getFullYear();
    const hDone = Fin.yearHishtalmut(s, y), cap = s.settings.hishtalmutCap;
    const monthsLeft = 12 - new Date().getMonth();
    const remaining = Math.max(0, cap - hDone);
    const allTasks = s.milestones.flatMap((m) => m.tasks);
    const doneTasks = allTasks.filter((t) => t.done).length;
    const current = s.milestones.find((m) => m.tasks.some((t) => !t.done)) || s.milestones[s.milestones.length - 1];

    const stages = s.milestones.map((st, i) => {
      const done = st.tasks.length && st.tasks.every((t) => t.done);
      const tDone = st.tasks.filter((t) => t.done).length;
      const am = autoMetric(st);
      const open = !!App.open[st.id];
      return `<div class="card stage ${done ? 'done' : ''} ${open ? 'open' : ''}" style="margin-bottom:16px">
        ${i < s.milestones.length - 1 && open ? '<div class="stage-line"></div>' : ''}
        <div class="stage-h" data-action="stage-toggle" data-stage="${st.id}">
          <div class="stage-n">${done ? '✓' : st.n}</div>
          <div class="grow">
            <div class="row wrap" style="gap:8px;margin-bottom:4px"><span class="chip gold">${esc(st.age)}</span>${st.id === current.id && !done ? '<span class="chip">השלב הנוכחי</span>' : ''}<span class="chip ${done ? 'good' : ''}"><span class="num">${tDone}/${st.tasks.length}</span>&nbsp;משימות</span></div>
            <h3>${esc(st.title)}</h3>
            <div style="margin-top:10px">${barHTML(st.tasks.length ? tDone / st.tasks.length : 0, done ? 'fill-good' : 'fill-gold', 'thin')}</div>
          </div>
          ${icon('chev', 'chev')}
        </div>
        ${open ? `<div class="stage-body">
          <p class="muted" style="margin:0 0 16px">${esc(st.desc)}</p>
          ${am ? `<div class="card" style="background:var(--surface-2);box-shadow:none;margin-bottom:18px;padding:16px">
            <div class="row between wrap"><span class="label">מדד אוטומטי · ${am.label}</span><span class="small"><b class="num">${ils(am.cur)}</b> / <span class="num">${ils(am.target)}</span></span></div>
            <div style="margin-top:10px">${barHTML(am.target ? am.cur / am.target : 0, statusCls(am.target ? am.cur / am.target : 0))}</div>
          </div>` : ''}
          <div class="stage-cols">
            <div>${taskList(st, 'tasks', 'צ׳ק-ליסט')}</div>
            <div>${taskList(st, 'metrics', 'מדדי הצלחה')}</div>
          </div>
          <div class="row" style="margin-top:16px"><button class="btn sm ghost" data-action="stage-edit" data-stage="${st.id}">${icon('edit')} עריכת השלב</button></div>
        </div>` : ''}
      </div>`;
    }).join('');

    return `${topbar('מפת דרכים למיליון', 'תוכנית עבודה ב-5 שלבים', `<button class="btn primary" data-action="new-deposit" data-channel="hishtalmut">${icon('plus')}<span class="lbl">הפקדה לקרן השתלמות</span></button>`)}
      <div class="grid g2">
        <div class="card">
          <div class="card-h"><h3>קרן השתלמות ${y}</h3><span class="chip ${hDone >= cap ? 'good' : 'gold'}">${hDone >= cap ? 'התקרה נוצלה במלואה' : 'פטור ממס רווחי הון'}</span></div>
          <div class="row between" style="align-items:flex-end"><div><div class="big"><span class="num">${ils(hDone)}</span></div><div class="muted small">מתוך תקרה של <span class="num">${ils(cap)}</span></div></div>
          <div style="text-align:left"><div class="label">נותר להפקיד</div><div style="font-size:20px;font-weight:600" class="num">${ils(remaining)}</div></div></div>
          <div style="margin:14px 0 8px">${barHTML(hDone / cap, statusCls(hDone / cap), 'lg')}</div>
          <div class="muted small">${remaining > 0 ? `כדי לנצל את התקרה עד סוף השנה: <b class="num">${ils(remaining / monthsLeft)}</b> לחודש ב-${monthsLeft} החודשים הנותרים.` : 'כל הכבוד! ניצלת את מלוא ההטבה השנה.'}</div>
        </div>
        <div class="card">
          <div class="card-h"><h3>התקדמות בתוכנית</h3><span class="hint">שלב ${current.n} מתוך 5</span></div>
          <div class="big"><span class="num">${doneTasks}/${allTasks.length}</span> <span style="font-size:16px" class="muted">משימות הושלמו</span></div>
          <div style="margin:14px 0 8px">${barHTML(allTasks.length ? doneTasks / allTasks.length : 0, 'fill-navy', 'lg')}</div>
          <div class="muted small">השלב הנוכחי: <b>${esc(current.title)}</b></div>
        </div>
      </div>
      <div class="section-title">חמשת השלבים</div>
      ${stages}
      <div class="disclaimer">התוכנית היא מסגרת עבודה אישית. לפני החלטות מס, משכנתא ונדל"ן מומלץ להתייעץ עם רו"ח / יועץ מורשה.</div>`;
  }

  // ======================================================================
  // INCOME — SMART BUCKET SPLITTER
  // ======================================================================
  function viewIncome() {
    const s = S(), st = s.settings, y = new Date().getFullYear();
    const yInc = Fin.yearBusinessIncome(s, y);
    const ceil = st.revenueCeiling;
    const frac = yInc / ceil;
    const monthsPassed = new Date().getMonth() + 1;
    const projected = (yInc / monthsPassed) * 12;
    const statusChip = frac >= 1 ? '<span class="chip bad">חריגה מהתקרה</span>' : frac >= 0.85 ? '<span class="chip bad">קרוב מאוד לתקרה</span>' : frac >= 0.7 ? '<span class="chip warn">מתקרבת לתקרה</span>' : '<span class="chip good">בטווח הבטוח</span>';
    const yIncs = s.incomes.filter((i) => i.date.slice(0, 4) === String(y));
    const tot = (k) => sum(yIncs, (i) => (i.alloc || {})[k]);
    const sp = st.splits, spSum = (+sp.invest || 0) + (+sp.taxes || 0) + (+sp.living || 0);
    const bySource = INCOME_SOURCES.map((src) => ({ src, v: sum(yIncs.filter((i) => i.source === src.id), (i) => i.amount) })).filter((x) => x.v > 0);

    const bucket = (key, name, color, sub, amt) => `<div class="bucket" style="--bk:${color}">
      <div class="row between"><div class="b-pct"><input class="input pct-in num-in" inputmode="numeric" value="${sp[key]}" data-change="split" data-key="${key}" aria-label="אחוז ${name}"></div><span class="label">%</span></div>
      <div class="b-name">${name}</div><div class="b-amt num">${ils(amt)}</div><div class="b-sub">${sub}</div></div>`;

    const list = [...s.incomes].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40).map((i) => `<div class="li">
      <div class="grow"><div class="main-t">${esc(i.client || sourceName(i.source))}</div>
      <div class="sub-t">${fmtDate(i.date)} · ${esc(sourceName(i.source))}${i.business ? '' : ' · לא עסקי'}${i.alloc ? ` · השקעות <span class="num">${ils(i.alloc.invest)}</span> · מסים <span class="num">${ils(i.alloc.taxes)}</span> · שוטף <span class="num">${ils(i.alloc.living)}</span>` : ''}</div></div>
      <div class="amt num" style="color:var(--good)">+${ils(i.amount)}</div>
      <button class="btn ghost sm" data-action="del-income" data-id="${i.id}" aria-label="מחיקה">${icon('x')}</button></div>`).join('');

    return `${topbar('פיצול הכנסות חכם', 'Smart Bucket Splitter', `<button class="btn gold" data-action="new-income">${icon('plus')}<span class="lbl">הכנסה חדשה מלקוח</span></button>`)}
      <div class="grid g2">
        <div class="card">
          <div class="card-h"><h3>תקרת הכנסות ${y}</h3>${statusChip}</div>
          <div class="row between" style="align-items:flex-end"><div><div class="big"><span class="num">${ils(yInc)}</span></div>
            <div class="muted small">${st.businessType === 'patur' ? 'עוסק פטור' : 'עסק זעיר'} · תקרה <span class="num">${ils(ceil)}</span></div></div>
            <div style="text-align:left"><div class="label">נשאר עד התקרה</div><div style="font-size:22px;font-weight:600" class="num">${ils(Math.max(0, ceil - yInc))}</div></div></div>
          <div style="margin:14px 0 10px">${barHTML(frac, frac >= 0.85 ? 'fill-bad' : frac >= 0.7 ? 'fill-warn' : 'fill-good', 'lg')}</div>
          <div class="muted small">בקצב הנוכחי צפי שנתי: <b class="num">${ils(projected)}</b>${projected > ceil ? ' — <b style="color:var(--bad)">צפויה חריגה. כדאי לבדוק עם רו"ח מעבר לעוסק מורשה / תכנון הכנסות.</b>' : '.'} נספרות רק הכנסות עסקיות.</div>
          ${bySource.length ? `<div class="divider"></div><div class="row wrap" style="gap:8px">${bySource.map((x) => `<span class="chip">${esc(x.src.name)} · <span class="num">${ils(x.v)}</span></span>`).join('')}</div>` : ''}
        </div>
        <div class="card">
          <div class="card-h"><h3>מה נצבר השנה בכל קופה</h3><span class="hint">מתוך הכנסות ${y}</span></div>
          <div class="list">
            <div class="li"><i class="dot" style="background:var(--c-brokerage)"></i><div class="grow">תיק השקעות</div><div class="amt num">${ils(tot('brokerage'))}</div></div>
            <div class="li"><i class="dot" style="background:var(--c-hishtalmut)"></i><div class="grow">קרן השתלמות</div><div class="amt num">${ils(tot('hishtalmut'))}</div></div>
            <div class="li"><i class="dot" style="background:#8A8F9A"></i><div class="grow">קופת מסים וביטוח לאומי</div><div class="amt num">${ils(tot('taxes'))}</div></div>
            <div class="li"><i class="dot" style="background:var(--gold)"></i><div class="grow">הוצאות שוטפות</div><div class="amt num">${ils(tot('living'))}</div></div>
          </div>
        </div>
      </div>

      <div class="section-title">חוקי הפיצול</div>
      <div class="card">
        <div class="card-h"><h3>כל שקל שנכנס — מתחלק אוטומטית</h3>${spSum === 100 ? '<span class="chip good">סה״כ 100%</span>' : `<span class="chip bad">סה״כ ${spSum}% — יש להשלים ל-100%</span>`}</div>
        <div class="buckets">
          ${bucket('invest', 'השקעות ליעד המיליון', 'var(--c-brokerage)', 'מתחלק בין תיק ההשקעות לקרן ההשתלמות', tot('invest'))}
          ${bucket('taxes', 'קופת מסים וביטוח לאומי', '#8A8F9A', 'לא לגעת — שמור לתשלומי מס', tot('taxes'))}
          ${bucket('living', 'הוצאות שוטפות', 'var(--gold)', 'התקציב החודשי למחיה', tot('living'))}
        </div>
        <div class="divider"></div>
        <div class="slider-row">
          <span class="label">חלוקת נתח ההשקעות</span>
          <span class="val small">תיק השקעות <span class="num">${st.investSplit.brokerage}%</span> · השתלמות <span class="num">${st.investSplit.hishtalmut}%</span></span>
          <input type="range" min="0" max="100" step="5" value="${st.investSplit.hishtalmut}" data-change="invest-split" aria-label="אחוז לקרן השתלמות">
        </div>
        <div class="muted tiny" style="margin-top:6px">כשקרן ההשתלמות מגיעה לתקרה השנתית (<span class="num">${ils(st.hishtalmutCap)}</span>), העודף מופנה אוטומטית לתיק ההשקעות. בהכנסה לא עסקית (משכורת) — נתח המסים מופנה להשקעות.</div>
      </div>

      <div class="section-title">הכנסות אחרונות</div>
      <div class="card">${list || `<div class="empty"><h4>עוד אין הכנסות</h4>לחצי על "הכנסה חדשה מלקוח" כדי לפצל את התקבול הראשון</div>`}</div>`;
  }

  function incomeModal() {
    const s = S();
    UI.modal(`${mh('הכנסה חדשה')}
      <div class="form-grid">
        <label class="field full"><span>סכום שהתקבל (₪)</span><input class="input num-in" id="in-amt" inputmode="decimal" placeholder="0" autofocus style="font-size:28px;font-family:var(--serif)"></label>
        <label class="field"><span>מקור</span><select class="input" id="in-src">${INCOME_SOURCES.map((x) => `<option value="${x.id}">${x.name}</option>`).join('')}</select></label>
        <label class="field"><span>תאריך</span><input class="input" type="date" id="in-date" value="${todayISO()}"></label>
        <label class="field full"><span>לקוח / תיאור</span><input class="input" id="in-client" placeholder="למשל: מותג טיפוח — 3 סרטוני UGC"></label>
        <label class="chk full"><input type="checkbox" id="in-biz" checked><span>הכנסה עסקית (נספרת בתקרת העסק ומפרישה לקופת מסים)</span></label>
        <label class="chk full"><input type="checkbox" id="in-apply" ${s.settings.autoBalances ? 'checked' : ''}><span>עדכני אוטומטית את יתרות תיק ההשקעות וקרן ההשתלמות</span></label>
      </div>
      <div class="divider"></div>
      <div class="label" style="margin-bottom:10px">כך זה יתחלק</div>
      <div id="in-preview"></div>
      <div class="modal-f"><button class="btn primary" data-action="save-income">שמירה ופיצול</button><button class="btn ghost" data-action="close">ביטול</button></div>`,
    { onMount: (m) => {
      const upd = () => {
        const amt = num(m.querySelector('#in-amt').value);
        const biz = m.querySelector('#in-biz').checked;
        const d = m.querySelector('#in-date').value || todayISO();
        const sp = Fin.split(s, amt, biz, Fin.yearHishtalmut(s, d.slice(0, 4)));
        m.querySelector('#in-preview').innerHTML = `<div class="buckets">
          <div class="bucket" style="--bk:var(--c-brokerage)"><div class="b-name">השקעות</div><div class="b-amt num">${ils(sp.invest)}</div><div class="b-sub">תיק <span class="num">${ils(sp.brokerage)}</span> · השתלמות <span class="num">${ils(sp.hishtalmut)}</span>${sp.overflow ? `<br>(<span class="num">${ils(sp.overflow)}</span> עודף מעל התקרה → תיק)` : ''}</div></div>
          <div class="bucket" style="--bk:#8A8F9A"><div class="b-name">מסים וביטוח לאומי</div><div class="b-amt num">${ils(sp.taxes)}</div></div>
          <div class="bucket" style="--bk:var(--gold)"><div class="b-name">הוצאות שוטפות</div><div class="b-amt num">${ils(sp.living)}</div></div></div>`;
      };
      m.querySelector('#in-src').addEventListener('change', (e) => { m.querySelector('#in-biz').checked = INCOME_SOURCES.find((x) => x.id === e.target.value).business; upd(); });
      ['#in-amt', '#in-biz', '#in-date'].forEach((q) => m.querySelector(q).addEventListener('input', upd));
      m.querySelector('#in-biz').addEventListener('change', upd);
      upd();
    } });
  }

  function saveIncome() {
    const s = S(), m = document.querySelector('.modal');
    const amount = num(m.querySelector('#in-amt').value);
    if (amount <= 0) { UI.toast('נא להזין סכום'); return; }
    const date = m.querySelector('#in-date').value || todayISO();
    const business = m.querySelector('#in-biz').checked;
    const apply = m.querySelector('#in-apply').checked;
    const alloc = Fin.split(s, amount, business, Fin.yearHishtalmut(s, date.slice(0, 4)));
    const inc = { id: uid(), u: Date.now(), date, amount, source: m.querySelector('#in-src').value, client: m.querySelector('#in-client').value.trim(), business, alloc, applied: apply };
    s.incomes.push(inc);
    if (apply) {
      if (alloc.brokerage > 0) { s.deposits.push({ id: uid(), u: Date.now(), date, channel: 'brokerage', amount: alloc.brokerage, incomeId: inc.id, note: 'מפיצול הכנסה' }); s.assets.brokerage = (+s.assets.brokerage || 0) + alloc.brokerage; }
      if (alloc.hishtalmut > 0) { s.deposits.push({ id: uid(), u: Date.now(), date, channel: 'hishtalmut', amount: alloc.hishtalmut, incomeId: inc.id, note: 'מפיצול הכנסה' }); s.assets.hishtalmut = (+s.assets.hishtalmut || 0) + alloc.hishtalmut; }
    }
    s.settings.autoBalances = apply; s.onboarded = true;
    save(); UI.close(); render();
    UI.toast(`פוצלו ${ils(amount)} — ${ils(alloc.invest)} הולכים למיליון`);
  }

  function deleteIncome(id) {
    const s = S(), inc = s.incomes.find((i) => i.id === id); if (!inc) return;
    if (!confirm('למחוק את ההכנסה? הפקדות שנוצרו ממנה יבוטלו גם הן.')) return;
    s.deposits.filter((d) => d.incomeId === id).forEach((d) => { if (d.channel in s.assets) s.assets[d.channel] = Math.max(0, (+s.assets[d.channel] || 0) - d.amount); });
    Store.markDeleted(id, ...s.deposits.filter((d) => d.incomeId === id).map((d) => d.id));
    s.deposits = s.deposits.filter((d) => d.incomeId !== id);
    s.incomes = s.incomes.filter((i) => i.id !== id);
    save(); render();
  }

  // ======================================================================
  // EXPENSES
  // ======================================================================
  const catOptions = (sel) => CATEGORIES.map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${c.name}</option>`).join('');

  function viewExpenses() {
    const s = S(), mk = App.expMonth, isCur = mk === curMonth();
    const monthExp = s.expenses.filter((e) => monthKey(e.date) === mk);
    const spent = sum(monthExp, (e) => e.amount);
    const budget = s.settings.monthlyBudget;
    const dim = daysInMonth(mk), today = new Date().getDate();
    const daysLeft = isCur ? dim - today + 1 : 0;
    const remaining = budget - spent;
    const daily = isCur ? remaining / daysLeft : null;
    const idealSoFar = isCur ? (budget / dim) * (today - 1) : budget;
    const byCat = CATEGORIES.map((c) => ({ c, v: sum(monthExp.filter((e) => e.category === c.id), (e) => e.amount) })).filter((x) => x.v !== 0).sort((a, b) => b.v - a.v);
    const maxCat = Math.max(1, ...byCat.map((x) => x.v));
    const shown = monthExp.filter((e) => App.expFilter === 'all' || e.category === App.expFilter).sort((a, b) => b.date.localeCompare(a.date) || b.amount - a.amount);
    const fv = (a) => Fin.futureValue(a, 10, 8);

    const rows = shown.slice(0, 300).map((e) => `<div class="li">
      <div class="grow"><div class="main-t">${esc(e.merchant)}</div><div class="sub-t">${fmtDate(e.date)}${e.amount < 0 ? ' · זיכוי' : ''}</div></div>
      <select class="cat" data-change="exp-cat" data-id="${e.id}" aria-label="קטגוריה">${catOptions(e.category)}</select>
      <div><div class="amt num">${ilsc(e.amount)}</div>${e.amount > 0 ? `<div class="opp" title="שווי הסכום בעוד 10 שנים בתשואה של 8% בשנה">בעוד 10 שנים: <span class="num">${ils(fv(e.amount))}</span></div>` : ''}</div>
      <button class="btn ghost sm" data-action="del-exp" data-id="${e.id}" aria-label="מחיקה">${icon('x')}</button></div>`).join('');

    return `${topbar('הוצאות ופירוט אשראי', monthLabel(mk), `
        <select class="month-select" data-change="exp-month" aria-label="חודש">${monthOptions(mk)}</select>
        <button class="btn" data-action="new-expense">${icon('plus')}<span class="lbl">הוצאה ידנית</span></button>
        <button class="btn primary" data-action="pick-file">${icon('upload')}<span class="lbl">ייבוא פירוט אשראי</span></button>`)}
      <div class="grid g2">
        <div class="card dark">
          ${isCur ? `<div class="label" style="color:#B9B4A9">תקציב יומי מותר עד סוף החודש</div>
          <div class="huge" style="color:${daily < 0 ? '#F2A99F' : '#F4EBDA'}"><span class="num">${ils(daily)}</span></div>
          <div class="muted small" style="margin-top:4px">ל-${daysLeft} הימים הנותרים · נותרו <span class="num">${ils(remaining)}</span> מתוך <span class="num">${ils(budget)}</span></div>`
          : `<div class="label" style="color:#B9B4A9">סיכום ${monthLabel(mk)}</div><div class="huge"><span class="num">${ils(spent)}</span></div><div class="muted small">${remaining >= 0 ? `נחסכו <span class="num">${ils(remaining)}</span> מהתקציב` : `חריגה של <span class="num">${ils(-remaining)}</span> מהתקציב`}</div>`}
          <div style="margin:16px 0 8px"><div class="bar" style="background:rgba(255,255,255,.08);border-color:rgba(255,255,255,.1)"><i class="${spent > budget ? 'fill-bad' : 'fill-gold'}" style="width:${clamp((spent / budget) * 100, 0, 100)}%"></i></div></div>
          <div class="row between small"><span class="muted">הוצאת <span class="num">${ils(spent)}</span></span>${isCur ? `<span class="muted">${spent <= idealSoFar ? 'בקצב טוב ✓' : 'מעל הקצב המתוכנן'}</span>` : ''}</div>
          <div class="row" style="margin-top:14px"><button class="btn sm" style="background:transparent;color:#F4EBDA;border-color:rgba(255,255,255,.2)" data-action="settings">עריכת תקציב</button></div>
        </div>
        <div class="card">
          <div class="dropzone" id="dropzone" data-action="pick-file" role="button" tabindex="0">
            ${icon('upload')}
            <div style="font-weight:600;margin-top:6px">גררי לכאן קובץ פירוט אשראי או לחצי לבחירה</div>
            <div class="muted small">Excel / CSV ממקס, כאל, ישראכרט ואמריקן אקספרס · עברית נתמכת במלואה</div>
          </div>
          <div class="muted tiny" style="margin-top:12px">זיהוי עמודות אוטומטי, דילוג על כותרות ושורות סיכום, מיון לקטגוריות לפי מילון חכם + זיכרון של התיקונים שלך, ומניעת כפילויות. לפני השמירה תוצג לך טבלת אישור.</div>
          <div class="row wrap small" style="margin-top:10px;gap:6px"><span class="chip">${Object.keys(s.memory).length} בתי עסק בזיכרון</span><span class="chip">${s.expenses.length} הוצאות שמורות</span></div>
        </div>
      </div>

      <div class="section-title">לפי קטגוריה</div>
      <div class="card">
        ${byCat.length ? byCat.map((x) => `<div class="row" style="padding:7px 0;cursor:pointer" data-action="exp-filter" data-cat="${x.c.id}">
          <div style="width:130px" class="small">${x.c.icon} ${x.c.name}</div>
          <div class="grow"><div class="bar thin"><i class="fill-navy" style="width:${(Math.max(0, x.v) / maxCat) * 100}%;${App.expFilter === x.c.id ? 'background:var(--gold)' : ''}"></i></div></div>
          <div class="num small" style="width:90px;text-align:left;font-weight:600">${ils(x.v)}</div></div>`).join('') : '<div class="empty">אין הוצאות בחודש זה</div>'}
      </div>

      <div class="section-title">עסקאות · ${monthLabel(mk)}</div>
      <div class="filters" style="margin-bottom:12px">
        <span class="chip ${App.expFilter === 'all' ? 'on' : ''}" data-action="exp-filter" data-cat="all">הכל (${monthExp.length})</span>
        ${byCat.map((x) => `<span class="chip ${App.expFilter === x.c.id ? 'on' : ''}" data-action="exp-filter" data-cat="${x.c.id}">${x.c.name}</span>`).join('')}
      </div>
      <div class="card">${rows || `<div class="empty"><h4>אין עסקאות להצגה</h4>ייבאי קובץ פירוט אשראי או הוסיפי הוצאה ידנית</div>`}
      ${shown.length ? `<div class="divider"></div><div class="row between small"><span class="muted">סה״כ מוצג</span><span><b class="num">${ils(sum(shown, (e) => e.amount))}</b> · <span style="color:var(--gold-ink)">בעוד 10 שנים בהשקעה: <b class="num">${ils(fv(Math.max(0, sum(shown, (e) => e.amount))))}</b></span></span></div>` : ''}</div>`;
  }

  async function handleFiles(files) {
    if (!files || !files.length) return;
    const s = S();
    let all = [];
    const names = [];
    for (const f of files) {
      try { const tx = await Importer.parseFile(f); all = all.concat(tx); names.push(`${f.name} (${tx.length})`); }
      catch (e) { console.error(e); UI.toast(`לא הצלחתי לקרוא את ${f.name}`); }
    }
    if (!all.length) { UI.toast('לא נמצאו עסקאות בקובץ — בדקי שזה קובץ פירוט עסקאות'); return; }
    const keyed = Importer.withKeys(all);
    const existing = new Set(s.expenses.map((e) => e.key));
    App.review = {
      names,
      rows: keyed.map((t) => {
        const c = categorize(t.merchant, s.memory);
        const dup = existing.has(t.key);
        return Object.assign(t, { id: uid(), category: c.category, catSource: c.source, dup, include: !dup });
      })
    };
    reviewModal();
  }

  function reviewModal() {
    const r = App.review;
    const n = r.rows.length, dups = r.rows.filter((x) => x.dup).length;
    const known = r.rows.filter((x) => x.catSource !== 'none').length;
    const inc = r.rows.filter((x) => x.include);
    const srcChip = (x) => x.dup ? '<span class="chip">כפילות</span>' : x.catSource === 'memory' ? '<span class="chip good">מהזיכרון</span>' : x.catSource === 'keyword' ? '<span class="chip gold">זוהה</span>' : '<span class="chip warn">לא מוכר</span>';
    UI.modal(`${mh('אישור ייבוא')}
      <div class="muted small" style="margin-bottom:12px">${r.names.map(esc).join(' · ')}</div>
      <div class="row wrap" style="gap:8px;margin-bottom:14px">
        <span class="chip">${n} עסקאות נמצאו</span><span class="chip good">${known} סווגו אוטומטית</span>
        <span class="chip warn">${n - known} לא מוכרים</span>${dups ? `<span class="chip">${dups} כפילויות יידלגו</span>` : ''}
      </div>
      <div class="muted tiny" style="margin-bottom:10px">שינוי קטגוריה נשמר בזיכרון ויחול על בית העסק הזה בכל ייבוא עתידי.</div>
      <div class="table-wrap" style="max-height:52vh;overflow:auto">
        <table class="tbl"><thead><tr><th><input type="checkbox" data-change="rv-all" ${inc.length === n - dups ? 'checked' : ''} aria-label="סמן הכל"></th><th>תאריך</th><th>בית עסק</th><th>סכום</th><th>קטגוריה</th><th></th></tr></thead>
        <tbody>${r.rows.map((x) => `<tr class="${x.dup ? 'dup' : ''}">
          <td><input type="checkbox" ${x.include ? 'checked' : ''} data-change="rv-inc" data-id="${x.id}" aria-label="כלול"></td>
          <td class="num" style="white-space:nowrap">${fmtDate(x.date)}</td>
          <td style="min-width:140px">${esc(x.merchant)}</td>
          <td class="num" style="white-space:nowrap;font-weight:600">${ilsc(x.amount)}</td>
          <td><select data-change="rv-cat" data-id="${x.id}">${catOptions(x.category)}</select></td>
          <td>${srcChip(x)}</td></tr>`).join('')}</tbody></table>
      </div>
      <div class="modal-f"><button class="btn primary" data-action="rv-save">שמירת ${inc.length} הוצאות · <span class="num">${ils(sum(inc, (x) => x.amount))}</span></button><button class="btn ghost" data-action="close">ביטול</button></div>`, { wide: true });
  }

  function saveReview() {
    const s = S(), r = App.review; if (!r) return;
    const add = r.rows.filter((x) => x.include && !s.expenses.some((e) => e.key === x.key)).map((x) => ({ id: uid(), u: Date.now(), date: x.date, merchant: x.merchant, amount: x.amount, category: x.category, key: x.key }));
    s.expenses.push(...add);
    s.onboarded = true;
    const months = add.map((x) => monthKey(x.date)).sort();
    if (months.length) App.expMonth = months[months.length - 1];
    App.review = null; App.expFilter = 'all';
    save(); UI.close(); render();
    UI.toast(`נשמרו ${add.length} הוצאות`);
  }

  function expenseModal() {
    UI.modal(`${mh('הוצאה ידנית')}
      <div class="form-grid">
        <label class="field full"><span>בית עסק / תיאור</span><input class="input" id="ex-m" autofocus placeholder="למשל: שופרסל"></label>
        <label class="field"><span>סכום (₪)</span><input class="input num-in" id="ex-a" inputmode="decimal"></label>
        <label class="field"><span>תאריך</span><input class="input" type="date" id="ex-d" value="${todayISO()}"></label>
        <label class="field full"><span>קטגוריה</span><select class="input" id="ex-c">${catOptions('other')}</select></label>
      </div>
      <div class="modal-f"><button class="btn primary" data-action="save-expense">שמירה</button><button class="btn ghost" data-action="close">ביטול</button></div>`,
    { onMount: (m) => m.querySelector('#ex-m').addEventListener('input', (e) => { m.querySelector('#ex-c').value = categorize(e.target.value, S().memory).category; }) });
  }

  // ======================================================================
  // INSIGHTS
  // ======================================================================
  function viewInsights() {
    const s = S(), mk = App.insMonth;
    const months = lastMonths(12, mk);
    const inc = months.map((m) => Fin.incomeIn(s, m));
    const exp = months.map((m) => Fin.expensesIn(s, m));
    const dep = months.map((m) => Fin.depositsIn(s, m));
    const bizProfit = (m) => Fin.businessIncomeIn(s, m) - Fin.expensesIn(s, m, 'business');
    const i0 = Fin.incomeIn(s, mk), e0 = Fin.expensesIn(s, mk), d0 = Fin.depositsIn(s, mk), bp = bizProfit(mk);
    const prev = addMonths(mk, -1);
    const delta = (a, b) => (b ? ((a - b) / Math.abs(b)) * 100 : null);
    const dchip = (a, b, goodUp) => { const d = delta(a, b); if (d == null || !Number.isFinite(d)) return '<span class="muted tiny">אין נתוני השוואה</span>'; const good = goodUp ? d >= 0 : d <= 0; return `<span class="chip ${good ? 'good' : 'bad'}">${d >= 0 ? '▲' : '▼'} <span class="num">${Math.abs(d).toFixed(0)}%</span></span> <span class="muted tiny">מחודש קודם</span>`; };

    // category vs average (previous up to 6 months that have data)
    const histMonths = lastMonths(6, prev).filter((m) => s.expenses.some((e) => monthKey(e.date) === m));
    const catRows = CATEGORIES.map((c) => {
      const cur = Fin.expensesIn(s, mk, c.id);
      const avg = histMonths.length ? sum(histMonths, (m) => Fin.expensesIn(s, m, c.id)) / histMonths.length : 0;
      return { c, cur, avg, diff: cur - avg, pct: avg ? ((cur - avg) / avg) * 100 : null };
    }).filter((r) => r.cur || r.avg);

    const insights = [];
    catRows.filter((r) => r.pct != null && r.pct > 15 && r.diff > 100).sort((a, b) => b.diff - a.diff).forEach((r) => insights.push({ t: 'up', h: `${r.c.name}: חריגה של ${r.pct.toFixed(0)}% מהממוצע`, b: `הוצאת ${ils(r.cur)} לעומת ממוצע של ${ils(r.avg)}. הפער של ${ils(r.diff)} — מושקע ל-10 שנים — היה שווה ${ils(Fin.futureValue(r.diff))}.` }));
    catRows.filter((r) => r.pct != null && r.pct < -15 && r.diff < -100).sort((a, b) => a.diff - b.diff).slice(0, 2).forEach((r) => insights.push({ t: 'down', h: `${r.c.name}: ירידה של ${Math.abs(r.pct).toFixed(0)}% מהממוצע`, b: `חסכת ${ils(-r.diff)} לעומת הממוצע — שווה להפנות אותם להשקעה.` }));
    const sr = Fin.savingsRate(s, mk), srPrev = Fin.savingsRate(s, prev);
    if (sr != null) insights.push({ t: sr >= 30 ? 'down' : 'info', h: `שיעור החיסכון: ${pct(sr)}`, b: sr >= 30 ? 'מעולה — מעל יעד ה-30% של שלב 1.' : `כדי להגיע ל-30% צריך לחסוך עוד ${ils(i0 * 0.3 - (i0 - e0))} החודש.` + (srPrev != null ? ` בחודש הקודם: ${pct(srPrev)}.` : '') });
    if (i0) {
      const top = INCOME_SOURCES.map((x) => ({ x, v: sum(s.incomes.filter((i) => i.source === x.id && monthKey(i.date) === mk), (i) => i.amount) })).sort((a, b) => b.v - a.v)[0];
      if (top && top.v) insights.push({ t: 'info', h: `מקור ההכנסה המוביל: ${top.x.name}`, b: `${ils(top.v)} — ${pct((top.v / i0) * 100)} מסך ההכנסות החודש.` });
    }
    const y = Number(mk.slice(0, 4)), hd = Fin.yearHishtalmut(s, y);
    if (hd < s.settings.hishtalmutCap && mk === curMonth()) insights.push({ t: 'info', h: 'קרן השתלמות', b: `הופקדו ${ils(hd)} מתוך ${ils(s.settings.hishtalmutCap)} השנה — נותרו ${ils(s.settings.hishtalmutCap - hd)} להטבה המלאה.` });
    const yb = Fin.yearBusinessIncome(s, y);
    if (yb / s.settings.revenueCeiling >= 0.7) insights.push({ t: 'up', h: 'תקרת העסק מתקרבת', b: `${pct((yb / s.settings.revenueCeiling) * 100)} מהתקרה השנתית נוצלו.` });
    const bigOne = s.expenses.filter((e) => monthKey(e.date) === mk).sort((a, b) => b.amount - a.amount)[0];
    if (bigOne) insights.push({ t: 'info', h: `ההוצאה הגדולה: ${bigOne.merchant}`, b: `${ils(bigOne.amount)} (${catName(bigOne.category)}) — בעוד 10 שנים בהשקעה: ${ils(Fin.futureValue(bigOne.amount))}.` });

    return `${topbar('תובנות וסיכום חודשי', monthLabel(mk), `<select class="month-select" data-change="ins-month" aria-label="חודש">${monthOptions(mk)}</select>`)}
      <div class="grid g4 keep2">
        <div class="card kpi"><div class="label">הכנסות</div><div class="big"><span class="num">${ils(i0)}</span></div><div class="delta">${dchip(i0, Fin.incomeIn(s, prev), true)}</div></div>
        <div class="card kpi"><div class="label">הוצאות</div><div class="big"><span class="num">${ils(e0)}</span></div><div class="delta">${dchip(e0, Fin.expensesIn(s, prev), false)}</div></div>
        <div class="card kpi"><div class="label">הושקע</div><div class="big"><span class="num">${ils(d0)}</span></div><div class="delta">${dchip(d0, Fin.depositsIn(s, prev), true)}</div></div>
        <div class="card kpi"><div class="label">רווח עסקי נקי</div><div class="big"><span class="num">${ils(bp)}</span></div><div class="delta muted tiny">הכנסות עסק פחות הוצאות עסק</div></div>
      </div>

      <div class="grid g2" style="margin-top:18px">
        <div class="card span2">
          <div class="card-h"><h3>הכנסות, הוצאות והשקעות</h3><span class="hint">12 חודשים</span></div>
          <div class="legend"><span><i class="dot" style="background:var(--c-income)"></i>הכנסות</span><span><i class="dot" style="background:var(--c-expense)"></i>הוצאות</span><span><i class="dot" style="background:var(--c-invest)"></i>השקעות</span></div>
          <div class="chart" id="ch-main"></div>
        </div>
        <div class="card">
          <div class="card-h"><h3>רווח עסקי נקי</h3><span class="hint">הכנסות עסק − הוצאות עסק</span></div>
          <div class="chart" id="ch-biz"></div>
        </div>
        <div class="card">
          <div class="card-h"><h3>שווי נקי לאורך זמן</h3><span class="hint">תמונת מצב חודשית</span></div>
          <div class="chart" id="ch-nw"></div>
        </div>
      </div>

      <div class="grid g2" style="margin-top:18px">
        <div class="card">
          <div class="card-h"><h3>תובנות אוטומטיות</h3>${icon('spark', '')}</div>
          ${insights.length ? insights.map((x) => `<div class="insight"><div class="ic ${x.t}">${icon(x.t === 'up' ? 'up' : x.t === 'down' ? 'down' : 'spark')}</div><div><div style="font-weight:600">${esc(x.h)}</div><div class="muted small">${esc(x.b)}</div></div></div>`).join('') : '<div class="empty">אין מספיק נתונים עדיין — ייבאי פירוט אשראי והזיני הכנסות</div>'}
        </div>
        <div class="card">
          <div class="card-h"><h3>קטגוריות מול הממוצע</h3><span class="hint">ממוצע ${histMonths.length || 0} חודשים קודמים</span></div>
          ${catRows.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>קטגוריה</th><th>החודש</th><th>ממוצע</th><th>שינוי</th></tr></thead><tbody>
          ${catRows.sort((a, b) => b.cur - a.cur).map((r) => `<tr><td>${r.c.icon} ${r.c.name}</td><td class="num">${ils(r.cur)}</td><td class="num">${ils(r.avg)}</td><td>${r.pct == null ? '—' : `<span class="chip ${r.pct > 15 ? 'bad' : r.pct < -15 ? 'good' : ''}">${r.pct >= 0 ? '+' : ''}${r.pct.toFixed(0)}%</span>`}</td></tr>`).join('')}
          </tbody></table></div>` : '<div class="empty">אין הוצאות</div>'}
        </div>
      </div>`;
  }

  function afterInsights() {
    const s = S(), months = lastMonths(12, App.insMonth);
    const labels = months.map((m) => monthLabel(m, true));
    Charts.groupedBars(document.getElementById('ch-main'), {
      labels,
      series: [
        { name: 'הכנסות', color: '#1E8A6E', values: months.map((m) => Fin.incomeIn(s, m)) },
        { name: 'הוצאות', color: '#D0662B', values: months.map((m) => Fin.expensesIn(s, m)) },
        { name: 'השקעות', color: '#3A5FA8', values: months.map((m) => Fin.depositsIn(s, m)) }
      ]
    });
    Charts.lines(document.getElementById('ch-biz'), {
      id: 'biz', labels, height: 220,
      series: [{ name: 'רווח עסקי נקי', color: '#1A2130', values: months.map((m) => Fin.businessIncomeIn(s, m) - Fin.expensesIn(s, m, 'business')), area: true, endLabel: true }]
    });
    Charts.lines(document.getElementById('ch-nw'), {
      id: 'nw', labels, height: 220,
      series: [{ name: 'שווי נקי', color: '#A8834A', values: months.map((m) => (s.snapshots[m] != null ? s.snapshots[m] : null)), area: true, endLabel: true }]
    });
  }

  // ======================================================================
  // MODALS: assets, deposit, settings, stage edit
  // ======================================================================
  function assetsModal() {
    const a = S().assets;
    const f = (id, label, hint) => `<label class="field"><span>${label}</span><input class="input num-in" inputmode="decimal" id="as-${id}" value="${a[id] || ''}" placeholder="0">${hint ? `<span class="tiny muted">${hint}</span>` : ''}</label>`;
    UI.modal(`${mh('עדכון יתרות')}
      <div class="form-grid">
        ${f('brokerage', 'תיק השקעות (בלינק)')}
        ${f('hishtalmut', 'קרן השתלמות')}
        ${f('cash', 'מזומן / קרן חירום / חיסכון לדירה')}
        <div></div>
        ${f('propertyValue', 'שווי נכס נדל"ן', 'שווי שוק משוער')}
        ${f('mortgage', 'יתרת משכנתא / מימון')}
      </div>
      <div class="modal-f"><button class="btn primary" data-action="save-assets">שמירה</button><button class="btn ghost" data-action="close">ביטול</button></div>`);
  }

  function depositModal(channel = 'brokerage') {
    UI.modal(`${mh('הפקדה חדשה')}
      <div class="form-grid">
        <label class="field"><span>אפיק</span><select class="input" id="dp-ch">${CHANNELS.filter((c) => c.id !== 'realestate').map((c) => `<option value="${c.id}" ${c.id === channel ? 'selected' : ''}>${c.name}</option>`).join('')}</select></label>
        <label class="field"><span>סכום (₪)</span><input class="input num-in" id="dp-a" inputmode="decimal" autofocus></label>
        <label class="field"><span>תאריך</span><input class="input" type="date" id="dp-d" value="${todayISO()}"></label>
        <label class="field"><span>הערה</span><input class="input" id="dp-n" placeholder="אופציונלי"></label>
        <label class="chk full"><input type="checkbox" id="dp-up" checked><span>הוסיפי את הסכום ליתרת האפיק</span></label>
      </div>
      <div class="modal-f"><button class="btn primary" data-action="save-deposit">שמירה</button><button class="btn ghost" data-action="close">ביטול</button></div>`);
  }

  function settingsModal() {
    const st = S().settings;
    const f = (id, label, val, attrs = 'inputmode="decimal"', cls = 'num-in') => `<label class="field"><span>${label}</span><input class="input ${cls}" id="st-${id}" value="${esc(val)}" ${attrs}></label>`;
    UI.modal(`${mh('הגדרות')}
      <div class="form-grid">
        ${f('name', 'שם', st.name, '', '')}
        ${f('birthYear', 'שנת לידה', st.birthYear, 'inputmode="numeric"')}
        ${f('goal', 'יעד שווי נקי (₪)', st.goal)}
        ${f('monthlyBudget', 'תקציב הוצאות חודשי (₪)', st.monthlyBudget)}
        <label class="field"><span>סוג העסק</span><select class="input" id="st-businessType"><option value="patur" ${st.businessType === 'patur' ? 'selected' : ''}>עוסק פטור</option><option value="zair" ${st.businessType === 'zair' ? 'selected' : ''}>עסק זעיר</option></select></label>
        ${f('revenueCeiling', 'תקרת הכנסות שנתית (₪)', st.revenueCeiling)}
        ${f('hishtalmutCap', 'תקרת הפקדה לקרן השתלמות (₪)', st.hishtalmutCap)}
        ${f('expectedReturn', 'תשואה שנתית צפויה (%)', st.expectedReturn)}
      </div>
      <div class="muted tiny" style="margin-top:8px">התקרות מתעדכנות מדי שנה ע"י רשות המסים — מומלץ לוודא את הערכים העדכניים.</div>
      <div class="modal-f"><button class="btn primary" data-action="save-settings">שמירה</button><button class="btn ghost" data-action="close">ביטול</button></div>
      <div class="divider" style="margin-top:22px"></div>
      <div class="label" style="margin-bottom:10px">גיבוי ונתונים</div>
      <div class="row wrap">
        <button class="btn sm" data-action="sync-panel">${icon('cloud')} סנכרון בין מכשירים</button>
        <button class="btn sm" data-action="export">ייצוא גיבוי (JSON)</button>
        <button class="btn sm" data-action="import-backup">שחזור מגיבוי</button>
        <button class="btn sm" data-action="demo">טעינת נתוני דוגמה</button>
        <button class="btn sm" data-action="reset-roadmap">איפוס מפת הדרכים</button>
        <button class="btn sm danger" data-action="reset">מחיקת כל הנתונים</button>
      </div>
      <div class="muted tiny" style="margin-top:10px">הנתונים נשמרים במכשיר, ואם הסנכרון מופעל — גם בענן (Supabase) ומתעדכנים בכל המכשירים. מומלץ לייצא גיבוי מדי פעם.</div>`);
  }

  function stageEditModal(id) {
    const st = S().milestones.find((m) => m.id === id);
    UI.modal(`${mh('עריכת שלב ' + st.n)}
      <div class="form-grid">
        <label class="field full"><span>כותרת</span><input class="input" id="se-t" value="${esc(st.title)}"></label>
        <label class="field full"><span>טווח גילאים / זמן</span><input class="input" id="se-a" value="${esc(st.age)}"></label>
        <label class="field full"><span>תיאור</span><textarea class="input" id="se-d" rows="4">${esc(st.desc)}</textarea></label>
      </div>
      <div class="modal-f"><button class="btn primary" data-action="save-stage" data-stage="${id}">שמירה</button><button class="btn ghost" data-action="close">ביטול</button></div>`);
  }

  // ======================================================================
  // CLOUD SYNC (Supabase)
  // ======================================================================
  const SYNC_LABEL = { off: 'סנכרון כבוי', signedout: 'לא מחוברת', syncing: 'מסנכרן…', synced: 'מסונכרן', offline: 'אין חיבור — יסונכרן בהמשך', error: 'שגיאת סנכרון' };
  function syncBadge() {
    return `<button class="iconbtn sync-badge" data-action="sync-panel" data-status="${Sync.status}" aria-label="${SYNC_LABEL[Sync.status]}" title="${SYNC_LABEL[Sync.status]}">${icon('cloud')}<i class="sdot"></i></button>`;
  }
  function onSyncStatus(st) {
    document.querySelectorAll('.sync-badge').forEach((b) => { b.dataset.status = st; b.title = SYNC_LABEL[st]; b.setAttribute('aria-label', SYNC_LABEL[st]); });
    const live = document.getElementById('sync-live');
    if (live) live.innerHTML = syncStatusHTML();
  }
  function syncStatusHTML() {
    const st = Sync.status;
    const cls = st === 'synced' ? 'good' : st === 'error' ? 'bad' : st === 'offline' ? 'warn' : '';
    return `<span class="chip ${cls}">${SYNC_LABEL[st]}</span>${Sync.lastSync ? ` <span class="muted tiny">סנכרון אחרון: ${Sync.lastSync.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' })}</span>` : ''}${Sync.error ? `<div class="tiny" style="color:var(--bad);margin-top:6px">${esc(Sync.error)}</div>` : ''}`;
  }

  function syncPanel(view) {
    const cfg = Sync.config();
    let body;
    if (!cfg || view === 'config') {
      body = `<p class="muted small" style="margin-top:0">כדי שהנתונים יסתנכרנו בין האייפד לאייפון, מחברים את האפליקציה לפרויקט חינמי ב-Supabase (פעם אחת):</p>
        <ol class="small" style="padding-inline-start:20px;line-height:1.9;margin:0 0 14px">
          <li>נרשמים ב-supabase.com ויוצרים פרויקט חדש (Free).</li>
          <li>ב-SQL Editor מריצים את הקובץ <b>supabase/schema.sql</b> מהפרויקט.</li>
          <li>ב-Project Settings → API מעתיקים את <b>Project URL</b> ואת המפתח <b>anon / publishable</b>.</li>
          <li>מדביקים כאן — על כל מכשיר (או פעם אחת בקובץ js/config.js).</li>
        </ol>
        <div class="form-grid">
          <label class="field full"><span>Project URL</span><input class="input num-in" id="sb-url" placeholder="https://xxxx.supabase.co" value="${esc(cfg ? cfg.url : '')}" autocapitalize="off" autocorrect="off" spellcheck="false"></label>
          <label class="field full"><span>anon / publishable key</span><input class="input num-in" id="sb-key" placeholder="eyJhbGciOi… / sb_publishable_…" value="${esc(cfg ? cfg.anonKey : '')}" autocapitalize="off" autocorrect="off" spellcheck="false"></label>
        </div>
        <div class="muted tiny" style="margin-top:8px">המפתח הציבורי בטוח לשימוש באפליקציה — הנתונים מוגנים בהרשאות שורה (RLS), וכל משתמשת רואה רק את הנתונים שלה.</div>
        <div class="modal-f"><button class="btn primary" data-action="sb-save-config">שמירה והמשך</button>${cfg && !cfg.fromFile ? '<button class="btn danger" data-action="sb-clear-config">ניתוק</button>' : ''}<button class="btn ghost" data-action="close">ביטול</button></div>`;
    } else if (!Sync.user) {
      body = `<p class="muted small" style="margin-top:0">התחברי עם אותו חשבון בכל המכשירים. בפעם הראשונה — "יצירת חשבון", ואחר כך אשרי את המייל שתקבלי.</p>
        <div class="form-grid">
          <label class="field full"><span>אימייל</span><input class="input num-in" id="sb-email" type="email" autocomplete="username" autocapitalize="off"></label>
          <label class="field full"><span>סיסמה</span><input class="input num-in" id="sb-pass" type="password" autocomplete="current-password"></label>
        </div>
        <div class="modal-f"><button class="btn primary" data-action="sb-signin">כניסה</button><button class="btn" data-action="sb-signup">יצירת חשבון</button><button class="btn ghost" data-action="sync-config">פרטי חיבור</button></div>`;
    } else {
      body = `<div class="card" style="box-shadow:none;background:var(--surface-2)">
          <div class="label">מחוברת בתור</div><div style="font-weight:600;margin:4px 0 10px" class="num">${esc(Sync.user.email || '')}</div>
          <div id="sync-live">${syncStatusHTML()}</div>
        </div>
        <p class="muted small">כל שינוי נשמר מיד במכשיר ונשלח לענן תוך שניות. מכשירים מחוברים מתעדכנים אוטומטית, וגם שינויים שנעשו בלי אינטרנט מתמזגים כשהחיבור חוזר.</p>
        <div class="modal-f"><button class="btn primary" data-action="sb-sync-now">סנכרון עכשיו</button><button class="btn" data-action="sb-signout">התנתקות</button><button class="btn ghost" data-action="sync-config">פרטי חיבור</button></div>`;
    }
    UI.modal(`${mh('סנכרון בין מכשירים')}${body}`);
  }

  const ROUTE_ERR = (e) => {
    const m = String((e && e.message) || e);
    if (/Invalid login/i.test(m)) return 'אימייל או סיסמה שגויים';
    if (/Email not confirmed/i.test(m)) return 'צריך לאשר את המייל שנשלח אלייך לפני הכניסה';
    if (/already registered/i.test(m)) return 'החשבון כבר קיים — לחצי "כניסה"';
    if (/Password should be/i.test(m)) return 'הסיסמה צריכה להכיל לפחות 6 תווים';
    if (/fetch|network/i.test(m)) return 'אין חיבור לשרת — בדקי אינטרנט ופרטי חיבור';
    return m;
  };
  async function sbAuth(kind) {
    const email = document.getElementById('sb-email').value.trim(), pass = document.getElementById('sb-pass').value;
    if (!email || !pass) { UI.toast('נא למלא אימייל וסיסמה'); return; }
    try {
      if (kind === 'up') {
        const r = await Sync.signUp(email, pass);
        if (r.needsConfirm) { UI.close(); UI.toast('נשלח אלייך מייל אישור — אשרי ואז התחברי'); return; }
      } else await Sync.signIn(email, pass);
      UI.close(); UI.toast('מחוברת ✓ מסנכרנת נתונים');
    } catch (e) { UI.toast(ROUTE_ERR(e)); }
  }

  /** re-render after cloud data arrived, without interrupting typing */
  let pendingRender = false;
  function renderSafe() {
    const a = document.activeElement;
    const typing = a && document.getElementById('main').contains(a) && (a.matches('input, select, textarea') || a.isContentEditable);
    if (typing) { pendingRender = true; return; }
    render();
  }

  // ---------- demo data ----------
  function loadDemo() {
    if (!confirm('לטעון נתוני דוגמה? הנתונים הקיימים יוחלפו.')) return;
    Store.reset();
    const s = S();
    s.settings.name = 'נועה';
    s.assets = { brokerage: 38400, hishtalmut: 14200, cash: 21500, propertyValue: 0, mortgage: 0 };
    const merchants = [
      ['שופרסל דיל', 'food', 180, 420], ['רמי לוי', 'food', 150, 380], ['וולט', 'food', 45, 120], ['ארומה תל אביב', 'food', 28, 60],
      ['פז יהוד', 'car', 150, 260], ['פנגו חניה', 'car', 12, 40], ['סופר פארם', 'shopping', 60, 220], ['SHEIN', 'shopping', 90, 300],
      ['IHERB.COM', 'shopping', 80, 200], ['CANVA', 'business', 55, 55], ['CAPCUT PRO', 'business', 35, 35], ['KSP מחשבים', 'business', 120, 600],
      ['NETFLIX.COM', 'subs', 55, 55], ['SPOTIFY', 'subs', 22, 22], ['פרטנר תקשורת', 'bills', 69, 69], ['רב קו', 'transport', 50, 120]
    ];
    const rnd = (a, b) => Math.round(a + Math.random() * (b - a));
    const months = lastMonths(8);
    let snapshotBase = 20000;
    months.forEach((m, mi) => {
      const dim = daysInMonth(m), maxDay = m === curMonth() ? new Date().getDate() : dim;
      // incomes
      const add = (day, amount, source, client) => {
        const date = `${m}-${U.pad(Math.min(day, maxDay))}`;
        const business = INCOME_SOURCES.find((x) => x.id === source).business;
        const alloc = Fin.split(s, amount, business, Fin.yearHishtalmut(s, date.slice(0, 4)));
        const id = uid();
        s.incomes.push({ id, date, amount, source, client, business, alloc, applied: true });
        if (alloc.brokerage) s.deposits.push({ id: uid(), date, channel: 'brokerage', amount: alloc.brokerage, incomeId: id });
        if (alloc.hishtalmut) s.deposits.push({ id: uid(), date, channel: 'hishtalmut', amount: alloc.hishtalmut, incomeId: id });
      };
      add(3, 3200, 'salary', 'משכורת');
      add(8, rnd(1800, 3800), 'ugc', ['מותג טיפוח', 'חברת קפה', 'אפליקציית כושר'][mi % 3] + ' — UGC');
      add(15, rnd(1500, 2500), 'social', 'ניהול אינסטגרם — סטודיו פילאטיס');
      if (mi % 2 === 0) add(22, rnd(900, 1800), 'workshops', 'סדנת תוכן לעסקים');
      // expenses
      merchants.forEach(([name, cat, lo, hi]) => {
        const times = cat === 'food' ? rnd(2, 4) : 1;
        for (let k = 0; k < times; k++) {
          let amt = rnd(lo, hi);
          if (cat === 'shopping' && mi === months.length - 1) amt = Math.round(amt * 1.6);
          const day = rnd(1, maxDay);
          s.expenses.push({ id: uid(), date: `${m}-${U.pad(day)}`, merchant: name, amount: amt, category: cat, key: `${m}-${day}|${name}|${amt}|demo${k}` });
        }
      });
      snapshotBase += rnd(5500, 7500);
      s.snapshots[m] = snapshotBase;
    });
    s.memory = { 'פז יהוד': 'car' };
    // roadmap progress
    s.milestones[0].tasks.forEach((t, i) => { t.done = i < 4; });
    s.milestones[1].tasks[0].done = true;
    s.onboarded = true;
    s.snapshots[curMonth()] = Fin.netWorth(s);
    App.expMonth = curMonth(); App.insMonth = curMonth();
    save(); UI.close(); render(); UI.toast('נתוני הדוגמה נטענו');
  }

  // ======================================================================
  // RENDER
  // ======================================================================
  function topbar(title, eyebrow, actions = '') {
    return `<div class="topbar"><div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1></div>
      <div class="actions">${actions}${syncBadge()}<button class="iconbtn" data-action="settings" aria-label="הגדרות">${icon('settings')}</button></div></div>`;
  }

  const VIEWS = { dashboard: viewDashboard, roadmap: viewRoadmap, income: viewIncome, expenses: viewExpenses, insights: viewInsights };
  const AFTER = { dashboard: afterDashboard, insights: afterInsights, expenses: wireDropzone };

  function renderNav() {
    document.getElementById('sidenav-items').innerHTML = NAV.map((n) => `<button class="navbtn ${App.view === n.id ? 'active' : ''}" data-action="nav" data-view="${n.id}">${icon(n.icon)}<span>${n.name}</span></button>`).join('');
    document.getElementById('tabbar').innerHTML = NAV.map((n) => `<button class="${App.view === n.id ? 'active' : ''}" data-action="nav" data-view="${n.id}" aria-label="${n.name}">${icon(n.icon)}<span>${n.short}</span></button>`).join('');
  }

  function render() {
    Charts.hideTip();
    renderNav();
    const main = document.getElementById('main');
    main.innerHTML = VIEWS[App.view]();
    if (AFTER[App.view]) AFTER[App.view]();
  }

  function wireDropzone() {
    const dz = document.getElementById('dropzone'); if (!dz) return;
    ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('over'); }));
    ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('over'); }));
    dz.addEventListener('drop', (e) => handleFiles([...e.dataTransfer.files]));
  }

  // ======================================================================
  // ACTIONS
  // ======================================================================
  const findTask = (d) => S().milestones.find((m) => m.id === d.stage)[d.list];

  const ACTIONS = {
    nav: (d) => { App.view = d.view; render(); window.scrollTo({ top: 0 }); history.replaceState(null, '', '#' + d.view); },
    close: () => UI.close(),
    settings: () => settingsModal(),
    'edit-assets': () => assetsModal(),
    'save-assets': () => {
      const a = S().assets;
      ['brokerage', 'hishtalmut', 'cash', 'propertyValue', 'mortgage'].forEach((k) => { a[k] = num(document.getElementById('as-' + k).value); });
      S().onboarded = true; save(); UI.close(); render(); UI.toast('היתרות עודכנו');
    },
    'new-income': () => incomeModal(),
    'save-income': () => saveIncome(),
    'del-income': (d) => deleteIncome(d.id),
    'new-deposit': (d) => depositModal(d.channel),
    'save-deposit': () => {
      const s = S(), ch = document.getElementById('dp-ch').value, amount = num(document.getElementById('dp-a').value);
      if (amount <= 0) { UI.toast('נא להזין סכום'); return; }
      s.deposits.push({ id: uid(), u: Date.now(), date: document.getElementById('dp-d').value || todayISO(), channel: ch, amount, note: document.getElementById('dp-n').value });
      if (document.getElementById('dp-up').checked) s.assets[ch] = (+s.assets[ch] || 0) + amount;
      save(); UI.close(); render(); UI.toast('ההפקדה נשמרה');
    },
    'stage-toggle': (d) => { App.open[d.stage] = !App.open[d.stage]; render(); },
    'stage-edit': (d) => stageEditModal(d.stage),
    'save-stage': (d) => {
      const st = S().milestones.find((m) => m.id === d.stage);
      st.title = document.getElementById('se-t').value.trim() || st.title;
      st.age = document.getElementById('se-a').value.trim();
      st.desc = document.getElementById('se-d').value.trim();
      save(); UI.close(); render();
    },
    'task-del': (d) => { const list = findTask(d); const i = list.findIndex((t) => t.id === d.id); if (i > -1) list.splice(i, 1); save(); render(); },
    'task-add': (d) => {
      const inp = document.getElementById(`add-${d.stage}-${d.list}`); const text = inp.value.trim(); if (!text) return;
      findTask(d).push({ id: uid(), text, done: false }); save(); render();
      const again = document.getElementById(`add-${d.stage}-${d.list}`); if (again) again.focus();
    },
    'reset-roadmap': () => { if (confirm('לאפס את מפת הדרכים לברירת המחדל? משימות שנוספו יימחקו.')) { S().milestones = defaultMilestones(); save(); UI.close(); render(); } },
    'pick-file': () => document.getElementById('file-in').click(),
    'new-expense': () => expenseModal(),
    'save-expense': () => {
      const s = S(), merchant = document.getElementById('ex-m').value.trim(), amount = num(document.getElementById('ex-a').value);
      if (!merchant || !amount) { UI.toast('נא למלא בית עסק וסכום'); return; }
      const date = document.getElementById('ex-d').value || todayISO(), category = document.getElementById('ex-c').value;
      s.expenses.push({ id: uid(), u: Date.now(), date, merchant, amount, category, key: `manual|${uid()}` });
      s.memory[normalizeMerchant(merchant)] = category;
      App.expMonth = monthKey(date); save(); UI.close(); render();
    },
    'del-exp': (d) => { const s = S(); Store.markDeleted(d.id); s.expenses = s.expenses.filter((e) => e.id !== d.id); save(); render(); },
    'exp-filter': (d) => { App.expFilter = App.expFilter === d.cat && d.cat !== 'all' ? 'all' : d.cat; render(); },
    'rv-save': () => saveReview(),
    'save-settings': () => {
      const st = S().settings, g = (k) => document.getElementById('st-' + k).value;
      st.name = g('name').trim();
      st.birthYear = num(g('birthYear')) || st.birthYear;
      st.goal = num(g('goal')) || 1000000;
      st.monthlyBudget = num(g('monthlyBudget')) || st.monthlyBudget;
      st.businessType = g('businessType');
      st.revenueCeiling = num(g('revenueCeiling')) || st.revenueCeiling;
      st.hishtalmutCap = num(g('hishtalmutCap')) || st.hishtalmutCap;
      st.expectedReturn = clamp(num(g('expectedReturn')) || 7, 0, 20);
      save(); UI.close(); render(); UI.toast('ההגדרות נשמרו');
    },
    export: () => {
      const blob = new Blob([Store.exportJSON()], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `million-backup-${todayISO()}.json`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
    'import-backup': () => document.getElementById('backup-in').click(),
    demo: () => loadDemo(),
    'sync-panel': () => syncPanel(),
    'sync-config': () => syncPanel('config'),
    'sb-save-config': () => {
      try { Sync.setConfig(document.getElementById('sb-url').value, document.getElementById('sb-key').value); syncPanel(); }
      catch (e) { UI.toast(e.message); }
    },
    'sb-clear-config': () => { if (confirm('לנתק את הסנכרון במכשיר הזה? הנתונים יישארו במכשיר.')) { Sync.signOut().catch(() => {}); Sync.clearConfig(); UI.close(); render(); } },
    'sb-signin': () => sbAuth('in'),
    'sb-signup': () => sbAuth('up'),
    'sb-signout': async () => { await Sync.signOut(); UI.close(); UI.toast('התנתקת — הנתונים נשארו במכשיר'); },
    'sb-sync-now': () => Sync.syncNow(),
    reset: () => { if (confirm('למחוק את כל הנתונים? פעולה זו אינה ניתנת לביטול.')) { Store.reset(); UI.close(); render(); UI.toast('כל הנתונים נמחקו'); } }
  };

  const CHANGES = {
    'task-toggle': (d, el) => { const t = findTask(d).find((x) => x.id === d.id); t.done = el.checked; save(); render(); },
    split: (d, el) => { S().settings.splits[d.key] = clamp(Math.round(num(el.value)), 0, 100); save(); render(); },
    'invest-split': (d, el) => { const h = Number(el.value); S().settings.investSplit = { hishtalmut: h, brokerage: 100 - h }; save(); render(); },
    'exp-month': (d, el) => { App.expMonth = el.value; App.expFilter = 'all'; render(); },
    'ins-month': (d, el) => { App.insMonth = el.value; render(); },
    'exp-cat': (d, el) => {
      const s = S(), e = s.expenses.find((x) => x.id === d.id); if (!e) return;
      e.category = el.value; e.u = Date.now(); s.memory[normalizeMerchant(e.merchant)] = el.value;
      // apply learning to other expenses from the same merchant
      const n = normalizeMerchant(e.merchant); let cnt = 0;
      s.expenses.forEach((x) => { if (x.id !== e.id && normalizeMerchant(x.merchant) === n && x.category !== el.value) { x.category = el.value; x.u = Date.now(); cnt++; } });
      save(); render(); UI.toast(cnt ? `נלמד ✓ עודכנו עוד ${cnt} עסקאות מאותו בית עסק` : 'נלמד ✓ הקטגוריה תישמר לפעמים הבאות');
    },
    'rv-inc': (d, el) => { const r = App.review.rows.find((x) => x.id === d.id); r.include = el.checked; reviewModalKeepScroll(); },
    'rv-all': (d, el) => { App.review.rows.forEach((r) => { if (!r.dup) r.include = el.checked; }); reviewModalKeepScroll(); },
    'rv-cat': (d, el) => {
      const s = S(), r = App.review.rows.find((x) => x.id === d.id), n = normalizeMerchant(r.merchant);
      s.memory[n] = el.value; save();
      App.review.rows.forEach((x) => { if (normalizeMerchant(x.merchant) === n) { x.category = el.value; x.catSource = 'memory'; } });
      reviewModalKeepScroll();
    }
  };
  function reviewModalKeepScroll() {
    const w = document.querySelector('.modal .table-wrap'); const st = w ? w.scrollTop : 0;
    reviewModal();
    const w2 = document.querySelector('.modal .table-wrap'); if (w2) w2.scrollTop = st;
  }

  // ---------- wiring ----------
  function wire() {
    document.addEventListener('click', (e) => {
      const el = e.target.closest('[data-action]'); if (!el) return;
      if (el.closest('.stage-h') && e.target.closest('input, [contenteditable]')) return;
      const fn = ACTIONS[el.dataset.action]; if (fn) { e.preventDefault(); fn(el.dataset, el, e); }
    });
    document.addEventListener('change', (e) => {
      const el = e.target.closest('[data-change]'); if (!el) return;
      const fn = CHANGES[el.dataset.change]; if (fn) fn(el.dataset, el, e);
    });
    document.addEventListener('input', (e) => {
      const el = e.target.closest('[data-input]'); if (el && el.dataset.input === 'calc') updateCalc();
    });
    document.addEventListener('focusout', (e) => {
      if (pendingRender) setTimeout(() => { if (pendingRender && !(document.activeElement && document.getElementById('main').contains(document.activeElement) && document.activeElement.matches('input, select, textarea, [contenteditable]'))) { pendingRender = false; render(); } }, 50);
      const el = e.target.closest && e.target.closest('[data-blur="task-edit"]'); if (!el) return;
      const t = findTask(el.dataset).find((x) => x.id === el.dataset.id); if (!t) return;
      const text = el.textContent.trim();
      if (!text) { el.textContent = t.text; return; }
      if (text !== t.text) { t.text = text; save(); }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') UI.close();
      const el = e.target;
      if (e.key === 'Enter' && el.dataset && el.dataset.enter === 'task-add') { e.preventDefault(); ACTIONS['task-add'](el.dataset); }
      if (e.key === 'Enter' && el.dataset && el.dataset.blur === 'task-edit') { e.preventDefault(); el.blur(); }
      if ((e.key === 'Enter' || e.key === ' ') && el.id === 'dropzone') { e.preventDefault(); ACTIONS['pick-file'](); }
    });
    document.getElementById('file-in').addEventListener('change', async (e) => { const files = [...e.target.files]; e.target.value = ''; await handleFiles(files); });
    document.getElementById('backup-in').addEventListener('change', async (e) => {
      const f = e.target.files[0]; e.target.value = ''; if (!f) return;
      try { Store.importJSON(await f.text()); UI.close(); render(); UI.toast('הגיבוי שוחזר'); } catch (err) { UI.toast('קובץ גיבוי לא תקין'); }
    });
    let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (AFTER[App.view] && App.view !== 'expenses') AFTER[App.view](); }, 150); });
    Charts.wire();
  }

  // ---------- boot ----------
  Store.load();
  Sync.onStatus = onSyncStatus;
  Sync.onRemoteChange = renderSafe;
  Store.onChange = () => Sync.schedulePush();
  Sync.init();
  const h = location.hash.slice(1); if (VIEWS[h]) App.view = h;
  window.addEventListener('hashchange', () => { const v = location.hash.slice(1); if (VIEWS[v] && v !== App.view) { App.view = v; render(); } });
  wire();
  render();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});
})();

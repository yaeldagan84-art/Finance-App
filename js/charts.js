/* charts.js — light-weight SVG charts with hover tooltips (no dependencies) */
(function (global) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const reg = {};            // chart id -> spec (for tooltips / crosshair)
  let tipEl = null;

  function tip() {
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tooltip'; tipEl.setAttribute('role', 'status'); document.body.appendChild(tipEl); }
    return tipEl;
  }
  function showTip(x, y, title, rows) {
    const t = tip();
    t.replaceChildren();
    const h = document.createElement('b'); h.textContent = title; t.appendChild(h);
    rows.forEach((r) => {
      const d = document.createElement('div'); d.className = 'tr';
      const k = document.createElement('span'); k.className = 'k';
      if (r.color) { const sw = document.createElement('i'); sw.className = 'dot'; sw.style.background = r.color; k.appendChild(sw); }
      k.appendChild(document.createTextNode(r.k));
      const v = document.createElement('span'); v.textContent = r.v;
      d.append(k, v); t.appendChild(d);
    });
    t.classList.add('show');
    const w = t.offsetWidth, hgt = t.offsetHeight;
    let left = x + 14, top = y - hgt - 12;
    if (left + w > window.innerWidth - 8) left = x - w - 14;
    if (left < 8) left = 8;
    if (top < 8) top = y + 16;
    t.style.left = left + 'px'; t.style.top = top + 'px';
  }
  function hideTip() { if (tipEl) tipEl.classList.remove('show'); }

  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  const niceMax = (v) => {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  };
  // rounded-top bar path anchored to the baseline (4px data-end radius)
  const barPath = (x, y, w, h, r = 4) => {
    if (h <= 0) return '';
    r = Math.min(r, w / 2, h);
    return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
  };

  /* ---------- segmented progress ring ---------- */
  function ring(container, { segments, goal }) {
    const size = 320, cx = size / 2, cy = size / 2, R = 132, sw = 18;
    const svg = el('svg', { viewBox: `0 0 ${size} ${size}`, role: 'img', 'aria-label': 'התקדמות ליעד' });
    const C = 2 * Math.PI * R;
    el('circle', { cx, cy, r: R, fill: 'none', stroke: '#EDE6D8', 'stroke-width': sw }, svg);
    // tick marks every 10%
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * 2 * Math.PI - Math.PI / 2;
      const r1 = R + sw / 2 + 6, r2 = R + sw / 2 + (i % 5 === 0 ? 14 : 10);
      el('line', { x1: cx + r1 * Math.cos(a), y1: cy + r1 * Math.sin(a), x2: cx + r2 * Math.cos(a), y2: cy + r2 * Math.sin(a), stroke: '#CDBF9F', 'stroke-width': i % 5 === 0 ? 1.6 : 1 }, svg);
    }
    const g = el('g', { transform: `rotate(-90 ${cx} ${cy})` }, svg);
    let offset = 0;
    const gap = 3; // surface gap between segments
    const positive = segments.filter((s) => s.value > 0);
    positive.forEach((s) => {
      const frac = Math.min(1 - offset / C, s.value / goal);
      let len = frac * C;
      if (len <= 0) return;
      const drawLen = Math.max(0.5, len - (positive.length > 1 ? gap : 0));
      const c = el('circle', {
        cx, cy, r: R, fill: 'none', stroke: s.hex, 'stroke-width': sw, 'stroke-linecap': 'butt',
        'stroke-dasharray': `${drawLen} ${C}`, 'stroke-dashoffset': -offset, 'data-tip': '1', tabindex: 0
      }, g);
      c.dataset.title = s.name; c.dataset.rows = JSON.stringify([{ k: 'שווי', v: U.ils(s.value) }, { k: 'מהיעד', v: U.pct((s.value / goal) * 100, 1) }]);
      c.style.transition = 'stroke-dasharray .9s cubic-bezier(.2,.8,.2,1)';
      offset += len;
    });
    container.replaceChildren(svg);
  }

  /* ---------- grouped bars ---------- */
  function groupedBars(container, { labels, series, height = 260, fmt = U.ilsShort }) {
    const W = Math.max(280, container.clientWidth || 600), Hh = height;
    const m = { t: 12, r: 8, b: 28, l: 52 };
    const iw = W - m.l - m.r, ih = Hh - m.t - m.b;
    const maxV = niceMax(Math.max(1, ...series.flatMap((s) => s.values.map((v) => Math.abs(v)))));
    const svg = el('svg', { viewBox: `0 0 ${W} ${Hh}`, width: W, height: Hh, role: 'img' });
    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const y = m.t + ih - (i / ticks) * ih;
      el('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, class: i === 0 ? 'axis-line' : 'grid-line' }, svg);
      const t = el('text', { x: m.l - 8, y: y + 4, 'text-anchor': 'end' }, svg); t.textContent = fmt((i / ticks) * maxV);
    }
    const band = iw / labels.length;
    const inner = Math.min(band * 0.72, 22 * series.length + 2 * (series.length - 1));
    const bw = (inner - 2 * (series.length - 1)) / series.length;
    labels.forEach((lab, i) => {
      const x0 = m.l + i * band + (band - inner) / 2;
      series.forEach((s, j) => {
        const v = Math.max(0, s.values[i] || 0);
        const h = (v / maxV) * ih;
        el('path', { d: barPath(x0 + j * (bw + 2), m.t + ih - h, bw, h), fill: s.color }, svg);
      });
      const st8 = Math.ceil(labels.length / 8); const showLabel = labels.length <= 8 || i % st8 === (labels.length - 1) % st8;
      if (showLabel) { const t = el('text', { x: m.l + i * band + band / 2, y: Hh - 8, 'text-anchor': 'middle' }, svg); t.textContent = lab; }
      const hit = el('rect', { x: m.l + i * band, y: m.t, width: band, height: ih, fill: 'transparent', 'data-tip': '1', tabindex: 0 }, svg);
      hit.dataset.title = lab;
      hit.dataset.rows = JSON.stringify(series.map((s) => ({ k: s.name, v: U.ils(s.values[i] || 0), color: s.color })));
    });
    container.replaceChildren(svg);
  }

  /* ---------- line chart with crosshair ---------- */
  function lines(container, { id, labels, series, height = 240, goal, fmt = U.ilsShort, xLabel }) {
    const W = Math.max(280, container.clientWidth || 600), Hh = height;
    const m = { t: 16, r: 12, b: 28, l: 56 };
    const iw = W - m.l - m.r, ih = Hh - m.t - m.b;
    const n = labels.length;
    const allV = series.flatMap((s) => s.values.filter((v) => v != null));
    const maxV = niceMax(Math.max(goal || 0, ...allV, 1));
    const minV = Math.min(0, ...allV);
    const yS = (v) => m.t + ih - ((v - minV) / (maxV - minV)) * ih;
    const xS = (i) => m.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
    const svg = el('svg', { viewBox: `0 0 ${W} ${Hh}`, width: W, height: Hh, role: 'img' });
    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
      const v = minV + (i / ticks) * (maxV - minV), y = yS(v);
      el('line', { x1: m.l, x2: W - m.r, y1: y, y2: y, class: Math.abs(v) < 1e-9 ? 'axis-line' : 'grid-line' }, svg);
      const t = el('text', { x: m.l - 8, y: y + 4, 'text-anchor': 'end' }, svg); t.textContent = fmt(v);
    }
    if (goal) {
      el('line', { x1: m.l, x2: W - m.r, y1: yS(goal), y2: yS(goal), stroke: '#A8834A', 'stroke-width': 1.2, 'stroke-dasharray': '4 4' }, svg);
      const t = el('text', { x: W - m.r, y: yS(goal) - 6, 'text-anchor': 'end' }, svg); t.textContent = 'יעד ' + U.ilsShort(goal); t.style.fill = '#7E5F2E'; t.style.fontWeight = 600;
    }
    const step = Math.max(1, Math.ceil(n / 7));
    labels.forEach((lab, i) => {
      if (i % step === (n - 1) % step) { const t = el('text', { x: xS(i), y: Hh - 8, 'text-anchor': 'middle' }, svg); t.textContent = lab; }
    });
    series.forEach((s) => {
      let d = '', started = false;
      s.values.forEach((v, i) => { if (v == null) { started = false; return; } d += (started ? 'L' : 'M') + xS(i).toFixed(1) + ',' + yS(v).toFixed(1); started = true; });
      if (s.area) {
        const firstI = s.values.findIndex((v) => v != null);
        let lastI = s.values.length - 1; while (lastI > 0 && s.values[lastI] == null) lastI--;
        el('path', { d: d + `L${xS(lastI)},${yS(Math.max(0, minV))}L${xS(firstI)},${yS(Math.max(0, minV))}Z`, fill: s.color, opacity: 0.08 }, svg);
      }
      el('path', { d, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': s.dashed ? '5 4' : 'none' }, svg);
      if (s.endLabel) {
        let lastI = s.values.length - 1; while (lastI > 0 && s.values[lastI] == null) lastI--;
        el('circle', { cx: xS(lastI), cy: yS(s.values[lastI]), r: 4, fill: s.color, stroke: '#FBF8F3', 'stroke-width': 2 }, svg);
      }
    });
    // crosshair layer
    const cross = el('line', { y1: m.t, y2: m.t + ih, stroke: '#8A8F9A', 'stroke-width': 1, opacity: 0 }, svg);
    const dots = series.map((s) => el('circle', { r: 5, fill: s.color, stroke: '#FBF8F3', 'stroke-width': 2, opacity: 0 }, svg));
    const hit = el('rect', { x: m.l, y: m.t, width: iw, height: ih, fill: 'transparent', 'data-cross': id, tabindex: 0 }, svg);
    reg[id] = { labels, series, xS, yS, cross, dots, m, iw, n, W, fmt, xLabel };
    container.replaceChildren(svg);
    return hit;
  }

  function onCross(e, target) {
    const spec = reg[target.dataset.cross]; if (!spec) return;
    const svg = target.ownerSVGElement; const r = svg.getBoundingClientRect();
    const scale = spec.W / r.width;
    const x = (e.clientX - r.left) * scale;
    let i = Math.round(((x - spec.m.l) / spec.iw) * (spec.n - 1));
    i = U.clamp(i, 0, spec.n - 1);
    const cx = spec.xS(i);
    spec.cross.setAttribute('x1', cx); spec.cross.setAttribute('x2', cx); spec.cross.setAttribute('opacity', 1);
    const rows = [];
    spec.series.forEach((s, j) => {
      const v = s.values[i];
      if (v == null) { spec.dots[j].setAttribute('opacity', 0); return; }
      spec.dots[j].setAttribute('cx', cx); spec.dots[j].setAttribute('cy', spec.yS(v)); spec.dots[j].setAttribute('opacity', 1);
      rows.push({ k: s.name, v: U.ils(v), color: s.color });
    });
    showTip(e.clientX, e.clientY, (spec.xLabel ? spec.xLabel(i) : spec.labels[i]), rows);
  }
  function clearCross(target) {
    const spec = reg[target.dataset.cross]; if (!spec) return;
    spec.cross.setAttribute('opacity', 0); spec.dots.forEach((d) => d.setAttribute('opacity', 0));
  }

  /* ---------- global tooltip wiring ---------- */
  function wire() {
    document.addEventListener('pointermove', (e) => {
      const c = e.target.closest && e.target.closest('[data-cross]');
      if (c) { onCross(e, c); return; }
      const t = e.target.closest && e.target.closest('[data-tip]');
      if (t) { showTip(e.clientX, e.clientY, t.dataset.title || '', JSON.parse(t.dataset.rows || '[]')); return; }
      hideTip();
    });
    document.addEventListener('pointerleave', hideTip);
    document.addEventListener('pointerout', (e) => {
      const c = e.target.closest && e.target.closest('[data-cross]');
      if (c && !c.contains(e.relatedTarget)) { clearCross(c); hideTip(); }
    });
    document.addEventListener('focusin', (e) => {
      const t = e.target.closest && e.target.closest('[data-tip]');
      if (t) { const r = t.getBoundingClientRect(); showTip(r.left + r.width / 2, r.top, t.dataset.title || '', JSON.parse(t.dataset.rows || '[]')); }
    });
    document.addEventListener('focusout', hideTip);
    window.addEventListener('scroll', hideTip, { passive: true });
  }

  global.Charts = { ring, groupedBars, lines, wire, hideTip };
})(window);

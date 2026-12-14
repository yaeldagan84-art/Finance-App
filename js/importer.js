/* importer.js — parse Israeli credit-card statements (Max / Cal / Isracard / Amex) from xlsx, xls, csv */
(function (global) {
  'use strict';

  const H = {
    date: ['תאריך עסקה', 'תאריך העסקה', 'תאריך רכישה', 'ת. עסקה', 'תאריך ביצוע', 'transaction date', 'date', 'תאריך'],
    merchant: ['שם בית העסק', 'שם בית עסק', 'בית העסק', 'בית עסק', 'שם העסק', 'שם עסק', 'תיאור', 'פירוט', 'merchant', 'description'],
    amount: ['סכום חיוב', 'סכום החיוב', 'סכום לחיוב', 'סכום חיוב בש"ח', 'חיוב בש"ח', 'סכום בש"ח', 'סכום חיוב ₪', 'charge amount', 'סכום עסקה', 'סכום העסקה', 'סכום', 'amount']
  };
  const SUMMARY_RE = /(סה["״']?כ|סך הכל|סך הכול|total|יתרה|סיכום)/i;

  const clean = (v) => String(v == null ? '' : v).replace(/[‎‏‪-‮\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  const cleanH = (v) => clean(v).replace(/["״']/g, '"').toLowerCase();

  function findCol(cells, list, exclude) {
    for (const key of list) {
      const k = cleanH(key);
      const i = cells.findIndex((c, idx) => !exclude.includes(idx) && c && (c === k || c.startsWith(k) || c.includes(k)));
      if (i !== -1) return i;
    }
    return -1;
  }

  function detectHeader(row) {
    const cells = row.map(cleanH);
    const nonEmpty = cells.filter(Boolean).length;
    if (nonEmpty < 2) return null;
    // amount first: prefer "charge amount" over "transaction amount"; date must not be the billing date
    let date = -1;
    for (const key of H.date) {
      const k = cleanH(key);
      date = cells.findIndex((c) => c && c.includes(k) && !c.includes('חיוב'));
      if (date !== -1) break;
    }
    if (date === -1) return null;
    const amount = findCol(cells, H.amount, [date]);
    if (amount === -1) return null;
    const merchant = findCol(cells, H.merchant, [date, amount]);
    if (merchant === -1) return null;
    return { date, merchant, amount };
  }

  function parseDate(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${U.pad(v.getMonth() + 1)}-${U.pad(v.getDate())}`;
    if (typeof v === 'number') {
      if (v > 20000 && v < 80000 && global.XLSX) {
        const d = XLSX.SSF.parse_date_code(v);
        if (d) return `${d.y}-${U.pad(d.m)}-${U.pad(d.d)}`;
      }
      return null;
    }
    const s = clean(v);
    let m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})(?:\s|$)/);
    if (m) {
      let [, d, mo, y] = m; y = +y; if (y < 100) y += 2000;
      if (+mo < 1 || +mo > 12 || +d < 1 || +d > 31) return null;
      return `${y}-${U.pad(+mo)}-${U.pad(+d)}`;
    }
    m = s.match(/^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})/);
    if (m) return `${m[1]}-${U.pad(+m[2])}-${U.pad(+m[3])}`;
    return null;
  }

  function parseAmount(v) {
    if (typeof v === 'number') return v;
    let s = clean(v);
    if (!s) return NaN;
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    if (/-\s*$/.test(s)) { neg = true; s = s.replace(/-\s*$/, ''); }
    s = s.replace(/[₪$€£]|ש"ח|nis|ils|usd|eur/gi, '').replace(/,/g, '').replace(/\s/g, '');
    if (s.startsWith('-')) { neg = !neg; s = s.slice(1); }
    if (!/^\d*\.?\d+$/.test(s)) return NaN;
    const n = parseFloat(s);
    return neg ? -n : n;
  }

  // ---------- text decoding & CSV ----------
  function decodeText(buf) {
    const bytes = new Uint8Array(buf);
    let txt = new TextDecoder('utf-8').decode(bytes);
    const bad = (txt.match(/�/g) || []).length;
    if (bad > 0) {
      try { txt = new TextDecoder('windows-1255').decode(bytes); } catch (e) { /* keep utf-8 */ }
    }
    return txt.replace(/^﻿/, '');
  }

  function parseCSV(text) {
    const lines = text.split(/\r?\n/).slice(0, 30).join('\n');
    const counts = { ',': (lines.match(/,/g) || []).length, ';': (lines.match(/;/g) || []).length, '\t': (lines.match(/\t/g) || []).length };
    const delim = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
    const rows = []; let row = [], field = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else field += c;
      } else if (c === '"' && field === '') q = true;
      else if (c === delim) { row.push(field); field = ''; }
      else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else if (c !== '\r') field += c;
    }
    if (field || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  // ---------- extraction ----------
  function extractFromRows(rows, sheetName) {
    const out = [];
    let hdr = null;
    for (const row of rows) {
      if (!row || !row.length) continue;
      const h = detectHeader(row);
      if (h) { hdr = h; continue; }
      if (!hdr) continue;
      const joined = row.map(clean).join(' ');
      if (SUMMARY_RE.test(joined)) continue;
      const date = parseDate(row[hdr.date]);
      if (!date) continue;
      const merchant = clean(row[hdr.merchant]);
      if (!merchant) continue;
      const amount = parseAmount(row[hdr.amount]);
      if (!Number.isFinite(amount) || amount === 0) continue;
      out.push({ date, merchant, amount: Math.round(amount * 100) / 100, sheet: sheetName });
    }
    if (out.length) return out;
    return heuristicExtract(rows, sheetName);
  }

  /** No recognizable header — infer columns from content. */
  function heuristicExtract(rows, sheetName) {
    const width = Math.max(0, ...rows.map((r) => (r ? r.length : 0)));
    if (!width) return [];
    const score = Array.from({ length: width }, () => ({ date: 0, num: 0, text: 0 }));
    rows.forEach((r) => (r || []).forEach((v, i) => {
      if (parseDate(v)) score[i].date++;
      else if (Number.isFinite(parseAmount(v)) && clean(v) !== '') score[i].num++;
      else if (clean(v).length > 1) score[i].text++;
    }));
    const pick = (k, ex) => score.map((s, i) => [s[k], i]).filter(([, i]) => !ex.includes(i)).sort((a, b) => b[0] - a[0])[0];
    const d = pick('date', []); if (!d || d[0] < 2) return [];
    const t = pick('text', [d[1]]); if (!t || t[0] < 2) return [];
    // choose the right-most numeric column (charge amount is usually after transaction amount)
    const nums = score.map((s, i) => [s.num, i]).filter(([n, i]) => n >= 2 && i !== d[1] && i !== t[1]);
    if (!nums.length) return [];
    const maxN = Math.max(...nums.map((x) => x[0]));
    const a = nums.filter((x) => x[0] >= maxN * 0.7).sort((x, y) => y[1] - x[1])[0];
    const hdr = { date: d[1], merchant: t[1], amount: a[1] };
    const out = [];
    for (const row of rows) {
      if (!row) continue;
      if (SUMMARY_RE.test(row.map(clean).join(' '))) continue;
      const date = parseDate(row[hdr.date]); const merchant = clean(row[hdr.merchant]); const amount = parseAmount(row[hdr.amount]);
      if (date && merchant && Number.isFinite(amount) && amount !== 0) out.push({ date, merchant, amount: Math.round(amount * 100) / 100, sheet: sheetName });
    }
    return out;
  }

  async function parseFile(file) {
    const buf = await file.arrayBuffer();
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    let tx = [];
    if (ext === 'csv' || ext === 'txt') {
      tx = extractFromRows(parseCSV(decodeText(buf)), 'CSV');
    } else {
      if (!global.XLSX) throw new Error('ספריית האקסל לא נטענה');
      let wb;
      try { wb = XLSX.read(new Uint8Array(buf), { type: 'array', codepage: 1255, raw: false }); }
      catch (e) {
        // some banks export HTML/text disguised as .xls
        wb = XLSX.read(decodeText(buf), { type: 'string' });
      }
      for (const name of wb.SheetNames) {
        const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '', blankrows: false });
        tx = tx.concat(extractFromRows(rows, name));
      }
    }
    return tx;
  }

  /** Build stable keys for duplicate detection: date|merchant|amount|occurrence */
  function withKeys(list) {
    const seen = {};
    return list.map((t) => {
      const base = `${t.date}|${normalizeMerchant(t.merchant)}|${Number(t.amount).toFixed(2)}`;
      seen[base] = (seen[base] || 0) + 1;
      return Object.assign({}, t, { key: base + '#' + seen[base] });
    });
  }

  global.Importer = { parseFile, withKeys, parseDate, parseAmount, parseCSV, decodeText, extractFromRows };
})(window);

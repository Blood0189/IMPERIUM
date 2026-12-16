(() => {
'use strict';

/* ---------- 1. Helpers ---------- */
const KEY = 'habit-tracker-v1';
const $ = s => document.querySelector(s);
const pad = n => String(n).padStart(2, '0');
const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; // 2026-12-01
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const mondayOf = d => addDays(d, -((d.getDay() + 6) % 7));
const dow = d => (d.getDay() + 6) % 7; // Monday = 0 ... Sunday = 6
const range = (a, b) => { const r = []; for (let d = new Date(a); d <= b; d = addDays(d, 1)) r.push(d); return r; };
const today = new Date(); today.setHours(0, 0, 0, 0);
const TODAY = fmt(today);
const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const monthName = d => d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
const short = d => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- 2. Data (saved in localStorage) ---------- */
// data.habits = [{id, name, start}]   data.log = { '2026-12-01': [habitId, ...] }
const EXAMPLES = ['Wake up early', 'Meditation', 'Gym', 'Cold shower', 'Deep work', 'Read 10 pages', 'Study', 'Learn a new skill'];
const ALL = [0, 1, 2, 3, 4, 5, 6];
const CATS = ['Education', 'Personal Development', 'Health and Fitness', 'Financial Growth', 'Productivity', 'Other'];
function migrate(d) { // fills in fields added by newer versions and normalizes imported/cloud data
  if (!d || typeof d !== 'object' || Array.isArray(d)) d = {};
  ['__proto__', 'constructor', 'prototype'].forEach(k => { if (Object.prototype.hasOwnProperty.call(d, k)) delete d[k]; });
  const validDate = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const safeId = (v, prefix) => /^[A-Za-z0-9_-]{1,80}$/.test(String(v ?? '')) ? String(v) : prefix + Math.random().toString(36).slice(2, 10);
  d.habits = (Array.isArray(d.habits) ? d.habits : []).filter(h => h && typeof h === 'object' && !Array.isArray(h)).map(h => ({
    id: safeId(h.id, 'h'), name: String(h.name ?? 'Untitled habit').slice(0, 90), start: validDate(h.start) ? h.start : TODAY,
    days: Array.isArray(h.days) ? [...new Set(h.days.map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))] : [...ALL],
    cat: String(h.cat ?? 'Other').slice(0, 60), desc: String(h.desc ?? '').slice(0, 180),
    time: /^([01]\d|2[0-3]):[0-5]\d$/.test(h.time) ? h.time : '',
    rt: /^([01]\d|2[0-3]):[0-5]\d$/.test(h.rt) ? h.rt : '', remind: !!h.remind
  })).map(h => ({...h, days: h.days.length ? h.days : [...ALL]}));
  const ids = new Set(d.habits.map(h => h.id));
  d.log = d.log && typeof d.log === 'object' && !Array.isArray(d.log) ? Object.fromEntries(Object.entries(d.log).filter(([k,v]) => validDate(k) && Array.isArray(v)).map(([k,v]) => [k, v.map(String).filter(id => ids.has(id))])) : {};
  d.prefs = { remind: d.prefs?.remind !== false };
  d.notified = d.notified && typeof d.notified === 'object' && !Array.isArray(d.notified) ? d.notified : {};
  d.mood = d.mood && typeof d.mood === 'object' && !Array.isArray(d.mood) ? d.mood : {};
  d.missions = (Array.isArray(d.missions) ? d.missions : []).filter(m => m && typeof m === 'object' && !Array.isArray(m)).map(m => ({
    id: safeId(m.id, 'm'), name: String(m.name ?? 'Untitled mission').slice(0, 60), date: validDate(m.date) ? m.date : TODAY,
    time: /^([01]\d|2[0-3]):[0-5]\d$/.test(m.time) ? m.time : '', pri: ['HIGH','MED','LOW'].includes(m.pri) ? m.pri : 'MED', done: !!m.done
  }));
  d.activity = (Array.isArray(d.activity) ? d.activity : []).filter(a => a && typeof a === 'object').slice(0, 40).map(a => ({t: Number.isFinite(Number(a.t)) ? Number(a.t) : Date.now(), x: String(a.x ?? '').slice(0, 180)}));
  d.focus = d.focus && typeof d.focus === 'object' && !Array.isArray(d.focus) ? Object.fromEntries(Object.entries(d.focus).filter(([k,v]) => validDate(k) && Number.isFinite(Number(v))).map(([k,v]) => [k, Math.max(0, Math.min(1440, Number(v)))])) : {};
  d.food = d.food && typeof d.food === 'object' && !Array.isArray(d.food) ? d.food : {};
  for (const [day, entries] of Object.entries(d.food)) {
    if (!validDate(day) || !Array.isArray(entries)) { delete d.food[day]; continue; }
    d.food[day] = entries.filter(x => x && typeof x === 'object').map(x => ({
      id: safeId(x.id, 'f'), name: String(x.name ?? 'Food entry').slice(0, 90), meal: ['Breakfast','Lunch','Dinner','Snack'].includes(x.meal) ? x.meal : 'Snack',
      calories: x.calories == null ? null : Math.max(0, Math.min(10000, Number(x.calories) || 0)),
      protein: x.protein == null ? null : Math.max(0, Math.min(1000, Number(x.protein) || 0)),
      carbs: x.carbs == null ? null : Math.max(0, Math.min(1000, Number(x.carbs) || 0)),
      fat: x.fat == null ? null : Math.max(0, Math.min(1000, Number(x.fat) || 0)),
      groups: Array.isArray(x.groups) ? x.groups.filter(g => ['Protein','Carbohydrates','Fruit','Vegetables','Dairy / alternative'].includes(g)) : [], note: String(x.note ?? '').slice(0, 180)
    }));
  }
  d.water = d.water && typeof d.water === 'object' && !Array.isArray(d.water) ? d.water : {};
  for (const [day, value] of Object.entries(d.water)) {
    if (!validDate(day) || !Number.isFinite(Number(value))) delete d.water[day];
    else d.water[day] = Math.max(0, Math.min(100, Number(value)));
  }
  if (d.waterUnit !== 'liters') { Object.keys(d.water).forEach(k => { d.water[k] = Math.round(d.water[k] * 0.25 * 100) / 100; }); d.waterUnit = 'liters'; }
  return d;
}
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.habits)) return migrate(d); } catch (e) {}
  return migrate({ habits: EXAMPLES.map((name, i) => ({ id: 'h' + i, name, start: fmt(monthStart) })), log: {} });
}
const logAct = x => { data.activity.unshift({ t: Date.now(), x }); data.activity.length = Math.min(data.activity.length, 40); };
const save = (touch = true) => { if (touch) { data.updated = Date.now(); syQueue(); } try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} };
const data = load();
const ui = { tab: 'dashboard', week: mondayOf(today), month: monthStart, sel: TODAY, foodDate: TODAY, out: [], outT: '', outAt: 0, pv: 'b', anim: true, wsel: null };

/* ---------- 3. Habit logic ---------- */
const isDone = (id, k) => (data.log[k] || []).includes(id);
const scheduled = (h, d) => fmt(d) >= h.start && d <= today && h.days.includes(dow(d)); // tracked: started, on one of its days, not in the future

function toggle(id, k) {
  const a = data.log[k] || (data.log[k] = []);
  const i = a.indexOf(id);
  i < 0 ? a.push(id) : a.splice(i, 1);
  if (!a.length) delete data.log[k];
  const h = data.habits.find(x => x.id === id); logAct(`${i < 0 ? 'COMPLETED' : 'UNMARKED'} · ${h ? h.name : id}${k === TODAY ? '' : ' (' + k + ')'}`);
  save();
}
const exists = (name, exceptId) => data.habits.some(h => h.id !== exceptId && h.name.toLowerCase() === name.toLowerCase());
function clean(name, exceptId) {
  name = (name || '').trim().replace(/\s+/g, ' ');
  if (!name) return ['', 'Enter a habit name.'];
  if (exists(name, exceptId)) return ['', `"${name}" already exists.`];
  return [name, ''];
}
function addHabit(raw) {
  const [name, err] = clean(raw); if (err) return err;
  data.habits.push({ id: 'h' + Date.now().toString(36), name, start: fmt(monthStart), days: [...ALL], cat: 'Other', desc: '', time: '', rt: '', remind: false });
  save(); return '';
}
const dlg = $('#dlg'), hf = $('#hf'), el = hf.elements, chips = () => [...document.querySelectorAll('#chips input')];
let editing = null;
function syncChips() {
  const cs = chips(), k = el.sched.value;
  if (k === 'daily') cs.forEach(c => { c.checked = true; c.disabled = true; });
  else { cs.forEach(c => c.disabled = false); if (k === 'weekly') { const f = cs.find(c => c.checked); cs.forEach(c => c.checked = c === f); } }
}
function openForm(id) { // id = edit that habit; no id = create a new one
  const h = data.habits.find(x => x.id === id) || { name: '', cat: 'Other', desc: '', time: '', rt: '', remind: false, days: ALL };
  editing = h.id || null; $('#dt').textContent = editing ? 'Edit habit' : 'New habit'; $('#fe').textContent = '';
  el.cat.innerHTML = CATS.map(c => `<option>${c}</option>`).join('');
  $('#chips').innerHTML = DAYS.map((n, i) => `<label class="chip"><input type="checkbox" value="${i}" ${h.days.includes(i) ? 'checked' : ''}>${n}</label>`).join('');
  el.name.value = h.name || $('#add').elements.n.value; el.cat.value = h.cat; el.desc.value = h.desc; el.time.value = h.time; el.rt.value = h.rt; el.remind.checked = h.remind;
  el.sched.value = h.days.length === 7 ? 'daily' : h.days.length === 1 ? 'weekly' : 'custom';
  syncChips(); dlg.showModal(); paint();
}
el.sched.addEventListener('change', syncChips);
$('#chips').addEventListener('change', e => { if (el.sched.value === 'weekly') chips().forEach(c => c.checked = c === e.target); });
$('#cancel').onclick = () => dlg.close();
hf.addEventListener('submit', e => {
  e.preventDefault();
  const [name, err] = clean(el.name.value, editing), days = chips().filter(c => c.checked).map(c => +c.value);
  const bad = err || (!days.length && 'Pick at least one day.') || (el.remind.checked && !el.rt.value && 'Set a reminder time.');
  if (bad) { $('#fe').textContent = bad; return; }
  const f = { name, cat: el.cat.value, desc: el.desc.value.trim(), time: el.time.value, rt: el.rt.value, remind: el.remind.checked, days };
  const h = data.habits.find(x => x.id === editing);
  if (h) Object.assign(h, f); else data.habits.push({ id: 'h' + Date.now().toString(36), start: fmt(monthStart), ...f });
  save(); dlg.close(); render();
});
function deleteHabit(id) {
  const h = data.habits.find(x => x.id === id);
  if (!h || !confirm(`Delete "${h.name}" and its history?`)) return;
  data.habits = data.habits.filter(x => x.id !== id);
  for (const k in data.log) { data.log[k] = data.log[k].filter(x => x !== id); if (!data.log[k].length) delete data.log[k]; }
  save();
}

/* ---------- 4. Statistics ---------- */
const pc = (c, s) => s ? Math.round(c / s * 100) : 0;
function dayStat(d) {
  let s = 0, c = 0;
  for (const h of data.habits) if (scheduled(h, d)) { s++; if (isDone(h.id, fmt(d))) c++; }
  return { s, c, p: pc(c, s) };
}
function agg(days) { // totals for a list of days
  let s = 0, c = 0, perfect = 0;
  for (const d of days) { const x = dayStat(d); s += x.s; c += x.c; if (x.s && x.c === x.s) perfect++; }
  return { s, c, perfect, p: pc(c, s) };
}
function habitIn(h, days) { // one habit over a list of days
  let s = 0, c = 0, best = 0, run = 0;
  for (const d of days) {
    if (!scheduled(h, d)) continue;
    s++;
    if (isDone(h.id, fmt(d))) { c++; run++; best = Math.max(best, run); } else if (fmt(d) !== TODAY) run = 0; // today not done yet doesn't break the streak
  }
  return { s, c, best, cur: run, p: pc(c, s) };
}
const life = h => habitIn(h, range(new Date(h.start + 'T00:00'), today)); // a habit's whole history
const lifeAll = () => data.habits.map(h => ({ h, ...life(h) }));
const monthDays = m => range(m, new Date(m.getFullYear(), m.getMonth() + 1, 0));
const totalDone = () => Object.values(data.log).reduce((n, a) => n + a.length, 0);

/* ---------- 5. Drawing pieces ---------- */
function ring(p, size = 92, sw = 8) {
  const r = (size - sw) / 2, C = 2 * Math.PI * r, m = size / 2;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${p}%">
    <circle class="t" cx="${m}" cy="${m}" r="${r}" fill="none" stroke-width="${sw}"/>
    <circle class="v" cx="${m}" cy="${m}" r="${r}" fill="none" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${C * p / 100} ${C}" transform="rotate(-90 ${m} ${m})"/>
    <text x="${m}" y="${m}">${p}%</text></svg>`;
}
// LEFT half of the screen = crimson, RIGHT half = electric blue. Every element is tagged by position (data-s = l | r | m);
// m = crosses the centre line, and is drawn with a red-to-blue blend (see the "split" section of style.css).
function paint() {
  const root = document.documentElement, mid = root.clientWidth / 2;
  root.classList.add('nt'); // no colour fade while elements are first tagged (otherwise right-side items flash red)
  document.querySelectorAll('.app *, dialog, dialog *').forEach(e => {
    if (e.ownerSVGElement) return; // parts of an svg are coloured by that svg
    const r = e.getBoundingClientRect(); if (!r.width) return;
    const s = r.width > 90 && r.left < mid - 45 && r.right > mid + 45 ? 'm' : (r.left + r.right) / 2 < mid ? 'l' : 'r';
    if (e.dataset.s !== s) e.dataset.s = s;
  });
  document.querySelectorAll('svg.trend[data-s=m]').forEach(v => { // charts that cross the centre: put the red-to-blue blend exactly on the screen centre
    const r = v.getBoundingClientRect(), o = (mid - r.left) / r.width;
    v.querySelectorAll('stop').forEach((st, i) => st.setAttribute('offset', o + (i % 2 ? .05 : -.05)));
  });
  void root.offsetWidth; // apply the new colours instantly, then allow transitions again
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('nt')));
}
const lrDefs = (w, id) => `<defs><linearGradient id="${id}s" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${w}" y2="0"><stop offset=".4" stop-color="#F21E3C"/><stop offset=".6" stop-color="#168BFF"/></linearGradient><linearGradient id="${id}a" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${w}" y2="0"><stop offset=".4" stop-color="#F21E3C" stop-opacity=".14"/><stop offset=".6" stop-color="#168BFF" stop-opacity=".14"/></linearGradient></defs>`;
const nav = (kind, label) => `<span class="mnav"><button class="ghost" data-nav="${kind}:-1" aria-label="Previous">‹</button><button class="ghost" data-nav="${kind}:0">Today</button><button class="ghost" data-nav="${kind}:1" aria-label="Next">›</button><span>${label}</span></span>`;
const empty = '<p class="empty">No habits yet. Type a name above and press Add habit.</p>';

const habitRow = (h, k) => { // one habit on one date: checkbox + status
  const d = new Date(k + 'T00:00'), ok = isDone(h.id, k);
  return `<label class="li td"><input type="checkbox" class="cb" data-id="${esc(h.id)}" data-k="${k}" ${ok ? 'checked' : ''} ${d > today ? 'disabled' : ''}><span>${esc(h.name)}<small>${esc(h.cat)}${h.time ? ' · ' + h.time : ''}</small></span><span class="mu">${ok ? 'Completed' : d > today ? 'Upcoming' : k === TODAY ? 'Due today' : 'Missed'}</span></label>`;
};
const bars = wk => wk.map((d, i) => { const p = dayStat(d).p; return `<div class="bcol ${fmt(d) === TODAY ? 'now' : ''}"><span>${p}%</span><div class="bar"><i style="height:${p}%"></i></div><b>${DAYS[i]}</b></div>`; }).join('');

/* ---------- 6. Views ---------- */
const QUOTES = ['Small habits, repeated daily, become who you are.', 'Show up today. Tomorrow will thank you.', 'Discipline is a decision you make again every morning.', 'Consistency beats intensity.', 'Do it tired. Do it anyway.', 'You don\u2019t need motivation, you need a routine.', 'One more rep. One more page. One more day.'];
// Discipline score = 60% last-7-day completion + 40% last-30-day completion (null until there is data)
const rate = (end, n) => agg(range(addDays(end, 1 - n), end));
const score = end => { const a = rate(end, 7), b = rate(end, 30); return b.s ? Math.round(.6 * a.p + .4 * b.p) : null; };

function habits() { // the single-screen habit matrix
  const days = monthDays(ui.month), n = days.length, wk = range(mondayOf(today), addDays(mondayOf(today), 6)), H = data.habits.length;
  const t = dayStat(today), L = lifeAll(), ov = agg(range(H ? new Date(data.habits.map(h => h.start).sort()[0] + 'T00:00') : today, today));
  const best = [...L].sort((a, b) => b.cur - a.cur || b.best - a.best)[0];
  const top = data.habits.map(h => ({ h, ...habitIn(h, days) })).filter(x => x.s).sort((a, b) => b.p - a.p || b.c - a.c).slice(0, 5);
  const w7 = rate(today, 7), m30 = rate(today, 30), sc = score(today), prev = score(addDays(today, -7)), delta = sc !== null && prev !== null ? sc - prev : null;
  const rem = data.habits.filter(h => scheduled(h, today) && !isDone(h.id, TODAY)), mood = data.mood[TODAY] || {};
  const pts = days.filter(d => d <= today).map(d => dayStat(d).p);
  const line = pts.map((p, i) => `${(pts.length > 1 ? i / (pts.length - 1) * 300 : 0).toFixed(1)},${(78 - p / 100 * 74).toFixed(1)}`).join(' ');
  const chart = pts.length > 1 ? `<svg class="trend" viewBox="0 0 300 80" preserveAspectRatio="none" role="img" aria-label="Daily completion this month">${lrDefs(300, 'h')}<line x1="0" x2="300" y1="4" y2="4" stroke="#222" vector-effect="non-scaling-stroke"/><line x1="0" x2="300" y1="41" y2="41" stroke="#222" vector-effect="non-scaling-stroke"/><polygon points="0,80 ${line} 300,80" fill="url(#ha)"/><polyline points="${line}" fill="none" stroke="url(#hs)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>` : '<p class="empty">The chart appears after two days of data.</p>';
  const cell = (h, d) => { const k = fmt(d), st = d > today ? 'up' : k < h.start || !h.days.includes(dow(d)) ? 'na' : isDone(h.id, k) ? 'done' : k === TODAY ? 'now' : 'miss';
    return `<button class="c2 ${st}" data-id="${esc(h.id)}" data-k="${k}" ${st === 'up' || st === 'na' ? 'disabled' : ''} aria-pressed="${st === 'done'}" aria-label="${esc(h.name)} ${k}"></button>`; };
  const mrow = h => { const on = days.filter(d => fmt(d) >= h.start && h.days.includes(dow(d))), done = on.filter(d => isDone(h.id, fmt(d))).length;
    return `<div class="nm2" title="${esc(h.name)}">${esc(h.name)}</div>${days.map(d => cell(h, d)).join('')}<div class="gl" title="Monthly goal: ${on.length} scheduled days">${done}/${on.length}</div><div class="ac"><button class="ic" data-edit="${esc(h.id)}" aria-label="Edit ${esc(h.name)}">\u270e</button><button class="ic" data-del="${h.id}" aria-label="Delete ${esc(h.name)}">\u2715</button></div>`; };
  const strip = key => range(addDays(today, -13), today).map(d => { const v = (data.mood[fmt(d)] || {})[key]; return `<i class="${v ? '' : 'z'}" style="height:${v ? v * 20 : 6}%"></i>`; }).join('');
  const avg = key => { const v = range(addDays(today, -6), today).map(d => (data.mood[fmt(d)] || {})[key]).filter(Boolean); return v.length ? (v.reduce((a, b) => a + b, 0) / v.length).toFixed(1) : '\u2013'; };
  const mo = (key, label) => `<div class="mrow"><span>${label}</span>${[1, 2, 3, 4, 5].map(v => `<button class="mo ${mood[key] === v ? 'on' : ''}" data-mood="${key}:${v}" aria-label="${label} ${v} of 5">${v}</button>`).join('')}<b>${avg(key)}</b><div class="strip">${strip(key)}</div></div>`;
  const kpi = (inner, big, label) => `<div class="kpi">${inner}<div><b>${big}</b><span>${label}</span></div></div>`;
  return `<div class="cc">
  <section class="r1">
    <div class="kpis">
      ${kpi(ring(t.p, 52, 6), `${t.c}/${t.s}`, 'done today')}
      ${kpi('', H, `active habits \u00b7 ${t.s} due today`)}
      ${kpi('', `${best ? best.cur : 0}d`, best && best.cur ? 'streak \u00b7 ' + esc(best.h.name) : 'current streak')}
      ${kpi('', ov.p + '%', 'overall consistency')}
    </div>
    <div class="card"><h2>Discipline score</h2><div class="stat">${ring(sc || 0, 64, 7)}<div class="ds"><div><b>${w7.p}%</b><span>weekly</span></div><div><b>${m30.p}%</b><span>monthly</span></div><div><b class="${delta > 0 ? 'up' : delta < 0 ? 'dn' : ''}">${delta === null ? '\u2013' : (delta > 0 ? '+' : '') + delta}</b><span>vs last week</span></div></div></div>
      <p class="mu fine">${sc === null ? 'Needs a few days of history.' : 'Score = 60% last 7 days + 40% last 30 days.'}</p></div>
    <div class="card"><h2>Top 5 habits <span>${monthName(ui.month)}</span></h2>${top.length ? top.map(x => `<div class="t5"><span title="${esc(x.h.name)}">${esc(x.h.name)}</span><div class="pbar"><i style="width:${x.p}%"></i></div><b>${x.p}%</b></div>`).join('') : '<p class="empty">No data yet.</p>'}</div>
    <div class="card"><h2>Monthly performance <span>${monthName(ui.month)}</span></h2><div class="chart">${chart}</div></div>
  </section>
  <section class="card r2"><h2>Habit matrix <span class="mnav">${nav('month', monthName(ui.month))}</span></h2>
    <div class="mmw" style="--n:${n};--h:${H}">${H ? `<div class="mm"><div></div>${days.map(d => `<span class="dn ${fmt(d) === TODAY ? 'now' : ''}">${d.getDate()}</span>`).join('')}<span class="dn">Goal</span><span></span>${data.habits.map(mrow).join('')}</div>` : empty}</div></section>
  <section class="r3">
    <div class="card"><h2>Weekly breakdown <span>${short(wk[0])} \u2013 ${short(wk[6])}</span></h2><div class="bars wb">${wk.map((d, i) => { const x = dayStat(d); return `<div class="bcol ${fmt(d) === TODAY ? 'now' : ''}"><span>${x.p}%</span><div class="bar"><i style="height:${x.p}%"></i></div><b>${DAYS[i]}</b><small>${x.s ? x.c + '/' + x.s : '\u2013'}</small></div>`; }).join('')}</div></div>
    <div class="card"><h2>Today</h2><div class="cr"><div><b class="okc">${t.c}</b><span>completed</span></div><div><b>${t.s - t.c}</b><span>remaining</span></div></div>
      <div class="chips2">${rem.length ? rem.slice(0, 8).map(h => `<button class="chip2" data-id="${esc(h.id)}" data-k="${TODAY}" title="Mark done">${esc(h.name)}</button>`).join('') + (rem.length > 8 ? `<span class="mu">+${rem.length - 8}</span>` : '') : `<span class="mu">${t.s ? 'All habits done today.' : 'Nothing scheduled today.'}</span>`}</div></div>
    <div class="card"><h2>Energy &amp; motivation <span>today, 1\u20135 \u00b7 7-day avg</span></h2>${mo('e', 'Energy')}${mo('m', 'Motivation')}</div>
  </section>
  <footer class="ft"><span>Last data update: ${data.updated ? new Date(data.updated).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'no changes yet'}</span><span><button class="ghost" data-act="export">Export data</button> <button class="ghost" data-tab="settings">Settings</button></span></footer>
  </div>`;
}

function week() {
  const wk = range(ui.week, addDays(ui.week, 6));
  const t = dayStat(today), m = agg(range(monthStart, today)), w = agg(wk), L = lifeAll();
  const best = [...L].sort((a, b) => b.cur - a.cur || b.best - a.best)[0];
  const todays = data.habits.filter(h => scheduled(h, today)).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const head = `<div class="row head"><span>Habit</span>${wk.map((d, i) => `<span class="${fmt(d) === TODAY ? 'now' : ''}">${DAYS[i]}<br>${d.getDate()}</span>`).join('')}<span>Progress</span><span></span><span></span></div>`;
  const rows = data.habits.map(h => {
    const x = habitIn(h, wk);
    return `<div class="row"><span>${esc(h.name)}</span>${wk.map(d => {
      const k = fmt(d);
      return `<input type="checkbox" class="cb" data-id="${esc(h.id)}" data-k="${k}" ${isDone(h.id, k) ? 'checked' : ''} ${scheduled(h, d) ? '' : 'disabled'} aria-label="${esc(h.name)} ${k}">`;
    }).join('')}<div class="pbar"><i style="width:${x.p}%"></i></div><span class="pct ${x.p === 100 ? 'full' : ''}">${x.p === 100 ? '★ ' : ''}${x.p}%</span>
    <span class="act"><button class="ghost" data-edit="${esc(h.id)}">Edit</button><button class="ghost" data-del="${h.id}">Delete</button></span></div>`;
  }).join('');
  return `<div class="grid">
    <div class="card"><h2>Today</h2><div class="stat">${ring(t.p)}<div><div class="big">${t.c}/${t.s}</div><div class="mu">habits done today</div></div></div></div>
    <div class="card"><h2>${monthName(today)}</h2><div class="big">${m.p}%</div><div class="mu">month completion</div>
      <div class="kv"><div><b>${m.perfect}</b><span>perfect days</span></div><div><b>${(m.c / today.getDate()).toFixed(1)}</b><span>avg per day</span></div></div></div>
    <div class="card"><h2>All time</h2><div class="big">${totalDone()}</div><div class="mu">habits completed</div>
      <div class="kv"><div><b>${w.c}/${w.s}</b><span>this week view</span></div><div><b>${w.p}%</b><span>week rate</span></div></div></div>
    <div class="card"><h2>Streaks</h2><div class="big">${best ? best.cur : 0} <span class="mu" style="font-size:14px">days</span></div><div class="mu">${best && best.cur ? 'best current · ' + esc(best.h.name) : 'complete a habit to start a streak'}</div>
      <div class="kv"><div><b>${data.habits.length}</b><span>active habits</span></div><div><b>${Math.max(0, ...L.map(x => x.best))}</b><span>longest ever</span></div></div></div>
  </div>
  <div class="card"><h2>Today's habits <span>${t.c}/${t.s} done</span></h2>${!data.habits.length ? empty : todays.length ? todays.map(h => habitRow(h, TODAY)).join('') : '<p class="empty">Nothing scheduled for today.</p>'}</div>
  <div class="card"><h2>Weekly tracker ${nav('week', `${short(wk[0])} – ${short(wk[6])}`)}</h2>
    <div class="scroll">${data.habits.length ? head + rows : empty}</div></div>
  <div class="card"><h2>Weekly progress</h2><div class="bars">${bars(wk)}</div></div>`;
}

function month() {
  const days = monthDays(ui.month), a = agg(days), n = days.length;
  const elapsed = days.filter(d => d <= today).length;
  const sd = new Date(ui.sel + 'T00:00'), on = data.habits.filter(h => h.start <= ui.sel && h.days.includes(dow(sd)));
  const cell = d => { const k = fmt(d), x = dayStat(d), st = d > today ? 'up' : !x.s ? 'none' : x.c === x.s ? 'full' : k === TODAY ? 'now' : x.c ? 'part' : 'miss';
    return `<button class="dc ${st} ${k === ui.sel ? 'sel' : ''}" data-sel="${k}">${d.getDate()}<small>${x.s ? x.c + '/' + x.s : ''}</small></button>`; };
  const cal = DAYS.map(n => `<div class="dh">${n}</div>`).join('') + '<i></i>'.repeat(dow(days[0])) + days.map(cell).join('');
  const dh = days.map(d => `<div class="dh ${fmt(d) === TODAY ? 'now' : ''}">${'MTWTFSS'[(d.getDay() + 6) % 7]}<br>${d.getDate()}</div>`).join('');
  const rows = data.habits.map(h => `<div class="nm" title="${esc(h.name)}">${esc(h.name)}</div>${days.map(d => {
    const k = fmt(d);
    const st = d > today ? 'up' : k < h.start || !h.days.includes(dow(d)) ? 'na' : isDone(h.id, k) ? 'done' : k === TODAY ? 'now' : 'miss';
    return `<button class="cell ${st}" data-id="${esc(h.id)}" data-k="${k}" ${st === 'up' || st === 'na' ? 'disabled' : ''} aria-pressed="${st === 'done'}" aria-label="${esc(h.name)} ${k}">${st === 'done' ? '✓' : ''}</button>`;
  }).join('')}`).join('');
  return `<div class="grid">
    <div class="card"><h2>Completion</h2><div class="stat">${ring(a.p)}<div><div class="big">${a.c}/${a.s}</div><div class="mu">scheduled habits done</div></div></div></div>
    <div class="card"><h2>Perfect days</h2><div class="big">${a.perfect}</div><div class="mu">of ${elapsed} days so far</div></div>
    <div class="card"><h2>Average per day</h2><div class="big">${elapsed ? (a.c / elapsed).toFixed(1) : '0.0'}</div><div class="mu">habits completed</div></div>
  </div>
  <div class="card"><h2>Calendar ${nav('month', monthName(ui.month))}</h2><div class="cal">${cal}</div>
    <div class="legend"><span><i style="background:var(--gold)"></i>All done</span><span><i style="border-color:var(--gold)"></i>Partial</span><span><i style="background:var(--miss)"></i>Missed</span><span><i style="border-style:dashed;border-color:var(--gold)"></i>Due today</span></div></div>
  <div class="card"><h2>${sd.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</h2>${on.length ? on.map(h => habitRow(h, ui.sel)).join('') : '<p class="empty">Nothing scheduled on this day.</p>'}</div>
  <div class="card"><h2>Habit matrix <span>${monthName(ui.month)}</span></h2>
    <div class="scroll mxwrap">${data.habits.length ? `<div class="mx" style="--n:${n}"><div></div>${dh}${rows}</div>` : empty}</div>
    <div class="legend"><span><i style="background:var(--gold)"></i>Completed</span><span><i style="background:var(--miss)"></i>Missed</span><span><i style="border-color:var(--gold)"></i>Due today</span><span><i style="border-style:dashed"></i>Upcoming / not scheduled</span></div></div>`;
}

function analytics() {
  const days = monthDays(ui.month), wkNow = range(mondayOf(today), today);
  const d = dayStat(today), w = agg(wkNow), m = agg(days);
  const ov = agg(range(data.habits.length ? new Date(data.habits.map(h => h.start).sort()[0] + 'T00:00') : today, today));
  const L = lifeAll(), ranked = L.filter(x => x.s).sort((a, b) => b.p - a.p || b.c - a.c), most = ranked[0], least = ranked[ranked.length - 1];
  const hc = (title, x) => `<div class="card"><h2>${title}</h2>${x ? `<div class="big">${esc(x.h.name)}</div><div class="mu">${x.p}% · ${x.c} of ${x.s} scheduled days</div>` : '<p class="empty">No data yet.</p>'}</div>`;
  const stats = data.habits.map(h => ({ h, ...habitIn(h, days) }));
  const top = [...stats].sort((a, b) => b.p - a.p || b.c - a.c).slice(0, 5);
  const streak = [...stats].sort((a, b) => b.best - a.best).slice(0, 5);
  const pts = days.filter(x => x <= today).map(x => dayStat(x).p);
  let trend = '<p class="empty">The trend appears once the month has two days of data.</p>';
  if (pts.length > 1) {
    const line = pts.map((p, i) => `${(i / (pts.length - 1) * 600).toFixed(1)},${(166 - p / 100 * 160).toFixed(1)}`).join(' ');
    trend = `<svg class="trend" viewBox="0 0 600 170" preserveAspectRatio="none" role="img" aria-label="Daily completion trend">${lrDefs(600, 't')}
      ${[6, 86, 166].map(y => `<line x1="0" x2="600" y1="${y}" y2="${y}" stroke="#161618" vector-effect="non-scaling-stroke"/>`).join('')}
      <polygon points="0,170 ${line} 600,170" fill="url(#ta)"/>
      <polyline points="${line}" fill="none" stroke="url(#ts)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
  }
  const r = (label, x, sub) => `<div class="card"><h2>${label}</h2><div class="stat">${ring(x)}<div class="mu">${sub}</div></div></div>`;
  return `<div class="grid">
    ${r('Daily rate', d.p, `${d.c} of ${d.s} today`)}
    ${r('Weekly rate', w.p, `${w.c} of ${w.s} this week`)}
    ${r('Monthly rate', m.p, `${m.c} of ${m.s} in ${monthName(ui.month)}`)}
    ${r('Overall consistency', ov.p, `${ov.c} of ${ov.s} since you started`)}
    <div class="card"><h2>Total completed</h2><div class="big">${totalDone()}</div><div class="mu">all time · ${m.c} in ${monthName(ui.month)}</div></div>
  </div>
  <div class="card"><h2>Consistency trend ${nav('month', monthName(ui.month))}</h2>${trend}<div class="mu">Daily completion, % of habits done each day</div></div>
  <div class="grid">${hc('Most consistent habit', most)}${hc('Least consistent habit', ranked.length > 1 ? least : null)}</div>
  <div class="card"><h2>This week</h2><div class="bars">${bars(range(mondayOf(today), addDays(mondayOf(today), 6)))}</div></div>
  <div class="card"><h2>Habit stats</h2><div class="scroll">${L.length ? `<div class="st h"><span>Habit</span><span>Category</span><span>Streak</span><span>Record</span><span>Done</span><span>Rate</span></div>` + L.map(x => `<div class="st"><span>${esc(x.h.name)}</span><span class="mu">${esc(x.h.cat)}</span><b>${x.cur}</b><b>${x.best}</b><span>${x.c}</span><b>${x.p}%</b></div>`).join('') : empty}</div></div>
  <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
    <div class="card"><h2>Best-performing habits</h2>${top.length ? top.map((x, i) => `<div class="li"><span class="mu">${i + 1}</span><span>${esc(x.h.name)}</span><span class="mu">${x.c}/${x.s}</span><b>${x.p}%</b></div>`).join('') : empty}</div>
    <div class="card"><h2>Most consistent (longest streak)</h2>${streak.length ? streak.map(x => `<div class="li two"><span>${esc(x.h.name)}</span><div class="pbar"><i style="width:${pc(x.best, pts.length)}%"></i></div><b>${x.best} d</b></div>`).join('') : empty}</div>
  </div>`;
}

/* ---------- IMPERIUM: command HUD, missions, goals, focus ---------- */
const PRI = { HIGH: 0, MED: 1, LOW: 2 };
const missionsOn = k => data.missions.filter(m => m.date === k).sort((a, b) => (a.time || '99').localeCompare(b.time || '99') || PRI[a.pri] - PRI[b.pri]);
const mmss = n => `${pad(Math.floor(n / 60))}:${pad(n % 60)}`;
const hhmm = ts => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
function addMission(name, pri, time, date) {
  name = (name || '').trim().replace(/\s+/g, ' ');
  if (!name) return 'Enter a mission name.';
  if (data.missions.some(m => m.date === date && m.name.toLowerCase() === name.toLowerCase())) return 'That mission already exists for this date.';
  data.missions.push({ id: 'm' + Date.now().toString(36), name, pri, time, date, done: false });
  logAct('MISSION DEPLOYED \u00b7 ' + name); save(); return '';
}
// "AI" messages are plain rules over your own data. There is no AI model connected.
function briefing() {
  const t = dayStat(today), L = lifeAll(), best = [...L].sort((a, b) => b.cur - a.cur)[0], sc = score(today), prev = score(addDays(today, -7));
  const rem = data.habits.filter(h => scheduled(h, today) && !isDone(h.id, TODAY)).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
  const weak = L.filter(x => x.s >= 3).sort((a, b) => a.p - b.p)[0], open = missionsOn(TODAY).filter(m => !m.done);
  return [
    t.s ? `${t.c} of ${t.s} habits complete today (${t.p}%).` : 'No habits scheduled today.',
    rem.length ? `Next habit: ${rem[0].name}${rem[0].time ? ' at ' + rem[0].time : ''}.` : t.s ? 'All scheduled habits are complete.' : '',
    best && best.cur ? `Longest active streak: ${best.h.name}, ${best.cur} day${best.cur > 1 ? 's' : ''}.` : 'No active streak yet. Complete a habit to begin one.',
    weak && weak.p < 100 ? `Needs attention: ${weak.h.name} (${weak.p}% consistency).` : '',
    `${open.length} mission${open.length === 1 ? '' : 's'} pending today.`,
    sc === null ? 'Discipline score needs more history.' : `Discipline score ${sc}${prev === null ? '' : ` (${sc - prev >= 0 ? '+' : ''}${sc - prev} vs last week)`}.`
  ].filter(Boolean);
}
function missionInfo() {
  const ms = missionsOn(TODAY), done = ms.filter(m => m.done).length, other = data.missions.filter(m => m.date !== TODAY && !m.done).length;
  if (!ms.length) return ['No missions deployed for today.', other ? `${other} open mission${other > 1 ? 's' : ''} on other dates.` : 'Type: add mission <name>'];
  return [`Today: ${done} of ${ms.length} missions complete.`, ...ms.map((m, i) => `M-${pad(i + 1)} \u00b7 ${m.pri} \u00b7 ${m.time || 'ANYTIME'} \u00b7 ${m.done ? 'COMPLETE' : 'ACTIVE'} \u2014 ${m.name}`), ...(other ? [`${other} more open on other dates.`] : [])];
}
function focusInfo() {
  const wkm = range(addDays(today, -6), today).reduce((n, d) => n + (data.focus[fmt(d)] || 0), 0);
  return [`Timer: ${fo.run ? 'RUNNING \u00b7 ' + mmss(fo.left) + ' left' : 'IDLE \u00b7 ' + fo.len + ' min preset'}`, `Focus logged today: ${data.focus[TODAY] || 0} min`, `Last 7 days: ${wkm} min`, 'Open Focus mode to start a session.'];
}
function runCmd(raw) { // local command interpreter
  const [c = '', ...r] = raw.trim().split(/\s+/), arg = r.join(' '), k = c.toLowerCase(), a = (r[0] || '').toLowerCase(), rest = r.slice(1).join(' ');
  const go = { dashboard: 'dashboard', habits: 'habits', weekly: 'week', missions: 'missions', goals: 'goals', calendar: 'month', analytics: 'analytics', focus: 'focus', settings: 'settings' };
  if (!k) return [];
  if (k === 'help') return ['status \u00b7 briefing \u00b7 streaks \u00b7 export', 'missions · focus (show info here) · open <page> (go to a page)', 'add habit <name> \u00b7 add mission <name> \u00b7 done <habit name>'];
  if (k === 'status' || k === 'briefing') return briefing();
  if (k === 'streaks') { const x = lifeAll().filter(y => y.cur).sort((p, q) => q.cur - p.cur); return x.length ? x.map(y => `${y.h.name}: ${y.cur}-day streak (record ${y.best})`) : ['No active streaks.']; }
  if (k === 'missions') return missionInfo();
  if (k === 'focus') return focusInfo();
  if (k === 'open' || go[k]) { const to = go[k === 'open' ? a : k]; if (!to) return ['Unknown module. Type help.']; ui.tab = to; return [`Opening ${to}.`]; }
  if (k === 'export') { act('export'); return ['Export started.']; }
  if (k === 'add' && a === 'habit') return [addHabit(rest) || `Habit added: ${rest}`];
  if (k === 'add' && a === 'mission') return [addMission(rest, 'MED', '', TODAY) || `Mission deployed: ${rest}`];
  if (k === 'done') {
    const h = arg && data.habits.find(x => x.name.toLowerCase().includes(arg.toLowerCase()));
    if (!h) return ['No matching habit.'];
    if (!scheduled(h, today)) return [`${h.name} is not scheduled today.`];
    if (!isDone(h.id, TODAY)) toggle(h.id, TODAY);
    return [`${h.name} marked complete.`];
  }
  return [`Unknown command "${c}". Type help.`];
}

// Weekly graph data: real saved data only. A day with no scheduled habits, or still upcoming, is "unavailable" (never drawn as 0%).
const wy = p => 16 + (100 - p) / 100 * 168; // chart is 700 x 200 units, 16 padding
function weekPts() {
  return range(mondayOf(today), addDays(mondayOf(today), 6)).map((d, i) => { const x = dayStat(d), fut = d > today;
    return { i, d, k: fmt(d), x, na: fut || !x.s, why: fut ? 'Upcoming day' : 'No habits scheduled' }; });
}
function wdet(i) {
  const p = weekPts()[i], l = p.d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
  if (p.na) return `<b>${l}</b><span class="mu">UNAVAILABLE \u00b7 ${p.why}</span>`;
  const names = data.habits.filter(h => isDone(h.id, p.k)).map(h => h.name);
  return `<b>${l}</b><span>${p.x.c} of ${p.x.s} habits \u00b7 ${p.x.p}%</span><small class="mu">${names.length ? esc(names.join(', ')) : 'No habits completed'}</small>`;
}
function smooth(pt) { // smooth line through the points (Catmull-Rom as Bezier), kept inside the chart
  const cy = v => Math.max(16, Math.min(184, v)); let d = `M${pt[0][0]} ${pt[0][1]}`;
  for (let i = 0; i < pt.length - 1; i++) {
    const a = pt[i - 1] || pt[i], b = pt[i], c = pt[i + 1], e = pt[i + 2] || c;
    d += `C${b[0] + (c[0] - a[0]) / 6} ${cy(b[1] + (c[1] - a[1]) / 6)} ${c[0] - (e[0] - b[0]) / 6} ${cy(c[1] - (e[1] - b[1]) / 6)} ${c[0]} ${c[1]}`;
  }
  return d;
}

function dashboard() { // IMPERIUM command screen
  const anim = ui.anim; ui.anim = false; // chart/core animations play when you open the screen, not on every click
  const t = dayStat(today), wk = agg(range(mondayOf(today), today)), mo = agg(range(monthStart, today)), H = data.habits.length;
  const L = lifeAll(), best = [...L].sort((a, b) => b.cur - a.cur)[0], sc = score(today), prev = score(addDays(today, -7));
  const ov = agg(range(H ? new Date(data.habits.map(h => h.start).sort()[0] + 'T00:00') : today, today));
  const open = missionsOn(TODAY).filter(m => !m.done), rem = data.habits.filter(h => scheduled(h, today) && !isDone(h.id, TODAY)), fm = data.focus[TODAY] || 0;
  const ring0 = r => `M200 ${200 - r}A${r} ${r} 0 1 1 200 ${200 + r}A${r} ${r} 0 1 1 200 ${200 - r}`; // circle that starts at 12 o'clock
  const prog = (r, p, cls) => `<path class="pt" d="${ring0(r)}"/><path class="pv ${cls}" d="${ring0(r)}" pathLength="100" stroke-dasharray="${p} 100"/>`;
  const viz = `<svg class="viz" viewBox="-14 -14 428 428" role="img" aria-label="Core: ${t.p}% of today's habits complete, ${wk.p}% this week, ${mo.p}% this month">
    <defs>
      <linearGradient id="sg" gradientUnits="userSpaceOnUse" x1="-14" y1="0" x2="414" y2="0"><stop offset=".38" stop-color="#F21E3C"/><stop offset=".62" stop-color="#168BFF"/></linearGradient>
      <linearGradient id="cg" gradientUnits="userSpaceOnUse" x1="128" y1="0" x2="272" y2="0"><stop offset="0" stop-color="#F21E3C" stop-opacity=".5"/><stop offset="1" stop-color="#168BFF" stop-opacity=".5"/></linearGradient>
      <mask id="rm" maskUnits="userSpaceOnUse" x="-14" y="-14" width="428" height="428">
        <g class="spin s0"><circle class="tk" cx="200" cy="200" r="194"/><circle class="tm" cx="200" cy="200" r="191"/></g>
        <g class="spin s1"><circle class="r1" cx="200" cy="200" r="178"/></g><g class="spin s2"><circle class="r2" cx="200" cy="200" r="164"/></g><g class="spin s3"><circle class="r4" cx="200" cy="200" r="98"/></g>
        <g class="scan"><path class="wedge" d="M200 200L200 14A186 186 0 0 0 80.4 57.5Z"/><line x1="200" y1="200" x2="200" y2="14"/></g>
        <g class="spin s4"><circle cx="200" cy="62" r="1.8"/><circle cx="338" cy="200" r="1.3"/><circle cx="112" cy="322" r="1.9"/><circle class="tw" cx="68" cy="150" r="1.3"/><circle cx="300" cy="300" r="1.5"/></g>
        <g class="spin s5"><circle class="tw" cx="200" cy="40" r="1.4"/><circle cx="350" cy="120" r="1.6"/><circle cx="90" cy="260" r="1.4"/><circle class="tw" cx="260" cy="360" r="1.7"/><circle cx="40" cy="210" r="1.2"/></g>
      </mask>
      <filter id="gw" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    </defs>
    <path class="xh" d="M0 200h58M342 200h58M200 0v58M200 342v58"/><path class="br" d="M6 36V6h30M364 6h30v30M394 364v30h-30M36 394H6v-30"/>
    <rect x="-14" y="-14" width="428" height="428" fill="url(#sg)" mask="url(#rm)"/>
    <circle class="fl" cx="200" cy="200" r="152"/><circle class="fl f2" cx="200" cy="200" r="152"/>
    <g filter="url(#gw)">${prog(138, t.p, 'd')}${prog(124, wk.p, 'w')}${prog(112, mo.p, 'm')}</g>
    <circle class="rip" cx="200" cy="200" r="72"/><circle class="core" cx="200" cy="200" r="72"/>
    <use href="#snake" x="156" y="114" width="88" height="88"/>
    <text class="vt" x="200" y="238">${t.p}%</text><text class="vs" x="200" y="254">TODAY \u00b7 ${t.c}/${t.s}</text>
    <text class="vd" x="200" y="-3">000\u00b0</text><text class="vd" x="413" y="203" text-anchor="end">090\u00b0</text><text class="vd" x="200" y="411">180\u00b0</text><text class="vd" x="-13" y="203" text-anchor="start">270\u00b0</text>
    <text class="vl" x="12" y="22">HABITS ${H}</text><text class="vl" x="12" y="34">DUE ${t.s - t.c}</text>
    <text class="vl" x="388" y="22" text-anchor="end">WEEK ${wk.p}%</text><text class="vl" x="388" y="34" text-anchor="end">MONTH ${mo.p}%</text>
    <text class="vl" x="12" y="378">MISSIONS ${open.length}</text><text class="vl" x="12" y="390">FOCUS ${fm}M</text>
    <text class="vl" x="388" y="378" text-anchor="end">STREAK ${best ? best.cur : 0}D</text><text class="vl" x="388" y="390" text-anchor="end">SCORE ${sc === null ? '--' : sc}</text></svg>`;
  // weekly performance graph
  const g = weekPts(), sel = ui.wsel === null ? dow(today) : ui.wsel, segs = [];
  g.forEach(p => { if (p.na) segs.push(null); else if (segs.length && segs[segs.length - 1]) segs[segs.length - 1].push([(p.i + .5) * 100, wy(p.x.p)]); else segs.push([[(p.i + .5) * 100, wy(p.x.p)]]); });
  const lines = segs.filter(Boolean).map(sg => sg.length > 1 ? `<path class="ar" d="${smooth(sg)}L${sg[sg.length - 1][0]} 184L${sg[0][0]} 184Z"/><path class="ln" d="${smooth(sg)}"/>` : '').join('');
  const graph = `<div class="wg"><svg class="wsvg" viewBox="0 0 700 200" preserveAspectRatio="none" aria-hidden="true">${[16, 100, 184].map(y => `<line class="gr" x1="0" x2="700" y1="${y}" y2="${y}"/>`).join('')}<g class="${anim ? 'rv' : ''}">${lines}</g></svg>
    <span class="ya" style="top:8%">100</span><span class="ya" style="top:50%">50</span><span class="ya" style="top:92%">0</span>
    ${g.map(p => `<button class="wp ${p.na ? 'na' : ''} ${p.i === sel ? 'sel' : ''}" data-wd="${p.i}" style="left:${(p.i + .5) / 7 * 100}%;top:${p.na ? 92 : wy(p.x.p) / 2}%;${anim ? `animation-delay:${p.i * .12}s` : ''}" aria-label="${p.d.toDateString()}: ${p.na ? 'unavailable' : p.x.c + ' of ' + p.x.s + ' habits, ' + p.x.p + '%'}"></button>`).join('')}</div>
    <div class="wl">${g.map(p => `<span class="${p.k === TODAY ? 'now' : ''}">${DAYS[p.i].toUpperCase()}<br>${p.d.getDate()}</span>`).join('')}</div><div class="wdet" id="wdet">${wdet(sel)}</div>`;
  const when = a => new Date(a.t).toDateString() === today.toDateString() ? hhmm(a.t) : short(new Date(a.t)) + ' ' + hhmm(a.t);
  const pr = (label, p) => `<div class="pr"><div><span>${label}</span><b>${p}%</b></div><div class="pbar"><i style="width:${p}%"></i></div></div>`;
  const pv = ui.out.length && ui.pv === 'r' ? 'r' : 'b';
  const msgs = a => a.map(x => `<div class="msgl">${esc(x)}</div>`).join('');
  const body = pv === 'r'
    ? `<div class="rh"><b>${esc((ui.outT || 'COMMAND').toUpperCase())}</b><span>${hhmm(ui.outAt)}</span></div>${msgs(ui.out)}`
    : `<div class="rh"><b>DAILY BRIEFING</b><span>${short(today)}</span></div>${msgs(briefing())}`;
  const pvb = (k, label, dis) => `<button class="pvt ${pv === k ? 'on' : ''}" data-pv="${k}" ${dis ? 'disabled' : ''}>${label}</button>`;
  return `<div class="hud ${anim ? 'intro' : ''}">
  <aside class="lp"><div class="card"><h2>AI system messages</h2><div class="badge">SIMULATED \u00b7 LOCAL RULES \u00b7 NO AI MODEL CONNECTED</div>
    <div class="pvs">${pvb('b', 'BRIEFING')}${pvb('r', 'RESPONSE', !ui.out.length)}</div>
    <div class="lst msgbox" aria-live="polite">${body}</div>
    <div class="qc"><div class="qh">QUICK COMMANDS</div>
      <div class="qg">${['status', 'streaks', 'missions', 'focus', 'export', 'help'].map(c => `<button class="chip2" data-cmd="${c}">${c}</button>`).join('')}</div>
      <form id="cmd" class="cmdf"><input name="c" id="cmdin" placeholder="type a command, e.g. help" autocomplete="off" aria-label="Command"><button class="btn">RUN</button></form></div></div></aside>
  <section class="cn"><div class="vzw">${viz}</div>
    <div class="chips2">${rem.length ? rem.slice(0, 6).map(h => `<button class="chip2" data-id="${esc(h.id)}" data-k="${TODAY}" title="Mark done">${esc(h.name)}</button>`).join('') + (rem.length > 6 ? `<span class="mu">+${rem.length - 6}</span>` : '') : `<span class="mu">${t.s ? 'ALL HABITS COMPLETE' : 'NO HABITS DUE TODAY'}</span>`}</div></section>
  <aside class="rp">
    <div class="card"><h2>Weekly performance <span>${monthName(today)}</span></h2>${graph}</div>
    <div class="card"><h2>Daily completion</h2><div class="mx3"><div class="stat">${ring(t.p, 64, 7)}<div><div class="big">${t.c}/${t.s}</div><div class="mu fine">score ${sc === null ? '\u2013' : sc}${sc !== null && prev !== null ? ` (${sc - prev >= 0 ? '+' : ''}${sc - prev})` : ''}</div></div></div>
      <div>${pr('WEEK', wk.p)}${pr('MONTH', mo.p)}${pr('OVERALL', ov.p)}</div></div>
      <div class="kv ps"><div><b>${H}</b><span>habits</span></div><div><b>${best ? best.cur : 0}d</b><span>best streak</span></div><div><b>${t.s - t.c}</b><span>due today</span></div></div></div>
    <div class="card grow"><h2>Activity history <span>${data.activity.length} logged</span></h2><div class="lst">${data.activity.length ? data.activity.slice(0, 30).map(a => `<div class="al ${a.x.startsWith('UNMARKED') ? 'un' : ''}"><span>${when(a)}</span>${esc(a.x)}</div>`).join('') : '<p class="empty">No activity logged yet.</p>'}</div></div>
  </aside></div>`;
}

function missions() {
  const ms = missionsOn(TODAY), others = data.missions.filter(m => m.date !== TODAY).sort((a, b) => b.date.localeCompare(a.date) || (a.time || '').localeCompare(b.time || ''));
  const row = (m, i) => `<div class="ms ${m.done ? 'off' : 'act'}"><span class="mn">M-${pad(i + 1)}</span><label class="mt"><input type="checkbox" class="cb" data-mid="${esc(m.id)}" ${m.done ? 'checked' : ''}><span>${esc(m.name)}<small>${m.date !== TODAY ? m.date + ' \u00b7 ' : ''}${m.time || 'ANYTIME'}</small></span></label><span class="pri p${esc(m.pri)}">${esc(m.pri)}</span><div class="pbar"><i style="width:${m.done ? 100 : 0}%"></i></div><b>${m.done ? 'COMPLETE' : 'ACTIVE'}</b><button class="ic" data-mdel="${esc(m.id)}" aria-label="Delete mission">\u2715</button></div>`;
  return `<div class="card"><h2>Deploy mission</h2><form id="mf" class="mf"><input name="n" placeholder="Mission name" maxlength="60" aria-label="Mission name"><select name="p" aria-label="Priority"><option>HIGH</option><option selected>MED</option><option>LOW</option></select><input type="time" name="t" aria-label="Time"><input type="date" name="d" value="${TODAY}" aria-label="Date"><button class="btn">DEPLOY</button></form></div>
  <div class="card"><h2>Today\u2019s missions <span>${ms.filter(m => m.done).length}/${ms.length} complete</span></h2>${ms.length ? ms.map(row).join('') : '<p class="empty">No missions for today. Deploy one above.</p>'}</div>
  ${others.length ? `<div class="card"><h2>Other dates</h2>${others.map(row).join('')}</div>` : ''}`;
}

function goals() { // monthly goal = every scheduled day of the month
  const days = monthDays(ui.month);
  const rows = data.habits.map(h => { const on = days.filter(d => fmt(d) >= h.start && h.days.includes(dow(d))), c = on.filter(d => isDone(h.id, fmt(d))).length; return { h, c, g: on.length, p: pc(c, on.length) }; });
  return `<div class="card"><h2>Monthly goals ${nav('month', monthName(ui.month))}</h2>${rows.length ? rows.map(x => `<div class="li gl2"><span>${esc(x.h.name)}<small>${esc(x.h.cat)}</small></span><div class="pbar"><i style="width:${x.p}%"></i></div><span class="mu">${x.c}/${x.g} days</span><b>${x.p}%</b></div>`).join('') : empty}</div>`;
}


/* ---------- Food & nutrition tracker ---------- */
const foodGroups = ['Protein', 'Carbohydrates', 'Fruit', 'Vegetables', 'Dairy / alternative'];
function foodEntries(day) { return Array.isArray(data.food[day]) ? data.food[day] : []; }
function foodView() {
  const day = ui.foodDate || TODAY, entries = foodEntries(day), water = Number(data.water[day] || 0);
  const meals = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];
  const totals = entries.reduce((a,x)=>({cal:a.cal+(Number(x.calories)||0),p:a.p+(Number(x.protein)||0),c:a.c+(Number(x.carbs)||0),f:a.f+(Number(x.fat)||0)}),{cal:0,p:0,c:0,f:0});
  const grouped = meals.map(meal => {
    const items = entries.filter(x => x.meal === meal);
    return `<div class="card"><h2>${meal}<span>${items.length} item${items.length === 1 ? '' : 's'}</span></h2>
      ${items.length ? items.map(x => `<div class="food-entry"><div><strong>${esc(x.name)}</strong><small>${(x.groups || []).map(esc).join(' · ') || 'No food groups selected'}${x.note ? ' · ' + esc(x.note) : ''}</small><small class="food-macros">${x.calories != null ? `${Number(x.calories)} kcal · P ${Number(x.protein)||0}g · C ${Number(x.carbs)||0}g · F ${Number(x.fat)||0}g` : 'Nutrition not estimated'}</small></div><button class="ghost" data-food-del="${esc(x.id)}" aria-label="Delete ${esc(x.name)}">×</button></div>`).join('') : '<div class="food-empty">Nothing recorded yet.</div>'}</div>`;
  }).join('');
  const count = entries.length;
  const groupCounts = foodGroups.map(g => ({g, n: entries.filter(x => (x.groups || []).includes(g)).length}));
  return `<div class="card"><h2>Food & Nutrition <span class="badge">DAILY JOURNAL</span></h2>
    <div class="row" style="display:flex;justify-content:space-between;align-items:center;min-width:0;flex-wrap:wrap">
      <div><div class="big">${count}</div><div class="mu fine">food entries recorded</div></div>
      <label class="mu fine">SELECT DATE <input class="food-date" id="food-date" type="date" value="${esc(day)}" max="${TODAY}"></label>
    </div>
    <div class="food-macro-grid"><div><b>${Math.round(totals.cal)}</b><small>kcal logged</small></div><div><b>${totals.p.toFixed(1)}g</b><small>protein</small></div><div><b>${totals.c.toFixed(1)}g</b><small>carbs</small></div><div><b>${totals.f.toFixed(1)}g</b><small>fat</small></div></div>
    <p class="mu fine">Nutrition values are estimates. They depend on ingredients and portion size.</p>
    </div>
    <div class="food-layout">
      <div>
        <div class="card"><h2>AI Food Scanner <span class="badge">PHOTO ANALYSIS</span></h2>
          <p class="mu fine">Upload a clear photo of your meal. The scanner connects to your app's vision endpoint and returns an estimate.</p>
          <label class="food-upload">CHOOSE MEAL PHOTO<input id="food-photo" type="file" accept="image/*" capture="environment"><span id="food-photo-name">No photo selected</span></label>
          <img id="food-photo-preview" alt="Selected meal preview" hidden style="width:100%;max-height:220px;object-fit:contain;margin:10px 0;border:1px solid var(--line);border-radius:4px">
          <label class="sl" style="margin-top:10px">AI analysis endpoint<input id="food-ai-endpoint" value="/api/analyze-food" placeholder="/api/analyze-food"></label>
          <button class="btn wide" type="button" data-food-scan>ANALYZE PHOTO</button>
          <p id="food-scan-status" class="mu fine" aria-live="polite">AI photo recognition needs a connected vision backend. The endpoint above is the connection point.</p>
        </div>
        <div class="card"><h2>Log a meal</h2>
          <form id="food-form" class="food-form">
            <label>Food or drink<input name="name" maxlength="90" placeholder="e.g. Rice, chicken, banana" required></label>
            <label>Meal<select name="meal"><option>Breakfast</option><option>Lunch</option><option>Dinner</option><option>Snack</option></select></label>
            <label>Calories (kcal)<input name="calories" type="number" min="0" max="10000" step="1" placeholder="Optional"></label>
            <label>Protein (g)<input name="protein" type="number" min="0" max="1000" step="0.1" placeholder="Optional"></label>
            <label>Carbs (g)<input name="carbs" type="number" min="0" max="1000" step="0.1" placeholder="Optional"></label>
            <label>Fat (g)<input name="fat" type="number" min="0" max="1000" step="0.1" placeholder="Optional"></label>
            <label class="wide">Food groups <span class="mu">(select any that apply)</span>
              <div class="food-tags">${foodGroups.map(g => `<label class="food-tag"><input type="checkbox" name="groups" value="${g}"> ${g}</label>`).join('')}</div>
            </label>
            <label class="wide">Notes / portion size<textarea name="note" maxlength="180" placeholder="e.g. 1 cup rice, 1 palm-sized chicken breast"></textarea></label>
            <button class="btn wide" type="submit">+ ADD FOOD ENTRY</button>
          </form>
        </div>
        ${grouped}
      </div>
      <div>
        <div class="card"><h2>Water intake</h2>
          <div class="food-water"><b>${water.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')} L</b><span class="mu">total today</span></div>
          <label class="sl">ADD WATER (L)<input id="water-amount" type="number" min="0.01" max="5" step="0.05" value="0.25" inputmode="decimal"></label>
          <div class="act2"><button class="btn" data-water="custom">+ Add amount</button><button class="ghost" data-water="-0.25" ${water <= 0 ? 'disabled' : ''}>− 0.25 L</button></div>
          <div class="act2"><button class="ghost" data-water="0.25">+ 0.25 L</button><button class="ghost" data-water="0.5">+ 0.5 L</button><button class="ghost" data-water="1">+ 1 L</button></div>
          <p class="mu fine">Enter the amount you drank in liters. Your needs vary with activity and weather.</p>
        </div>
        <div class="card"><h2>Nutrition balance</h2>
          ${groupCounts.map(x => `<div class="li two"><span>${x.g}</span><b>${x.n ? 'RECORDED' : '—'}</b></div>`).join('')}
          <p class="mu fine">A simple reminder to include a variety of foods. This is not a score or a strict eating target.</p>
        </div>
        <div class="card"><h2>Daily reflection</h2>
          <p class="mu fine">Did you eat regularly and include a variety of foods today?</p>
          <p class="mu fine">Use the notes on each entry to remember meals, preferences, or anything you want to discuss with a trusted adult or health professional.</p>
        </div>
      </div>
    </div>`;
}
function addFood(form) {
  const x = form.elements, name = x.name.value.trim();
  if (!name) return 'Enter a food or drink name.';
  const day = ui.foodDate || TODAY;
  if (day > TODAY) return 'You cannot log a future date.';
  const entries = data.food[day] || (data.food[day] = []);
  entries.push({id:'f' + Date.now().toString(36) + Math.random().toString(36).slice(2,6), name, meal:x.meal.value, calories:x.calories.value === '' ? null : Number(x.calories.value), protein:x.protein.value === '' ? null : Number(x.protein.value), carbs:x.carbs.value === '' ? null : Number(x.carbs.value), fat:x.fat.value === '' ? null : Number(x.fat.value), groups:[...form.querySelectorAll('input[name="groups"]:checked')].map(c=>c.value), note:x.note.value.trim()});
  logAct(`FOOD LOGGED · ${name}`);
  save();
  return '';
}


async function scanFoodPhoto() {
  const file = $('#food-photo')?.files?.[0], status = $('#food-scan-status'), endpoint = ($('#food-ai-endpoint')?.value || '/api/analyze-food').trim();
  if (!file) { status.textContent = 'Choose a meal photo first.'; return; }
  if (!file.type.startsWith('image/')) { status.textContent = 'Choose a valid image file.'; return; }
  if (file.size > 10 * 1024 * 1024) { status.textContent = 'Choose an image smaller than 10 MB.'; return; }
  if (!endpoint) { status.textContent = 'Enter your vision backend endpoint first.'; return; }
  let target;
  try { target = new URL(endpoint, location.href); } catch { status.textContent = 'Enter a valid backend URL.'; return; }
  if (target.protocol !== 'https:' && target.origin !== location.origin) { status.textContent = 'External analysis endpoints must use HTTPS.'; return; }
  if (target.origin !== location.origin && !confirm(`This will send the selected meal photo to ${target.origin}. Continue only if you trust this service.`)) return;
  status.textContent = 'Analyzing photo…';
  try {
    const body = new FormData(); body.append('image', file);
    const response = await fetch(target.href, { method:'POST', body, credentials: target.origin === location.origin ? 'same-origin' : 'omit' });
    if (!response.ok) throw new Error(`Server returned ${response.status}`);
    const result = await response.json();
    const required = ['calories','protein','carbs','fat'];
    const values = required.map(k => Number(result?.[k]));
    if (!result || typeof result.name !== 'string' || !result.name.trim() || result.name.length > 90 || !values.every(v => Number.isFinite(v) && v >= 0 && v <= 100000)) throw new Error('The backend returned invalid food details.');
    const form = $('#food-form');
    form.elements.name.value = result.name.trim();
    form.elements.calories.value = Math.round(values[0]);
    form.elements.protein.value = values[1].toFixed(1);
    form.elements.carbs.value = values[2].toFixed(1);
    form.elements.fat.value = values[3].toFixed(1);
    if (result.portion) form.elements.note.value = `Estimated portion: ${String(result.portion).slice(0, 120)}`;
    if (Array.isArray(result.groups)) form.querySelectorAll('input[name="groups"]').forEach(c => c.checked = result.groups.includes(c.value));
    status.textContent = `Estimate ready: ${result.name}. Check the portion and values, then click ADD FOOD ENTRY.`;
    form.scrollIntoView({behavior:'smooth',block:'center'});
  } catch (err) {
    status.textContent = `Photo analysis failed: ${String(err.message || 'Unknown error').slice(0, 180)}. Use a secure backend and never put a private API key in this HTML file.`;
  }
}

const fo = { len: 25, end: 0, left: 25 * 60, run: false };
function focusAct(a) {
  if (a === 'toggle') { if (fo.run) fo.left = Math.max(0, Math.round((fo.end - Date.now()) / 1000)); fo.run = !fo.run; if (fo.run) fo.end = Date.now() + fo.left * 1000; }
  else { fo.run = false; if (a !== 'reset') fo.len = +a; fo.left = fo.len * 60; }
}
function focusView() {
  const tot = data.focus[TODAY] || 0, wkm = range(addDays(today, -6), today).reduce((n, d) => n + (data.focus[fmt(d)] || 0), 0);
  return `<div class="card fc"><h2>Focus mode</h2><svg class="fring" viewBox="0 0 220 220" role="img" aria-label="Focus timer"><circle class="t" cx="110" cy="110" r="100"/><path class="v" id="fring" d="M110 10A100 100 0 1 1 110 210A100 100 0 1 1 110 10" pathLength="100" stroke-dasharray="${(1 - fo.left / (fo.len * 60)) * 100} 100"/><text id="fclock" x="110" y="112">${mmss(fo.left)}</text></svg>
    <div class="act2"><button class="btn" data-focus="toggle">${fo.run ? 'PAUSE' : 'START'}</button><button class="ghost" data-focus="reset">RESET</button>${[15, 25, 45, 60].map(m => `<button class="ghost ${fo.len === m ? 'selb' : ''}" data-focus="${m}">${m} MIN</button>`).join('')}</div>
    <div class="kv"><div><b>${tot}</b><span>minutes today</span></div><div><b>${wkm}</b><span>minutes, 7 days</span></div></div>
    <p class="mu fine">A session is logged only when the timer reaches zero. The timer runs while this app stays open.</p></div>`;
}
function tick() {
  $('#clock').textContent = new Date().toLocaleTimeString('en-GB');
  if (fo.run) {
    fo.left = Math.max(0, Math.round((fo.end - Date.now()) / 1000));
    if (!fo.left) {
      fo.run = false; data.focus[TODAY] = (data.focus[TODAY] || 0) + fo.len; logAct(`FOCUS SESSION COMPLETE \u00b7 ${fo.len} MIN`); save(); fo.left = fo.len * 60;
      if ('Notification' in window && Notification.permission === 'granted') new Notification('IMPERIUM', { body: 'Focus session complete.' });
      render();
    }
  }
  $('#sys').textContent = fo.run ? `FOCUS MODE \u00b7 ${mmss(fo.left)}` : 'SYSTEM ONLINE';
  const c = $('#fclock'); if (c) { c.textContent = mmss(fo.left); $('#fring').setAttribute('stroke-dasharray', `${(1 - fo.left / (fo.len * 60)) * 100} 100`); }
}

/* ---------- Sync across devices (optional) ----------
   Keeps one copy of your data in YOUR free Firebase Realtime Database (REST API, no extra library).
   Rule: the copy with the newest "updated" time wins. Every change is uploaded; other devices download it live. */
const SYK = 'imperium-sync';
const validSyncConfig = c => {
  try { const u = new URL(c?.url); return u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash && /(^|\.)(?:firebaseio\.com|firebasedatabase\.app)$/i.test(u.hostname) && /^[A-Za-z0-9_-]{20,}$/.test(c.code); } catch { return false; }
};
let sy = null; try { const saved = JSON.parse(localStorage.getItem(SYK)); if (validSyncConfig(saved)) sy = saved; else localStorage.removeItem(SYK); } catch (e) { localStorage.removeItem(SYK); }
let syStat = sy ? 'Connecting\u2026' : 'Not connected', syES = null, syTimer = 0, syBusy = false;
const syUrl = () => `${sy.url.replace(/\/+$/, '')}/sync/${encodeURIComponent(sy.code)}.json`;
const syMsg = t => { syStat = t; const e = $('#sstat'); if (e) e.textContent = t; };
const syErr = e => /Failed to fetch|NetworkError|Load failed/i.test(e.message) ? 'Offline \u00b7 will sync when connected' : e.message;
function applyRemote(d) { // replace this device's data with the cloud copy (keeps its timestamp)
  Object.keys(data).forEach(k => delete data[k]); Object.assign(data, migrate(d));
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
  render();
}
async function syPush() {
  const r = await fetch(syUrl(), { method: 'PUT', body: JSON.stringify(data) });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'Permission denied \u00b7 check your Firebase rules' : 'Server error ' + r.status);
}
async function syPull(first) {
  if (!sy || syBusy) return; syBusy = true;
  try {
    const r = await fetch(syUrl());
    if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'Permission denied \u00b7 check your Firebase rules' : 'Server error ' + r.status);
    const d = await r.json(), mine = data.updated || 0, theirs = (d && d.updated) || 0;
    let useCloud = theirs > mine;
    if (d && first && mine && theirs !== mine) useCloud = confirm('This device and the cloud both already have data.\n\nOK = use the CLOUD data (replaces this device).\nCancel = upload THIS device\u2019s data instead.');
    if (d && useCloud) applyRemote(d); else if (!d || mine !== theirs) await syPush();
    syMsg('Synced \u00b7 ' + hhmm(Date.now()));
  } catch (e) { syMsg(syErr(e)); }
  syBusy = false;
}
function syQueue() { // upload shortly after a change
  if (!sy) return; clearTimeout(syTimer);
  syTimer = setTimeout(async () => { try { await syPush(); syMsg('Synced \u00b7 ' + hhmm(Date.now())); } catch (e) { syMsg(syErr(e)); } }, 700);
}
function syLive() { // the database tells us the moment another device changes something
  if (syES) syES.close(); syES = null; if (!sy || !window.EventSource) return;
  const go = () => { clearTimeout(syLive.t); syLive.t = setTimeout(() => syPull(false), 300); };
  syES = new EventSource(syUrl()); syES.addEventListener('put', go); syES.addEventListener('patch', go);
}
function syAct(k) {
  const code = () => [...crypto.getRandomValues(new Uint8Array(30))].map(b => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
  if (k === 'new') { $('#sy-code').value = code(); return; }
  if (k === 'on') {
    const url = $('#sy-url').value.trim(), c = $('#sy-code').value.trim();
    let parsed;
    try { parsed = new URL(url); } catch { return msg('Enter a valid Firebase Realtime Database URL.'); }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash || !/(^|\.)(?:firebaseio\.com|firebasedatabase\.app)$/i.test(parsed.hostname)) return msg('Use your Firebase Realtime Database HTTPS URL (firebaseio.com or firebasedatabase.app).');
    if (!/^[A-Za-z0-9_-]{20,}$/.test(c)) return msg('The sync code needs at least 20 letters or numbers. Press NEW CODE, or paste the code from your other device.');
    msg(''); sy = { url: parsed.origin + parsed.pathname.replace(/\/+$/, ''), code: c }; localStorage.setItem(SYK, JSON.stringify(sy)); syStat = 'Connecting\u2026'; render(); syLive(); syPull(true); return;
  }
  if (k === 'now') { syMsg('Syncing\u2026'); syPull(false); return; }
  if (k === 'link') {
    const link = location.href.split('#')[0] + '#sync=' + encodeURIComponent(btoa(JSON.stringify(sy)));
    (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(() => msg('Link copied. Open it on your other device.'), () => prompt('Copy this link and open it on your other device:', link)); return;
  }
  if (k === 'off' && confirm('Stop syncing on this device? Your data stays here and in the cloud.')) { if (syES) syES.close(); sy = null; localStorage.removeItem(SYK); syStat = 'Not connected'; render(); }
}
function syCard() {
  if (sy) return `<div class="card"><h2>Sync across devices <span>ON</span></h2><p id="sstat">${esc(syStat)}</p><p class="mu fine">Database: ${esc(sy.url)}<br>Sync code: ${esc(sy.code.slice(0, 4))}\u2026${esc(sy.code.slice(-3))}</p>
    <div class="act2"><button class="ghost" data-sy="now">Sync now</button><button class="ghost" data-sy="link">Copy link for another device</button><button class="ghost" data-sy="off">Disconnect</button></div>
    <p class="mu fine">Anyone with the link or code can read and change your synced data. Treat it like a password and do not sync sensitive information. If two devices change things at the same moment while offline, the newest change wins.</p></div>`;
  return `<div class="card"><h2>Sync across devices <span>OFF</span></h2><p class="mu">Keep habits, missions and progress identical on your phone and laptop. It needs a free Firebase Realtime Database.</p>
    <label class="sl">Database URL<input id="sy-url" placeholder="https://your-project-default-rtdb.firebaseio.com" autocomplete="off"></label>
    <label class="sl">Sync code<input id="sy-code" placeholder="press NEW CODE, or paste the code from your other device" autocomplete="off"></label>
    <div class="act2"><button class="ghost" data-sy="new">New code</button><button class="btn" data-sy="on">Connect</button></div></div>`;
}
function syBoot() {
  const m = location.hash.match(/^#sync=(.+)$/); let joined = false;
  if (m) { // opened from "Copy link for another device"
    try { const c = JSON.parse(atob(decodeURIComponent(m[1]))); if (validSyncConfig(c)) { sy = c; localStorage.setItem(SYK, JSON.stringify(c)); joined = true; } } catch (e) {}
    history.replaceState(null, '', location.pathname + location.search);
  }
  addEventListener('online', () => syPull(false)); setInterval(() => syPull(false), 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syPull(false); });
  if (sy) { syLive(); syPull(joined); }
}

function settings() {
  const ok = 'Notification' in window, perm = ok ? Notification.permission : 'unsupported';
  const note = { granted: 'Allowed. Reminders only fire while this app is open in a browser tab or window; a closed app cannot notify you.', denied: 'Blocked. Allow notifications for this site in your browser settings to use reminders.', default: 'Not enabled yet.', unsupported: 'This browser does not support notifications, so reminders cannot fire here.' }[perm];
  const rem = data.habits.filter(h => h.remind);
  return `${syCard()}<div class="card"><h2>Reminders</h2><p>${note}</p>
    <label class="chk"><input type="checkbox" id="prem" ${data.prefs.remind ? 'checked' : ''}> Reminders on</label>
    <div class="act2"><button class="ghost" data-act="perm" ${perm === 'default' ? '' : 'disabled'}>Enable notifications</button><button class="ghost" data-act="test" ${perm === 'granted' ? '' : 'disabled'}>Send test</button></div>
    ${rem.length ? rem.map(h => `<div class="li two"><span>${esc(h.name)}</span><span class="mu">${esc(h.rt)}</span><button class="ghost" data-edit="${esc(h.id)}">Edit</button></div>`).join('') : '<p class="empty">No habit has a reminder yet. Turn one on in a habit\u2019s Edit dialog.</p>'}</div>
  <div class="card"><h2>Data & privacy</h2><p class="mu">Your data is stored in this browser without encryption. Anyone with access to this browser profile may be able to read it. Do not store passwords, payment details, or highly sensitive information here. Export a backup to keep it safe or move it to another device.</p>
    <div class="act2"><button class="ghost" data-act="export">Export JSON</button><button class="ghost" data-act="import">Import JSON</button><button class="ghost" data-act="reset">Delete all data</button></div><input type="file" id="file" accept="application/json,.json" hidden></div>`;
}
function replace(d) { Object.keys(data).forEach(k => delete data[k]); Object.assign(data, migrate(d)); save(); render(); }
function act(a) {
  if (a === 'perm') Notification.requestPermission().then(render);
  else if (a === 'test') new Notification('Habit Tracker', { body: 'Notifications are working.' });
  else if (a === 'import') $('#file').click();
  else if (a === 'export') {
    const u = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: u, download: `habit-tracker-${TODAY}.json` }).click();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  }
  else if (a === 'reset' && confirm('Delete ALL habits and history? Export a backup first. This cannot be undone.')) replace({ habits: [], log: {}, food: {}, water: {} });
}
function checkReminders() { // runs every 30s while the app is open
  const now = new Date(), k = fmt(now);
  if (k !== TODAY) return location.reload(); // a new day started: refresh "today"
  if (!data.prefs.remind || !('Notification' in window) || Notification.permission !== 'granted') return;
  const mins = t => +t.slice(0, 2) * 60 + +t.slice(3), nowM = now.getHours() * 60 + now.getMinutes();
  for (const h of data.habits) {
    const key = k + h.id, diff = h.rt ? nowM - mins(h.rt) : -1;
    if (!h.remind || diff < 0 || diff > 15 || data.notified[key] || isDone(h.id, k) || h.start > k || !h.days.includes(dow(now))) continue;
    Object.keys(data.notified).filter(x => !x.startsWith(k)).forEach(x => delete data.notified[x]);
    data.notified[key] = 1; save(false);
    new Notification(h.name, { body: h.desc || 'Time for your habit.', tag: key });
  }
}

/* ---------- 7. Rendering and events ---------- */
const msg = t => { $('#msg').textContent = t; };
function render() {
  $('#pip').className = 'pip' + ('Notification' in window && Notification.permission === 'granted' && data.prefs.remind ? ' on' : '');
  $('#quote').textContent = QUOTES[Math.floor(today.getTime() / 864e5) % QUOTES.length];
  $('#today').textContent = today.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === ui.tab));
  $('#view').innerHTML = { dashboard, habits, food: foodView, week, missions, goals, month, analytics, focus: focusView, settings }[ui.tab]();
  paint();
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-tab],[data-nav],[data-edit],[data-del],[data-sel],[data-act],[data-mood],[data-cmd],[data-pv],[data-sy],[data-mdel],[data-focus],[data-wd],[data-food-del],[data-water],.cell,.c2,.chip2'); if (!t) return;
  const d = t.dataset; msg('');
  if (d.tab) { ui.tab = d.tab; ui.anim = true; }
  else if (d.nav) {
    const [kind, v] = d.nav.split(':'), n = +v;
    if (kind === 'week') ui.week = n ? addDays(ui.week, 7 * n) : mondayOf(today);
    else ui.month = n ? new Date(ui.month.getFullYear(), ui.month.getMonth() + n, 1) : monthStart;
  }
  else if (d.sel) ui.sel = d.sel;
  else if (d.mood) { const [k, v] = d.mood.split(':'), m = data.mood[TODAY] || (data.mood[TODAY] = {}); m[k] === +v ? delete m[k] : (m[k] = +v); if (!Object.keys(m).length) delete data.mood[TODAY]; save(); }
  else if (d.wd) ui.wsel = +d.wd;
  else if (d.cmd) { ui.out = runCmd(d.cmd); ui.outT = d.cmd; ui.outAt = Date.now(); ui.pv = 'r'; }
  else if (d.pv) ui.pv = d.pv;
  else if (d.sy) { syAct(d.sy); return; }
  else if (d.mdel) { if (confirm('Delete this mission?')) { data.missions = data.missions.filter(m => m.id !== d.mdel); save(); } }
  else if (d.focus) focusAct(d.focus);
  else if (d.foodDel) { const day = ui.foodDate || TODAY; data.food[day] = foodEntries(day).filter(x => x.id !== d.foodDel); if (!data.food[day].length) delete data.food[day]; save(); }
  else if (d.water) { const day = ui.foodDate || TODAY; const amount = d.water === 'custom' ? Number($('#water-amount')?.value || 0) : Number(d.water); if (!Number.isFinite(amount) || amount <= 0 && d.water === 'custom') { msg('Enter a water amount greater than 0 liters.'); return; } data.water[day] = Math.max(0, Math.round((Number(data.water[day] || 0) + amount) * 100) / 100); if (!data.water[day]) delete data.water[day]; save(); }
  else if (t.hasAttribute('data-food-scan')) { scanFoodPhoto(); return; }
  else if (d.act) { act(d.act); return; }
  else if (d.edit) { openForm(d.edit); return; }
  else if (d.del) deleteHabit(d.del);
  else if (!t.disabled) toggle(d.id, d.k);
  render();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'food-date') { ui.foodDate = t.value || TODAY; render(); }
  else if (t.id === 'food-photo') { const f=t.files && t.files[0], img=$('#food-photo-preview'), nm=$('#food-photo-name'); if(f){nm.textContent=f.name;img.src=URL.createObjectURL(f);img.hidden=false;} else {img.hidden=true;nm.textContent='No photo selected';} }
  else if (t.dataset.mid) { const m = data.missions.find(x => x.id === t.dataset.mid); m.done = t.checked; logAct(`MISSION ${m.done ? 'COMPLETE' : 'REOPENED'} \u00b7 ${m.name}`); save(); render(); }
  else if (t.classList.contains('cb')) { toggle(t.dataset.id, t.dataset.k); render(); }
  else if (t.id === 'prem') { data.prefs.remind = t.checked; save(); }
  else if (t.id === 'file' && t.files[0]) t.files[0].text().then(txt => {
    const d = JSON.parse(txt);
    if (!Array.isArray(d.habits) || !d.habits.every(h => h && typeof h.id === 'string' && typeof h.name === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(h.start))) throw 0;
    if (confirm(`Replace your current data with ${d.habits.length} imported habits?`)) { msg(''); replace(d); }
  }).catch(() => msg('That file is not a valid Habit Tracker export.'));
});
$('#add').addEventListener('submit', e => {
  e.preventDefault();
  const input = e.target.elements.n, err = addHabit(input.value);
  msg(err); if (!err) input.value = '';
  render();
});

const wshow = (e, hover) => { const b = e.target.closest && e.target.closest('[data-wd]'), el = $('#wdet'); if (b && el) el.innerHTML = wdet(hover ? +b.dataset.wd : ui.wsel === null ? dow(today) : ui.wsel); };
['mouseover', 'focusin'].forEach(n => document.addEventListener(n, e => wshow(e, true)));
['mouseout', 'focusout'].forEach(n => document.addEventListener(n, e => wshow(e, false)));
document.addEventListener('submit', e => {
  const f = e.target, x = f.elements;
  if (f.id === 'food-form') { e.preventDefault(); const err = addFood(f); msg(err); if (!err) render(); }
  else if (f.id === 'mf') { e.preventDefault(); const err = addMission(x.n.value, x.p.value, x.t.value, x.d.value || TODAY); msg(err); if (!err) render(); }
  else if (f.id === 'cmd') { e.preventDefault(); const v = x.c.value.trim(); ui.out = runCmd(v); ui.outT = v; ui.outAt = Date.now(); ui.pv = 'r'; render(); const i = $('#cmdin'); if (i) i.focus(); }
});
const boot = $('#boot'); // startup animation, once per browser session
try { if (sessionStorage.getItem('imperium-booted') || matchMedia('(prefers-reduced-motion: reduce)').matches) boot.remove(); else { sessionStorage.setItem('imperium-booted', '1'); setTimeout(() => boot.classList.add('off'), 1800); setTimeout(() => boot.remove(), 2500); } } catch (e) { boot.remove(); }
let pf; addEventListener('resize', () => { cancelAnimationFrame(pf); pf = requestAnimationFrame(paint); });
tick(); setInterval(tick, 1000);
$('#more').onclick = () => openForm();
setInterval(checkReminders, 30000); checkReminders();
render();
syBoot();
})();

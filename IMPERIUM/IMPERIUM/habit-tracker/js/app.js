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
const esc = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- 2. Data (saved in localStorage) ---------- */
// data.habits = [{id, name, start}]   data.log = { '2026-12-01': [habitId, ...] }
const EXAMPLES = ['Wake up early', 'Meditation', 'Gym', 'Cold shower', 'Deep work', 'Read 10 pages', 'Study', 'Learn a new skill'];
const GOALS0 = { kcal: 2000, protein: 100, carbs: 250, fat: 65, water: 2, u: 0 }; // balanced, general food goals (used when data loads)
const arr = x => Array.isArray(x) ? x : [], byId = (a, b) => a.id < b.id ? -1 : 1;
const ALL = [0, 1, 2, 3, 4, 5, 6];
const CATS = ['Education', 'Personal Development', 'Health and Fitness', 'Financial Growth', 'Productivity', 'Other'];
function migrate(d) { // fills in fields added by newer versions, so old saved data keeps working
  d.habits = Array.isArray(d.habits) ? d.habits : []; // the cloud drops empty lists
  d.food = normFood(d.food);
  d.log = d.log && typeof d.log === 'object' ? d.log : {};
  d.prefs = Object.assign({ remind: true }, d.prefs); d.notified = d.notified || {}; d.mood = d.mood || {}; d.missions = d.missions || []; d.activity = d.activity || []; d.focus = d.focus || {};
  d.habits.forEach(h => { h.days = Array.isArray(h.days) && h.days.length ? h.days : [...ALL]; h.cat = h.cat || 'Other'; h.desc = h.desc || ''; h.time = h.time || ''; h.rt = h.rt || ''; h.remind = !!h.remind; });
  return d;
}
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && Array.isArray(d.habits)) return migrate(d); } catch (e) {}
  return migrate({ habits: EXAMPLES.map((name, i) => ({ id: 'h' + i, name, start: fmt(monthStart) })), log: {} });
}
const logAct = x => { data.activity.unshift({ t: Date.now(), x }); data.activity.length = Math.min(data.activity.length, 40); };
const save = (touch = true) => { if (touch) { data.updated = Date.now(); syQueue(); } try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {} };
const data = load();
const ui = { tab: 'dashboard', week: mondayOf(today), month: monthStart, sel: TODAY, out: [], outT: '', outAt: 0, pv: 'b', anim: true, wsel: null, fs: 'today', fd: TODAY, fq: '', fc: '', sc: { img: '', items: null, err: '', busy: false } };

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
  return `<label class="li td"><input type="checkbox" class="cb" data-id="${h.id}" data-k="${k}" ${ok ? 'checked' : ''} ${d > today ? 'disabled' : ''}><span>${esc(h.name)}<small>${esc(h.cat)}${h.time ? ' · ' + h.time : ''}</small></span><span class="mu">${ok ? 'Completed' : d > today ? 'Upcoming' : k === TODAY ? 'Due today' : 'Missed'}</span></label>`;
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
    return `<button class="c2 ${st}" data-id="${h.id}" data-k="${k}" ${st === 'up' || st === 'na' ? 'disabled' : ''} aria-pressed="${st === 'done'}" aria-label="${esc(h.name)} ${k}"></button>`; };
  const mrow = h => { const on = days.filter(d => fmt(d) >= h.start && h.days.includes(dow(d))), done = on.filter(d => isDone(h.id, fmt(d))).length;
    return `<div class="nm2" title="${esc(h.name)}">${esc(h.name)}</div>${days.map(d => cell(h, d)).join('')}<div class="gl" title="Monthly goal: ${on.length} scheduled days">${done}/${on.length}</div><div class="ac"><button class="ic" data-edit="${h.id}" aria-label="Edit ${esc(h.name)}">\u270e</button><button class="ic" data-del="${h.id}" aria-label="Delete ${esc(h.name)}">\u2715</button></div>`; };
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
      <div class="chips2">${rem.length ? rem.slice(0, 8).map(h => `<button class="chip2" data-id="${h.id}" data-k="${TODAY}" title="Mark done">${esc(h.name)}</button>`).join('') + (rem.length > 8 ? `<span class="mu">+${rem.length - 8}</span>` : '') : `<span class="mu">${t.s ? 'All habits done today.' : 'Nothing scheduled today.'}</span>`}</div></div>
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
      return `<input type="checkbox" class="cb" data-id="${h.id}" data-k="${k}" ${isDone(h.id, k) ? 'checked' : ''} ${scheduled(h, d) ? '' : 'disabled'} aria-label="${esc(h.name)} ${k}">`;
    }).join('')}<div class="pbar"><i style="width:${x.p}%"></i></div><span class="pct ${x.p === 100 ? 'full' : ''}">${x.p === 100 ? '★ ' : ''}${x.p}%</span>
    <span class="act"><button class="ghost" data-edit="${h.id}">Edit</button><button class="ghost" data-del="${h.id}">Delete</button></span></div>`;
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
    return `<button class="cell ${st}" data-id="${h.id}" data-k="${k}" ${st === 'up' || st === 'na' ? 'disabled' : ''} aria-pressed="${st === 'done'}" aria-label="${esc(h.name)} ${k}">${st === 'done' ? '✓' : ''}</button>`;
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
    (nf => nf.has || nf.hasW ? `Nutrition: ${Math.round(nf.kcal)} of ${data.food.goals.kcal} kcal, water ${(nf.ml / 1000).toFixed(2)} L.` : '')(dayFood(TODAY)),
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
  const go = { dashboard: 'dashboard', habits: 'habits', weekly: 'week', missions: 'missions', goals: 'goals', food: 'food', calendar: 'month', analytics: 'analytics', focus: 'focus', settings: 'settings' };
  if (!k) return [];
  if (k === 'help') return ['status \u00b7 briefing \u00b7 streaks \u00b7 export', 'missions · focus · food (show info here) · water <ml> (log water) · open <page>', 'add habit <name> \u00b7 add mission <name> \u00b7 done <habit name>'];
  if (k === 'status' || k === 'briefing') return briefing();
  if (k === 'streaks') { const x = lifeAll().filter(y => y.cur).sort((p, q) => q.cur - p.cur); return x.length ? x.map(y => `${y.h.name}: ${y.cur}-day streak (record ${y.best})`) : ['No active streaks.']; }
  if (k === 'food') return foodInfo();
  if (k === 'water') {
    const ml = parseFloat(a); if (!(ml >= 50 && ml <= 3000)) return ['Usage: water <ml>, for example: water 500 (50 to 3000 ml).'];
    fPut('water', { id: rid('w'), ml: Math.round(ml), at: nowLocal() }, true); return [`Added ${Math.round(ml)} ml. Water today: ${(dayFood(TODAY).ml / 1000).toFixed(2)} L.`];
  }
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
    <div class="chips2">${rem.length ? rem.slice(0, 6).map(h => `<button class="chip2" data-id="${h.id}" data-k="${TODAY}" title="Mark done">${esc(h.name)}</button>`).join('') + (rem.length > 6 ? `<span class="mu">+${rem.length - 6}</span>` : '') : `<span class="mu">${t.s ? 'ALL HABITS COMPLETE' : 'NO HABITS DUE TODAY'}</span>`}</div></section>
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
  const row = (m, i) => `<div class="ms ${m.done ? 'off' : 'act'}"><span class="mn">M-${pad(i + 1)}</span><label class="mt"><input type="checkbox" class="cb" data-mid="${m.id}" ${m.done ? 'checked' : ''}><span>${esc(m.name)}<small>${m.date !== TODAY ? m.date + ' \u00b7 ' : ''}${m.time || 'ANYTIME'}</small></span></label><span class="pri p${m.pri}">${m.pri}</span><div class="pbar"><i style="width:${m.done ? 100 : 0}%"></i></div><b>${m.done ? 'COMPLETE' : 'ACTIVE'}</b><button class="ic" data-mdel="${m.id}" aria-label="Delete mission">\u2715</button></div>`;
  return `<div class="card"><h2>Deploy mission</h2><form id="mf" class="mf"><input name="n" placeholder="Mission name" maxlength="60" aria-label="Mission name"><select name="p" aria-label="Priority"><option>HIGH</option><option selected>MED</option><option>LOW</option></select><input type="time" name="t" aria-label="Time"><input type="date" name="d" value="${TODAY}" aria-label="Date"><button class="btn">DEPLOY</button></form></div>
  <div class="card"><h2>Today\u2019s missions <span>${ms.filter(m => m.done).length}/${ms.length} complete</span></h2>${ms.length ? ms.map(row).join('') : '<p class="empty">No missions for today. Deploy one above.</p>'}</div>
  ${others.length ? `<div class="card"><h2>Other dates</h2>${others.map(row).join('')}</div>` : ''}`;
}

function goals() { // monthly goal = every scheduled day of the month
  const days = monthDays(ui.month);
  const rows = data.habits.map(h => { const on = days.filter(d => fmt(d) >= h.start && h.days.includes(dow(d))), c = on.filter(d => isDone(h.id, fmt(d))).length; return { h, c, g: on.length, p: pc(c, on.length) }; });
  return `<div class="card"><h2>Monthly goals ${nav('month', monthName(ui.month))}</h2>${rows.length ? rows.map(x => `<div class="li gl2"><span>${esc(x.h.name)}<small>${esc(x.h.cat)}</small></span><div class="pbar"><i style="width:${x.p}%"></i></div><span class="mu">${x.c}/${x.g} days</span><b>${x.p}%</b></div>`).join('') : empty}</div>`;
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

/* ---------- Food & nutrition tracker ----------
   data.food = { goals, meals[], water[], custom[] }. Every record has an id and "u" (last edited time); deletions are kept as small
   "del" markers, so two devices can be merged record by record (see mergeFood). All values are estimates you can correct. */
const slug = x => x.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const FDB = `Rice, white (cooked)|Staples|1 cup (158 g)|205|4.3|45|0.4
Rice, brown (cooked)|Staples|1 cup (195 g)|216|5|45|1.8
Garlic fried rice (sinangag)|Staples|1 cup|290|5|46|9
Oatmeal (cooked)|Staples|1 cup|160|6|27|3.2
Sweet potato (kamote), boiled|Staples|1 medium (130 g)|112|2|26|0.1
Potato, boiled|Staples|1 medium (170 g)|130|3|30|0.2
Corn on the cob|Staples|1 ear|90|3|19|1
Chicken adobo|Filipino dishes|1 serving (150 g)|280|24|5|18
Pork adobo|Filipino dishes|1 serving (150 g)|340|22|5|25
Sinigang na baboy|Filipino dishes|1 bowl (300 g)|260|20|12|15
Sinigang na hipon|Filipino dishes|1 bowl (300 g)|150|18|10|4
Tinolang manok|Filipino dishes|1 bowl (300 g)|180|20|8|8
Kare-kare|Filipino dishes|1 serving (250 g)|420|28|15|28
Sisig|Filipino dishes|1 serving (150 g)|400|25|5|30
Lechon kawali|Filipino dishes|1 serving (100 g)|460|22|1|40
Pancit canton|Filipino dishes|1 cup|220|7|30|8
Pancit bihon|Filipino dishes|1 cup|190|6|28|6
Lumpiang shanghai|Filipino dishes|3 pieces|210|8|17|12
Longganisa|Filipino dishes|2 links|250|11|10|18
Tocino|Filipino dishes|3 slices|270|14|20|15
Beef tapa|Filipino dishes|1 serving (100 g)|250|24|6|14
Pinakbet|Filipino dishes|1 cup|130|5|12|7
Laing|Filipino dishes|1 cup|230|6|10|19
Arroz caldo|Filipino dishes|1 bowl|250|14|32|7
Lugaw (plain)|Filipino dishes|1 bowl|150|3|32|1
Champorado|Filipino dishes|1 cup|260|5|52|4
Halo-halo|Filipino dishes|1 regular glass|350|6|70|6
Turon|Filipino dishes|1 piece|240|2|40|9
Bibingka|Filipino dishes|1 piece|280|5|40|11
Puto|Filipino dishes|1 piece|60|1|13|0.3
Chicken breast, grilled|Meat & poultry|100 g|165|31|0|3.6
Fried chicken (thigh)|Meat & poultry|1 piece|290|22|8|19
Beef sirloin, cooked|Meat & poultry|100 g|250|26|0|15
Pork chop, grilled|Meat & poultry|100 g|230|26|0|13
Hotdog|Meat & poultry|1 piece|150|5|2|13
Corned beef|Meat & poultry|100 g|210|14|2|16
Tofu, firm|Meat & poultry|100 g|76|8|2|5
Bangus (milkfish), fried|Seafood|100 g|190|22|0|11
Tilapia, grilled|Seafood|100 g|130|26|0|3
Salmon, grilled|Seafood|100 g|206|22|0|12
Tuyo (dried fish)|Seafood|2 pieces|120|18|0|5
Tuna, canned in water|Seafood|1 can (140 g drained)|120|27|0|1
Shrimp, boiled|Seafood|100 g|100|24|0|1
Egg, boiled|Eggs & dairy|1 large|78|6.3|0.6|5.3
Egg, fried|Eggs & dairy|1 large|90|6.3|0.4|7
Scrambled eggs|Eggs & dairy|2 eggs|180|12|2|14
Milk, whole|Eggs & dairy|1 cup (240 ml)|150|8|12|8
Milk, skim|Eggs & dairy|1 cup (240 ml)|85|8|12|0.2
Yogurt, plain|Eggs & dairy|1 cup|150|8.5|11|8
Cheese slice|Eggs & dairy|1 slice|70|4|1|5.5
Kangkong, cooked|Vegetables|1 cup|20|2|3|0.2
Pechay (bok choy)|Vegetables|1 cup|10|1|2|0.1
Ampalaya (bitter melon)|Vegetables|1 cup|24|1|5|0.2
Sitaw (string beans)|Vegetables|1 cup|31|2|7|0.1
Kalabasa (squash)|Vegetables|1 cup|40|1|10|0.1
Eggplant (talong), grilled|Vegetables|1 cup|35|1|9|0.2
Carrots|Vegetables|1 cup|52|1|12|0.3
Broccoli|Vegetables|1 cup|55|4|11|0.6
Cabbage|Vegetables|1 cup|22|1|5|0.1
Tomato|Vegetables|1 medium|22|1|5|0.2
Mixed vegetables, sauteed|Vegetables|1 cup|90|3|12|4
Banana (saging)|Fruits|1 medium|105|1.3|27|0.4
Mango|Fruits|1 cup sliced|100|1.4|25|0.6
Apple|Fruits|1 medium|95|0.5|25|0.3
Orange|Fruits|1 medium|62|1.2|15|0.2
Papaya|Fruits|1 cup|62|0.7|16|0.4
Pineapple|Fruits|1 cup|82|0.9|22|0.2
Watermelon|Fruits|1 cup|46|0.9|11|0.2
Avocado|Fruits|half fruit|160|2|9|15
Pandesal|Bread & snacks|1 piece|95|3|18|1.2
White bread|Bread & snacks|1 slice|75|2.5|14|1
Whole wheat bread|Bread & snacks|1 slice|80|4|14|1
Peanuts|Bread & snacks|28 g|160|7|5|14
Banana cue|Bread & snacks|1 piece|250|1|45|9
Instant noodles|Bread & snacks|1 pack|380|8|54|14
French fries|Bread & snacks|medium serving|365|4|48|17
Burger, fast-food|Bread & snacks|1 piece|300|15|30|12
Black coffee|Drinks|1 cup|2|0|0|0
Coffee, 3-in-1|Drinks|1 sachet|80|1|15|2
Soft drink|Drinks|1 can (330 ml)|140|0|35|0
Fruit juice|Drinks|1 cup|110|1|26|0.3
Soy milk|Drinks|1 cup|100|7|8|4`.split('\n').map(l => { const [name, cat, serving, kcal, p, c, f] = l.split('|'); return { id: 'db-' + slug(name), name, cat, serving, kcal: +kcal, p: +p, c: +c, f: +f }; });
const FCATS = ['Staples', 'Filipino dishes', 'Meat & poultry', 'Seafood', 'Eggs & dairy', 'Vegetables', 'Fruits', 'Bread & snacks', 'Drinks'];
const MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];
const live = a => a.filter(x => !x.del);
const g1 = n => Math.round(n * 10) / 10, rid = q => q + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const nowLocal = () => { const n = new Date(); return `${fmt(n)}T${pad(n.getHours())}:${pad(n.getMinutes())}`; };
const atFor = k => k === TODAY ? nowLocal() : k + 'T12:00';
function normFood(f) {
  f = f || {}; const cut = Date.now() - 60 * 864e5; // deletion markers older than 60 days are dropped
  const clean = k => arr(f[k]).filter(x => x && x.id && !(x.del && x.u < cut)).sort(byId);
  return { goals: { ...GOALS0, ...f.goals }, meals: clean('meals'), water: clean('water'), custom: clean('custom') };
}
function mergeFood(a, b) { // keep every record from both sides; for the same record the newest edit wins
  a = normFood(a); b = normFood(b); const out = { goals: (b.goals.u || 0) > (a.goals.u || 0) ? b.goals : a.goals };
  for (const k of ['meals', 'water', 'custom']) { const m = new Map(a[k].map(x => [x.id, x])); b[k].forEach(x => { const y = m.get(x.id); if (!y || (x.u || 0) > (y.u || 0)) m.set(x.id, x); }); out[k] = [...m.values()].sort(byId); }
  return out;
}
function fPut(kind, rec, isNew) {
  const L = data.food[kind], i = L.findIndex(x => x.id === rec.id); rec.u = Date.now(); i < 0 ? L.push(rec) : (L[i] = rec);
  if (isNew) logAct(kind === 'water' ? `WATER +${rec.ml} ML` : kind === 'meals' ? `MEAL LOGGED \u00b7 ${rec.name}` : `FOOD ADDED \u00b7 ${rec.name}`);
  save();
}
function fDel(kind, id) { const x = data.food[kind].find(y => y.id === id); if (x) { x.del = 1; x.u = Date.now(); save(); } }
const mealsOn = k => live(data.food.meals).filter(m => m.at.slice(0, 10) === k).sort((a, b) => a.at.localeCompare(b.at));
const waterOn = k => live(data.food.water).filter(w => w.at.slice(0, 10) === k).sort((a, b) => a.at.localeCompare(b.at));
function dayFood(k) {
  const ms = mealsOn(k), t = { kcal: 0, p: 0, c: 0, f: 0, n: ms.length, ml: waterOn(k).reduce((n, w) => n + w.ml, 0) };
  ms.forEach(m => { t.kcal += m.kcal * m.qty; t.p += m.p * m.qty; t.c += m.c * m.qty; t.f += m.f * m.qty; }); t.has = ms.length > 0; t.hasW = t.ml > 0; return t;
}
function foodList() { // database + your corrections + your own foods
  const cs = live(data.food.custom), ov = Object.fromEntries(cs.filter(x => x.ov).map(x => [x.ov, x]));
  return [...FDB.map(x => ov[x.id] ? { ...ov[x.id], id: x.id, rid: ov[x.id].id, edited: 1, def: x } : x), ...cs.filter(x => !x.ov).map(x => ({ ...x, rid: x.id, own: 1 }))];
}
function foodInfo() {
  const D = dayFood(TODAY), g = data.food.goals;
  return [`Calories: ${Math.round(D.kcal)} of ${g.kcal} kcal (${D.n} meal${D.n === 1 ? '' : 's'} logged)`, `Protein ${g1(D.p)} / ${g.protein} g \u00b7 Carbs ${g1(D.c)} / ${g.carbs} g \u00b7 Fat ${g1(D.f)} / ${g.fat} g`, `Water: ${(D.ml / 1000).toFixed(2)} of ${g.water} L`, 'Open Food to log meals and water.'];
}
const dayLabel = k => new Date(k + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const fDayNav = () => `<span class="mnav"><button class="ghost" data-f="day:-1" aria-label="Previous day">\u2039</button><button class="ghost" data-f="day:0">Today</button><button class="ghost" data-f="day:1" aria-label="Next day">\u203a</button><span>${dayLabel(ui.fd)}</span></span>`;
const bars7 = (endK, val, goal, lab) => range(addDays(new Date(endK + 'T00:00'), -6), new Date(endK + 'T00:00')).map(d => { const v = val(fmt(d)); return `<div class="bcol ${fmt(d) === TODAY ? 'now' : ''}"><span>${v === null ? '\u2013' : lab(v)}</span><div class="bar ${v === null ? 'na' : ''}"><i style="height:${v === null ? 0 : Math.min(100, pc(v, goal))}%"></i></div><b>${DAYS[dow(d)]}</b></div>`; }).join('');
const kcalBars = k => `<div class="bars sm">${bars7(k, x => { const D = dayFood(x); return D.has ? D.kcal : null; }, data.food.goals.kcal, v => Math.round(v))}</div>`;
const macroRow = (n, v, goal) => `<div class="pr"><div><span>${n}</span><b>${g1(v)} / ${goal} g</b></div><div class="pbar"><i style="width:${Math.min(100, pc(v, goal))}%"></i></div></div>`;
const mealRow = m => `<div class="fm"><span class="fmt">${m.at.slice(11)}</span><span class="fmn">${esc(m.name)}<small>${m.qty} \u00d7 ${esc(m.serving || 'serving')}${m.src === 'scan' ? ' \u00b7 AI estimate' : ''}</small></span><span class="fmk">${Math.round(m.kcal * m.qty)}<small>kcal</small></span><span class="fmm">P ${g1(m.p * m.qty)} \u00b7 C ${g1(m.c * m.qty)} \u00b7 F ${g1(m.f * m.qty)}</span><button class="ic" data-f="meal:edit:${m.id}" aria-label="Edit ${esc(m.name)}">\u270e</button><button class="ic" data-f="meal:del:${m.id}" aria-label="Delete ${esc(m.name)}">\u2715</button></div>`;
const FS = [['today', 'Today'], ['db', 'Food database'], ['scan', 'AI scanner'], ['water', 'Water'], ['stats', 'Analytics'], ['goals', 'Goals']];

function foodView() {
  const sec = { today: fToday, db: fDb, scan: fScan, water: fWater, stats: fStats, goals: fGoals }[ui.fs]();
  return `<div class="fw"><div class="fh"><div class="pvs">${FS.map(([k, l]) => `<button class="pvt ${ui.fs === k ? 'on' : ''}" data-f="sec:${k}">${l}</button>`).join('')}</div><button class="btn" data-f="meal:new:">+ LOG MEAL</button></div><div class="fb ${ui.fs === 'today' ? '' : 'fsc'}">${sec}</div></div>`;
}
function fToday() {
  const k = ui.fd, D = dayFood(k), g = data.food.goals, ms = mealsOn(k), left = Math.round(g.kcal - D.kcal), wl = D.ml / 1000;
  const grp = MEALS.map(t => { const L = ms.filter(m => m.type === t); return `<div class="fg"><div class="fgh"><b>${t.toUpperCase()}</b><span>${Math.round(L.reduce((n, m) => n + m.kcal * m.qty, 0))} kcal</span><button class="ic" data-f="meal:new:${t}" aria-label="Add ${t}">+</button></div>${L.map(mealRow).join('') || '<div class="mu fine">Nothing logged</div>'}</div>`; }).join('');
  const hist = range(addDays(today, -29), today).reverse().map(d => ({ k: fmt(d), ...dayFood(fmt(d)) })).filter(x => x.has).slice(0, 12);
  return `<div class="fd">
  <div class="col"><div class="card"><h2>Daily calories ${fDayNav()}</h2><div class="stat">${ring(pc(D.kcal, g.kcal), 84, 8)}<div><div class="big">${Math.round(D.kcal)}<span class="mu" style="font-size:13px"> / ${g.kcal} kcal</span></div><div class="mu fine">${D.has ? (left >= 0 ? `${left} kcal remaining` : `${-left} kcal over your goal`) : 'No meals logged yet'}</div></div></div>
      <div class="mtop">${macroRow('PROTEIN', D.p, g.protein)}${macroRow('CARBS', D.c, g.carbs)}${macroRow('FAT', D.f, g.fat)}</div></div>
    <div class="card"><h2>Water <span>${wl.toFixed(2)} / ${g.water} L</span></h2><div class="pbar big5"><i style="width:${Math.min(100, pc(wl, g.water))}%"></i></div><div class="qa">${[250, 500, 750, 1000].map(n => `<button class="chip2" data-f="w:${n}">+${n >= 1000 ? '1 L' : n + ' ml'}</button>`).join('')}<button class="chip2" data-f="sec:water">More</button></div></div></div>
  <div class="col"><div class="card grow"><h2>Meals <span>${D.n} logged \u00b7 ${dayLabel(k)}</span></h2><div class="lst">${grp}</div></div></div>
  <div class="col"><div class="card"><h2>Weekly nutrition <span>kcal \u00b7 full bar = goal</span></h2>${kcalBars(k)}</div>
    <div class="card grow"><h2>Food history</h2><div class="lst">${hist.length ? hist.map(x => `<button class="hrow" data-f="day:@${x.k}"><span>${dayLabel(x.k)}</span><b>${Math.round(x.kcal)} kcal</b><span class="mu">P ${g1(x.p)} \u00b7 C ${g1(x.c)} \u00b7 F ${g1(x.f)}</span></button>`).join('') : '<p class="empty">Meals you log will appear here.</p>'}</div></div></div></div>`;
}
function fDbRows() {
  const q = ui.fq.trim().toLowerCase(), L = foodList().filter(x => (!ui.fc || x.cat === ui.fc) && (!q || x.name.toLowerCase().includes(q) || x.cat.toLowerCase().includes(q)));
  return L.length ? L.map(x => `<div class="fr"><span>${esc(x.name)} <i class="tag">${x.own ? 'YOURS' : x.edited ? 'EDITED' : 'ESTIMATE'}</i></span><span class="mu">${esc(x.serving)}</span><b>${x.kcal}</b><span>${x.p}</span><span>${x.c}</span><span>${x.f}</span><span class="act"><button class="ghost" data-f="db:add:${x.id}">Add</button><button class="ghost" data-f="db:fix:${x.id}">${x.own ? 'Edit' : 'Correct'}</button></span></div>`).join('') : '<p class="empty">No foods match. Try another word, or add a custom food.</p>';
}
function fDb() {
  return `<div class="card"><h2>Food database <span>values are ESTIMATES per serving \u00b7 you can correct any of them</span></h2>
    <div class="fdbh"><input id="fq" placeholder="Search foods: rice, adobo, mango\u2026" value="${esc(ui.fq)}" autocomplete="off" aria-label="Search foods"><button class="ghost" data-f="db:new">+ Custom food</button></div>
    <div class="chips2 cats"><button class="chip2 ${ui.fc ? '' : 'on'}" data-f="cat:">All</button>${FCATS.map(c => `<button class="chip2 ${ui.fc === c ? 'on' : ''}" data-f="cat:${c}">${c}</button>`).join('')}</div>
    <div class="scroll"><div class="fr fhd"><span>Food</span><span>Serving</span><span>kcal</span><span>P g</span><span>C g</span><span>F g</span><span></span></div><div id="fdbt">${fDbRows()}</div></div></div>`;
}
function fWater() {
  const k = ui.fd, g = data.food.goals, ws = waterOn(k), ml = ws.reduce((n, w) => n + w.ml, 0);
  return `<div class="fd2"><div class="card"><h2>Water ${fDayNav()}</h2><div class="stat">${ring(pc(ml / 1000, g.water), 84, 8)}<div><div class="big">${(ml / 1000).toFixed(2)}<span class="mu" style="font-size:13px"> / ${g.water} L</span></div><div class="mu fine">${ml / 1000 >= g.water ? 'Daily goal reached' : `${(g.water - ml / 1000).toFixed(2)} L to go`}</div></div></div>
      <div class="qa">${[250, 500, 750, 1000].map(n => `<button class="chip2" data-f="w:${n}">+${n >= 1000 ? '1 L' : n + ' ml'}</button>`).join('')}</div>
      <form id="wf" class="cmdf" novalidate><input name="l" type="number" step="0.05" min="0.05" max="5" placeholder="Custom amount in liters, e.g. 0.35" aria-label="Custom water amount in liters"><button class="btn">ADD</button></form></div>
    <div class="card"><h2>Entries <span>${dayLabel(k)}</span></h2><div class="lst">${ws.length ? ws.map(w => `<div class="fm"><span class="fmt">${w.at.slice(11)}</span><span class="fmn">${(w.ml / 1000).toFixed(2)} L<small>${w.ml} ml</small></span><button class="ic" data-f="w:edit:${w.id}" aria-label="Edit">\u270e</button><button class="ic" data-f="w:del:${w.id}" aria-label="Delete">\u2715</button></div>`).join('') : '<p class="empty">No water logged for this day.</p>'}</div></div>
    <div class="card wide"><h2>Water history <span>last 7 days \u00b7 liters</span></h2><div class="bars sm">${bars7(k, x => { const D = dayFood(x); return D.hasW ? D.ml : null; }, g.water * 1000, v => (v / 1000).toFixed(1))}</div></div></div>`;
}
function fStats() {
  const k = ui.fd, g = data.food.goals, e = new Date(k + 'T00:00'), D7 = range(addDays(e, -6), e).map(d => ({ d, ...dayFood(fmt(d)) })), lg = D7.filter(x => x.has), n = lg.length;
  const avg = key => n ? lg.reduce((s, x) => s + x[key], 0) / n : 0, en = { p: avg('p') * 4, c: avg('c') * 4, f: avg('f') * 9 }, es = en.p + en.c + en.f;
  const days = monthDays(ui.month), MD = days.map(d => ({ d, ...dayFood(fmt(d)) })), ml = MD.filter(x => x.has), mavg = ml.length ? ml.reduce((s, x) => s + x.kcal, 0) / ml.length : 0;
  const ymax = Math.max(g.kcal * 1.25, ...MD.map(x => x.kcal)), X = i => days.length > 1 ? i / (days.length - 1) * 600 : 0, Y = v => 160 - v / ymax * 150, segs = []; let cur = null;
  MD.forEach((x, i) => { if (!x.has) cur = null; else { if (!cur) segs.push(cur = []); cur.push([X(i), Y(x.kcal)]); } });
  const path = sg => sg.length > 1 ? `M${sg.map(q => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join('L')}` : `M${sg[0][0].toFixed(1)} ${sg[0][1].toFixed(1)}h.01`;
  const chart = ml.length ? `<svg class="trend" viewBox="0 0 600 170" preserveAspectRatio="none" role="img" aria-label="Daily calories this month">${lrDefs(600, 'f')}<line x1="0" x2="600" y1="${Y(g.kcal)}" y2="${Y(g.kcal)}" stroke="#555" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>${segs.map(sg => `<path class="fl2" d="${path(sg)}" fill="none" stroke="url(#fs)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`).join('')}<path class="fl2" d="${MD.map((x, i) => x.has ? `M${X(i).toFixed(1)} ${Y(x.kcal).toFixed(1)}h.01` : '').join('')}" fill="none" stroke="url(#fs)" stroke-width="7" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg><div class="axl"><span>1</span><span>${Math.ceil(days.length / 2)}</span><span>${days.length}</span></div><div class="mu fine">Dashed line = your calorie goal. Days with nothing logged are left blank, not counted as zero.</div>` : '<p class="empty">No meals logged this month yet.</p>';
  const hist = live(data.food.meals).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 40), cell = (l, v) => `<div><b>${v}</b><span>${l}</span></div>`;
  const wdays = D7.filter(x => x.hasW), wavg = wdays.length ? wdays.reduce((s, x) => s + x.ml, 0) / wdays.length / 1000 : 0, T = dayFood(k);
  const split = (nm, v) => `<div class="pr"><div><span>${nm}</span><b>${es ? Math.round(v / es * 100) : 0}% of energy</b></div><div class="pbar"><i style="width:${es ? Math.round(v / es * 100) : 0}%"></i></div></div>`;
  return `<div class="fa">
  <div class="card"><h2>Daily summary ${fDayNav()}</h2><div class="kv ps">${cell('kcal', Math.round(T.kcal))}${cell('protein g', g1(T.p))}${cell('carbs g', g1(T.c))}${cell('fat g', g1(T.f))}${cell('water L', (T.ml / 1000).toFixed(2))}${cell('meals', T.n)}</div></div>
  <div class="card"><h2>Averages <span>7 days to ${dayLabel(k)} \u00b7 ${n} day${n === 1 ? '' : 's'} with meals</span></h2>${n ? `<div class="kv ps">${cell('kcal / day', Math.round(avg('kcal')))}${cell('protein g', g1(avg('p')))}${cell('carbs g', g1(avg('c')))}${cell('fat g', g1(avg('f')))}${cell('water L', wavg.toFixed(2))}</div>` : '<p class="empty">Not enough data yet. Averages use only days you logged.</p>'}</div>
  <div class="card"><h2>Weekly chart <span>kcal \u00b7 full bar = goal</span></h2>${kcalBars(k)}</div>
  <div class="card"><h2>Macro breakdown <span>share of calories \u00b7 7-day average</span></h2>${n ? split('PROTEIN', en.p) + split('CARBS', en.c) + split('FAT', en.f) : '<p class="empty">Log meals to see your split.</p>'}</div>
  <div class="card wide"><h2>Monthly trend ${nav('month', monthName(ui.month))}</h2>${chart}<div class="kv ps">${cell('avg kcal / logged day', ml.length ? Math.round(mavg) : '\u2013')}${cell('days logged', ml.length)}</div></div>
  <div class="card wide"><h2>Meal history <span>latest 40</span></h2><div class="lst tall">${hist.length ? hist.map(m => `<div class="fm"><span class="fmt">${m.at.slice(5, 10)} ${m.at.slice(11)}</span><span class="fmn">${esc(m.name)}<small>${m.type} \u00b7 ${m.qty} \u00d7 ${esc(m.serving || 'serving')}</small></span><span class="fmk">${Math.round(m.kcal * m.qty)}<small>kcal</small></span><span class="fmm">P ${g1(m.p * m.qty)} \u00b7 C ${g1(m.c * m.qty)} \u00b7 F ${g1(m.f * m.qty)}</span><button class="ic" data-f="meal:edit:${m.id}" aria-label="Edit">\u270e</button></div>`).join('') : '<p class="empty">No meals yet.</p>'}</div></div></div>`;
}
function fGoals() {
  const g = data.food.goals, inp = (k, lab, mn, mx, st) => `<label class="sl">${lab}<input name="${k}" type="number" min="${mn}" max="${mx}" step="${st}" value="${g[k]}"></label>`, es = g.protein * 4 + g.carbs * 4 + g.fat * 9;
  return `<div class="card"><h2>Nutrition goals</h2><form id="gf" class="gform" novalidate>${inp('kcal', 'Calories per day (kcal)', 1200, 4500, 50)}${inp('protein', 'Protein (g)', 20, 300, 5)}${inp('carbs', 'Carbohydrates (g)', 50, 600, 5)}${inp('fat', 'Fat (g)', 20, 200, 5)}${inp('water', 'Water (liters)', .5, 6, .25)}
    <div class="act2"><button class="btn">SAVE GOALS</button><button type="button" class="ghost" data-f="goal:reset">Reset to balanced defaults</button></div></form>
    <p class="mu fine">Your macro targets add up to about ${Math.round(es)} kcal${Math.abs(es - g.kcal) > g.kcal * .1 ? `, which differs from your ${g.kcal} kcal goal. That is fine, they are guides, not rules.` : ', in line with your calorie goal.'}</p>
    <p class="mu fine">IMPERIUM does general nutrition tracking. It does not set diet or weight targets, and it is not medical advice. If you want a specific plan, ask a doctor or dietitian.</p></div>`;
}

/* --- meal + food dialogs --- */
const fdlg = $('#fdlg'), ff = $('#ff'), fe = ff.elements, idlg = $('#idlg'), ifm = $('#ifm'), ie = ifm.elements; let fEdit = null, fItem = null;
const guessType = () => { const h = new Date().getHours(); return h < 10 ? 'breakfast' : h < 15 ? 'lunch' : h < 21 ? 'dinner' : 'snack'; };
function ftot() { const q = parseFloat(fe.qty.value) || 0, v = k => (parseFloat(fe[k].value) || 0) * q; $('#ftot').textContent = `Total for ${q || 0} serving${q === 1 ? '' : 's'}: ${Math.round(v('kcal'))} kcal \u00b7 P ${g1(v('p'))} g \u00b7 C ${g1(v('c'))} g \u00b7 F ${g1(v('f'))} g`; }
function fOpenMeal(id, type, preset) {
  const m = id ? data.food.meals.find(x => x.id === id) : null, v = m || { type: type || guessType(), name: '', serving: '', qty: 1, kcal: '', p: '', c: '', f: '', at: atFor(ui.fd), note: '', ...preset };
  fEdit = m ? m.id : null; $('#fdt').textContent = m ? 'Edit meal' : 'Log meal'; $('#ffe').textContent = ''; $('#fdelb').hidden = !m; $('#fhint').textContent = preset ? 'Values are ESTIMATES from the database. Edit them to match what you ate.' : '';
  $('#fooddl').innerHTML = foodList().map(x => `<option value="${esc(x.name)}">`).join('');
  for (const k of ['type', 'name', 'serving', 'qty', 'kcal', 'p', 'c', 'f', 'at', 'note']) fe[k].value = v[k] ?? '';
  ftot(); fdlg.showModal(); paint();
}
ff.addEventListener('input', e => {
  if (e.target.name === 'name') { const it = foodList().find(x => x.name === e.target.value); if (it) { fe.serving.value = it.serving; fe.kcal.value = it.kcal; fe.p.value = it.p; fe.c.value = it.c; fe.f.value = it.f; $('#fhint').textContent = 'Values are ESTIMATES from the database. Edit them to match what you ate.'; } }
  ftot();
});
ff.addEventListener('submit', e => {
  e.preventDefault(); $('#ffe').textContent = ''; const x = {}; ['type', 'name', 'serving', 'qty', 'kcal', 'p', 'c', 'f', 'at', 'note'].forEach(k => x[k] = fe[k].value.trim());
  const n = k => x[k] === '' && 'pcf'.includes(k) ? 0 : parseFloat(x[k]);
  const bad = !x.name ? 'Enter a food name.' : !(n('qty') > 0 && n('qty') <= 50) ? 'Quantity must be between 0.25 and 50.' : [['kcal', 5000], ['p', 500], ['c', 500], ['f', 500]].some(([k, mx]) => !(n(k) >= 0 && n(k) <= mx)) ? 'Calories are required. Calories and nutrients must be numbers of 0 or more, within a sensible range.' : !x.at ? 'Pick a date and time.' : '';
  if (bad) { $('#ffe').textContent = bad; return; }
  const old = data.food.meals.find(m => m.id === fEdit);
  fPut('meals', { ...(old || {}), id: fEdit || rid('m'), type: x.type, name: x.name, serving: x.serving, qty: n('qty'), kcal: n('kcal'), p: n('p'), c: n('c'), f: n('f'), at: x.at, note: x.note, src: old ? old.src : 'manual' }, !old);
  fdlg.close(); ui.fd = x.at.slice(0, 10); render();
});
$('#fcancel').onclick = () => fdlg.close();
$('#fdelb').onclick = () => { if (confirm('Delete this meal?')) { fDel('meals', fEdit); fdlg.close(); render(); } };
function fOpenItem(id) {
  const it = id ? foodList().find(x => x.id === id) : null; fItem = it; $('#idt').textContent = it ? (it.own ? 'Edit your food' : 'Correct estimate') : 'New custom food'; $('#ife').textContent = '';
  ie.cat.innerHTML = FCATS.map(c => `<option>${c}</option>`).join('');
  const v = it || { name: '', cat: 'Staples', serving: '', kcal: '', p: '', c: '', f: '' }; for (const k of ['name', 'cat', 'serving', 'kcal', 'p', 'c', 'f']) ie[k].value = v[k];
  ie.name.readOnly = !!it && !it.own; $('#ireset').hidden = !(it && it.edited); $('#idel').hidden = !(it && it.own);
  $('#idn').textContent = it && !it.own ? `Built-in estimate: ${it.def ? it.def.kcal : it.kcal} kcal per ${it.serving}. Your correction is used everywhere and synced to your other devices.` : 'Values are per one serving.';
  idlg.showModal(); paint();
}
ifm.addEventListener('submit', e => {
  e.preventDefault(); $('#ife').textContent = ''; const v = k => ie[k].value === '' && k !== 'kcal' ? 0 : parseFloat(ie[k].value), name = ie.name.value.trim();
  const bad = !name ? 'Enter a name.' : !ie.serving.value.trim() ? 'Enter a serving size.' : [['kcal', 5000], ['p', 500], ['c', 500], ['f', 500]].some(([k, mx]) => !(v(k) >= 0 && v(k) <= mx)) ? 'Enter numbers for calories, protein, carbs and fat.' : foodList().some(x => x.name.toLowerCase() === name.toLowerCase() && (!fItem || x.id !== fItem.id)) ? `"${name}" already exists in the database.` : '';
  if (bad) { $('#ife').textContent = bad; return; }
  const rec = { id: fItem ? fItem.rid || rid('c') : rid('c'), name, cat: ie.cat.value, serving: ie.serving.value.trim(), kcal: v('kcal'), p: v('p'), c: v('c'), f: v('f') }; if (fItem && !fItem.own) rec.ov = fItem.id;
  fPut('custom', rec, !fItem); idlg.close(); render();
});
$('#icancel').onclick = () => idlg.close();
$('#ireset').onclick = () => { fDel('custom', fItem.rid); idlg.close(); render(); };
$('#idel').onclick = () => { if (confirm(`Delete "${fItem.name}"?`)) { fDel('custom', fItem.rid); idlg.close(); render(); } };

/* --- AI food scanner: only works when YOU connect an image-recognition service. Nothing is analysed locally and nothing is faked. --- */
const SCK = 'imperium-scan'; // kept on this device only (not synced, not exported)
const PROV = { gemini: { name: 'Google Gemini (AI Studio key)', model: 'gemini-flash-latest', base: 'https://generativelanguage.googleapis.com' }, claude: { name: 'Claude (Anthropic API key)', model: 'claude-sonnet-5-5', base: 'https://api.anthropic.com' } };
const scanCfg = () => { try { const c = JSON.parse(localStorage.getItem(SCK)); return c && c.key ? { prov: 'claude', ...c } : null; } catch (e) { return null; } }; // older saved settings were Claude
const SCAN_PROMPT = 'You are a nutrition estimator. Identify the foods visible in this photo. Reply with ONLY a JSON object: {"items":[{"name":string,"serving":string such as "1 cup","qty":number of servings,"kcal":number per serving,"p":protein grams per serving,"c":carbohydrate grams per serving,"f":fat grams per serving}],"notes":string}. These are rough estimates. If no food is visible, reply {"items":[]}.';
async function scLoad(file) {
  if (!file) return; const S = ui.sc; S.items = null; S.err = '';
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas');
    cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k); cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height); S.img = cv.toDataURL('image/jpeg', .82);
  } catch (e) { S.img = ''; S.err = 'That file could not be read as an image.'; }
  render();
}
async function scRun() {
  const cfg = scanCfg(), S = ui.sc; if (!cfg || !S.img || S.busy) return; S.busy = true; S.err = ''; S.items = null; render();
  try {
    const b64 = S.img.split(',')[1], base = cfg.base.replace(/\/+$/, ''); let r, txt;
    if (cfg.prov === 'gemini') { // Google AI Studio key -> Gemini API
      r = await fetch(`${base}/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': cfg.key },
        body: JSON.stringify({ contents: [{ parts: [{ inline_data: { mime_type: 'image/jpeg', data: b64 } }, { text: SCAN_PROMPT }] }], generationConfig: { responseMimeType: 'application/json', temperature: 0.2 } }) });
    } else { // Claude API
      r = await fetch(`${base}/v1/messages`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': cfg.key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: cfg.model, max_tokens: 1200, messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: b64 } }, { type: 'text', text: SCAN_PROMPT }] }] }) });
    }
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error((j.error && j.error.message) || `The service answered with error ${r.status}.`);
    if (cfg.prov === 'gemini') {
      if (j.promptFeedback && j.promptFeedback.blockReason) throw new Error(`Google declined to analyze this photo (${j.promptFeedback.blockReason}). Try a different picture.`);
      txt = arr(j.candidates).map(c => arr(c.content && c.content.parts).map(x => x.text || '').join('')).join('');
    } else txt = arr(j.content).map(x => x.text || '').join('');
    if (!txt.trim()) throw new Error('The service returned no answer. Try again, or use a clearer photo.');
    const o = JSON.parse((txt.match(/\{[\s\S]*\}/) || ['{}'])[0]), num = (v, d) => Number.isFinite(+v) && +v >= 0 ? +v : d;
    S.items = arr(o.items).slice(0, 12).map(x => ({ on: true, name: String(x.name || '').slice(0, 60), serving: String(x.serving || '').slice(0, 40), qty: num(x.qty, 1) || 1, kcal: num(x.kcal, 0), p: num(x.p, 0), c: num(x.c, 0), f: num(x.f, 0) })).filter(x => x.name);
  } catch (e) { S.err = /Failed to fetch|NetworkError|Load failed/i.test(e.message) ? 'Could not reach the image-recognition service. Check your internet connection and the service address.' : e instanceof SyntaxError ? 'The service answered in an unexpected format. Try again.' : e.message; }
  S.busy = false; render();
}
function scAct(a) {
  const S = ui.sc;
  if (a === 'run') scRun();
  else if (a === 'clear') { S.img = ''; S.items = null; S.err = ''; }
  else if (a === 'rm') { localStorage.removeItem(SCK); msg('Image-recognition service disconnected.'); }
  else if (a === 'cfg') {
    const prov = $('#sc-prov').value, key = $('#sc-key').value.trim() || ((scanCfg() || {}).prov === prov ? scanCfg().key : ''), model = $('#sc-model').value.trim() || PROV[prov].model, base = $('#sc-base').value.trim() || PROV[prov].base;
    if (!key || !/^https?:\/\//.test(base)) return msg('Enter your API key and a valid service address.'); localStorage.setItem(SCK, JSON.stringify({ prov, key, model, base })); msg('Saved on this device. The scanner will use this key from now on.');
  } else if (a === 'save') {
    const ok = arr(S.items).filter(x => x.on && String(x.name).trim()), type = $('#sc-type').value; if (!ok.length) return msg('Tick at least one item to save.');
    const bad = ok.find(x => !(parseFloat(x.qty) > 0 && parseFloat(x.kcal) >= 0)); if (bad) return msg(`Check the numbers for "${bad.name}".`);
    ok.forEach(x => fPut('meals', { id: rid('m'), type, name: String(x.name).trim(), serving: x.serving, qty: parseFloat(x.qty), kcal: parseFloat(x.kcal) || 0, p: parseFloat(x.p) || 0, c: parseFloat(x.c) || 0, f: parseFloat(x.f) || 0, at: atFor(ui.fd), note: 'AI photo estimate, reviewed by you', src: 'scan' }, true));
    S.img = ''; S.items = null; ui.fs = 'today'; msg(`${ok.length} item${ok.length > 1 ? 's' : ''} saved.`);
  }
}
function fScan() {
  const cfg = scanCfg(), S = ui.sc, inp = (it, i, k, w = '', t = 'text') => `<input data-k="${k}" type="${t}" ${t === 'number' ? 'step="any" min="0"' : ''} value="${esc(String(it[k]))}" class="${w}" aria-label="${k} for item ${i + 1}">`;
  return `<div class="fs2"><div class="card"><h2>AI food scanner <span class="badge ${cfg ? 'on' : ''}">${cfg ? 'CONNECTED \u00b7 ' + (cfg.prov === 'gemini' ? 'GEMINI' : 'CLAUDE') + ' \u00b7 ' + esc(cfg.model) : 'NOT CONNECTED \u00b7 PHOTO ANALYSIS UNAVAILABLE'}</span></h2>
    <div class="act2"><label class="btn lb">Take photo<input type="file" id="scam" accept="image/*" capture="environment" hidden></label><label class="ghost lb">Upload photo<input type="file" id="sfile" accept="image/*" hidden></label>${S.img ? '<button class="ghost" data-f="sc:clear">Remove photo</button>' : ''}</div>
    ${S.img ? `<img class="scimg" src="${S.img}" alt="Your food photo">` : '<p class="mu fine">Take a picture with your phone camera, or upload one. The photo is only sent when you press Analyze, and it is not stored.</p>'}
    ${cfg ? `<button class="btn" data-f="sc:run" ${S.img && !S.busy ? '' : 'disabled'}>${S.busy ? 'ANALYZING\u2026' : 'ANALYZE PHOTO'}</button>` : '<p class="note">No image-recognition service is connected, so IMPERIUM cannot analyze photos and will not pretend to. You can still keep the photo as a reference and log the meal yourself, or connect a service on the right.</p>'}
    ${S.err ? `<p class="err" role="alert">${esc(S.err)}</p>` : ''}
    ${S.items ? (S.items.length ? `<div class="scres"><div class="mu fine">AI ESTIMATE \u00b7 review and correct every value before saving. Numbers are per one serving.</div><div class="srow hd"><span></span><span>Food</span><span>Serving</span><span>Qty</span><span>kcal</span><span>P g</span><span>C g</span><span>F g</span></div>${S.items.map((it, i) => `<div class="srow" data-i="${i}"><input type="checkbox" data-k="on" ${it.on ? 'checked' : ''} aria-label="Include item ${i + 1}">${inp(it, i, 'name', 'sn')}${inp(it, i, 'serving', 'ss')}${inp(it, i, 'qty', 'sq', 'number')}${inp(it, i, 'kcal', 'sq', 'number')}${inp(it, i, 'p', 'sq', 'number')}${inp(it, i, 'c', 'sq', 'number')}${inp(it, i, 'f', 'sq', 'number')}</div>`).join('')}
      <div class="act2"><select id="sc-type" aria-label="Meal">${MEALS.map(t => `<option ${t === guessType() ? 'selected' : ''}>${t}</option>`).join('')}</select><button class="btn" data-f="sc:save">SAVE SELECTED</button></div></div>` : '<p class="note">No food was detected in this photo. Try a clearer picture, or log the meal manually.</p>') : ''}</div>
  <div class="card"><h2>Connect a service</h2><p class="mu fine">Photo analysis needs a real image-recognition service. Use your own key from Google AI Studio (Gemini) or the Claude API. Save it once and the scanner uses it every time. The key is stored only on this device, is never synced or exported, and is sent only to the service address below. On a free Google plan, Google may use submitted content to improve its products.</p>
    <label class="sl">Service<select id="sc-prov">${Object.entries(PROV).map(([k, v]) => `<option value="${k}" ${(cfg ? cfg.prov : 'gemini') === k ? 'selected' : ''}>${v.name}</option>`).join('')}</select></label>
    <label class="sl">API key<input id="sc-key" type="password" autocomplete="off" placeholder="${cfg ? '\u2022\u2022\u2022\u2022 saved (enter a new one to replace)' : 'paste your key here'}"></label>
    <label class="sl">Model<input id="sc-model" value="${esc(cfg ? cfg.model : PROV.gemini.model)}" autocomplete="off"></label>
    <label class="sl">Service address<input id="sc-base" value="${esc(cfg ? cfg.base : PROV.gemini.base)}" autocomplete="off"></label>
    <div class="act2"><button class="btn" data-f="sc:cfg">Save</button>${cfg ? '<button class="ghost" data-f="sc:rm">Disconnect</button>' : ''}</div></div></div>`;
}
function fAct(s) {
  const [a, b, c] = s.split(':');
  if (a === 'sec') ui.fs = b;
  else if (a === 'day') ui.fd = b === '0' ? TODAY : b[0] === '@' ? b.slice(1) : fmt(addDays(new Date(ui.fd + 'T00:00'), +b));
  else if (a === 'meal') { if (b === 'del') { if (confirm('Delete this meal?')) fDel('meals', c); } else fOpenMeal(b === 'edit' ? c : null, b === 'new' ? c : ''); }
  else if (a === 'db') { if (b === 'add') { const it = foodList().find(x => x.id === c); fOpenMeal(null, '', { name: it.name, serving: it.serving, kcal: it.kcal, p: it.p, c: it.c, f: it.f }); } else fOpenItem(b === 'fix' ? c : null); }
  else if (a === 'cat') ui.fc = b;
  else if (a === 'w') {
    if (b === 'edit') { const w = data.food.water.find(x => x.id === c), v = parseFloat(prompt('Amount in liters', (w.ml / 1000).toFixed(2))); if (v >= .05 && v <= 5) fPut('water', { ...w, ml: Math.round(v * 1000) }); else if (!Number.isNaN(v)) msg('Enter an amount between 0.05 and 5 liters.'); }
    else if (b === 'del') { if (confirm('Delete this water entry?')) fDel('water', c); }
    else fPut('water', { id: rid('w'), ml: +b, at: atFor(ui.fd) }, true);
  }
  else if (a === 'sc') scAct(b);
  else if (a === 'goal') { data.food.goals = { ...GOALS0, u: Date.now() }; save(); msg('Goals reset to balanced defaults.'); }
}

/* ---------- Sync across devices (optional) ----------
   Keeps one copy of your data in YOUR free Firebase Realtime Database (REST API, no extra library).
   Rule: the copy with the newest "updated" time wins. Every change is uploaded; other devices download it live. */
const SYK = 'imperium-sync';
let sy = null; try { sy = JSON.parse(localStorage.getItem(SYK)); } catch (e) {}
let syStat = sy ? 'Connecting\u2026' : 'Not connected', syES = null, syTimer = 0, syBusy = false;
const syUrl = () => `${sy.url.replace(/\/+$/, '')}/sync/${sy.code}.json`;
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
    if (!d) await syPush();
    else if (mine !== theirs) { // food records are merged one by one, so entries made offline on either device are never lost
      const fm = mergeFood(data.food, d.food), diff = JSON.stringify(fm) !== JSON.stringify(normFood(d.food));
      if (useCloud) { d.food = fm; applyRemote(d); if (diff) { data.updated = Date.now(); save(false); await syPush(); } }
      else { data.food = fm; save(false); await syPush(); }
    }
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
    if (!/^https?:\/\/[^\s]+$/.test(url)) return msg('Paste your Firebase database URL (it starts with https://).');
    if (!/^[A-Za-z0-9_-]{20,}$/.test(c)) return msg('The sync code needs at least 20 letters or numbers. Press NEW CODE, or paste the code from your other device.');
    msg(''); sy = { url, code: c }; localStorage.setItem(SYK, JSON.stringify(sy)); syStat = 'Connecting\u2026'; render(); syLive(); syPull(true); return;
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
    <p class="mu fine">Anyone with the link or code can read and change your data, so keep it private. If two devices change things at the same moment while offline, the newest change wins.</p></div>`;
  return `<div class="card"><h2>Sync across devices <span>OFF</span></h2><p class="mu">Keep habits, missions and progress identical on your phone and laptop. It needs a free Firebase Realtime Database.</p>
    <label class="sl">Database URL<input id="sy-url" placeholder="https://your-project-default-rtdb.firebaseio.com" autocomplete="off"></label>
    <label class="sl">Sync code<input id="sy-code" placeholder="press NEW CODE, or paste the code from your other device" autocomplete="off"></label>
    <div class="act2"><button class="ghost" data-sy="new">New code</button><button class="btn" data-sy="on">Connect</button></div></div>`;
}
function syBoot() {
  const m = location.hash.match(/^#sync=(.+)$/); let joined = false;
  if (m) { // opened from "Copy link for another device"
    try { const c = JSON.parse(atob(decodeURIComponent(m[1]))); if (c.url && c.code) { sy = c; localStorage.setItem(SYK, JSON.stringify(c)); joined = true; } } catch (e) {}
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
    ${rem.length ? rem.map(h => `<div class="li two"><span>${esc(h.name)}</span><span class="mu">${h.rt}</span><button class="ghost" data-edit="${h.id}">Edit</button></div>`).join('') : '<p class="empty">No habit has a reminder yet. Turn one on in a habit\u2019s Edit dialog.</p>'}</div>
  <div class="card"><h2>Data</h2><p class="mu">Everything is stored in this browser. Export a backup to keep it safe or move it to another device.</p>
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
  else if (a === 'reset' && confirm('Delete ALL habits and history? Export a backup first. This cannot be undone.')) replace({ habits: [], log: {} });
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
  $('#view').innerHTML = { dashboard, habits, week, missions, goals, food: foodView, month, analytics, focus: focusView, settings }[ui.tab]();
  paint();
}

document.addEventListener('click', e => {
  const t = e.target.closest('[data-tab],[data-nav],[data-edit],[data-del],[data-sel],[data-act],[data-mood],[data-cmd],[data-pv],[data-sy],[data-f],[data-mdel],[data-focus],[data-wd],.cell,.c2,.chip2'); if (!t) return;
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
  else if (d.f) fAct(d.f);
  else if (d.mdel) { if (confirm('Delete this mission?')) { data.missions = data.missions.filter(m => m.id !== d.mdel); save(); } }
  else if (d.focus) focusAct(d.focus);
  else if (d.act) { act(d.act); return; }
  else if (d.edit) { openForm(d.edit); return; }
  else if (d.del) deleteHabit(d.del);
  else if (!t.disabled) toggle(d.id, d.k);
  render();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.mid) { const m = data.missions.find(x => x.id === t.dataset.mid); m.done = t.checked; logAct(`MISSION ${m.done ? 'COMPLETE' : 'REOPENED'} \u00b7 ${m.name}`); save(); render(); }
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
document.addEventListener('input', e => { // food search + scanner review edits (no full redraw, so typing is not interrupted)
  const t = e.target;
  if (t.id === 'fq') { ui.fq = t.value; $('#fdbt').innerHTML = fDbRows(); paint(); }
  const r = t.closest && t.closest('.srow'); if (r && ui.sc.items && t.dataset.k) ui.sc.items[+r.dataset.i][t.dataset.k] = t.type === 'checkbox' ? t.checked : t.value;
});
document.addEventListener('change', e => {
  const t = e.target; if (t.id === 'sfile' || t.id === 'scam') scLoad(t.files[0]);
  if (t.id === 'sc-prov') { const m = $('#sc-model'), b = $('#sc-base'), all = Object.values(PROV); if (all.some(x => x.model === m.value)) m.value = PROV[t.value].model; if (all.some(x => x.base === b.value)) b.value = PROV[t.value].base; }
});
document.addEventListener('submit', e => {
  const f = e.target, x = f.elements;
  if (f.id === 'wf') { e.preventDefault(); const l = parseFloat(x.l.value); if (!(l >= .05 && l <= 5)) return msg('Enter an amount between 0.05 and 5 liters.'); msg(''); fPut('water', { id: rid('w'), ml: Math.round(l * 1000), at: atFor(ui.fd) }, true); render(); return; }
  if (f.id === 'gf') { e.preventDefault(); const v = k => parseFloat(x[k].value), R = { kcal: [1200, 4500], protein: [20, 300], carbs: [50, 600], fat: [20, 200], water: [.5, 6] };
    const bad = Object.keys(R).find(k => !(v(k) >= R[k][0] && v(k) <= R[k][1])); if (bad) return msg(`Please keep ${bad === 'kcal' ? 'calories' : bad} between ${R[bad][0]} and ${R[bad][1]}. IMPERIUM tracks general nutrition and does not set extreme targets.`);
    msg(''); data.food.goals = { kcal: v('kcal'), protein: v('protein'), carbs: v('carbs'), fat: v('fat'), water: v('water'), u: Date.now() }; save(); msg('Goals saved.'); render(); return; }
  if (f.id === 'mf') { e.preventDefault(); const err = addMission(x.n.value, x.p.value, x.t.value, x.d.value || TODAY); msg(err); if (!err) render(); }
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

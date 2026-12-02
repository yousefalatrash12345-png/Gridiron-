'use strict';
{
/* ───────── config ───────── */
const VER = '3';
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/football/';
const STAND = 'https://site.api.espn.com/apis/v2/sports/football/';
const WEB = 'https://site.web.api.espn.com/apis/common/v3/sports/football/';
const WEB3 = 'https://site.api.espn.com/apis/site/v3/sports/football/';
const CORE = 'https://sports.core.api.espn.com/v2/sports/football/leagues/';
const LP = { nfl: 'nfl', cfb: 'college-football' };
const LNAME = { nfl: 'NFL', cfb: 'College' };

const $ = s => document.querySelector(s);
const view = $('#view');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n = v => parseFloat(v) || 0;
const fr = v => String(v ?? '0').split(/[\/-]/).map(x => parseFloat(x) || 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dark = matchMedia('(prefers-color-scheme: dark)');
const store = {
  get(k, d) { try { const v = localStorage.getItem('gr-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('gr-' + k, JSON.stringify(v)); } catch (e) {} }
};
const S = { lg: store.get('lg', 'nfl'), fav: store.get('fav', []), sel: {}, sb: {}, cache: {}, tab: {}, seg: {}, timer: null, gen: 0 };
if (!LP[S.lg]) S.lg = 'nfl';

async function get(u, ttl = 0) {
  const c = S.cache[u];
  if (ttl && c && Date.now() - c.t < ttl) return c.v;
  if (ttl && c && c.p) return c.p;
  const p = fetch(u, { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  if (ttl) S.cache[u] = { ...(c || {}), p };
  try { const v = await p; S.cache[u] = { t: Date.now(), v }; return v; }
  catch (e) { if (S.cache[u]) delete S.cache[u].p; throw e; }
}
const soft = p => p.catch(() => null);

/* ───────── small helpers ───────── */
const fmtTime = d => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const fmtDate = d => d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
const fmtLong = d => d.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
function dayLabel(d) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  const diff = Math.round((x - t) / 864e5);
  return diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : x.toLocaleDateString([], { weekday: 'long' });
}
function lum(hex) { const h = String(hex || '').replace('#', ''); if (h.length < 6) return .5; const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255); return .2126 * r + .7152 * g + .0722 * b; }
function tcol(t) { // team colour usable as a fill behind white text
  const c = (t?.color || '').replace('#', ''), a = (t?.alternateColor || '').replace('#', '');
  if (c && lum(c) < .62 && c !== '000000') return '#' + c;
  if (a && lum(a) < .62) return '#' + a;
  return c ? '#' + c : '#4b5563';
}
function tvis(t) { // team colour that stays visible on the current background (charts, bars)
  const opts = [t?.color, t?.alternateColor].filter(Boolean).map(c => c.replace('#', ''));
  const ok = c => dark.matches ? lum(c) > .18 && lum(c) < .97 : lum(c) < .8 && lum(c) > .03;
  const c = opts.find(ok) || opts[0]; return c ? '#' + c : '#6b7280';
}
function logoUrl(t) {
  let u = t?.logo || t?.logos?.[0]?.href || '';
  if (!u) return '';
  if (dark.matches && /\/teamlogos\/(nfl|ncaa)\/500\//.test(u)) u = u.replace('/500/', '/500-dark/');
  return u;
}
function logo(t, cls = 'lo', light) {
  const u = light ? (t?.logo || t?.logos?.[0]?.href || '') : logoUrl(t);
  if (!u) return `<span class="${cls} fb" style="background:${esc(tcol(t))}">${esc(t?.abbreviation || '')}</span>`;
  return `<img class="${cls}" src="${esc(u)}" data-alt="${esc(t?.logo || t?.logos?.[0]?.href || '')}" alt="" loading="lazy" decoding="async">`;
}
document.addEventListener('error', e => {
  const i = e.target; if (i.tagName !== 'IMG') return;
  if (i.dataset.alt && i.src !== i.dataset.alt) { const a = i.dataset.alt; i.dataset.alt = ''; i.src = a; }
  else i.style.visibility = 'hidden';
}, true);
const short = t => (S.lg === 'nfl' ? t?.shortDisplayName || t?.name : t?.location || t?.shortDisplayName) || t?.abbreviation || '';
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 1800); }
const ICON = {
  back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/></svg>',
  pin: '<svg viewBox="0 0 24 24"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  cal: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>',
  ppl: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6.5 6.5 0 0 0-4-6"/></svg>',
  tv: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="19" height="13" rx="2.5"/><path d="M8 21h8"/></svg>',
  whistle: '<svg viewBox="0 0 24 24"><circle cx="9" cy="14" r="5"/><path d="M12 10l9-4v4l-6 2"/></svg>',
  line: '<svg viewBox="0 0 24 24"><path d="M4 18 9 12l4 3 7-9"/></svg>'
};
const isFav = (lg, id) => S.fav.some(f => f.lg === lg && f.id === String(id));
function toggleFav(lg, t) {
  const id = String(t.id);
  if (isFav(lg, id)) { S.fav = S.fav.filter(f => !(f.lg === lg && f.id === id)); toast('Unfollowed ' + (t.displayName || t.name)); }
  else { S.fav.push({ lg, id, abbr: t.abbreviation, name: t.displayName || t.name, short: t.shortDisplayName || t.location || t.name, logo: t.logo || t.logos?.[0]?.href || '', color: t.color, alternateColor: t.alternateColor }); toast('Following ' + (t.displayName || t.name)); }
  store.set('fav', S.fav);
}

/* ───────── router ───────── */
function parse() {
  const h = location.hash.replace(/^#\/?/, '');
  const p = h.split('/');
  if (p[0] === 'm' && p[2]) return { v: 'match', lg: p[1], id: p[2], tab: p[3] };
  if (p[0] === 't' && p[2]) return { v: 'team', lg: p[1], id: p[2], tab: p[3] };
  if (p[0] === 'p' && p[2]) return { v: 'player', lg: p[1], id: p[2], from: p[3] };
  if (['standings', 'leaders', 'following'].includes(p[0])) return { v: p[0] };
  return { v: 'matches' };
}
function setTab(tab) { const r = parse(); const base = location.hash.split('/').slice(0, 3).join('/'); history.replaceState(null, '', base + '/' + tab); S.tab[r.v] = tab; route(true); }
let lastKey = '';
async function route(keepScroll) {
  const r = parse(); S.r = r; S.gen++;
  if (r.lg && LP[r.lg] && r.lg !== S.lg) { S.lg = r.lg; syncLg(); }
  document.body.classList.toggle('subpage', ['match', 'team', 'player'].includes(r.v));
  document.querySelectorAll('.bnav a').forEach(a => a.classList.toggle('on', a.dataset.nav === (r.v === 'match' || r.v === 'team' || r.v === 'player' ? '' : r.v)));
  const key = r.v + (r.id || '');
  S.pos = S.pos || {};
  let restore = null;
  if (!keepScroll && key !== lastKey) { if (lastKey) S.pos[lastKey] = window.scrollY; restore = S.pos[key] || 0; window.scrollTo(0, 0); }
  lastKey = key;
  clearTimeout(S.timer);
  try {
    if (r.v === 'matches') await vMatches();
    else if (r.v === 'match') await vMatch(r);
    else if (r.v === 'team') await vTeam(r);
    else if (r.v === 'player') await vPlayer(r);
    else if (r.v === 'standings') await vStandings();
    else if (r.v === 'leaders') await vLeaders();
    else if (r.v === 'following') await vFollowing();
    if (restore) requestAnimationFrame(() => window.scrollTo(0, restore));
  } catch (e) {
    console.error(e);
    view.innerHTML = (['match', 'team', 'player'].includes(r.v) ? pageHead('') : '') + `<div class="err">Couldn't load this. Check your connection — it will retry automatically.</div>`;
    S.timer = setTimeout(() => route(true), 10000);
  }
}
function render(gen, html) { if (gen !== S.gen) return false; const y = window.scrollY; view.innerHTML = html; window.scrollTo(0, y); return true; }
function schedule(ms) { clearTimeout(S.timer); S.timer = setTimeout(() => { if (document.hidden) schedule(ms); else route(true); }, ms); }
function syncLg() { document.querySelectorAll('[data-lg]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lg === S.lg)); store.set('lg', S.lg); }
const pageHead = (title, right = '') => `<div class="ph"><button class="ib" data-back aria-label="Back">${ICON.back}</button><div class="t">${esc(title)}</div>${right || '<span class="ib"></span>'}</div>`;

/* ───────── MATCHES ───────── */
function parseEv(e) {
  const c = e.competitions[0];
  const side = h => { const x = c.competitors.find(t => t.homeAway === h); return { t: x.team, id: x.team.id, score: x.score, win: x.winner, rank: x.curatedRank?.current, rec: x.records?.[0]?.summary }; };
  return { id: e.id, date: new Date(e.date), st: e.status, home: side('home'), away: side('away'), sit: c.situation, note: c.notes?.[0]?.headline, tv: c.broadcasts?.[0]?.names?.[0] || c.broadcast };
}
function stCell(g) {
  const t = g.st.type;
  if (t.state === 'in') {
    const half = /half/i.test(t.shortDetail);
    return `<div class="st live"><b><span class="dot"></span>${esc(half ? 'HT' : (g.st.displayClock || ''))}</b>${half ? 'Halftime' : esc(qLabel(g.st.period))}</div>`;
  }
  if (t.state === 'post') return `<div class="st"><b>${/OT/.test(t.shortDetail) ? 'FT/OT' : 'Final'}</b></div>`;
  if (/postponed|canceled|delayed/i.test(t.name)) return `<div class="st"><b>${esc(t.shortDetail)}</b></div>`;
  return `<div class="st"><b>${esc(fmtTime(g.date))}</b>${esc(g.tv || '')}</div>`;
}
const qLabel = q => q > 4 ? 'OT' : ['', '1st', '2nd', '3rd', '4th'][q] || '';
function row(g) {
  const s = g.st.type.state, pre = s === 'pre', post = s === 'post';
  const pos = g.sit?.possession;
  const tm = x => `<div class="tm ${post && !x.win ? 'l' : ''}">${x.rank && x.rank < 26 ? `<span class="rk">${x.rank}</span>` : ''}${logo(x.t)}<span class="n">${esc(short(x.t))}</span>${s === 'in' && pos === x.id ? '<i class="ball" title="Possession"></i>' : ''}${s === 'in' && pos === x.id && g.sit?.isRedZone ? '<span class="rz">RZ</span>' : ''}</div>`;
  const sc = x => `<span class="${post && !x.win ? 'l' : ''}">${pre ? '' : esc(x.score)}</span>`;
  const sit = s === 'in' && g.sit?.downDistanceText ? `<div class="sit">${esc(g.sit.downDistanceText)}</div>` : '';
  return `<a class="m" href="#m/${S.lg}/${esc(g.id)}">${stCell(g)}<div class="tms">${tm(g.away)}${tm(g.home)}</div><div class="sc">${sc(g.away)}${sc(g.home)}</div>${sit}</a>`;
}
async function loadSB(lg, sel) {
  let q = '?limit=400' + (lg === 'cfb' ? '&groups=80' : '');
  if (sel) q += `&seasontype=${sel.type}&week=${sel.week}&dates=${sel.year}`;
  const d = await get(SITE + LP[lg] + '/scoreboard' + q);
  S.sb[lg] = d;
  if (!sel) S.sel[lg] = { type: d.season?.type, week: d.week?.number, year: d.season?.year, cur: true };
  return d;
}
async function vMatches() {
  const gen = S.gen, lg = S.lg;
  if (!S.sb[lg]) view.innerHTML = skeleton();
  const sel = S.sel[lg];
  const d = await loadSB(lg, sel && !sel.cur ? sel : null);
  const evs = (d.events || []).map(parseEv).sort((a, b) => a.date - b.date);
  const live = evs.filter(g => g.st.type.state === 'in');
  let h = strip(d);
  const favIds = new Set(S.fav.filter(f => f.lg === lg).map(f => f.id));
  const mine = evs.filter(g => favIds.has(g.home.id) || favIds.has(g.away.id));
  if (mine.length) h += `<div class="card"><div class="day">${ICON.star.replace('<svg', '<svg style="width:15px;height:15px;fill:var(--gold);stroke:var(--gold)"')} Following</div>${mine.map(row).join('')}</div>`;
  if (live.length) h += `<div class="card"><div class="day" style="color:var(--live)"><span class="dot"></span>Live now <small>${live.length} game${live.length > 1 ? 's' : ''}</small></div>${live.map(row).join('')}</div>`;
  const days = new Map();
  evs.forEach(g => { const k = g.date.toDateString(); if (!days.has(k)) days.set(k, []); days.get(k).push(g); });
  for (const [k, list] of days) {
    const dt = new Date(k);
    h += `<div class="card"><div class="day">${esc(dayLabel(dt))} <small>${esc(dt.toLocaleDateString([], { month: 'long', day: 'numeric' }))}</small></div>${list.map(row).join('')}</div>`;
  }
  if (!evs.length) h += `<div class="card empty">No games this week.</div>`;
  if (!render(gen, h)) return;
  const on = view.querySelector('.strip [aria-pressed=true]');
  if (on) { const st = on.parentNode; st.scrollLeft = on.offsetLeft - st.clientWidth / 2 + on.offsetWidth / 2; }
  schedule(live.length ? 15000 : 60000);
}
function strip(d) {
  const cal = d.leagues?.[0]?.calendar || [];
  const sel = S.sel[S.lg] || {};
  const curType = String(d.season?.type), curWeek = String(d.week?.number);
  const items = [];
  cal.forEach(c => { if (c.value === '1' || c.value === '4') return; (c.entries || []).forEach(e => items.push({ type: c.value, week: e.value, label: c.value === '3' ? (e.alternateLabel || e.label).replace('Wild Card', 'Wild Card') : e.label.replace('Week ', 'Wk '), detail: e.detail || '' })); });
  return `<div class="strip" role="group" aria-label="Week">${items.map(i => `<button data-week="${i.type}-${i.week}" aria-pressed="${i.type === curType && i.week === curWeek}">${esc(i.label)}<span class="d">${esc(i.detail)}</span></button>`).join('')}</div>`;
}
function skeleton() { return `<div class="strip"><button class="sk" style="width:80px;height:46px"></button><button class="sk" style="width:80px"></button><button class="sk" style="width:80px"></button></div>` + [1, 2, 3].map(() => `<div class="card" style="height:150px"><div class="sk" style="height:100%;border-radius:0"></div></div>`).join(''); }

/* ───────── MATCH ───────── */
const M = { rosters: {}, depth: {} };
async function teamAux(lg, tid, year) {
  const ro = soft(get(SITE + LP[lg] + '/teams/' + tid + '/roster', 6e5));
  const dc = lg === 'nfl' && year ? soft(get(CORE + 'nfl/seasons/' + year + '/teams/' + tid + '/depthcharts', 6e5)) : null;
  return { ro: await ro, dc: dc && await dc };
}
function rosterInfo(r) {
  const m = {}; const idx = [];
  (r?.athletes || []).forEach(g => (g.items || [g]).forEach(a => {
    if (!a.id) return;
    m[a.id] = { id: a.id, name: a.displayName, first: a.firstName || '', last: a.lastName || a.displayName, short: a.shortName || a.displayName, jersey: a.jersey, pos: a.position?.abbreviation || '', age: a.age, ht: a.displayHeight, wt: a.displayWeight, exp: a.experience?.years, college: a.college?.shortName || a.college?.name, group: g.position || '', inj: a.injuries?.[0]?.status };
    idx.push(m[a.id]);
  }));
  const coach = r?.coach?.[0] ? `${r.coach[0].firstName} ${r.coach[0].lastName}` : '';
  return { m, idx, coach };
}
S.games = {};
async function loadGame(lg, id, fresh) {
  const c = S.games[id];
  if (c && !fresh && (c.state === 'post' || Date.now() - c._t < 15000)) return c;
  const d = await get(SITE + LP[lg] + '/summary?event=' + id);
  const comp = d.header.competitions[0], yr = d.header.season?.year;
  const aux = await Promise.all(comp.competitors.map(c => teamAux(lg, c.team.id, yr)));
  const G = buildGame(d, lg, aux); G._t = Date.now();
  S.games[id] = G; return G;
}
async function vMatch(r) {
  const gen = S.gen, lg = r.lg;
  if (!view.querySelector('.hero') || S._mid !== r.id) view.innerHTML = pageHead(LNAME[lg]) + `<div class="hero sk" style="height:240px"></div>`;
  S._mid = r.id;
  const G = await loadGame(lg, r.id, true);
  if (gen !== S.gen) return;
  S.G = G; const d = G.d;
  const tabs = G.state === 'pre' ? [['facts', 'Preview'], ['lineup', 'Lineup'], ['table', 'Table']] : [['facts', 'Facts'], ['lineup', 'Lineup'], ['ratings', 'Ratings'], ['stats', 'Stats'], ['table', 'Table']];
  let tab = r.tab && tabs.some(t => t[0] === r.tab) ? r.tab : 'facts';
  let body = '';
  if (tab === 'facts') body = factsTab(G);
  else if (tab === 'lineup') body = lineupTab(G);
  else if (tab === 'ratings') body = ratingsTab(G);
  else if (tab === 'stats') body = statsTab(G);
  else if (tab === 'table') body = await tableTab(G);
  if (gen !== S.gen) return;
  const title = `${LNAME[lg]} · ${d.header.week ? (d.header.season?.type === 3 ? 'Playoffs' : 'Week ' + d.header.week) : ''}`;
  render(gen, pageHead(title) + hero(G, tabs, tab) + body);
  schedule(G.state === 'in' ? 15000 : G.state === 'pre' ? 120000 : 300000);
}

function buildGame(d, lg, aux) {
  const comp = d.header.competitions[0];
  const state = comp.status.type.state;
  const T = comp.competitors.map((c, i) => {
    const ri = rosterInfo(aux[i].ro);
    return { id: c.team.id, side: c.homeAway, team: c.team, abbr: c.team.abbreviation, name: c.team.displayName, short: lg === 'nfl' ? (c.team.name || c.team.shortDisplayName || c.team.abbreviation) : (c.team.location || c.team.abbreviation), color: tcol(c.team), vis: tvis(c.team), score: c.score, win: c.winner, rec: c.record?.[0]?.summary || c.record?.[0]?.displayValue || '', lines: c.linescores || [], ro: ri.m, idx: ri.idx, coach: ri.coach, dc: aux[i].dc, poss: c.possession };
  });
  const A = T.find(t => t.side === 'away'), H = T.find(t => t.side === 'home');
  const byId = Object.fromEntries(T.map(t => [t.id, t]));
  const G = { d, lg, comp, state, T, A, H, byId, P: {}, inj: {}, ment: new Set(), starters: {}, lineup: {} };
  // injuries
  (d.injuries || []).forEach(t => (t.injuries || []).forEach(i => { if (i.athlete?.id) G.inj[i.athlete.id] = { status: i.status, type: i.details?.type || i.type?.description || '', detail: i.details?.detail || '', tid: t.team?.id }; }));
  // box score players
  (d.boxscore?.players || []).forEach(t => (t.statistics || []).forEach(c => (c.athletes || []).forEach(a => {
    const id = a.athlete.id, tid = t.team.id;
    const p = G.P[id] || (G.P[id] = mkP(G, id, tid, a.athlete));
    const o = {}; (c.keys || []).forEach((k, i) => o[k] = a.stats[i]); p.cats[c.name] = o;
    p.tables[c.name] = { labels: c.labels, desc: c.descriptions, vals: a.stats, text: c.text };
  })));
  // play-by-play: mentions, penalties, forced fumbles, run gaps
  const plays = (d.drives?.previous || []).flatMap(x => x.plays || []).concat(d.drives?.current?.plays || []);
  G.plays = plays;
  const abbr = Object.fromEntries(T.map(t => [t.abbr, t.id]));
  const pens = [], ffs = [], runs = [];
  plays.forEach(pl => {
    const tx = pl.text || '';
    for (const m of tx.matchAll(/\b([A-Z][a-z]{0,2})\.\s?((?:St\. |Mc|Mac|O')?[A-Z][A-Za-z'\-]+(?: (?:Jr\.?|Sr\.?|II|III|IV|V)\b)?)/g)) { const r = resolve(G, m[1], m[2]); if (r) G.ment.add(r[0]); }
    for (const m of tx.matchAll(/penalty on ([A-Z]{2,4})-([^,]+),\s*([^,.]+)([^.]*)/gi)) {
      if (/declined|offsetting/i.test(m[3] + m[4])) continue;
      const nm = m[2].trim().match(/^([A-Za-z']+)\.\s?(.+)$/); if (!nm) continue;
      const r = resolve(G, nm[1], nm[2], abbr[m[1].toUpperCase()]); if (r) pens.push([r[0], r[1], m[3].trim()]);
    }
    for (const m of tx.matchAll(/FUMBLES \(([A-Za-z']+)\.\s?([^)]+)\)/g)) { const r = resolve(G, m[1], m[2]); if (r) ffs.push(r); }
    if (/no play/i.test(tx)) return;
    const rm = tx.match(/^(?:\([^)]*\)\s*)?([A-Za-z']+)\.\s?([A-Za-z'\-]+(?: (?:Jr\.|II|III|IV))?) (left end|left tackle|left guard|up the middle|right guard|right tackle|right end)\b/);
    if (rm) { const r = resolve(G, rm[1], rm[2]); const ym = tx.match(/for (-?\d+) yards?/); const y = /no gain/.test(tx) ? 0 : ym ? +ym[1] : null; if (r && y != null) runs.push([r[1], rm[3], y]); }
  });
  pens.forEach(([id, tid, what]) => { const p = G.P[id] || (G.P[id] = mkP(G, id, tid)); if (p) p.pen.push(what); });
  ffs.forEach(([id, tid]) => { const p = G.P[id] || (G.P[id] = mkP(G, id, tid)); if (p) p.ff++; });
  G.played = id => !!(G.P[id] && (Object.keys(G.P[id].cats).length || G.P[id].pen.length || G.P[id].ff)) || G.ment.has(id);
  // lineups
  T.forEach(t => { G.lineup[t.id] = lg === 'nfl' && t.dc ? depthLineup(G, t) : inferredLineup(G, t); });
  rateAll(G, runs);
  return G;
}
function mkP(G, id, tid, ath) {
  const t = G.byId[tid]; const ro = t?.ro[id];
  if (!ro && !ath) return null;
  return { id, tid, name: ath?.displayName || ro?.name, last: ro?.last || (ath?.displayName || '').split(' ').slice(-1)[0], jersey: ath?.jersey || ro?.jersey || '', pos: ro?.pos || '', cats: {}, tables: {}, pen: [], ff: 0, raw: null, r: null, line: '', why: [] };
}
function resolve(G, pre, last, tid) {
  pre = String(pre).toLowerCase(); last = String(last).replace(/\s+(Jr\.?|Sr\.?|II|III|IV|V)$/i, '').trim().toLowerCase();
  const hit = [];
  (tid ? [G.byId[tid]] : G.T).forEach(t => t && t.idx.forEach(r => {
    const rl = String(r.last || '').replace(/\s+(Jr\.?|Sr\.?|II|III|IV|V)$/i, '').toLowerCase();
    if (rl === last && String(r.first || r.name).toLowerCase().startsWith(pre)) hit.push([r.id, t.id]);
  }));
  return hit.length === 1 ? hit[0] : null;
}
const OUT = ['Out', 'Injured Reserve', 'Suspended', 'Physically Unable to Perform', 'Non-Football Injury'];
const OLK = ['lt', 'lg', 'c', 'rg', 'rt'];
function depthLineup(G, t) {
  const items = t.dc?.items || [];
  const conv = it => Object.entries(it.positions || {}).map(([k, v]) => ({ k, abbr: v.position?.abbreviation || k.toUpperCase(), ath: (v.athletes || []).slice().sort((a, b) => a.rank - b.rank).map(a => (a.athlete?.$ref || '').match(/athletes\/(\d+)/)?.[1]).filter(Boolean) }));
  const off = items.find(i => i.positions?.qb), st = items.find(i => i.positions?.pk || i.positions?.p), def = items.find(i => i !== off && i !== st);
  const U = { off: off ? conv(off) : [], def: def ? conv(def) : [], st: st ? conv(st) : [], offName: off?.name || '', defName: def?.name || '' };
  const live = G.state !== 'pre';
  const out = id => OUT.includes(G.inj[id]?.status) || (t.ro[id]?.inj && OUT.includes(t.ro[id].inj));
  const starters = { off: [], def: [], st: [] }, used = new Set(), bench = [];
  ['off', 'def', 'st'].forEach(u => {
    U[u].forEach(pos => {
      const nn = pos.k === 'wr' ? 3 : (u === 'def' && pos.k === 'nb') ? 0 : 1;
      const cands = pos.ath.filter(id => !used.has(id) || u === 'st');
      let pick = [];
      if (u === 'st') {
        if (pos.k === 'h') return;
        const cat = { pk: 'kicking', p: 'punting', kr: 'kickReturns', pr: 'puntReturns' }[pos.k];
        const did = live && cat ? Object.values(G.P).filter(p => p.tid === t.id && p.cats[cat]).sort((x, y) => n(Object.values(y.cats[cat])[0]) - n(Object.values(x.cats[cat])[0]))[0] : null;
        pick = did ? [did.id] : cands.filter(id => !out(id)).slice(0, 1);
      }
      else if (!live) pick = cands.filter(id => !out(id)).slice(0, nn);
      else if (OLK.includes(pos.k)) {
        const ok = cands.filter(id => !out(id) || G.played(id));
        const first = ok[0];
        const sub = first && !G.played(first) && G.inj[first] ? ok.find(id => G.played(id)) : null;
        pick = (sub ? [sub] : ok.slice(0, 1));
      } else {
        const pl = cands.filter(id => G.played(id));
        pick = pl.slice(0, nn);
        for (const id of cands) { if (pick.length >= nn) break; if (!pick.includes(id) && !out(id)) pick.push(id); }
        pick = pick.sort((a, b) => cands.indexOf(a) - cands.indexOf(b));
      }
      pick.forEach((id, i) => { if (u !== 'st') used.add(id); starters[u].push({ k: pos.k === 'wr' ? 'wr' + (i + 1) : pos.k, abbr: pos.abbr, id }); });
      pos.ath.forEach(id => { if (!pick.includes(id)) bench.push({ u, abbr: pos.abbr, id }); });
    });
  });
  for (const u of ['off', 'def']) { const drop = u === 'off' ? ['fb', 'hb', 'wr3', 'te2'] : ['nb']; while (starters[u].length > 11) { const dk = drop.find(k => starters[u].some(s => s.k === k)); const i = dk ? starters[u].findIndex(s => s.k === dk) : -1; const j = i >= 0 ? i : starters[u].length - 1; const [x] = starters[u].splice(j, 1); bench.unshift({ u, abbr: x.abbr, id: x.id }); } }
  const benchU = []; const seen = new Set(starters.off.concat(starters.def).map(s => s.id));
  bench.forEach(b => { if (!seen.has(b.id) && b.u !== 'st') { seen.add(b.id); benchU.push(b); } });
  return { kind: 'depth', starters, bench: benchU, names: { off: U.offName, def: U.defName }, out };
}
const POSG = { qb: ['QB'], rb: ['RB', 'HB', 'FB'], wr: ['WR'], te: ['TE'], dl: ['DE', 'DT', 'DL', 'NT', 'EDGE'], lb: ['LB', 'OLB', 'ILB', 'MLB'], cb: ['CB'], s: ['S', 'FS', 'SS', 'SAF'], db: ['DB'] };
function inferredLineup(G, t) {
  const ps = Object.values(G.P).filter(p => p.tid === t.id);
  const posOf = p => p.pos || '';
  const by = (arr, f) => arr.slice().sort((a, b) => f(b) - f(a));
  const used = new Set(), take = (arr, k) => arr.filter(p => !used.has(p.id)).slice(0, k).map(p => (used.add(p.id), p));
  const qb = take(by(ps.filter(p => p.cats.passing), p => fr(p.cats.passing['completions/passingAttempts'])[1]), 1);
  const rb = take(by(ps.filter(p => p.cats.rushing && (POSG.rb.includes(posOf(p)) || !posOf(p))), p => n(p.cats.rushing.rushingAttempts)), 1);
  const tgt = p => n(p.cats.receiving?.receivingTargets) || n(p.cats.receiving?.receptions);
  const wr = take(by(ps.filter(p => p.cats.receiving && posOf(p) === 'WR'), tgt), 3);
  const te = take(by(ps.filter(p => p.cats.receiving && posOf(p) === 'TE'), tgt), 1);
  const fillWr = take(by(ps.filter(p => p.cats.receiving), tgt), 3 - wr.length);
  const tk = p => n(p.cats.defensive?.totalTackles) + 2 * n(p.cats.defensive?.sacks) + n(p.cats.defensive?.passesDefended);
  const dps = ps.filter(p => p.cats.defensive || p.cats.interceptions);
  const dl = take(by(dps.filter(p => POSG.dl.includes(posOf(p))), tk), 4);
  const lb = take(by(dps.filter(p => POSG.lb.includes(posOf(p))), tk), 3);
  const cb = take(by(dps.filter(p => POSG.cb.includes(posOf(p))), tk), 2);
  const sf = take(by(dps.filter(p => POSG.s.includes(posOf(p)) || POSG.db.includes(posOf(p))), tk), 4 - cb.length > 2 ? 2 + (2 - cb.length) : 2);
  const rest = take(by(dps, tk), 11 - dl.length - lb.length - cb.length - sf.length);
  const starters = { off: [], def: [], st: [] };
  qb.forEach(p => starters.off.push({ k: 'qb', abbr: 'QB', id: p.id }));
  rb.forEach(p => starters.off.push({ k: 'rb', abbr: 'RB', id: p.id }));
  wr.concat(fillWr).forEach((p, i) => starters.off.push({ k: 'wr' + (i + 1), abbr: 'WR', id: p.id }));
  te.forEach(p => starters.off.push({ k: 'te', abbr: 'TE', id: p.id }));
  ['lde', 'ldt', 'rdt', 'rde'].forEach((k, i) => dl[i] && starters.def.push({ k, abbr: 'DL', id: dl[i].id }));
  ['wlb', 'mlb', 'slb'].forEach((k, i) => lb[i] && starters.def.push({ k, abbr: 'LB', id: lb[i].id }));
  ['lcb', 'rcb'].forEach((k, i) => cb[i] && starters.def.push({ k, abbr: 'CB', id: cb[i].id }));
  const dbk = ['ss', 'fs', 'nb', 'lcb2'];
  sf.forEach((p, i) => starters.def.push({ k: cb.length < 2 && i >= 2 ? (cb.length === 0 ? ['lcb', 'rcb'][i - 2] : 'rcb') : dbk[i], abbr: 'S', id: p.id }));
  rest.forEach((p, i) => starters.def.push({ k: 'x' + i, abbr: p.pos || 'DEF', id: p.id }));
  ps.filter(p => p.cats.kicking).slice(0, 1).forEach(p => starters.st.push({ k: 'pk', abbr: 'K', id: p.id }));
  ps.filter(p => p.cats.punting).slice(0, 1).forEach(p => starters.st.push({ k: 'p', abbr: 'P', id: p.id }));
  ps.filter(p => p.cats.kickReturns).slice(0, 1).forEach(p => starters.st.push({ k: 'kr', abbr: 'KR', id: p.id }));
  ps.filter(p => p.cats.puntReturns).slice(0, 1).forEach(p => starters.st.push({ k: 'pr', abbr: 'PR', id: p.id }));
  const sIds = new Set([...starters.off, ...starters.def].map(s => s.id));
  const bench = ps.filter(p => !sIds.has(p.id) && Object.keys(p.cats).length).map(p => ({ u: p.cats.defensive ? 'def' : 'off', abbr: p.pos || '', id: p.id }));
  return { kind: 'inferred', starters, bench, names: { off: '', def: '' }, out: () => false };
}

/* ratings: Gridiron's own 0–10 model from box score + play-by-play */
function baseRate(p) {
  const c = p.cats; let r = 6, w = [];
  const add = (v, why) => { r += v; if (Math.abs(v) >= .05) w.push([why, v]); };
  if (c.passing) { const x = c.passing, [cm, at] = fr(x['completions/passingAttempts']), sk = fr(x['sacks-sackYardsLost'])[0];
    if (at) { add((n(x.passingYards) - at * 6.5) * .012, 'Passing yards vs expected'); add(n(x.passingTouchdowns) * .45, 'Passing TDs'); add(-n(x.interceptions) * .7, 'Interceptions'); add(-sk * .12, 'Sacks taken'); add((cm / at - .64) * 1.5, 'Completion %'); } }
  if (c.rushing && n(c.rushing.rushingAttempts)) { const x = c.rushing, car = n(x.rushingAttempts), y = n(x.rushingYards); add((y - car * 4.2) * .02 + y * .006, 'Rushing yards'); add(n(x.rushingTouchdowns) * .4, 'Rushing TDs'); }
  if (c.receiving) { const x = c.receiving, rec = n(x.receptions); add(n(x.receivingYards) * .012 + rec * .05, 'Receiving'); add(n(x.receivingTouchdowns) * .4, 'Receiving TDs'); add(-Math.max(0, n(x.receivingTargets) - rec) * .08, 'Incompletions when targeted'); }
  if (c.fumbles) { add(-(n(c.fumbles.fumbles) * .25 + n(c.fumbles.fumblesLost) * .45), 'Fumbles'); add(n(c.fumbles.fumblesRecovered) * .4, 'Fumble recoveries'); }
  if (c.defensive) { const x = c.defensive; add(n(x.totalTackles) * .08, 'Tackles'); add(n(x.sacks) * .6, 'Sacks'); add(n(x.tacklesForLoss) * .3, 'Tackles for loss'); add(n(x.passesDefended) * .3, 'Passes defended'); add(n(x.QBHits) * .15, 'QB hits'); add(n(x.defensiveTouchdowns), 'Defensive TD'); }
  if (c.interceptions) { add(n(c.interceptions.interceptions), 'Interceptions'); add(n(c.interceptions.interceptionTouchdowns), 'Pick-six'); }
  if (c.kickReturns) { const x = c.kickReturns; add((n(x.kickReturnYards) - n(x.kickReturns) * 22) * .008, 'Kick returns'); add(n(x.kickReturnTouchdowns), 'Return TD'); }
  if (c.puntReturns) { const x = c.puntReturns; add(n(x.puntReturnYards) * .01, 'Punt returns'); add(n(x.puntReturnTouchdowns), 'Return TD'); }
  if (c.kicking) { const x = c.kicking, [fm, fa] = fr(x['fieldGoalsMade/fieldGoalAttempts']), [xm, xa] = fr(x['extraPointsMade/extraPointAttempts']); add(fm * .3, 'Field goals made'); add(-(fa - fm) * .6, 'Missed field goals'); add(-(xa - xm) * .3, 'Missed extra points'); if (n(x.longFieldGoalMade) >= 50) add(.2, '50+ yard field goal'); }
  if (c.punting) { const x = c.punting, no = n(x.punts); add((n(x.grossAvgPuntYards) - 44) * .04 * no, 'Punt distance'); add(n(x.puntsInside20) * .12, 'Punts inside 20'); add(-n(x.touchbacks) * .1, 'Touchbacks'); }
  return { r, w };
}
const fin = r => Math.round(clamp(r > 8 ? 8 + (r - 8) * .6 : r, 3, 10) * 10) / 10;
const GAP = { 'left end': [['lt', .7]], 'left tackle': [['lt', 1], ['lg', .5]], 'left guard': [['lg', 1], ['c', .5], ['lt', .3]], 'up the middle': [['c', 1], ['lg', .5], ['rg', .5]], 'right guard': [['rg', 1], ['c', .5], ['rt', .3]], 'right tackle': [['rt', 1], ['rg', .5]], 'right end': [['rt', .7]] };
function rateAll(G, runs) {
  if (G.state === 'pre') return;
  const tm = {}; (G.d.boxscore?.teams || []).forEach(t => { const m = {}; (t.statistics || []).forEach(x => m[x.name] = x.displayValue); tm[t.team.id] = m; });
  const opp = id => G.T.find(t => t.id !== id).id;
  G.T.forEach(t => {
    const L = G.lineup[t.id], m = tm[t.id] || {}, om = tm[opp(t.id)] || {};
    const offAdj = m.yardsPerPlay ? clamp((n(m.yardsPerPlay) - 5.3) * .3, -.6, .6) : 0;
    const defAdj = om.yardsPerPlay ? clamp((5.3 - n(om.yardsPerPlay)) * .35 + n(om.turnovers) * .1, -.7, .7) : 0;
    const sideOf = {}; L.starters.off.forEach(s => sideOf[s.id] = 'off'); L.starters.def.forEach(s => sideOf[s.id] = 'def');
    // O-line
    const ol = {}; L.starters.off.filter(s => OLK.includes(s.k)).forEach(s => ol[s.k] = { id: s.id, v: 0, car: 0, yds: 0 });
    runs.filter(x => x[0] === t.id).forEach(([, gap, y]) => GAP[gap].forEach(([k, w], i) => { const o = ol[k]; if (!o) return; o.v += (Math.min(y, 20) - 4) * w; if (i === 0) { o.car++; o.yds += y; } }));
    const sk = fr(m.sacksYardsLost)[0];
    const oqh = n((G.d.boxscore?.players || []).find(x => x.team.id === opp(t.id))?.statistics?.find(c => c.name === 'defensive')?.totals?.[5]);
    const ypc = n(m.yardsPerRushAttempt);
    Object.values(ol).forEach(o => {
      const p = G.P[o.id] || (G.P[o.id] = mkP(G, o.id, t.id)); if (!p) return;
      const w = [];
      const a1 = clamp(o.v * .03, -1.2, 1.2); w.push(['Run blocking through his gap', a1]);
      w.push(sk ? ['Sacks allowed by the line', -sk * .12] : ['Clean pocket: no sacks allowed', .2]); w.push(['QB hits allowed by the line', -oqh * .03]);
      if (ypc) w.push(['Team rushing average', (ypc - 4.3) * .25]);
      if (Math.abs(offAdj) >= .05) w.push(['Offensive unit performance', offAdj]);
      p.raw = 6.1 + w.reduce((s, x) => s + x[1], 0); p.why = w; p.ol = { car: o.car, yds: o.yds, sk, qh: oqh };
      p.line = `${o.car} run${o.car === 1 ? '' : 's'} behind him for ${o.yds} yds · line allowed ${sk} sack${sk === 1 ? '' : 's'}`;
    });
    L.starters.st.forEach(s => { if (s.k === 'ls' && G.ment.has(s.id) && !G.P[s.id]) { const p = mkP(G, s.id, t.id); if (p) { p.raw = 6.0; p.why = [['Long snapper: clean snaps, no stats recorded', 0]]; p.line = 'Long snapper'; G.P[s.id] = p; } } });
    Object.values(G.P).filter(p => p.tid === t.id).forEach(p => {
      if (!p.ol && Object.keys(p.cats).length) { const b = baseRate(p); p.raw = b.r; p.why = b.w; p.line = statLine(p); }
      const side = sideOf[p.id] || (p.cats.defensive || p.cats.interceptions ? 'def' : (p.cats.passing || p.cats.rushing || p.cats.receiving || p.ol) ? 'off' : null);
      const adj = side === 'def' ? defAdj : side === 'off' ? offAdj : 0;
      if (p.raw == null && (sideOf[p.id] || G.played(p.id))) { p.raw = 5.8; p.why = [['Played, no individual stats', -.2]]; p.line = sideOf[p.id] ? 'Starter · no box-score stats' : 'Appeared in the play-by-play'; p.unitOnly = true; }
      if (p.raw == null) return;
      const ua = p.ol ? 0 : p.unitOnly ? adj : adj * .4; if (Math.abs(ua) >= .05) { p.raw += ua; p.why.push([side === 'def' ? 'Defensive unit performance' : 'Offensive unit performance', ua]); }
      if (p.pen.length) { p.raw -= p.pen.length * .35; p.why.push(['Penalties: ' + p.pen.join(', '), -p.pen.length * .35]); p.line += (p.line ? ' · ' : '') + p.pen.length + ' penalt' + (p.pen.length > 1 ? 'ies' : 'y'); }
      if (p.ff) { p.raw += p.ff * .5; p.why.push(['Forced fumbles', p.ff * .5]); p.line += (p.line ? ' · ' : '') + p.ff + ' forced fumble' + (p.ff > 1 ? 's' : ''); }
      p.r = fin(p.raw);
    });
    // make sure every starter object exists even if roster lookup failed
    [...L.starters.off, ...L.starters.def].forEach(s => { if (!G.P[s.id]) { const p = mkP(G, s.id, t.id); if (p) { p.r = fin(5.8 + (s.k && OLK.includes(s.k) ? offAdj : 0)); p.line = 'Starter'; G.P[s.id] = p; } } });
  });
  const all = Object.values(G.P).filter(p => p.r != null);
  G.potm = all.sort((a, b) => b.r - a.r)[0];
}
function statLine(p) {
  const c = p.cats, o = [];
  if (c.passing) { const x = c.passing; o.push(`${x['completions/passingAttempts']}, ${x.passingYards} yds${+x.passingTouchdowns ? ', ' + x.passingTouchdowns + ' TD' : ''}${+x.interceptions ? ', ' + x.interceptions + ' INT' : ''}`); }
  if (c.rushing && n(c.rushing.rushingAttempts)) o.push(`${c.rushing.rushingAttempts} car, ${c.rushing.rushingYards} yds${+c.rushing.rushingTouchdowns ? ', ' + c.rushing.rushingTouchdowns + ' TD' : ''}`);
  if (c.receiving) o.push(`${c.receiving.receptions}/${c.receiving.receivingTargets ?? c.receiving.receptions} rec, ${c.receiving.receivingYards} yds${+c.receiving.receivingTouchdowns ? ', ' + c.receiving.receivingTouchdowns + ' TD' : ''}`);
  if (c.defensive) { const x = c.defensive; o.push([`${x.totalTackles} tkl`, +x.sacks ? x.sacks + ' sack' + (+x.sacks === 1 ? '' : 's') : '', +x.tacklesForLoss ? x.tacklesForLoss + ' TFL' : '', +x.passesDefended ? x.passesDefended + ' PD' : '', +x.QBHits ? x.QBHits + ' QB hit' + (+x.QBHits === 1 ? '' : 's') : ''].filter(Boolean).join(', ')); }
  if (c.interceptions && n(c.interceptions.interceptions)) o.push(`${c.interceptions.interceptions} INT`);
  if (c.kicking) o.push(`FG ${c.kicking['fieldGoalsMade/fieldGoalAttempts']}, XP ${c.kicking['extraPointsMade/extraPointAttempts']}`);
  if (c.punting) o.push(`${c.punting.punts} punt${+c.punting.punts === 1 ? '' : 's'}, ${c.punting.grossAvgPuntYards} avg`);
  if (c.kickReturns) o.push(`${c.kickReturns.kickReturns} KR, ${c.kickReturns.kickReturnYards} yds`);
  if (c.puntReturns && n(c.puntReturns.puntReturns)) o.push(`${c.puntReturns.puntReturns} PR, ${c.puntReturns.puntReturnYards} yds`);
  if (c.fumbles && n(c.fumbles.fumblesLost)) o.push(`${c.fumbles.fumblesLost} fumble lost`);
  return o.join(' · ');
}
const rcol = r => r == null ? '' : r >= 8.5 ? 'var(--r-elite)' : r >= 7 ? 'var(--r-good)' : r >= 6 ? 'var(--r-ok)' : 'var(--r-bad)';
const badge = (r, star) => r == null ? '<span class="rt na">–</span>' : `<span class="rt${star ? ' star' : ''}" style="background:${rcol(r)}">${r.toFixed(1)}</span>`;
const jn = (num, col) => `<span class="jn" style="background:${esc(col)}">${esc(num || '')}</span>`;
function injPill(G, id) {
  const s = G.inj[id]?.status; if (!s) return '';
  const k = /out|reserve|suspend/i.test(s) ? 'O' : /doubt/i.test(s) ? 'D' : /question/i.test(s) ? 'Q' : s[0];
  return `<span class="inj ${k === 'Q' ? 'q' : ''}" title="${esc(s)}">${esc(k === 'O' && /reserve/i.test(s) ? 'IR' : k)}</span>`;
}

/* hero */
function hero(G, tabs, tab) {
  const { A, H, comp, state } = G;
  const st = comp.status.type, when = new Date(comp.date);
  const tm = t => `<a class="tm" href="#t/${G.lg}/${esc(t.id)}">${logo(t.team)}<span class="nm">${esc(t.short)}</span><span class="rec">${esc(t.rec)}</span></a>`;
  let mid;
  if (state === 'pre') mid = `<div class="ko">${esc(fmtTime(when))}</div><div class="hst">${esc(fmtDate(when))}</div>`;
  else {
    const lA = state === 'post' && !A.win, lH = state === 'post' && !H.win;
    const half = /half/i.test(st.shortDetail);
    mid = `<div class="big"><span class="${lA ? 'l' : ''}">${esc(A.score)}</span><span class="sep">-</span><span class="${lH ? 'l' : ''}">${esc(H.score)}</span></div><div class="hst ${state === 'in' ? 'live' : ''}">${state === 'in' ? '<span class="dot"></span>' : ''}${esc(state === 'in' ? (half ? 'Halftime' : `${qLabel(comp.status.period)} · ${comp.status.displayClock}`) : st.shortDetail)}</div>`;
  }
  // scorers
  let sc = '';
  const sp = G.d.scoringPlays || [];
  if (sp.length) {
    const col = tid => { const lst = {}; sp.filter(p => p.team?.id === tid).forEach(p => { const who = scorer(p); const k = who + ' ' + p.type?.abbreviation; (lst[k] = lst[k] || { who, ab: p.type?.abbreviation, q: [] }).q.push('Q' + p.period?.number); }); return Object.values(lst).map(x => `${esc(x.who)} ${esc(x.ab === 'TD' ? '' : x.ab)}${x.q.length > 1 ? ' ×' + x.q.length : ''}`.trim()).join('<br>'); };
    sc = `<div class="scorers"><div>${col(A.id)}</div><div>${col(H.id)}</div></div>`;
  }
  const meta = G.comp.notes?.[0]?.headline || G.d.header?.gameNote || (G.d.gameInfo?.venue?.fullName || '');
  return `<div class="hero"><div class="meta">${esc(meta)}</div><div class="sb">${tm(A)}<div class="mid">${mid}</div>${tm(H)}</div>${sc}
  <div class="tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-tab="${k}" aria-pressed="${k === tab}">${l}</button>`).join('')}</div></div>`;
}
function playShort(p) {
  let t = (p.text || '').replace(/\s*\([^)]*\)\s*$/, '');
  const who = scorer(p); const i = t.indexOf(who); if (i >= 0) t = t.slice(i + who.length);
  t = t.replace(/^\s*(Jr\.|Sr\.|II|III|IV)\s*/, '').trim();
  t = t.replace(/(\d+) Yd /i, '$1-yd ').replace(/Yd/g, 'yd').replace(/Field Goal/i, 'field goal').replace(/ Rush/i, ' run').replace(/ pass from ([A-Z][a-z']*) ([A-Z])/i, ' pass from $1 $2');
  const pat = (p.text || '').match(/\(([^)]*)\)\s*$/)?.[1] || '';
  const extra = /two-point|2pt/i.test(pat) ? (/fail|no good/i.test(pat) ? ' · 2-pt failed' : ' · 2-pt good') : /kick\b/i.test(pat) && /fail|missed|no good|blocked/i.test(pat) ? ' · PAT missed' : '';
  return (t || p.type?.text || '') + extra;
}
function scorer(p) {
  const t = p.text || ''; const m = t.match(/^(.+?) \d+ (?:Yd|Yard|yd)/); if (m) return m[1].split(' ').slice(-1)[0] === 'Jr.' ? m[1].split(' ').slice(-2).join(' ') : m[1].split(' ').slice(-1)[0];
  const m2 = t.match(/^([A-Z][\w'.-]+(?: [A-Z][\w'.-]+)+)/); return m2 ? m2[1].split(' ').slice(-1)[0] : (p.type?.text || '');
}

/* facts tab */
function factsTab(G) {
  const { A, H, state, d } = G;
  let h = '';
  // live situation
  if (state === 'in') {
    const cur = d.drives?.current; const lp = cur?.plays?.[cur.plays.length - 1];
    const sit = G.comp.situation || {};
    if (cur || lp) h += `<div class="card"><div class="hd"><span class="dot"></span>Live <span class="sp"></span><small>${esc(cur?.team?.abbreviation ? cur.team.abbreviation + ' drive' : '')}</small></div><div class="pad">${cur?.description ? `<div style="font-weight:600;margin-bottom:4px">${esc(cur.description)}</div>` : ''}${lp ? `<div style="color:var(--mute);font-size:13.5px">${esc(lp.text)}</div>` : ''}</div></div>`;
  }
  // win probability
  const wp = d.winprobability || [];
  if (wp.length > 3) h += momentum(G, wp);
  else {
    let hp = null; if (d.predictor?.homeTeam?.gameProjection) hp = n(d.predictor.homeTeam.gameProjection) / 100;
    if (hp != null && state !== 'post') h += `<div class="card"><div class="hd">Win probability</div><div class="pad"><div class="wpbar"><i style="flex:${1 - hp};background:${A.vis}"></i><i style="flex:${hp};background:${H.vis}"></i></div><div class="wpl"><span>${esc(A.abbr)} ${Math.round((1 - hp) * 100)}%</span><span>${esc(H.abbr)} ${Math.round(hp * 100)}%</span></div></div></div>`;
  }
  // odds
  const pc = d.pickcenter?.[0];
  if (state === 'pre' && pc && (pc.details || pc.overUnder)) h += `<div class="card"><div class="hd">Betting lines <span class="sp"></span><small>${esc(pc.provider?.name || '')}</small></div><div class="kv" style="grid-template-columns:1fr 1fr"><div><b>${esc(pc.details || '—')}</b><span>Spread</span></div><div><b>${esc(pc.overUnder ?? '—')}</b><span>Over/under</span></div></div></div>`;
  // top players
  if (state !== 'pre') {
    const top = Object.values(G.P).filter(p => p.r != null).sort((a, b) => b.r - a.r).slice(0, 3);
    if (top.length) h += `<div class="card"><div class="hd">Top rated <span class="sp"></span><button class="more" data-tab="ratings" style="color:var(--brand);font-size:13px;font-weight:600">All ratings ›</button></div>${top.map(p => prow(G, p, true)).join('')}</div>`;
  }
  // scoring timeline
  const sp = d.scoringPlays || [];
  if (sp.length) {
    let q = 0; let tl = '';
    sp.forEach(p => {
      const pq = p.period?.number;
      if (pq !== q) { q = pq; tl += `<div class="qh">${pq > 4 ? 'Overtime' : qLabel(pq) + ' quarter'}</div>`; }
      const isA = p.team?.id === A.id, t = isA ? A : H;
      const tag = `<span class="tag" style="background:${t.color}">${esc(p.type?.abbreviation || '')}</span>`;
      const who = `<span><span class="who">${esc(scorer(p))}</span><span class="how">${esc(playShort(p))}</span></span>`;
      tl += `<div class="ev"><div class="side">${isA ? tag + who : ''}</div><div class="cs">${esc(p.awayScore)} - ${esc(p.homeScore)}<small>${esc(p.clock?.displayValue || '')}</small></div><div class="side r">${!isA ? tag + who : ''}</div></div>`;
    });
    h += `<div class="card"><div class="hd">Scoring</div>${tl}<div style="height:8px"></div></div>`;
  }
  // line score
  if (state !== 'pre' && H.lines.length) {
    const qs = [...Array(Math.max(H.lines.length, 4)).keys()];
    h += `<div class="card"><div class="tw"><table><thead><tr><th class="tl">Team</th>${qs.map(i => `<th>${i < 4 ? 'Q' + (i + 1) : 'OT'}</th>`).join('')}<th>T</th></tr></thead><tbody>${[A, H].map(t => `<tr><td class="nm"><span class="tt">${logo(t.team)}<span>${esc(t.abbr)}</span></span></td>${qs.map(i => `<td>${esc(t.lines[i]?.displayValue ?? '')}</td>`).join('')}<td><b>${esc(t.score)}</b></td></tr>`).join('')}</tbody></table></div></div>`;
  }
  // game info
  const gi = d.gameInfo || {}, v = gi.venue;
  const when = new Date(G.comp.date);
  const tv = (G.comp.broadcasts || []).map(b => b.media?.shortName || b.names?.join(', ')).filter(Boolean).join(', ') || (d.broadcasts || []).map(b => b.media?.shortName).filter(Boolean).join(', ');
  const ref = (gi.officials || []).find(o => /referee/i.test(o.position?.name || o.position?.displayName || '')) || gi.officials?.[0];
  h += `<div class="card"><div class="hd">Match info</div>
  <div class="ir">${ICON.cal}<span>${esc(fmtLong(when))}</span><small>${esc(fmtTime(when))}</small></div>
  ${v ? `<div class="ir">${ICON.pin}<span>${esc(v.fullName)}</span><small>${esc([v.address?.city, v.address?.state].filter(Boolean).join(', '))}</small></div>` : ''}
  ${gi.attendance ? `<div class="ir">${ICON.ppl}<span>Attendance</span><small>${Number(gi.attendance).toLocaleString()}</small></div>` : ''}
  ${tv ? `<div class="ir">${ICON.tv}<span>Broadcast</span><small>${esc(tv)}</small></div>` : ''}
  ${ref ? `<div class="ir">${ICON.whistle}<span>Referee</span><small>${esc(ref.displayName || ref.fullName)}</small></div>` : ''}
  </div>`;
  if (state === 'pre') h += injuriesCard(G);
  return h;
}
function momentum(G, wp) {
  const { A, H } = G;
  const per = {}; G.plays.forEach(p => per[p.id] = p.period?.number);
  const pts = wp.map(w => ({ h: w.homeWinPercentage, q: per[w.playId] }));
  const last = pts[pts.length - 1].h;
  const nq = Math.max(4, ...pts.map(p => p.q || 0));
  const qStart = {}; pts.forEach((p, i) => { if (p.q && qStart[p.q] == null) qStart[p.q] = i; });
  const N = pts.length - 1 || 1;
  const W = 1000, Hh = 150, mid = Hh / 2;
  const xs = i => (i / N) * W, ys = h => mid - (h - .5) * 2 * (mid - 6);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)},${ys(p.h).toFixed(1)}`).join('');
  const area = `M0,${mid}${pts.map((p, i) => `L${xs(i).toFixed(1)},${ys(p.h).toFixed(1)}`).join('')}L${W},${mid}Z`;
  const qlines = Object.entries(qStart).filter(([q]) => +q > 1).map(([, i]) => `<line x1="${xs(i)}" x2="${xs(i)}" y1="0" y2="${Hh}" stroke="var(--line)" stroke-width="2" vector-effect="non-scaling-stroke"/>`).join('');
  const sid = 'g' + G.d.header.id;
  return `<div class="card"><div class="hd">Win probability <span class="sp"></span><small>${G.state === 'post' ? 'over the game' : 'live'}</small></div><div class="pad">
  <div class="wpl"><span style="display:flex;align-items:center;gap:6px">${logo(A.team)}${esc(A.abbr)}${G.state === 'in' ? ' ' + Math.round((1 - last) * 100) + '%' : ''}</span><span style="display:flex;align-items:center;gap:6px">${G.state === 'in' ? Math.round(last * 100) + '% ' : ''}${esc(H.abbr)}${logo(H.team)}</span></div>
  <div class="mom"><svg viewBox="0 0 ${W} ${Hh}" preserveAspectRatio="none" aria-label="Win probability chart">
  <defs><clipPath id="${sid}t"><rect x="0" y="0" width="${W}" height="${mid}"/></clipPath><clipPath id="${sid}b"><rect x="0" y="${mid}" width="${W}" height="${mid}"/></clipPath></defs>
  ${qlines}<line x1="0" x2="${W}" y1="${mid}" y2="${mid}" stroke="var(--mute)" stroke-opacity=".4" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>
  <path d="${area}" fill="${H.vis}" fill-opacity=".45" clip-path="url(#${sid}t)"/><path d="${area}" fill="${A.vis}" fill-opacity=".45" clip-path="url(#${sid}b)"/>
  <path d="${line}" fill="none" stroke="var(--ink)" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg></div>
  <div class="momx">${[...Array(nq).keys()].map(i => `<span>${i < 4 ? 'Q' + (i + 1) : 'OT'}</span>`).join('')}</div>
  <div class="note" style="margin:2px 0 0">Above the line favours ${esc(H.short)}, below favours ${esc(A.short)}.</div></div></div>`;
}
function prow(G, p, showTeam) {
  const t = G.byId[p.tid];
  return `<a class="pr" href="#p/${G.lg}/${esc(p.id)}/${esc(G.d.header.id)}">${jn(p.jersey, t?.color)}<span class="pi"><b>${esc(p.name)}${injPill(G, p.id)}</b><small>${esc([showTeam ? t?.abbr : '', p.pos].filter(Boolean).join(' · '))}${p.line ? ' · ' + esc(p.line) : ''}</small></span>${badge(p.r, G.potm === p)}</a>`;
}
function injuriesCard(G, onlyTid) {
  const rows = G.T.filter(t => !onlyTid || t.id === onlyTid).map(t => {
    const list = Object.entries(G.inj).filter(([, v]) => v.tid === t.id).map(([id, v]) => ({ id, ...v, ro: t.ro[id] })).filter(x => x.ro || x.status);
    if (!list.length) return '';
    const ord = s => /out|reserve|susp/i.test(s) ? 0 : /doubt/i.test(s) ? 1 : 2;
    return `<div class="sub" style="display:flex;align-items:center;gap:8px">${logo(t.team)}${esc(t.short)}</div>` + list.sort((a, b) => ord(a.status) - ord(b.status)).map(x => `<a class="pr" href="#p/${G.lg}/${esc(x.id)}">${jn(x.ro?.jersey, t.color)}<span class="pi"><b>${esc(x.ro?.name || 'Player')}${injPill(G, x.id)}</b><small>${esc([x.ro?.pos, x.type, x.detail].filter(Boolean).join(' · '))}</small></span><small style="color:var(--mute);font-size:12px">${esc(x.status)}</small></a>`).join('');
  }).join('');
  if (!rows) return '';
  return `<div class="card"><div class="hd">Injuries <span class="sp"></span><small>${G.state === 'post' ? 'latest report' : 'game status'}</small></div>${rows}<div style="height:6px"></div></div>`;
}

/* lineup tab */
const OFFXY = { lt: [22, 57], lg: [36, 57], c: [50, 57], rg: [64, 57], rt: [78, 57], te: [91, 59], wr1: [8, 57], wr2: [91, 69], wr3: [14, 67], qb: [50, 70], rb: [50, 84], fb: [36, 78], hb: [50, 84] };
const DEFXY = { lde: [27, 43], ldt: [42, 43], nt: [50, 43], rdt: [58, 43], rde: [73, 43], lolb: [12, 41], rolb: [88, 41], wlb: [24, 29], lilb: [40, 29], mlb: [50, 29], rilb: [60, 29], slb: [76, 29], lcb: [8, 34], rcb: [92, 34], nb: [17, 22], ss: [33, 13], fs: [67, 13] };
function lineupTab(G) {
  const k = S.seg.mu || 'a';
  const off = k === 'a' ? G.A : G.H, def = k === 'a' ? G.H : G.A;
  let h = `<div class="seg" role="group"><button data-seg="mu:a" aria-pressed="${k === 'a'}">${logo(G.A.team)}${esc(G.A.abbr)} ball</button><button data-seg="mu:h" aria-pressed="${k === 'h'}">${logo(G.H.team)}${esc(G.H.abbr)} ball</button><button data-seg="mu:st" aria-pressed="${k === 'st'}">Special teams</button></div>`;
  if (k === 'st') return h + specialTeams(G) + benchCards(G) + injuriesCard(G);
  const Lo = G.lineup[off.id], Ld = G.lineup[def.id];
  const chips = [];
  const place = (L, t, map, mirror, unit, fill) => {
    let extra = 0;
    L.starters[unit].forEach(s => {
      let xy = map[s.k];
      if (!xy) { xy = fill[extra++ % fill.length]; }
      const x = mirror ? 100 - xy[0] : xy[0];
      chips.push(chip(G, s.id, t, x, xy[1]));
    });
  };
  place(Lo, off, OFFXY, false, 'off', [[28, 56], [39, 56], [50, 56], [61, 56], [72, 56]]);
  place(Ld, def, DEFXY, true, 'def', [[50, 20], [17, 22], [83, 22], [50, 11]]);
  const noOL = Lo.kind === 'inferred';
  h += `<div class="fieldwrap"><div class="fbar"><span>${logo(def.team)}${esc(def.short)} defense</span><small>${esc(Ld.names.def || (Ld.kind === 'inferred' ? 'from box score' : ''))}</small></div>
  <div class="field"><span class="lbl" style="top:8px">${esc(def.abbr)} ↓</span><span class="los"></span>${noOL ? '<span class="lbl" style="top:53%;left:50%;transform:translateX(-50%)">Offensive line</span>' : ''}${chips.join('')}<span class="lbl" style="bottom:8px">${esc(off.abbr)} ↑</span></div>
  <div class="fbar"><span>${logo(off.team)}${esc(off.short)} offense</span><small>${esc(Lo.names.off || (Lo.kind === 'inferred' ? 'from box score' : ''))}</small></div></div>`;
  h += coaches(G);
  if (G.lg === 'nfl') h += `<p class="note">Starters come from each team's depth chart${G.state === 'pre' ? ', with players ruled out or on IR removed' : ', checked against who actually appeared in the box score and play-by-play. Injured or inactive starters are replaced by the player who took their place'}.</p>`;
  else h += `<p class="note">College depth charts aren't published, so the lineup is built from who recorded stats. Offensive linemen can't be identified.</p>`;
  return h + benchCards(G) + injuriesCard(G);
}
function chip(G, id, t, x, y) {
  const p = G.P[id]; const ro = t.ro[id] || {};
  const name = p?.last || ro.last || '';
  return `<a class="ch" href="#p/${G.lg}/${esc(id)}/${esc(G.d.header.id)}" style="left:${x}%;top:${y}%"><span class="jw">${injPill(G, id)}${jn(p?.jersey || ro.jersey, t.color)}${G.state !== 'pre' ? badge(p?.r ?? null, G.potm && G.potm.id === id) : ''}</span><span class="ln">${esc(name)}</span></a>`;
}
function specialTeams(G) {
  const names = { pk: 'Kicker', p: 'Punter', ls: 'Long snapper', h: 'Holder', kr: 'Kick returner', pr: 'Punt returner' };
  return G.T.slice().sort((a) => a.side === 'away' ? -1 : 1).map(t => {
    const L = G.lineup[t.id];
    const rows = L.starters.st.map(s => { const p = G.P[s.id] || { id: s.id, name: t.ro[s.id]?.name, jersey: t.ro[s.id]?.jersey, pos: t.ro[s.id]?.pos, r: null, line: '' }; return `<a class="pr" href="#p/${G.lg}/${esc(s.id)}/${esc(G.d.header.id)}">${jn(p.jersey, t.color)}<span class="pi"><b>${esc(p.name || '')}</b><small>${esc(names[s.k] || s.abbr)}${p.line ? ' · ' + esc(p.line) : ''}</small></span>${G.state !== 'pre' ? badge(p.r) : ''}</a>`; }).join('');
    return rows ? `<div class="card"><div class="hd">${logo(t.team)}${esc(t.short)}</div>${rows}</div>` : '';
  }).join('') || '<div class="card empty">No special teams data.</div>';
}
function coaches(G) {
  if (!G.A.coach && !G.H.coach) return '';
  return `<div class="card coach" style="margin-top:8px;border-radius:14px"><span>Coach <b>${esc(G.A.coach || '—')}</b></span><span><b>${esc(G.H.coach || '—')}</b> Coach</span></div>`;
}
function benchCards(G) {
  return G.T.slice().sort(a => a.side === 'away' ? -1 : 1).map(t => {
    const L = G.lineup[t.id];
    let list = L.bench.map(b => ({ b, p: G.P[b.id] }));
    if (G.state !== 'pre') list = list.filter(x => x.p && x.p.r != null).concat(list.filter(x => !(x.p && x.p.r != null)));
    const show = S.seg['bench' + t.id] ? list : list.slice(0, 8);
    if (!list.length) return '';
    return `<div class="card"><div class="hd">${logo(t.team)}${esc(t.short)} bench <span class="sp"></span><small>${G.state === 'pre' ? 'backups' : 'played first'}</small></div>${show.map(({ b, p }) => {
      const ro = t.ro[b.id] || {};
      return `<a class="pr" href="#p/${G.lg}/${esc(b.id)}/${esc(G.d.header.id)}">${jn(p?.jersey || ro.jersey, t.color)}<span class="pi"><b>${esc(p?.name || ro.name || 'Player')}${injPill(G, b.id)}</b><small>${esc(b.abbr || ro.pos || '')}${p?.line ? ' · ' + esc(p.line) : G.state !== 'pre' && !(p && p.r != null) ? ' · no recorded snaps' : ''}</small></span>${G.state !== 'pre' ? badge(p?.r ?? null) : ''}</a>`;
    }).join('')}${list.length > 8 && !S.seg['bench' + t.id] ? `<button class="pr" data-seg="bench${esc(t.id)}:1" style="justify-content:center;color:var(--brand);font-weight:600">Show all ${list.length}</button>` : ''}</div>`;
  }).join('');
}

/* ratings tab */
function ratingsTab(G) {
  const f = S.seg.rf || 'all', tsel = S.seg.rt || 'both';
  let all = Object.values(G.P).filter(p => p.r != null);
  if (!all.length) return '<div class="card empty">Ratings appear once players record stats.</div>';
  const p0 = G.potm, t0 = G.byId[p0.tid];
  let h = `<a class="potm" href="#p/${G.lg}/${esc(p0.id)}/${esc(G.d.header.id)}" style="background:linear-gradient(135deg,${t0.color},color-mix(in srgb,${t0.color} 70%,#000))">${jn(p0.jersey, 'transparent')}<span style="flex:1;position:relative;z-index:1"><span class="k">${G.state === 'post' ? 'Player of the match' : 'Top rated so far'}</span><span class="nm">${esc(p0.name)}</span><small>${esc(t0.abbr)} · ${esc(p0.pos)} · ${esc(p0.line)}</small></span>${badge(p0.r)}</a>`;
  h += `<div class="seg"><button data-seg="rt:both" aria-pressed="${tsel === 'both'}">Both</button>${[G.A, G.H].map(t => `<button data-seg="rt:${t.id}" aria-pressed="${tsel === t.id}">${logo(t.team)}${esc(t.abbr)}</button>`).join('')}</div>`;
  h += `<div class="chips">${[['all', 'All'], ['off', 'Offense'], ...(Object.values(G.P).some(p => p.ol) ? [['ol', 'O-line']] : []), ['def', 'Defense'], ['st', 'Special teams']].map(([k, l]) => `<button data-seg="rf:${k}" aria-pressed="${f === k}">${l}</button>`).join('')}</div>`;
  const unit = p => p.ol ? 'ol' : (p.cats.kicking || p.cats.punting) ? 'st' : (p.cats.defensive || p.cats.interceptions || G.lineup[p.tid].starters.def.some(s => s.id === p.id)) ? 'def' : (p.cats.passing || p.cats.rushing || p.cats.receiving || G.lineup[p.tid].starters.off.some(s => s.id === p.id)) ? 'off' : (p.cats.kickReturns || p.cats.puntReturns) ? 'st' : 'off';
  if (tsel !== 'both') all = all.filter(p => p.tid === tsel);
  if (f !== 'all') all = all.filter(p => unit(p) === f || (f === 'off' && unit(p) === 'ol'));
  all.sort((a, b) => b.r - a.r);
  h += `<div class="card">${all.map(p => prow(G, p, tsel === 'both')).join('') || '<div class="empty">No players.</div>'}</div>`;
  h += `<p class="note">Ratings are Gridiron's own 0–10 model; 6.0 is an average game. Skill players are rated from box-score stats. Offensive linemen are graded on run blocking through their gap, sacks and QB hits allowed, and their own penalties. Starters with no stats are rated on how their unit played. Tap any player to see what moved their rating.</p>`;
  return h;
}

/* stats tab */
const STATG = [
  ['Top stats', [['totalYards', 'Total yards'], ['yardsPerPlay', 'Yards per play'], ['firstDowns', 'First downs'], ['turnovers', 'Turnovers', 1], ['possessionTime', 'Possession']]],
  ['Passing', [['netPassingYards', 'Passing yards'], ['completionAttempts', 'Completions / attempts'], ['yardsPerPass', 'Yards per pass'], ['interceptions', 'Interceptions thrown', 1], ['sacksYardsLost', 'Sacked (yards lost)', 1], ['firstDownsPassing', 'Passing first downs']]],
  ['Rushing', [['rushingYards', 'Rushing yards'], ['rushingAttempts', 'Rushing attempts'], ['yardsPerRushAttempt', 'Yards per carry'], ['firstDownsRushing', 'Rushing first downs']]],
  ['Efficiency', [['thirdDownEff', '3rd down conversions'], ['fourthDownEff', '4th down conversions'], ['redZoneAttempts', 'Red zone (TD-att)'], ['totalOffensivePlays', 'Total plays'], ['totalDrives', 'Drives']]],
  ['Discipline & turnovers', [['totalPenaltiesYards', 'Penalties-yards', 1], ['firstDownsPenalty', 'First downs by penalty'], ['fumblesLost', 'Fumbles lost', 1], ['defensiveTouchdowns', 'Defensive / ST touchdowns']]]
];
function cmpVal(k, v) { v = String(v ?? ''); if (/Eff|redZone/.test(k) && v.includes('-')) { const [a, b] = fr(v); return b ? a / b : 0; } if (v.includes(':')) { const [a, b] = v.split(':'); return +a * 60 + +b; } return fr(v)[0]; }
function statsTab(G) {
  const bt = G.d.boxscore?.teams || [];
  const ta = bt.find(t => t.team.id === G.A.id), th = bt.find(t => t.team.id === G.H.id);
  let h = '';
  if (ta && th && ta.statistics?.length) {
    const m = t => Object.fromEntries(t.statistics.map(s => [s.name, s.displayValue]));
    const ma = m(ta), mh = m(th);
    h += `<div class="card"><div class="hd" style="justify-content:space-between">${logo(G.A.team)}<span style="font-size:14px">Team stats</span>${logo(G.H.team)}</div>`;
    STATG.forEach(([g, rows]) => {
      const rs = rows.filter(([k]) => ma[k] != null);
      if (!rs.length) return;
      h += `<div class="sub">${esc(g)}</div>` + rs.map(([k, l, low]) => {
        const a = cmpVal(k, ma[k]), b = cmpVal(k, mh[k]); const tot = a + b || 1;
        const aw = low ? a < b : a > b, hw = low ? b < a : b > a;
        return `<div class="cmp"><div class="row"><span class="v ${aw ? 'w' : ''}" style="${aw ? 'background:' + G.A.vis : ''}">${esc(ma[k])}</span><span class="lb">${esc(l)}</span><span class="v ${hw ? 'w' : ''}" style="${hw ? 'background:' + G.H.vis : ''}">${esc(mh[k])}</span></div>
        ${/Eff|redZone|completionAttempts|totalPenalties|sacksYards/.test(k) ? '' : `<div class="bars"><i><b style="width:${a / tot * 100}%;background:${G.A.vis}"></b></i><i><b style="width:${b / tot * 100}%;background:${G.H.vis}"></b></i></div>`}</div>`;
      }).join('');
    });
    h += `<div style="height:8px"></div></div>`;
  }
  const tp = G.d.boxscore?.players || [];
  if (tp.length) {
    const sel = S.seg.st || G.A.id;
    h += `<div class="seg">${[G.A, G.H].map(t => `<button data-seg="st:${t.id}" aria-pressed="${sel === t.id}">${logo(t.team)}${esc(t.short)}</button>`).join('')}</div>`;
    const team = tp.find(t => t.team.id === sel) || tp[0];
    h += (team.statistics || []).map(c => `<div class="card"><div class="hd">${esc((c.text || c.name).replace(team.team.displayName, '').replace(team.team.location, '').trim() || c.name)}</div><div class="tw"><table class="ptab"><thead><tr><th>Player</th>${c.labels.map((l, i) => `<th title="${esc(c.descriptions?.[i] || '')}">${esc(l)}</th>`).join('')}</tr></thead><tbody>${c.athletes.map(a => `<tr><td><a href="#p/${G.lg}/${esc(a.athlete.id)}/${esc(G.d.header.id)}">${esc(a.athlete.shortName || a.athlete.displayName)}</a></td>${a.stats.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}${c.totals ? `<tr class="tot"><td>Team</td>${c.totals.map(v => `<td>${esc(v)}</td>`).join('')}</tr>` : ''}</tbody></table></div></div>`).join('');
  }
  return h || '<div class="card empty">Stats appear once the game starts.</div>';
}

/* table tab */
async function tableTab(G) {
  const ids = [G.A.id, G.H.id];
  const groups = await standingsGroups(G.lg);
  const mine = groups.filter(g => g.rows.some(r => ids.includes(String(r.t.id))));
  if (!mine.length) return '<div class="card empty">Standings aren\'t available for this matchup.</div>';
  return mine.map(g => standTable(g, ids)).join('') + legend(G.lg);
}

/* ───────── STANDINGS ───────── */
async function standingsGroups(lg) {
  if (lg === 'nfl') {
    const d = await get(STAND + 'nfl/standings?level=3', 3e5);
    const out = [];
    (d.children || []).forEach(conf => (conf.children || []).forEach(div => out.push({ name: div.name, conf: conf.abbreviation || conf.name, rows: entries(div.standings?.entries) })));
    return out;
  }
  const d = await get(STAND + 'college-football/standings?group=80', 3e5);
  return (d.children || []).map(c => ({ name: c.name, rows: entries(c.standings?.entries || (c.children || []).flatMap(x => x.standings?.entries || [])) }));
}
function entries(list) {
  return (list || []).map(e => { const s = {}; (e.stats || []).forEach(x => { const k = x.name || x.type; if (s[k] == null) s[k] = x.displayValue; if (x.type && s['t:' + x.type] == null) s['t:' + x.type] = x.displayValue; }); return { t: e.team, s, seed: +s.playoffSeed || 0 }; })
  ;
}
function seedColor(seed) { return !seed ? 'transparent' : seed === 1 ? 'var(--r-elite)' : seed <= 4 ? 'var(--brand)' : seed <= 7 ? 'var(--r-ok)' : 'transparent'; }
function standTable(g, hl = [], conf) {
  const nfl = S.lg === 'nfl';
  if (!nfl) return `<div class="card"><div class="hd">${esc(g.name)}</div><div class="tw"><table><thead><tr><th class="tl">#</th><th class="tl">Team</th><th>Conf</th><th>Overall</th><th class="hm">PF</th><th class="hm">PA</th><th>DIFF</th><th>STRK</th></tr></thead><tbody>${g.rows.map((r, i) => `<tr class="${hl.includes(String(r.t.id)) ? 'hl' : ''}"><td class="seed tl">${i + 1}</td><td class="nm"><a class="tt" href="#t/cfb/${esc(r.t.id)}">${logo(r.t)}<span>${esc(r.t.location || r.t.displayName)}</span></a></td><td><b>${esc(r.s['t:vsconf'] || '')}</b></td><td>${esc(r.s['t:total'] || '')}</td><td class="hm">${esc(r.s.pointsFor)}</td><td class="hm">${esc(r.s.pointsAgainst)}</td><td>${esc(r.s.pointDifferential || r.s.differential)}</td><td>${esc(r.s.streak)}</td></tr>`).join('')}</tbody></table></div></div>`;
  return `<div class="card"><div class="hd">${esc(g.name)}</div><div class="tw"><table><thead><tr><th class="tl">#</th><th class="tl">Team</th><th>W</th><th>L</th>${nfl ? '<th>T</th>' : ''}<th>PCT</th>${nfl ? '<th class="hm">PF</th><th class="hm">PA</th>' : '<th class="hm">CONF</th>'}<th>DIFF</th><th>STRK</th></tr></thead><tbody>${g.rows.map((r, i) => `<tr class="${hl.includes(String(r.t.id)) ? 'hl' : ''}"><td class="seed tl"><span class="pos" style="background:${nfl ? seedColor(r.seed) : 'transparent'}"></span>${conf ? r.seed || i + 1 : i + 1}</td><td class="nm"><a class="tt" href="#t/${S.lg}/${esc(r.t.id)}">${logo(r.t)}<span>${esc(nfl ? r.t.shortDisplayName || r.t.name : r.t.location || r.t.displayName)}</span></a></td><td>${esc(r.s.wins)}</td><td>${esc(r.s.losses)}</td>${nfl ? `<td>${esc(r.s.ties)}</td>` : ''}<td>${esc(r.s.winPercent)}</td>${nfl ? `<td class="hm">${esc(r.s.pointsFor)}</td><td class="hm">${esc(r.s.pointsAgainst)}</td>` : `<td class="hm">${esc(r.s.vsConf || r.s['vs. Conf.'] || '')}</td>`}<td>${esc(r.s.differential || r.s.pointDifferential)}</td><td>${esc(r.s.streak)}</td></tr>`).join('')}</tbody></table></div></div>`;
}
const legend = lg => lg === 'nfl' ? `<div class="legend"><span><i style="background:var(--r-elite)"></i>1 seed (bye)</span><span><i style="background:var(--brand)"></i>Division leader</span><span><i style="background:var(--r-ok)"></i>Wild card</span></div>` : '';
async function vStandings() {
  const gen = S.gen, lg = S.lg;
  if (!view.querySelector('.card')) view.innerHTML = skeleton();
  let h = '';
  if (lg === 'nfl') {
    const mode = S.seg.sm || 'div';
    h += `<div class="seg"><button data-seg="sm:div" aria-pressed="${mode === 'div'}">Divisions</button><button data-seg="sm:conf" aria-pressed="${mode === 'conf'}">Conference</button></div>`;
    const groups = await standingsGroups('nfl');
    if (mode === 'div') h += groups.map(g => standTable(g, S.fav.filter(f => f.lg === lg).map(f => f.id))).join('');
    else {
      ['AFC', 'NFC'].forEach(c => { const rows = groups.filter(g => g.conf === c || g.name.startsWith(c)).flatMap(g => g.rows).sort((a, b) => ((a.seed || 99) - (b.seed || 99)) || (n(b.s.winPercent) - n(a.s.winPercent))); h += standTable({ name: c, rows }, S.fav.filter(f => f.lg === lg).map(f => f.id), true); });
    }
    h += legend('nfl');
  } else {
    const mode = S.seg.cm || 'rank';
    const groups = await standingsGroups('cfb');
    h += `<div class="chips"><button data-seg="cm:rank" aria-pressed="${mode === 'rank'}">Rankings</button>${groups.map((g, i) => `<button data-seg="cm:${i}" aria-pressed="${mode === String(i)}">${esc(g.name.replace(' Conference', '').replace('Atlantic Coast', 'ACC').replace('Southeastern', 'SEC').replace('Mid-American', 'MAC'))}</button>`).join('')}</div>`;
    if (mode === 'rank') {
      const r = await get(SITE + 'college-football/rankings', 3e5);
      const pick = S.seg.rk || 0; const polls = r.rankings || [];
      h += `<div class="seg">${polls.slice(0, 3).map((p, i) => `<button data-seg="rk:${i}" aria-pressed="${+pick === i}">${esc(/playoff|cfp/i.test(p.name) ? 'CFP' : /AP/.test(p.shortName || p.name) ? 'AP Top 25' : /coach|afca/i.test(p.name) ? 'Coaches' : (p.shortName || p.name))}</button>`).join('')}</div>`;
      const poll = polls[pick] || polls[0];
      if (poll) h += `<div class="card"><div class="hd">${esc(poll.name)}</div><div class="tw"><table><thead><tr><th class="tl">#</th><th class="tl">Team</th><th>Record</th>${poll.ranks.some(x => x.points) ? '<th>Pts</th>' : ''}<th>Prev</th></tr></thead><tbody>${poll.ranks.map(x => `<tr><td class="tl seed">${x.current}</td><td class="nm"><a class="tt" href="#t/cfb/${esc(x.team.id)}">${logo({ ...x.team, logo: x.team.logo || x.team.logos?.[0]?.href })}<span>${esc(x.team.location || x.team.name)}</span></a></td><td>${esc(x.recordSummary)}</td>${poll.ranks.some(x => x.points) ? `<td>${esc(x.points || '')}</td>` : ''}<td>${x.previous && x.previous !== x.current ? (x.previous > x.current ? '<span style="color:var(--r-good)">▲</span>' : '<span style="color:var(--r-bad)">▼</span>') + x.previous : '–'}</td></tr>`).join('')}</tbody></table></div></div>`;
    } else { const g = groups[+mode]; if (g) h += standTable(g, S.fav.filter(f => f.lg === lg).map(f => f.id)); }
  }
  render(gen, h);
  schedule(300000);
}

/* ───────── LEADERS ───────── */
const LCATS = { passingYards: 'Passing yds', passingTouchdowns: 'Passing TD', quarterbackRating: 'QB rating', rushingYards: 'Rushing yds', rushingTouchdowns: 'Rushing TD', receivingYards: 'Receiving yds', receptions: 'Receptions', receivingTouchdowns: 'Receiving TD', totalTackles: 'Tackles', sacks: 'Sacks', interceptions: 'Interceptions', passesDefended: 'Passes defended', totalPoints: 'Points', totalTouchdowns: 'Touchdowns', puntYards: 'Punt yds', kickoffYards: 'Kickoff yds' };
async function vLeaders() {
  const gen = S.gen, lg = S.lg;
  if (!view.querySelector('.card')) view.innerHTML = skeleton();
  const d = await get(WEB3 + LP[lg] + '/leaders', 3e5);
  const cats = (d.leaders?.categories || []).filter(c => c.leaders?.length);
  const cur = S.seg.lc && cats.some(c => c.name === S.seg.lc) ? S.seg.lc : cats[0]?.name;
  let h = `<div class="chips">${cats.map(c => `<button data-seg="lc:${esc(c.name)}" aria-pressed="${c.name === cur}">${esc(LCATS[c.name] || c.displayName)}</button>`).join('')}</div>`;
  const c = cats.find(x => x.name === cur);
  if (c) h += `<div class="card"><div class="hd">${esc(c.displayName)} <span class="sp"></span><small>${esc(d.requestedSeason?.displayName || '')} season</small></div>${c.leaders.map((l, i) => { const t = l.team || {}; return `<a class="ld ${i === 0 ? 'top1' : ''}" href="#p/${lg}/${esc(l.athlete.id)}"><span class="n">${i + 1}</span><span class="tt">${logo(t)}<span class="pi"><b>${esc(l.athlete.displayName)}</b><small>${esc([t.abbreviation, l.athlete.position?.abbreviation].filter(Boolean).join(' · '))}</small></span></span><span class="v">${esc(l.displayValue)}</span></a>`; }).join('')}</div>`;
  else h += '<div class="card empty">No leaders available.</div>';
  render(gen, h);
  schedule(600000);
}

/* ───────── FOLLOWING ───────── */
async function allTeams(lg) {
  if (lg === 'nfl') { const g = await standingsGroups('nfl'); return g.flatMap(x => x.rows.map(r => r.t)); }
  const g = await standingsGroups('cfb'); return g.flatMap(x => x.rows.map(r => r.t));
}
async function vFollowing() {
  const gen = S.gen, lg = S.lg;
  const mine = S.fav.filter(f => f.lg === lg);
  let h = '';
  if (mine.length) {
    const sched = await Promise.all(mine.map(f => soft(get(SITE + LP[lg] + '/teams/' + f.id + '/schedule', 12e4))));
    h += `<div class="card"><div class="hd">Your teams</div>${mine.map((f, i) => {
      const s = sched[i]; const evs = (s?.events || []).map(e => ({ e, c: e.competitions?.[0] }));
      const next = evs.find(x => x.c?.status?.type?.state !== 'post'), last = evs.filter(x => x.c?.status?.type?.state === 'post').pop();
      const desc = x => { if (!x) return ''; const me = x.c.competitors.find(c => c.id === f.id || c.team?.id === f.id), op = x.c.competitors.find(c => c !== me); const st = x.c.status.type.state; return st === 'post' ? `${me?.winner ? 'W' : 'L'} ${me?.score?.displayValue ?? ''}-${op?.score?.displayValue ?? ''} ${me?.homeAway === 'home' ? 'vs' : '@'} ${op?.team?.abbreviation}` : `${me?.homeAway === 'home' ? 'vs' : '@'} ${op?.team?.abbreviation} · ${fmtDate(new Date(x.e.date))}`; };
      return `<a class="pr" href="#t/${lg}/${esc(f.id)}">${logo(f)}<span class="pi"><b>${esc(f.name)}</b><small>${esc(s?.team?.recordSummary || '')}${s?.team?.standingSummary ? ' · ' + esc(s.team.standingSummary) : ''}</small><small>${esc([last ? 'Last: ' + desc(last) : '', next ? 'Next: ' + desc(next) : ''].filter(Boolean).join('   '))}</small></span></a>`;
    }).join('')}</div>`;
  } else h += `<div class="card empty">Follow teams to see their games first on the Matches page.</div>`;
  const teams = (await allTeams(lg)).sort((a, b) => (a.displayName || '').localeCompare(b.displayName || ''));
  const q = (S.q || '').toLowerCase();
  h += `<input class="search" id="tsearch" type="search" placeholder="Search ${lg === 'nfl' ? 'NFL' : 'college'} teams" value="${esc(S.q || '')}" autocomplete="off">`;
  h += `<div class="grid2">${teams.filter(t => !q || (t.displayName || '').toLowerCase().includes(q)).map(t => `<button class="tf" data-fav="${esc(t.id)}" aria-pressed="${isFav(lg, t.id)}">${logo(t)}<span>${esc(lg === 'nfl' ? t.shortDisplayName || t.name : t.location || t.displayName)}</span></button>`).join('')}</div>`;
  S._teams = teams;
  const hadFocus = document.activeElement?.id === 'tsearch';
  render(gen, h);
  if (hadFocus) { const i = $('#tsearch'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
}

/* ───────── TEAM ───────── */
async function vTeam(r) {
  const gen = S.gen, lg = r.lg;
  if (S._tid !== r.id) view.innerHTML = pageHead('') + `<div class="th sk" style="height:110px"></div>`;
  S._tid = r.id;
  const [sch, ros] = await Promise.all([get(SITE + LP[lg] + '/teams/' + r.id + '/schedule', 6e4), soft(get(SITE + LP[lg] + '/teams/' + r.id + '/roster', 6e5))]);
  if (gen !== S.gen) return;
  const team = sch.team; const col = tcol(team);
  const tabs = [['overview', 'Overview'], ['fixtures', 'Fixtures'], ['squad', 'Squad']].concat(lg === 'nfl' ? [['depth', 'Depth chart']] : []);
  const tab = tabs.some(t => t[0] === r.tab) ? r.tab : 'overview';
  const fav = isFav(lg, team.id);
  let h = pageHead(team.displayName, `<button class="ib ${fav ? 'on' : ''}" data-favteam="${esc(team.id)}" aria-label="${fav ? 'Unfollow' : 'Follow'}">${ICON.star}</button>`);
  h += `<div class="th" style="background:linear-gradient(135deg,${col},color-mix(in srgb,${col} 65%,#000))"><span class="logobg">${logo({ ...team, logo: team.logo }, 'lo', true)}</span><div style="position:relative;z-index:1"><h1>${esc(team.displayName)}</h1><small>${esc(team.recordSummary || '')}${team.standingSummary ? ' · ' + esc(team.standingSummary) : ''}</small><button class="follow ${fav ? 'on' : ''}" data-favteam="${esc(team.id)}">${fav ? '✓ Following' : '+ Follow'}</button></div></div>`;
  h += `<div class="tabs" style="margin:10px 0 0;border:0">${tabs.map(([k, l]) => `<button data-tab="${k}" aria-pressed="${k === tab}">${l}</button>`).join('')}</div>`;
  const evs = (sch.events || []).map(e => { const c = e.competitions[0]; const me = c.competitors.find(x => x.team.id === team.id) || c.competitors[0]; const op = c.competitors.find(x => x !== me); return { e, c, me, op, st: c.status.type.state, date: new Date(e.date) }; });
  const fx = x => {
    const res = x.st === 'post' ? (x.me.winner ? 'W' : x.op.winner ? 'L' : 'T') : '';
    return `<a class="fx" href="#m/${lg}/${esc(x.e.id)}"><span class="wk">${esc(x.e.week?.text?.replace('Week ', 'Wk ') || x.e.seasonType?.abbreviation || '')}<br>${esc(x.date.toLocaleDateString([], { month: 'short', day: 'numeric' }))}</span><span class="op">${x.me.homeAway === 'home' ? 'vs' : '@'} ${logo(x.op.team)}<span>${esc(lg === 'nfl' ? x.op.team.shortDisplayName || x.op.team.displayName : x.op.team.location || x.op.team.displayName)}</span></span><span class="rs">${x.st === 'post' ? `<span class="res ${res}">${res}</span>${esc(x.me.score?.displayValue)}-${esc(x.op.score?.displayValue)}` : x.st === 'in' ? '<span style="color:var(--live)">Live</span>' : esc(fmtTime(x.date))}</span></a>`;
  };
  if (tab === 'overview') {
    const next = evs.find(x => x.st !== 'post'), played = evs.filter(x => x.st === 'post');
    if (next) h += `<div class="card"><div class="hd">${next.st === 'in' ? '<span class="dot"></span>Live now' : 'Next match'}</div>${fx(next)}</div>`;
    if (played.length) h += `<div class="card"><div class="hd">Form <span class="sp"></span><span class="form">${played.slice(-5).map(x => { const r = x.me.winner ? 'W' : x.op.winner ? 'L' : 'T'; return `<i class="${r}">${r}</i>`; }).join('')}</span></div>${played.slice(-3).reverse().map(fx).join('')}</div>`;
    if (lg === 'nfl') { const g = (await standingsGroups('nfl')).find(g => g.rows.some(x => String(x.t.id) === String(team.id))); if (g) h += standTable(g, [String(team.id)]); }
    else { const g = (await standingsGroups('cfb')).find(g => g.rows.some(x => String(x.t.id) === String(team.id))); if (g) h += standTable(g, [String(team.id)]); }
    const injd = lg === 'nfl' ? await soft(get(SITE + 'nfl/injuries', 3e5)) : null;
    const ti = injd?.injuries?.find(x => String(x.id) === String(team.id));
    if (ti?.injuries?.length) h += `<div class="card"><div class="hd">Injuries</div>${ti.injuries.map(i => `<a class="pr" href="#p/${lg}/${esc(i.athlete?.id)}">${jn(i.athlete?.jersey, col)}<span class="pi"><b>${esc(i.athlete?.displayName)}</b><small>${esc([i.athlete?.position?.abbreviation, i.details?.type, i.details?.returnDate ? 'est. return ' + new Date(i.details.returnDate).toLocaleDateString([], { month: 'short', day: 'numeric' }) : ''].filter(Boolean).join(' · '))}</small></span><small style="color:${/out|reserve/i.test(i.status) ? 'var(--live)' : 'var(--r-ok)'};font-weight:600;font-size:12px">${esc(i.status)}</small></a>`).join('')}</div>`;
    if (ros?.coach?.[0]) h += `<div class="card"><div class="ir">${ICON.whistle}<span>Head coach</span><small>${esc(ros.coach[0].firstName + ' ' + ros.coach[0].lastName)}${ros.coach[0].experience ? ' · ' + ros.coach[0].experience + ' yrs' : ''}</small></div></div>`;
  } else if (tab === 'fixtures') {
    const groups = {}; evs.forEach(x => { const k = x.e.seasonType?.name || 'Season'; (groups[k] = groups[k] || []).push(x); });
    h += Object.entries(groups).map(([k, list]) => `<div class="card"><div class="hd">${esc(k)}</div>${list.map(fx).join('')}</div>`).join('') || '<div class="card empty">No fixtures.</div>';
    if (sch.byeWeek) h += `<p class="note">Bye: week ${esc(sch.byeWeek)}</p>`;
  } else if (tab === 'squad') {
    const ri = rosterInfo(ros);
    const groups = (ros?.athletes || []).map(g => ({ name: g.position === 'specialTeam' ? 'Special teams' : g.position ? g.position[0].toUpperCase() + g.position.slice(1) : 'Players', items: (g.items || []).map(a => ri.m[a.id]).filter(Boolean) }));
    const ord = ['QB', 'RB', 'FB', 'WR', 'TE', 'OT', 'G', 'OG', 'C', 'OL', 'DE', 'DT', 'NT', 'DL', 'LB', 'OLB', 'ILB', 'CB', 'S', 'FS', 'SS', 'DB', 'PK', 'K', 'P', 'LS'];
    h += groups.map(g => `<div class="card"><div class="hd">${esc(g.name)} <span class="sp"></span><small>${g.items.length}</small></div>${g.items.sort((a, b) => ((ord.indexOf(a.pos) + 1 || 99) - (ord.indexOf(b.pos) + 1 || 99)) || (+a.jersey || 99) - (+b.jersey || 99)).map(a => `<a class="pr" href="#p/${lg}/${esc(a.id)}">${jn(a.jersey, col)}<span class="pi"><b>${esc(a.name)}${a.inj ? `<span class="inj ${/question/i.test(a.inj) ? 'q' : ''}">${esc(/reserve/i.test(a.inj) ? 'IR' : a.inj[0])}</span>` : ''}</b><small>${esc([a.pos, a.age ? a.age + ' yrs' : '', a.ht, a.wt, a.college].filter(Boolean).join(' · '))}</small></span></a>`).join('')}</div>`).join('') || '<div class="card empty">Roster unavailable.</div>';
  } else if (tab === 'depth') {
    const yr = sch.season?.year || sch.requestedSeason?.year;
    const dc = await soft(get(CORE + 'nfl/seasons/' + yr + '/teams/' + team.id + '/depthcharts', 6e5));
    const ri = rosterInfo(ros);
    h += (dc?.items || []).map(it => `<div class="card"><div class="hd">${esc(it.name)}</div><div class="tw"><table><thead><tr><th class="tl">Pos</th><th class="tl">Starter</th><th class="tl">2nd</th><th class="tl">3rd</th></tr></thead><tbody>${Object.values(it.positions || {}).map(v => { const ids = (v.athletes || []).slice().sort((a, b) => a.rank - b.rank).map(a => (a.athlete?.$ref || '').match(/athletes\/(\d+)/)?.[1]); return `<tr><td class="tl"><b>${esc(v.position?.abbreviation)}</b></td>${[0, 1, 2].map(i => { const a = ri.m[ids[i]]; return `<td class="tl">${a ? `<a href="#p/${lg}/${esc(a.id)}" style="${i ? 'color:var(--mute)' : 'font-weight:600'}">${esc(a.short)}</a>${a.inj ? `<span class="inj ${/question/i.test(a.inj) ? 'q' : ''}">${esc(/reserve/i.test(a.inj) ? 'IR' : a.inj[0])}</span>` : ''}` : ''}</td>`; }).join('')}</tr>`; }).join('')}</tbody></table></div></div>`).join('') || '<div class="card empty">Depth chart unavailable.</div>';
  }
  render(gen, h);
  schedule(evs.some(x => x.st === 'in') ? 30000 : 300000);
}

/* ───────── PLAYER ───────── */
async function vPlayer(r) {
  const gen = S.gen, lg = r.lg;
  if (S._pid !== r.id) view.innerHTML = pageHead('') + `<div class="th sk" style="height:110px"></div>`;
  S._pid = r.id;
  const [bio, ov, gl] = await Promise.all([soft(get(WEB + LP[lg] + '/athletes/' + r.id, 6e5)), soft(get(WEB + LP[lg] + '/athletes/' + r.id + '/overview', 3e5)), soft(get(WEB + LP[lg] + '/athletes/' + r.id + '/gamelog', 3e5))]);
  if (gen !== S.gen) return;
  const a = bio?.athlete;
  const G = r.from ? (S.games[r.from] || await soft(loadGame(lg, r.from))) : null;
  if (gen !== S.gen) return;
  const gp = G?.P[r.id];
  if (!a && !gp) { render(gen, pageHead('Player') + '<div class="card empty">Player not found.</div>'); return; }
  const team = a?.team || (gp ? G.byId[gp.tid]?.team : null) || {};
  const col = tcol(team);
  const name = a?.displayName || gp?.name;
  let h = pageHead(name);
  h += `<div class="th" style="background:linear-gradient(135deg,${col},color-mix(in srgb,${col} 65%,#000))">${jn(a?.jersey || gp?.jersey, 'transparent')}<div style="position:relative;z-index:1;flex:1"><h1>${esc(name)}</h1><small>${esc([a?.position?.displayName || gp?.pos, team.displayName].filter(Boolean).join(' · '))}</small></div>${team.id ? `<a href="#t/${lg}/${esc(team.id)}" class="logobg" style="position:relative;z-index:1">${logo(team, 'lo', true)}</a>` : ''}</div>`;
  if (a) {
    const kv = [[a.age, 'Age'], [a.displayHeight, 'Height'], [a.displayWeight, 'Weight'], [a.college?.shortName || a.college?.name || a.collegeTeam?.location, 'College'], [a.displayExperience, 'Experience'], [a.displayDraft ? a.displayDraft.replace(/: /, ' · ') : (a.debutYear ? 'Debut ' + a.debutYear : ''), 'Draft']].filter(x => x[0]);
    h += `<div class="card"><div class="kv">${kv.map(([v, l]) => `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div></div>`;
    if (a.injuries?.[0]) h += `<div class="err">${esc(a.injuries[0].status)}${a.injuries[0].details?.type ? ' · ' + esc(a.injuries[0].details.type) : ''}</div>`;
  }
  // this match
  if (gp) {
    const opp = G.T.find(t => t.id !== gp.tid);
    h += `<div class="card"><div class="hd">This match <span class="sp"></span><small>${esc(G.byId[gp.tid]?.abbr)} vs ${esc(opp?.abbr)}</small>${badge(gp.r)}</div>`;
    if (gp.why?.length) h += `<div class="pad" style="padding-top:2px">${gp.why.filter(w => Math.abs(w[1]) >= .05).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).map(([k, v]) => `<div style="display:flex;justify-content:space-between;gap:10px;padding:5px 0;font-size:13.5px;border-top:1px solid var(--line)"><span>${esc(k)}</span><b style="color:${v >= 0 ? 'var(--r-good)' : 'var(--r-bad)'};white-space:nowrap">${v >= 0 ? '+' : ''}${v.toFixed(2)}</b></div>`).join('')}<div style="font-size:12px;color:var(--mute);padding-top:6px">Starts from 6.0. Scores above 8 are compressed so 10.0 stays rare.</div></div>`;
    h += Object.entries(gp.tables).map(([k, c]) => `<div class="sub">${esc((c.text || k).replace(G.byId[gp.tid]?.name || '', '').trim())}</div><div class="sg">${c.labels.map((l, i) => `<div><b>${esc(c.vals[i])}</b><span>${esc(c.desc?.[i] || l)}</span></div>`).join('')}</div>`).join('');
    if (gp.ol) h += `<div class="sub">Blocking (from play-by-play)</div><div class="sg"><div><b>${gp.ol.car}</b><span>Runs through his gap</span></div><div><b>${gp.ol.yds}</b><span>Yards on those runs</span></div><div><b>${gp.ol.car ? (gp.ol.yds / gp.ol.car).toFixed(1) : '0.0'}</b><span>Yards per carry</span></div><div><b>${gp.ol.sk}</b><span>Sacks allowed by line</span></div><div><b>${gp.ol.qh}</b><span>QB hits allowed by line</span></div></div>`;
    if (gp.pen.length || gp.ff) h += `<div class="sub">From the play-by-play</div><div class="sg"><div><b>${gp.pen.length}</b><span>Penalties${gp.pen.length ? ': ' + esc(gp.pen.join(', ')) : ''}</span></div><div><b>${gp.ff}</b><span>Forced fumbles</span></div></div>`;
    h += `</div>`;
  }
  // season
  const st = ov?.statistics;
  if (st?.splits?.length) {
    const si = Math.min(+(S.seg.ps || 0), st.splits.length - 1);
    const sp = st.splits[si];
    h += `<div class="card"><div class="hd">Season stats</div><div class="chips" style="padding:0 16px 8px">${st.splits.map((s, i) => `<button data-seg="ps:${i}" aria-pressed="${i === si}">${esc(s.displayName)}</button>`).join('')}</div><div class="sg">${(st.labels || []).map((l, i) => `<div><b>${esc(sp.stats[i])}</b><span>${esc(st.displayNames?.[i] || l)}</span></div>`).join('')}</div></div>`;
  }
  // game log
  const evm = gl?.events || {};
  const reg = gl?.seasonTypes?.[0];
  if (reg?.categories?.length) {
    const labels = gl.labels || [], keep = labels.slice(0, 6);
    const rowsBy = {}; reg.categories.forEach(c => (c.events || []).forEach(e => rowsBy[e.eventId] = e.stats));
    const ids = Object.keys(rowsBy).sort((x, y) => new Date(evm[y]?.gameDate) - new Date(evm[x]?.gameDate));
    const rated = ids.slice(0, 6).map(id => S.games[id]?.P[r.id]?.r ?? null);
    const rs = rated.filter(x => x != null);
    if (rs.length >= 2) h += `<div class="card"><div class="hd">Recent ratings <span class="sp"></span><small>avg ${(rs.reduce((s, x) => s + x, 0) / rs.length).toFixed(1)}</small></div><div class="pad" style="display:flex;gap:8px;overflow-x:auto">${ids.slice(0, 6).map((id, i) => rated[i] == null ? '' : `<a href="#m/${lg}/${esc(id)}/ratings" style="display:grid;justify-items:center;gap:4px;min-width:46px">${badge(rated[i])}<small style="font-size:11px;color:var(--mute)">${esc(evm[id]?.atVs === '@' ? '@' : 'v')} ${esc(evm[id]?.opponent?.abbreviation || '')}</small></a>`).join('')}</div></div>`;
    h += `<div class="card"><div class="hd">Game log <span class="sp"></span><small>${esc(reg.displayName || '')}</small></div><div class="tw"><table class="ptab"><thead><tr><th>Game</th><th>RTG</th>${keep.map((l, i) => `<th title="${esc(gl.displayNames?.[i] || '')}">${esc(l)}</th>`).join('')}</tr></thead><tbody>${ids.map((id, k) => { const e = evm[id] || {}; const rr = S.games[id]?.P[r.id]?.r; return `<tr><td><a href="#m/${lg}/${esc(id)}" style="display:flex;align-items:center;gap:6px">${e.gameResult ? `<span class="res ${esc(e.gameResult)}">${esc(e.gameResult)}</span>` : ''}${esc(e.atVs || '')} ${esc(e.opponent?.abbreviation || '')}</a></td><td>${rr != null ? badge(rr) : k < 6 && !S._glDone?.[r.id] ? '<span class="rt na">…</span>' : '<span class="rt na">–</span>'}</td>${keep.map((_, i) => `<td>${esc(rowsBy[id][i])}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div></div>`;
    S._glIds = ids.slice(0, 6);
  }
  if (!st && !reg && !gp) h += '<div class="card empty">No stats this season.</div>';
  render(gen, h);
  // compute ratings for recent games in the background, then refresh once
  S._glDone = S._glDone || {};
  if (!S._glDone[r.id] && S._glIds?.length) {
    const todo = S._glIds.filter(id => !S.games[id]);
    for (let i = 0; i < todo.length; i += 2) { await Promise.all(todo.slice(i, i + 2).map(id => soft(loadGame(lg, id)))); if (gen !== S.gen) return; }
    S._glDone[r.id] = true;
    if (gen === S.gen) route(true);
  }
}

/* ───────── events ───────── */
document.addEventListener('click', e => {
  const b = e.target.closest('button,[data-back]'); if (!b) return;
  if (b.dataset.back != null) { if (history.length > 1 && S.navd) history.back(); else location.hash = ''; return; }
  if (b.dataset.lg) { if (S.lg === b.dataset.lg) return; S.lg = b.dataset.lg; syncLg(); S._stripDone = false; route(); return; }
  if (b.dataset.week) { const [type, week] = b.dataset.week.split('-'); const cur = S.sb[S.lg]; S.sel[S.lg] = { type, week, year: cur?.season?.year, cur: false }; if (cur && String(cur.season?.type) === type && String(cur.week?.number) === week) S.sel[S.lg].cur = true; b.parentNode.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); b.scrollIntoView({ inline: 'center', behavior: 'smooth', block: 'nearest' }); route(true); return; }
  if (b.dataset.tab) { setTab(b.dataset.tab); return; }
  if (b.dataset.seg) { const [k, v] = b.dataset.seg.split(':'); S.seg[k] = v; route(true); return; }
  if (b.dataset.fav) { const t = S._teams?.find(x => String(x.id) === b.dataset.fav); if (t) { toggleFav(S.lg, t); b.setAttribute('aria-pressed', isFav(S.lg, t.id)); route(true); } return; }
  if (b.dataset.favteam) { const sch = S.cache[SITE + LP[S.r.lg] + '/teams/' + b.dataset.favteam + '/schedule']?.v; if (sch?.team) { toggleFav(S.r.lg, sch.team); route(true); } return; }
});
document.addEventListener('input', e => { if (e.target.id === 'tsearch') { S.q = e.target.value; clearTimeout(S._qh); S._qh = setTimeout(() => route(true), 150); } });
addEventListener('hashchange', () => { S.navd = true; route(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) { route(true); checkVersion(); } });
dark.addEventListener?.('change', () => route(true));

/* auto-update: reload when a new version is published */
async function checkVersion() {
  try {
    const v = (await (await fetch('version.txt?t=' + Date.now(), { cache: 'no-store' })).text()).trim();
    if (v && v !== VER && !S._reloading) { S._reloading = true; await fetch('./', { cache: 'reload' }); await fetch('app.js?v=' + v, { cache: 'reload' }); await fetch('style.css?v=' + v, { cache: 'reload' }); location.reload(); }
  } catch (e) {}
}
setInterval(checkVersion, 300000);

syncLg();
route();
checkVersion();
}

// The Rune Herald: the weekly players page, the weekly market report, advice from veterans and the events calendar.
// The data jobs (sweepTick, buildWeek, marketReport) run in the Worker; the templates are shared with the preview build.
// This file imports nothing, so render.mjs and community.mjs can both use it.

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const fmt = n => Number(n).toLocaleString('en-US');
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const num = s => { const m = String(s ?? '').replace(/,/g, '').match(/-?\d+(?:\.\d+)?/); return m ? +m[0] : null; };
const isoDay = d => d.toISOString().slice(0, 10);
const addDays = (day, n) => isoDay(new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400e3));
const dayName = day => { const d = new Date(`${day}T00:00:00Z`); return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400e3);
const list = a => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`;
const initials = s => String(s || '?').replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?';

// Coins: 100 copper = 1 silver, 100 silver = 1 gold
const COIN = { g: 10000, s: 100, c: 1, gold: 10000, silver: 100, copper: 1 };
const copper = s => { let c = 0, any = false; for (const [, n, u] of String(s ?? '').matchAll(/([\d,.]+)\s*(gold|silver|copper|[gsc])\b/gi)) { any = true; c += Math.round(parseFloat(n.replace(/,/g, '')) * COIN[u.toLowerCase()]); } return any ? c : null; };
export const coins = c => {
  if (c == null) return '—';
  if (c === 0) return '0';
  const g = Math.floor(c / 10000), s = Math.floor((c % 10000) / 100), k = c % 100;
  return [g && `${fmt(g)}g`, s && `${s}s`, k && `${k}c`].filter(Boolean).join(' ');
};
const coinWords = c => c >= 10000 ? `${coins(c)}` : c >= 100 ? `${Math.round(c / 100)} silver` : `${c} copper`;
const minutes = s => { const t = String(s ?? '').replace(/,/g, ''); const d = num(t.match(/(\d+)\s*d\b/)?.[1]), h = num(t.match(/(\d+)\s*h\b/)?.[1]), m = num(t.match(/(\d+)\s*m\b/)?.[1]); return d == null && h == null && m == null ? null : (d || 0) * 1440 + (h || 0) * 60 + (m || 0); };
const hours = m => m >= 60 ? `${fmt(Math.floor(m / 60))}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
const big = n => n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M` : n >= 1e4 ? `${Math.round(n / 1e3)}k` : fmt(n);

// ===================================================================================================
// The weekly players page: data
// Once a day the Worker reads a few public boards through runeteria.com's leaderboard API, twelve pages
// per run, and keeps one row per player or guild per day for sixteen days. The page then compares the
// newest day with the same day a week earlier. Nothing else about players is stored.
// ===================================================================================================
export const BOARDS = [
  { id: 'general.playtime', pages: 50, read: r => ({ num: minutes(r.value) }) },                          // top 1,000 by time played
  { id: 'prof.total_level', pages: 50, read: r => ({ num: num(r.value), num2: num(r.secondary) }) },     // top 1,000 by total profession level, with XP
  { id: 'general.gold', pages: 0, read: r => ({ num: copper(r.value) }) },                               // every player with at least 1 gold
  { id: 'guild.top', pages: 0, read: r => ({ num: num(r.value), num2: num(r.secondary) }) },             // every guild, by guild XP, with level
  { id: 'guild.members', pages: 15, read: r => ({ num: num(r.value) }) },                                // the 300 largest guilds
];
const API = 'https://runeteria.com/api/leaderboard';

export async function sweepTick(env, { ua, perTick = 12, now = new Date() } = {}) {
  const today = isoDay(now);
  const row = await env.DB.prepare("SELECT json FROM meta WHERE key = 'sweep'").first();
  let st = row ? JSON.parse(row.json) : { day: null, done: true, days: [] };
  if (st.day !== today) st = { day: today, b: 0, page: 1, done: false, days: (st.days || []).filter(d => d >= addDays(today, -16)) };
  if (st.done) return { day: today, idle: true };
  const ins = env.DB.prepare('INSERT OR REPLACE INTO ps (day, board, key, name, rank, num, num2) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const stmts = [];
  let fetched = 0;
  while (fetched < perTick && st.b < BOARDS.length) {
    const B = BOARDS[st.b];
    const res = await fetch(`${API}?board=${encodeURIComponent(B.id)}&page=${st.page}`, { headers: { 'user-agent': ua, accept: 'application/json' } });
    fetched++;
    if (!res.ok) throw new Error(`leaderboard ${B.id} page ${st.page}: ${res.status}`);
    const j = await res.json();
    const rows = Array.isArray(j.rows) ? j.rows : [];
    for (const r of rows) {
      const v = B.read(r);
      if (v.num == null || !r.key) continue;
      stmts.push(ins.bind(today, B.id, String(r.key).slice(0, 64), String(r.name || '').slice(0, 64), +r.rank || null, v.num, v.num2 ?? null));
    }
    const last = Math.ceil((+j.total || 0) / (+j.perPage || 20));
    const stop = B.pages ? Math.min(B.pages, last) : last;
    if (!rows.length || st.page >= stop) { st.b++; st.page = 1; } else st.page++;
  }
  if (st.b >= BOARDS.length) { st.done = true; st.days = [...new Set([...st.days, today])].sort(); }
  stmts.push(env.DB.prepare("INSERT INTO meta (key, json) VALUES ('sweep', ?) ON CONFLICT(key) DO UPDATE SET json = excluded.json").bind(JSON.stringify(st)));
  if (st.done) stmts.push(env.DB.prepare('DELETE FROM ps WHERE day < ?').bind(addDays(today, -16)));
  await env.DB.batch(stmts);
  if (st.done) await buildWeek(env, today, st.days);
  return { day: today, board: st.b, page: st.page, done: st.done, fetched, rows: stmts.length - 1 };
}

// Compares the newest complete day with the newest complete day at least a week older
// (or, in the first week, with the oldest one there is). Keeps the result in meta 'week'.
export async function buildWeek(env, today, days) {
  const older = days.filter(d => d < today);
  const base = older.filter(d => d <= addDays(today, -7)).pop() || older[0] || null;
  const week = { updated: new Date().toISOString(), day: today, base, span: base ? daysBetween(base, today) : 0, lists: {} };
  if (base) {
    const q = (board, order) => env.DB.prepare(`SELECT c.key, c.name, c.rank, c.num, c.num2, p.rank AS prank, p.num AS pnum, p.num2 AS pnum2
      FROM ps c JOIN ps p ON p.day = ?1 AND p.board = c.board AND p.key = c.key
      WHERE c.day = ?2 AND c.board = ?3 AND c.num > p.num ORDER BY ${order} LIMIT 15`).bind(base, today, board);
    const [played, levels, earned, guilds, fresh, members] = await env.DB.batch([
      q('general.playtime', 'c.num - p.num DESC'),
      q('prof.total_level', 'c.num - p.num DESC, c.num2 - p.num2 DESC'),
      q('general.gold', 'c.num - p.num DESC'),
      q('guild.top', 'c.num - p.num DESC'),
      env.DB.prepare(`SELECT c.key, c.name, c.num, c.num2 FROM ps c LEFT JOIN ps p ON p.day = ?1 AND p.board = c.board AND p.key = c.key
        WHERE c.day = ?2 AND c.board = 'guild.top' AND p.key IS NULL ORDER BY c.num DESC LIMIT 6`).bind(base, today),
      env.DB.prepare(`SELECT c.key, c.num AS now, c.num - ifnull(p.num, 0) AS gain, p.num IS NULL AS fresh FROM ps c LEFT JOIN ps p ON p.day = ?1 AND p.board = c.board AND p.key = c.key
        WHERE c.day = ?2 AND c.board = 'guild.members'`).bind(base, today),
    ]);
    const gm = Object.fromEntries(members.results.map(r => [r.key, r]));
    const row = (r, extra = {}) => ({ name: r.name, gain: r.num - r.pnum, now: r.num, rank: r.rank, was: r.prank, ...extra });
    week.lists.played = played.results.map(r => row(r));
    week.lists.levels = levels.results.map(r => row(r, { xp: r.num2 != null && r.pnum2 != null ? r.num2 - r.pnum2 : null }));
    week.lists.earned = earned.results.map(r => row(r));
    week.lists.guilds = guilds.results.map(r => row(r, { level: r.num2, members: gm[r.key]?.now ?? null, joined: gm[r.key] && !gm[r.key].fresh ? gm[r.key].gain : null }));
    week.lists.fresh = fresh.results.map(r => ({ name: r.name, now: r.num, level: r.num2, members: gm[r.key]?.now ?? null }));
  }
  await env.DB.prepare("INSERT INTO meta (key, json) VALUES ('week', ?) ON CONFLICT(key) DO UPDATE SET json = excluded.json").bind(JSON.stringify(week)).run();
  return week;
}

// ===================================================================================================
// The weekly players page: templates
// h: { pre, avatar(name) -> url or null, exclude: [names] }
// ===================================================================================================
const PANELS = [
  { key: 'played', title: 'Played the most', note: 'Hours played this week.', unit: r => hours(r.gain), sub: r => `${hours(r.now)} in all`, player: true },
  { key: 'levels', title: 'Levelled up the most', note: 'Profession levels gained this week.', unit: r => `+${fmt(r.gain)} ${r.gain === 1 ? 'level' : 'levels'}`, sub: r => `Total level ${fmt(r.now)}${r.xp ? `, +${big(r.xp)} XP` : ''}`, player: true },
  { key: 'earned', title: 'Earned the most', note: 'Coins added to their wallet this week.', unit: r => `+${coins(r.gain)}`, sub: r => `${coins(r.now)} in the wallet`, player: true },
  { key: 'guilds', title: 'Fastest-growing guilds', note: 'Guild XP gained this week.', unit: r => `+${big(r.gain)} XP`, sub: r => [r.level ? `Level ${r.level}` : '', r.members != null ? `${r.members} members${r.joined > 0 ? ` (+${r.joined})` : ''}` : ''].filter(Boolean).join(', '), player: false },
];
const drop = (rows, exclude) => (rows || []).filter(r => !exclude.some(x => x.toLowerCase() === String(r.name).toLowerCase()));
const face = (name, h, size, guild = false) => {
  const url = !guild && h.avatar ? h.avatar(name) : null;
  return `<span class="wkface${guild ? ' mono' : ''}" style="--s:${size}px" aria-hidden="true"><span>${esc(initials(name))}</span>${url ? `<img src="${esc(url)}" alt="" width="${size}" height="${size}" loading="lazy" onerror="this.remove()">` : ''}</span>`;
};

function panel(P, rows, h, { n = 10 } = {}) {
  const top = rows.slice(0, n);
  if (!top.length) return `<section class="wkpanel" aria-labelledby="wk-${P.key}"><h2 id="wk-${P.key}">${esc(P.title)}</h2><p class="wknote">${esc(P.note)}</p><p class="empty">Nothing to show yet.</p></section>`;
  const max = top[0].gain || 1, [first, ...rest] = top;
  return `<section class="wkpanel" aria-labelledby="wk-${P.key}">
<h2 id="wk-${P.key}">${esc(P.title)}</h2><p class="wknote">${esc(P.note)}</p>
<div class="wkfirst">${face(first.name, h, 72, !P.player)}<div><span class="wkcrown">No. 1 this week</span><b class="wkname">${esc(first.name)}</b><span class="wkbig">${esc(P.unit(first))}</span><span class="wksub">${esc(P.sub(first))}</span></div></div>
<ol class="wklist" start="2">${rest.map((r, i) => `<li><span class="wkpos">${i + 2}</span>${face(r.name, h, 30, !P.player)}<span class="wkwho"><b>${esc(r.name)}</b><span class="wkbar"><i style="width:${Math.max(4, r.gain / max * 100).toFixed(1)}%"></i></span></span><span class="wkval">${esc(P.unit(r))}</span></li>`).join('')}</ol>
</section>`;
}

export function weekBody(week, h, { example = false } = {}) {
  const exclude = h.exclude || [];
  const span = week?.span || 0;
  const period = week?.base ? `${dayName(week.base)} to ${dayName(week.day)}` : '';
  const head = `<header class="sechead wkhead"><h1>This week on Runeteria</h1><p>Who played, levelled and earned the most, and which guilds grew fastest${period ? `, ${esc(period)}` : ''}.</p></header>`;
  const how = `<aside class="wkhow"><h2>How this page is made</h2><p>Once a day the Herald reads a few public boards on runeteria.com: time played and total profession level for the top 1,000 players, the wallet of every player with at least 1 gold, and the XP and members of every guild. This page compares the newest reading with the one from a week earlier, so it shows what changed, not who is ahead overall. Players who were not on a board a week ago cannot be compared yet, and staff accounts are left out.</p><p>Want to be left out? Tell Ellen in game. The full leaderboards are on <a href="https://runeteria.com/rankings" target="_blank" rel="noopener">runeteria.com</a>; this paper is not affiliated with it.</p></aside>`;
  if (!week?.base) {
    const first = week?.day ? dayName(week.day) : null;
    return `<div class="wrap wkpage">${head}<div class="wkwait"><p class="wkbig">The first week is still being counted.</p><p>${first ? `The first reading was taken on ${esc(first)}.` : 'The first reading is being taken now.'} The lists fill in from the day after the first reading, and cover a full week from the eighth day.</p></div>${how}</div>`;
  }
  const L = week.lists || {};
  const fresh = drop(L.fresh, exclude);
  return `<div class="wrap wkpage">${head}
${example ? '<p class="examplenote">Example: this preview shows made-up numbers. The live page fills in from real readings.</p>' : ''}${span < 7 ? `<p class="wkshort">The Herald started counting on ${esc(dayName(week.base))}, so these lists cover ${span} ${span === 1 ? 'day' : 'days'} rather than a full week.</p>` : ''}
<div class="wkgrid">${PANELS.map(P => panel(P, drop(L[P.key], exclude), h)).join('\n')}</div>
${fresh.length ? `<section class="wkfresh" aria-labelledby="wk-fresh"><h2 id="wk-fresh">New guilds this week</h2><ul>${fresh.map(g => `<li>${face(g.name, h, 30, true)}<b>${esc(g.name)}</b><span class="wkmeta">${esc([`${big(g.now)} XP`, g.level ? `level ${g.level}` : '', g.members ? `${g.members} members` : ''].filter(Boolean).join(', '))}</span></li>`).join('')}</ul></section>` : ''}
${how}
</div>`;
}

// A short version for the front page: the number one of each list.
export function weekBand(week, h) {
  if (!week?.base) return '';
  const exclude = h.exclude || [];
  const cells = PANELS.map(P => { const r = drop(week.lists?.[P.key], exclude)[0]; return r ? `<div class="wkcell">${face(r.name, h, 48, !P.player)}<div><span class="wkcrown">${esc(P.title)}</span><b class="wkname">${esc(r.name)}</b><span class="wkval">${esc(P.unit(r))}</span></div></div>` : ''; }).join('');
  if (!cells) return '';
  return `<section class="wrap band wkband" aria-labelledby="band-week">
<header><h2 id="band-week">This week on Runeteria</h2><a class="more" href="${h.pre}week.html">All of this week’s lists</a></header>
<div class="wkcells">${cells}</div>
</section>`;
}

// ===================================================================================================
// The weekly market report: an article in the Trade section, written every Monday from the market readings.
// ===================================================================================================
const stampIn = (iso, tz) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso)).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};
export const reportSlug = now => `market-week-${isoDay(now)}`;
export const NOT_STAFF = "lower(name) NOT IN (SELECT lower(value) FROM json_each(ifnull((SELECT json_extract(json, '$.weekExclude') FROM meta WHERE key = 'site'), '[]')))";

export async function marketReport(env, { now = new Date(), tz = 'Europe/Belgrade', maxWallet = 99999999 } = {}) {
  const last = await env.DB.prepare('SELECT * FROM snap WHERE shops IS NOT NULL ORDER BY id DESC LIMIT 1').first();
  if (!last) return null;
  const since = new Date(Date.parse(last.at) - 7 * 86400e3).toISOString();
  const first = await env.DB.prepare('SELECT * FROM snap WHERE at >= ? ORDER BY id LIMIT 1').bind(since).first();
  // Staff accounts (meta 'site'.weekExclude) are left out of the richest players.
  const [a, b, w0, w1] = await env.DB.batch([
    env.DB.prepare('SELECT item_id, name, price, available, sold_week FROM item WHERE snap_id = ?').bind(first.id),
    env.DB.prepare('SELECT item_id, name, price, available, sold_week FROM item WHERE snap_id = ?').bind(last.id),
    env.DB.prepare(`SELECT rank, name, label, copper FROM wealth WHERE at = (SELECT min(at) FROM wealth WHERE at >= ?) AND ${NOT_STAFF} ORDER BY rank`).bind(first.at),
    env.DB.prepare(`SELECT rank, name, label, copper FROM wealth WHERE at = (SELECT max(at) FROM wealth) AND ${NOT_STAFF} ORDER BY rank`),
  ]);
  const ok = x => x && x.price != null && x.price <= maxWallet && x.available != null && x.available > 2;
  const was = Object.fromEntries(a.results.map(x => [x.item_id, x]));
  const now_ = b.results;
  const top = [...now_].sort((x, y) => y.sold_week - x.sold_week).slice(0, 3);
  const moves = now_.filter(x => ok(x) && ok(was[x.item_id]) && was[x.item_id].price >= 1 && x.price !== was[x.item_id].price && Math.max(x.price, was[x.item_id].price) >= 3)
    .map(x => ({ name: x.name, p0: was[x.item_id].price, p1: x.price, pct: (x.price - was[x.item_id].price) / was[x.item_id].price * 100 }));
  const up = moves.filter(m => m.pct > 0).sort((x, y) => y.pct - x.pct).slice(0, 3);
  const down = moves.filter(m => m.pct < 0).sort((x, y) => x.pct - y.pct).slice(0, 3);
  const low = now_.filter(x => ok(x) && x.sold_week >= 500).map(x => ({ name: x.name, available: x.available, days: x.available / (x.sold_week / 7) })).sort((x, y) => x.days - y.days).slice(0, 3);
  const span = (Date.parse(last.at) - Date.parse(first.at)) / 86400e3;
  const d0 = dayName(first.at.slice(0, 10)), d1 = dayName(last.at.slice(0, 10));
  const pct = m => `${m.pct > 0 ? 'up' : 'down'} ${Math.round(Math.abs(m.pct))}%`;
  const fromTo = m => m.p0 < 100 && m.p1 < 100 ? `${m.p0} to ${m.p1} copper` : `${coinWords(m.p0)} to ${coinWords(m.p1)}`;
  const moved = (list, verb) => list.map((m, i) => i ? `${m.name} from ${fromTo(m)}` : `${m.name} ${verb} from ${fromTo(m)}`);
  const daysLeft = d => d < 1 ? 'less than a day' : Math.round(d) === 1 ? 'about a day' : `about ${Math.round(d)} days`;
  const p = t => ({ type: 'p', text: t }), h2 = t => ({ type: 'h2', text: t });
  const body = [];
  if (span < 6.5) body.push(p(`The Herald started reading the market on ${d0}, so this first report covers the days since then rather than a full week. From next Monday it covers seven.`));
  if (top.length) body.push(p(`${top[0].name} was the busiest item on the market, with ${fmt(top[0].sold_week)} sold over the last seven days.${top.length > 2 ? ` ${top[1].name} (${fmt(top[1].sold_week)}) and ${top[2].name} (${fmt(top[2].sold_week)}) came next.` : ''}`));
  if (up.length) body.push(h2('Getting pricier'), p(`${list(moved(up, 'rose'))}. The cheapest listings decide these prices, so a single seller leaving can move them a lot.`));
  if (down.length) body.push(h2('Getting cheaper'), p(`${list(moved(down, 'fell'))}.`));
  if (low.length) body.push(h2('Running low'), p(`At the pace they are selling, the stock on offer would run out first for ${list(low.map(x => `${x.name} (${fmt(x.available)} listed, ${daysLeft(x.days)} of sales)`))}.`));
  const r1 = w1.results[0], before = r1 && w0.results.find(r => r.name === r1.name);
  const change = before && before.copper != null && r1.copper != null && before.copper !== r1.copper ? `, ${before.copper < r1.copper ? 'up' : 'down'} from ${before.label} on ${d0}` : '';
  if (r1) body.push(h2('Richest player'), p(`${r1.name} is the richest player on the server, with ${r1.label}${change}.`));
  body.push({ type: 'facts', title: 'The market at a glance', rows: [['Sales in the last 24 hours', fmt(last.sold_today)], ['Shops', fmt(last.shops)], ['Listings', fmt(last.listings)], ['Items followed', 'The 50 most traded'], ['Period', `${d0} to ${d1}`]], source: { label: 'the runeteria.com market', url: 'https://runeteria.com/market' } });
  body.push(p('Prices move all the time. The market board on the Trade page is updated every 30 minutes.'));
  const lead = [...moves].sort((x, y) => Math.abs(y.p1 - y.p0) - Math.abs(x.p1 - x.p0))[0];
  const article = {
    slug: reportSlug(now), section: 'trade', kind: 'report', kicker: 'Market report', author: 'The Herald market desk', date: stampIn(now.toISOString(), tz),
    headline: top[0] ? `Market week: ${top[0].name} sells most${lead ? `, ${lead.name} ${pct(lead)}` : ''}` : 'Market week',
    standfirst: `What sold, what got pricier and what is running low on the Runeteria market, ${d0} to ${d1}.`,
    body,
    sources: [{ label: 'Runeteria market', url: 'https://runeteria.com/market' }, { label: 'Wealth ranking', url: 'https://runeteria.com/rankings?group=general&board=general.gold' }],
    sourceNote: 'This report is put together automatically every Monday from the public market and wealth ranking on runeteria.com. Only the 50 most traded items are followed, and prices with one or two units listed are left out.',
    sourceDate: d1,
  };
  await env.DB.prepare('INSERT OR REPLACE INTO articles (slug, section, date, json) VALUES (?, ?, ?, ?)').bind(article.slug, article.section, article.date, JSON.stringify(article)).run();
  return article;
}

// ===================================================================================================
// Advice from veterans: the last answer of every interview, in one place.
// ===================================================================================================
const strike = t => esc(t).replace(/~~(.+?)~~/g, '<del>$1</del>');
export function adviceItems(articles) {
  return articles.filter(a => a.kind === 'interview' && a.interview?.qa).map(a => {
    const qa = a.interview.qa.find(x => /advice|new player logging in/i.test(x.q));
    return qa ? { slug: a.slug, name: a.interview.name, date: a.date, image: a.image, text: qa.a, guild: (a.interview.facts || []).find(([k]) => k === 'Guild')?.[1] } : null;
  }).filter(Boolean).sort((x, y) => y.date.localeCompare(x.date));
}
const firstSentence = t => { const s = String(t).replace(/\s+/g, ' ').trim(); const m = s.match(/^.{40,220}?[.!?](\s|$)/); return m ? m[0].trim() : s.length > 200 ? `${s.slice(0, 197).replace(/\s+\S*$/, '')}…` : s; };
const guildName = g => { const t = Array.isArray(g) ? g.map(x => x.text).join(', ') : g || ''; return /^(none|no guild|-)$/i.test(t.trim()) ? '' : t; };

export function adviceBody(items, h) {
  return `<div class="wrap advpage">
<header class="sechead"><h1>Advice from veterans</h1><p>Every player the Herald interviews gets the same last question: what would you tell someone logging in for the very first time? Here are all the answers, newest first.</p></header>
<div class="advgrid">${items.map(it => `<figure class="advice">
  <blockquote>${String(it.text).split(/\n\s*\n/).map(x => `<p>${strike(x.trim())}</p>`).join('')}</blockquote>
  <figcaption>${it.image?.src ? `<img class="advface" src="${esc(h.pre + it.image.src)}" alt="" loading="lazy">` : ''}<span><b>${esc(it.name)}</b>${guildName(it.guild) ? `<span>${esc(guildName(it.guild))}</span>` : ''}<a href="${h.pre}article/${esc(it.slug)}.html">Read the interview</a></span></figcaption>
</figure>`).join('\n')}</div>
<p class="advmore">More interviews are on the way. The full conversations are in the <a href="${h.pre}section/news.html">News</a> section.</p>
</div>`;
}

export function adviceBand(items, h) {
  if (!items.length) return '';
  return `<section class="wrap band advband" aria-labelledby="band-advice">
<header><h2 id="band-advice">New to Runeteria?</h2><a class="more" href="${h.pre}advice.html">All the advice</a></header>
<div class="advrow">${items.slice(0, 3).map(it => `<figure class="advice small"><blockquote><p>${strike(firstSentence(it.text))}</p></blockquote><figcaption>${it.image?.src ? `<img class="advface" src="${esc(h.pre + it.image.src)}" alt="" loading="lazy">` : ''}<span><b>${esc(it.name)}</b><a href="${h.pre}article/${esc(it.slug)}.html">Read the interview</a></span></figcaption></figure>`).join('')}</div>
</section>`;
}

// ===================================================================================================
// The events calendar: events sent in by players and published by the editor.
// ===================================================================================================
export const ZONES = [
  ['Europe/Berlin', 'Central Europe'], ['Europe/London', 'UK and Portugal'], ['Europe/Helsinki', 'Eastern Europe'],
  ['America/New_York', 'US Eastern'], ['America/Chicago', 'US Central'], ['America/Denver', 'US Mountain'], ['America/Los_Angeles', 'US Pacific'],
  ['America/Sao_Paulo', 'Brazil'], ['Asia/Singapore', 'Singapore and SE Asia'], ['Australia/Sydney', 'Australia East'], ['UTC', 'UTC'],
];
const zoneLabel = z => ZONES.find(([k]) => k === z)?.[1] || z;
// Minutes the zone is ahead of UTC at a given moment.
const offsetAt = (tz, ms) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms)).map(x => [x.type, x.value]));
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - Math.floor(ms / 60000) * 60000) / 60000;
};
// A wall-clock time in a zone, as a UTC timestamp.
export const zonedToUtc = (date, time, tz) => {
  const [y, m, d] = date.split('-').map(Number), [hh, mm] = time.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let t = guess - offsetAt(tz, guess) * 60000;
  t = guess - offsetAt(tz, t) * 60000;
  return new Date(t).toISOString();
};

// Checks the date and times on the event form and works out when it starts and ends in UTC.
export function eventTimes(v, now = new Date()) {
  const errors = [];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date || '') || isNaN(Date.parse(`${v.date}T00:00:00Z`))) { errors.push('Date: please pick the day of the event.'); return { errors }; }
  const today = isoDay(now);
  if (v.date < addDays(today, -1)) errors.push('Date: that day has already passed.');
  if (v.date > addDays(today, 366)) errors.push('Date: please add events at most a year ahead.');
  if (!ZONES.some(([k]) => k === v.zone)) errors.push('Time zone: please choose one.');
  const t = x => /^([01]\d|2[0-3]):[0-5]\d$/.test(x || '');
  if (v.start && !t(v.start)) errors.push('Starts at: please use the form HH:MM, for example 18:30.');
  if (v.end && !t(v.end)) errors.push('Ends at: please use the form HH:MM, for example 21:00.');
  if (v.end && !v.start) errors.push('Ends at: please give a start time too, or leave both empty for an all-day event.');
  if (errors.length) return { errors };
  if (!v.start) return { errors, allDay: true, startUtc: `${v.date}T00:00:00.000Z`, endUtc: `${addDays(v.date, 1)}T12:00:00.000Z` };
  const startUtc = zonedToUtc(v.date, v.start, v.zone);
  let endUtc = v.end ? zonedToUtc(v.date, v.end, v.zone) : new Date(Date.parse(startUtc) + 2 * 3600e3).toISOString();
  if (endUtc <= startUtc) endUtc = new Date(Date.parse(endUtc) + 86400e3).toISOString(); // ends after midnight
  return { errors, allDay: false, startUtc, endUtc };
}

const hm = (iso, tz) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
const utcHm = iso => iso.slice(11, 16);
const dateTile = date => { const d = new Date(`${date}T00:00:00Z`); return `<span class="evdate" aria-hidden="true"><span>${DAYS[d.getUTCDay()].slice(0, 3)}</span><b>${d.getUTCDate()}</b><span>${MONTHS[d.getUTCMonth()].slice(0, 3)}</span></span>`; };
const longDay = date => { const d = new Date(`${date}T00:00:00Z`); return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`; };

export function eventCard(e, h) {
  const utcDay = e.startUtc.slice(0, 10) !== e.date ? ` on ${dayName(e.startUtc.slice(0, 10))}` : '';
  const when = e.allDay ? 'All day' : `${hm(e.startUtc, e.zone)}–${hm(e.endUtc, e.zone)} ${zoneLabel(e.zone)} time${e.zone === 'UTC' ? '' : ` (${utcHm(e.startUtc)}–${utcHm(e.endUtc)} UTC${utcDay})`}`;
  return `<article class="event" id="ev-${esc(e.id)}">
${dateTile(e.date)}
<div class="evbody">
  <h3>${esc(e.title)}${e.example ? '<span class="evexample">Example</span>' : ''}</h3>
  <p class="evwhen"><time datetime="${esc(e.startUtc)}">${esc(longDay(e.date))}</time>, ${esc(when)}${e.allDay ? '' : `<span class="evlocal" data-s="${esc(e.startUtc)}" data-e="${esc(e.endUtc)}"></span>`}</p>
  <p class="evby">Hosted by <b>${esc(e.organiser)}</b>${e.guild ? `, ${esc(e.guild)}` : ''}${e.where ? `<span class="evwhere">Where: ${esc(e.where)}</span>` : ''}</p>
  ${e.text ? String(e.text).split(/\n\s*\n/).map(x => `<p>${esc(x.trim())}</p>`).join('') : ''}
  ${h.ics || e.article ? `<p class="evlinks">${h.ics ? `<a href="${esc(h.ics(e))}" download>Add to my calendar</a>` : ''}${e.article ? `<a href="${h.pre}article/${esc(e.article)}.html">Read the story</a>` : ''}</p>` : ''}
</div>
${e.image?.src ? `<img class="evpic" src="${esc(h.pre + e.image.src)}" alt="${esc(e.image.alt || '')}" loading="lazy"${e.image.width ? ` width="${+e.image.width}" height="${+e.image.height}"` : ''}>` : ''}
</article>`;
}

// Fills in each visitor's own local time next to the event times.
const LOCAL_TIME_SCRIPT = `<script>{for(const s of document.querySelectorAll('.evlocal')){try{const f={hour:'2-digit',minute:'2-digit'},a=new Date(s.dataset.s),b=new Date(s.dataset.e);s.textContent='Your time: '+a.toLocaleDateString([], {weekday:'short',day:'numeric',month:'short'})+', '+a.toLocaleTimeString([],f)+'–'+b.toLocaleTimeString([],f)}catch(e){}}}</script>`;

export function calendarBand(events, h, { compact = false } = {}) {
  const add = `<a class="button" href="${h.pre}write/event.html">Add your event</a>`;
  if (compact) {
    if (!events.length) return '';
    return `<div class="evsoon"><h3>Coming up</h3><ul>${events.slice(0, 3).map(e => `<li>${dateTile(e.date)}<span><b>${esc(e.title)}</b><span>${esc(e.allDay ? 'All day' : `${hm(e.startUtc, e.zone)} ${zoneLabel(e.zone)} time`)}, hosted by ${esc(e.organiser)}</span></span></li>`).join('')}</ul><a class="more" href="${h.pre}section/events.html#calendar">The full calendar</a></div>`;
  }
  return `<section class="band evband" id="calendar" aria-labelledby="cal-h">
<header><h2 id="cal-h">Calendar</h2><a class="more" href="${h.pre}rules.html">Rules</a></header>
<div class="adsintro"><p>Guild festivals, contests, markets and meet-ups on Runeteria. Anyone can add an event; the editor checks each one first. Times are shown in the host’s time zone and in UTC, and in your own time when your browser allows it.</p>${add}</div>
${events.length ? `<div class="events">${events.map(e => eventCard(e, h)).join('\n')}</div>${LOCAL_TIME_SCRIPT}` : '<p class="empty">Nothing on the calendar right now. Planning something? Add it.</p>'}
</section>`;
}

// One event as an .ics file, for phones and calendar apps.
export function icsFor(e, url) {
  const fold = s => s.match(/.{1,70}/g).join('\r\n ');
  const txt = s => String(s || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  const stamp = iso => iso.replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//The Rune Herald//Calendar//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${e.id}@theruneherald`, `DTSTAMP:${stamp(new Date().toISOString())}`,
    ...(e.allDay ? [`DTSTART;VALUE=DATE:${e.date.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDays(e.date, 1).replace(/-/g, '')}`] : [`DTSTART:${stamp(e.startUtc)}`, `DTEND:${stamp(e.endUtc)}`]),
    `SUMMARY:${txt(e.title)}`, `DESCRIPTION:${txt([`Hosted by ${e.organiser}${e.guild ? `, ${e.guild}` : ''}.`, e.where ? `Where: ${e.where}.` : '', e.text || '', `From The Rune Herald calendar: ${url}`].filter(Boolean).join('\n\n'))}`,
    ...(e.where ? [`LOCATION:${txt(`Runeteria: ${e.where}`)}`] : []), `URL:${url}`, 'END:VEVENT', 'END:VCALENDAR'];
  return lines.map(fold).join('\r\n') + '\r\n';
}

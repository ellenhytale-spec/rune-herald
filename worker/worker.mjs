// The Rune Herald on Cloudflare Workers.
// fetch:     serves every page from content kept in D1, rendered with ../src/render.mjs
// scheduled: reads the public market and wealth ranking on runeteria.com and keeps the market board
//   "0,30 * * * *"  market  -> snap + item rows
//   "15,45 * * * *" wealth  -> wealth rows
//   "5,35 * * * *"  summary -> meta 'market' (the board the pages show), prunes data older than 30 days
//   "25,55 * * * *" weekly  -> on Mondays, the market report article first; otherwise the next pages of the
//                              daily leaderboard reading (extras.mjs), and meta 'week' once a day's reading is complete
import { createRenderer, showThroughSvg } from './render.mjs';
import { desk } from './desk.mjs';
import { ADS, entryToAd, entryToEvent } from './community.mjs';
import { sweepTick, marketReport, reportSlug, icsFor, NOT_STAFF } from './extras.mjs';

const FONTS = 'https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,500;0,600;1,400&family=IM+Fell+Double+Pica:ital@0;1&family=IM+Fell+English+SC&family=UnifrakturCook:wght@700&display=swap';
const UA = 'TheRuneHerald/1.0 (independent community newspaper; reads the public market every 30 minutes)';
const MAX_WALLET = 99999999; // largest wallet, in copper (runeteria.com wiki)
const IMAGES = 'https://raw.githubusercontent.com/ellenhytale-spec/rune-herald/main/images'; // the paper's photos live on GitHub
const IMAGE_TYPES = { webp: 'image/webp', jpg: 'image/jpeg', png: 'image/png' };
const COIN = { copper: 1, bronze: 1, silver: 100, gold: 10000 };

// ---------- pages ----------
async function loadContent(env) {
  const now = new Date().toISOString();
  const [meta, arts, adRows, evRows] = await env.DB.batch([
    env.DB.prepare("SELECT key, json FROM meta WHERE key IN ('site','guilds','market','week')"),
    env.DB.prepare('SELECT json FROM articles'),
    // Published trade ads that are still within their days on the Trade page, with their picture if any.
    env.DB.prepare("SELECT s.id, s.json, s.updated, m.id AS mid, m.width, m.height FROM submission s LEFT JOIN media m ON m.submission_id = s.id AND m.slot = 'image1' WHERE s.kind = 'ad' AND s.status = 'published' AND s.updated >= ? ORDER BY s.updated DESC LIMIT ?").bind(new Date(Date.now() - ADS.days * 86400e3).toISOString(), ADS.max),
    // Published events that are not over yet, soonest first.
    env.DB.prepare("SELECT s.id, s.json, m.id AS mid, m.width, m.height FROM submission s LEFT JOIN media m ON m.submission_id = s.id AND m.slot = 'image1' WHERE s.kind = 'event' AND s.status = 'published' AND json_extract(s.json, '$.endUtc') >= ? ORDER BY json_extract(s.json, '$.startUtc') LIMIT 40").bind(now),
  ]);
  const m = Object.fromEntries(meta.results.map(r => [r.key, JSON.parse(r.json)]));
  const ads = adRows.results.map(a => entryToAd({ id: a.id, values: JSON.parse(a.json), media: a.mid ? [{ id: a.mid, slot: 'image1', width: a.width, height: a.height }] : [] }, { date: a.updated.slice(0, 16), mediaUrl: id => `media/${id}` }));
  const sent = evRows.results.map(e => entryToEvent({ id: e.id, values: JSON.parse(e.json), media: e.mid ? [{ id: e.mid, slot: 'image1', width: e.width, height: e.height }] : [] }, { mediaUrl: id => `media/${id}` }));
  // The editor's own entries (meta 'site'.events) and the ones players sent in.
  const events = [...(m.site.events || []), ...sent].filter(e => e.endUtc >= now).sort((a, b) => a.startUtc.localeCompare(b.startUtc));
  return { site: { ...m.site, articles: arts.results.map(r => JSON.parse(r.json)) }, guilds: m.guilds || null, market: m.market || null, ads, adDays: ADS.days,
    week: m.week || { day: null }, events, avatar: name => `/avatar/${encodeURIComponent(name)}`, exclude: m.site.weekExclude || [], ics: (e, pre) => `${pre}event/${e.id}.ics` };
}

const send = (body, type, status = 200, maxAge = 60) => new Response(body, { status, headers: { 'content-type': type, 'cache-control': `public, max-age=${maxAge}` } });

async function handle(request, env) {
  const url = new URL(request.url);
  let p = decodeURIComponent(url.pathname);
  if (p === '/assets/paper/showthrough.svg') return send(showThroughSvg(), 'image/svg+xml', 200, 86400);
  if (p.startsWith('/assets/images/')) {
    const name = p.slice(15), ext = name.split('.').pop();
    if (!/^[a-z0-9-]+\.(webp|jpg|png)$/.test(name)) return send('Not found', 'text/plain', 404);
    const img = await fetch(`${IMAGES}/${name}`, { cf: { cacheTtl: 86400, cacheEverything: true } });
    if (!img.ok) return send('Not found', 'text/plain', 404);
    return new Response(img.body, { headers: { 'content-type': IMAGE_TYPES[ext], 'cache-control': 'public, max-age=86400' } });
  }
  // Head pictures for the weekly page, only for players on this week's lists.
  const av = p.match(/^\/avatar\/([A-Za-z0-9_]{2,32})$/);
  if (av) {
    const w = await env.DB.prepare("SELECT json FROM meta WHERE key = 'week'").first();
    const L = w ? JSON.parse(w.json).lists || {} : {};
    const listed = ['played', 'levels', 'earned'].some(k => (L[k] || []).some(r => String(r.name).toLowerCase() === av[1].toLowerCase()));
    if (!listed) return send('Not found', 'text/plain', 404);
    let img;
    try { img = await fetch(`https://runeteria.com/api/avatar?username=${av[1]}&size=128&dimension=2d&crop=head`, { headers: { 'user-agent': UA }, cf: { cacheTtl: 86400, cacheEverything: true } }); }
    catch { return send('Not found', 'text/plain', 404); }
    const type = (img.headers.get('content-type') || '').split(';')[0];
    if (!img.ok || !['image/png', 'image/webp', 'image/jpeg', 'image/gif'].includes(type)) return send('Not found', 'text/plain', 404);
    return new Response(img.body, { headers: { 'content-type': type, 'cache-control': 'public, max-age=86400' } });
  }
  const ev = p.match(/^\/event\/([A-Za-z0-9-]{1,64})\.ics$/);
  if (ev) {
    const e = (await loadContent(env)).events.find(x => x.id === ev[1]);
    if (!e) return send('Not found', 'text/plain', 404);
    return new Response(icsFor(e, `${url.origin}/section/events#ev-${e.id}`), { headers: { 'content-type': 'text/calendar; charset=utf-8', 'content-disposition': `attachment; filename="${e.id}.ics"`, 'cache-control': 'public, max-age=300' } });
  }
  if (p.startsWith('/assets/')) {
    const f = await env.DB.prepare('SELECT type, body FROM files WHERE path = ?').bind(p.slice(8)).first();
    return f ? send(f.body, f.type, 200, 3600) : send('Not found', 'text/plain', 404);
  }
  if (p === '/api/market') {
    const r = await env.DB.prepare("SELECT json FROM meta WHERE key = 'market'").first();
    return send(r?.json || 'null', 'application/json; charset=utf-8');
  }
  if (p === '/robots.txt') return send('User-agent: *\nAllow: /\nDisallow: /admin\n', 'text/plain', 200, 86400);
  p = p.replace(/\.html$/, '').replace(/\/+$/, '') || '/index';
  if (p === '/rules' || p === '/write' || p.startsWith('/write/') || p === '/admin' || p.startsWith('/admin/') || p.startsWith('/media/')) {
    const load = async () => { const c = await loadContent(env); return { site: c.site, r: createRenderer({ ...c, pre: '/', fontsHref: FONTS }) }; };
    const res = await desk(request, env, p, url, load);
    if (res) return res;
  }
  const r = createRenderer({ ...(await loadContent(env)), pre: '/', fontsHref: FONTS });
  let page = null;
  if (p === '/index') page = r.frontPage();
  else if (p === '/about') page = r.about();
  else if (p === '/market') page = r.marketPage();
  else if (p === '/week') page = r.weekPage();
  else if (p === '/advice') page = r.advicePage();
  else if (p.startsWith('/section/')) page = r.sectionPage(p.slice(9));
  else if (p.startsWith('/article/')) page = r.articlePage(p.slice(9));
  return page ? send(page, 'text/html; charset=utf-8') : send(r.notFound(), 'text/html; charset=utf-8', 404);
}

// ---------- collecting ----------
const int = s => (s == null ? null : parseInt(String(s).replace(/,/g, ''), 10));
const decode = s => s.replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const coins = label => { let c = 0, any = false; for (const [, n, u] of label.matchAll(/([\d,.]+)\s*(copper|bronze|silver|gold|[gsc])\b/gi)) { any = true; const k = u.toLowerCase(); c += Math.round(parseFloat(n.replace(/,/g, '')) * (COIN[k] || { g: 10000, s: 100, c: 1 }[k])); } return any ? c : null; };

// Read only as much of the market page as the table needs, then stop downloading.
// Only the newly arrived text is searched each time, so the cost stays linear in the page size.
async function readUntil(res, endMarker, afterMarker) {
  const reader = res.body.getReader(), dec = new TextDecoder(), keep = Math.max(endMarker.length, afterMarker.length);
  let s = '', a = -1;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const from = Math.max(0, s.length - keep);
    s += dec.decode(value, { stream: true });
    if (a < 0) { a = s.indexOf(afterMarker, from); if (a < 0) continue; }
    if (s.indexOf(endMarker, Math.max(a, from)) >= 0) { await reader.cancel(); break; }
  }
  return s;
}

// The totals strip: "627 shops · 4,262 listings · 606 sold today". Only the text just before each
// "sold today" is cleaned of tags, not the whole page.
// runeteria.com changed “sold today” to “Sales in 24h” (and capitalised the labels) on 20 Dec 2026; both forms are read.
const STATS = /(\d[\d,]*)\s*shops\D{0,12}?(\d[\d,]*)\s*listings\D{0,12}?(\d[\d,]*)\s*(?:sold today|sales in 24h)/i;
function marketTotals(h) {
  for (const key of ['Sales in 24h', 'sold today']) {
    for (let k = h.indexOf(key); k >= 0; k = h.indexOf(key, k + key.length)) {
      const m = h.slice(Math.max(0, k - 2000), k + key.length).replace(/<!--.*?-->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').match(STATS);
      if (m) return m;
    }
  }
  return null;
}

export function parseMarket(h) {
  const stats = marketTotals(h);
  const items = [];
  for (const row of h.split('<tr role="row"').slice(1)) {
    const id = row.match(/href="\/market\?item=([^"&]+)"/)?.[1];
    if (!id) continue;
    const pc = row.includes('_cellPrice') ? row.slice(row.indexOf('_cellPrice')) : '';
    const label = pc.match(/aria-label="([^"]+)"/)?.[1];
    items.push({
      id, name: decode((row.match(/_rowName\b[^>]*>([^<]+)</)?.[1] || id).trim()), cat: decode(row.match(/_rowCat">([^<]*)</)?.[1] || ''),
      available: int(row.match(/([\d,]+) available</)?.[1]), soldWeek: int(row.match(/([\d,]+) sold this week</)?.[1]),
      sellers: int(row.match(/_cellSellers"[^>]*>([\d,]+)</)?.[1]),
      price: label ? coins(label) : />Free</.test(pc) ? 0 : null,
    });
  }
  return { shops: int(stats?.[1]), listings: int(stats?.[2]), soldToday: int(stats?.[3]), items };
}

export function parseWealth(h) {
  const seen = new Map();
  for (const [, rank, name, value] of h.matchAll(/\\"rank\\":(\d+),\\"key\\":\\"[^"\\]*\\",\\"name\\":\\"([^"\\]+)\\",\\"value\\":\\"([^"\\]+)\\"/g)) {
    if (!seen.has(+rank)) seen.set(+rank, { rank: +rank, name, label: value, copper: coins(value) });
  }
  return [...seen.values()].sort((a, b) => a.rank - b.rank).slice(0, 5);
}

async function collectMarket(env) {
  const res = await fetch('https://runeteria.com/market', { headers: { 'user-agent': UA } });
  if (!res.ok) throw new Error(`market ${res.status}`);
  const m = parseMarket(await readUntil(res, '</table>', '<tr role="row"'));
  if (!m.items.length) throw new Error('market: no items parsed');
  const at = new Date().toISOString();
  const snap = await env.DB.prepare('INSERT INTO snap (at, shops, listings, sold_today, n) VALUES (?,?,?,?,?)').bind(at, m.shops, m.listings, m.soldToday, m.items.length).run();
  const sid = snap.meta.last_row_id;
  const ins = env.DB.prepare('INSERT INTO item (snap_id, item_id, name, cat, price, available, sold_week, sellers) VALUES (?,?,?,?,?,?,?,?)');
  await env.DB.batch(m.items.map(it => ins.bind(sid, it.id, it.name, it.cat, it.price, it.available, it.soldWeek, it.sellers)));
  console.log(JSON.stringify({ job: 'market', at, items: m.items.length, shops: m.shops }));
}

async function collectWealth(env) {
  const res = await fetch('https://runeteria.com/rankings?group=general&board=general.gold', { headers: { 'user-agent': UA } });
  if (!res.ok) throw new Error(`wealth ${res.status}`);
  const top = parseWealth(await res.text());
  if (!top.length) throw new Error('wealth: nothing parsed');
  const at = new Date().toISOString();
  const ins = env.DB.prepare('INSERT INTO wealth (at, rank, name, label, copper) VALUES (?,?,?,?,?)');
  await env.DB.batch(top.map(p => ins.bind(at, p.rank, p.name, p.label, p.copper)));
  console.log(JSON.stringify({ job: 'wealth', at, n: top.length }));
}

// ---------- the board ----------
async function summarize(env) {
  const latest = await env.DB.prepare('SELECT * FROM snap ORDER BY id DESC LIMIT 1').first();
  if (!latest) return;
  const since = new Date(Date.parse(latest.at) - 24 * 3600e3).toISOString();
  const [cur, hist, wealth] = await env.DB.batch([
    env.DB.prepare('SELECT item_id, name, cat, price, available, sold_week, sellers FROM item WHERE snap_id = ? ORDER BY sold_week DESC').bind(latest.id),
    env.DB.prepare("SELECT item_id, group_concat(ifnull(price, ''), ',') AS prices FROM (SELECT item.item_id, item.price FROM item JOIN snap ON snap.id = item.snap_id WHERE snap.at >= ? ORDER BY snap.id) GROUP BY item_id").bind(since),
    env.DB.prepare(`SELECT rank, name, label FROM wealth WHERE at = (SELECT max(at) FROM wealth) AND ${NOT_STAFF} ORDER BY rank LIMIT 5`),
  ]);
  const series = Object.fromEntries(hist.results.map(r => [r.item_id, r.prices.split(',').map(x => (x === '' ? null : +x))]));
  const items = cur.results.map(r => {
    const s = series[r.item_id] || [r.price];
    const first = s.find(x => x != null);
    const step = Math.max(1, Math.ceil(s.length / 24));
    const it = {
      id: r.item_id, name: r.name, cat: r.cat, price: r.price, available: r.available, soldWeek: r.sold_week, sellers: r.sellers,
      weeks: r.sold_week > 0 && r.available != null ? r.available / r.sold_week : null,
      change: s.length < 2 || first == null || r.price == null ? null : first === 0 ? (r.price === 0 ? 0 : null) : (r.price - first) / first * 100,
      spark: s.filter((_, i) => i % step === 0 || i === s.length - 1),
    };
    if (r.price != null && r.price > MAX_WALLET) it.unreliable = 'Price is above what any wallet can hold.';
    else if (r.available != null && r.available <= 2) it.unreliable = `Only ${r.available} listed.`;
    return it;
  });
  const ok = items.filter(it => !it.unreliable);
  const pick = (list, n = 5) => list.slice(0, n).map(({ spark, ...rest }) => rest);
  const board = {
    updated: latest.at,
    totals: { shops: latest.shops, listings: latest.listings, soldToday: latest.sold_today },
    items,
    lists: {
      bestSellers: pick([...items].sort((a, b) => b.soldWeek - a.soldWeek)),
      sellingOut: pick(ok.filter(it => it.weeks != null && it.soldWeek >= 500).sort((a, b) => a.weeks - b.weeks)),
      glut: pick(ok.filter(it => it.weeks != null && it.weeks >= 5 && (it.price ?? 0) <= 1).sort((a, b) => b.weeks - a.weeks)),
      movers: pick(ok.filter(it => it.change != null && it.change !== 0).sort((a, b) => Math.abs(b.change) - Math.abs(a.change))),
    },
    wealth: wealth.results.map((w, i) => ({ ...w, rank: i + 1 })),
    unreliableNote: 'only one or two units listed, or a price above what any wallet can hold (99,999,999 copper).',
  };
  const old = new Date(Date.now() - 30 * 86400e3).toISOString();
  await env.DB.batch([
    env.DB.prepare("INSERT INTO meta (key, json) VALUES ('market', ?) ON CONFLICT(key) DO UPDATE SET json = excluded.json").bind(JSON.stringify(board)),
    env.DB.prepare('DELETE FROM item WHERE snap_id IN (SELECT id FROM snap WHERE at < ?)').bind(old),
    env.DB.prepare('DELETE FROM snap WHERE at < ?').bind(old),
    env.DB.prepare('DELETE FROM wealth WHERE at < ?').bind(old),
  ]);
  console.log(JSON.stringify({ job: 'summary', items: items.length }));
}

// ---------- the weekly jobs ----------
// On Mondays from 07:00 UTC the market report is written first (once); every other run reads the next
// pages of today's leaderboards. The very first run writes a report straight away.
async function weekly(env) {
  const now = new Date();
  const last = await env.DB.prepare("SELECT json FROM meta WHERE key = 'report'").first();
  const slug = reportSlug(now);
  if (!last || (now.getUTCDay() === 1 && now.getUTCHours() >= 7 && JSON.parse(last.json).slug !== slug)) {
    const a = await marketReport(env, { now, maxWallet: MAX_WALLET });
    await env.DB.prepare("INSERT INTO meta (key, json) VALUES ('report', ?) ON CONFLICT(key) DO UPDATE SET json = excluded.json").bind(JSON.stringify({ slug: a?.slug || slug, at: now.toISOString() })).run();
    console.log(JSON.stringify({ job: 'report', slug: a?.slug || null }));
    return;
  }
  const out = await sweepTick(env, { ua: UA, perTick: 20, now });
  console.log(JSON.stringify({ job: 'sweep', ...out }));
}

export default {
  async fetch(request, env) {
    try { return await handle(request, env); }
    catch (e) { console.error(JSON.stringify({ error: String(e), url: request.url })); return send('The paper could not be printed just now. Try again in a minute.', 'text/plain; charset=utf-8', 500, 0); }
  },
  async scheduled(controller, env, ctx) {
    const c = controller.cron;
    if (env.MODE === 'dev') { await collectMarket(env); await collectWealth(env); await summarize(env); return; }
    if (c === '0,30 * * * *') await collectMarket(env);
    else if (c === '15,45 * * * *') await collectWealth(env);
    else if (c === '5,35 * * * *') await summarize(env);
    else if (c === '25,55 * * * *') await weekly(env);
  },
};

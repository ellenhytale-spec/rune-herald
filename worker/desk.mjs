// The Worker side of writing for the paper: entries and their pictures go into D1 and wait
// at the editor's desk (/admin) until the editor publishes them.
// The desk key is the Worker secret ADMIN_KEY, which the editor sets in the Cloudflare dashboard.
import { FORMS, LIMITS, checkEntry, flagsFor, entryToArticle, entryToAd, entryToEvent, rulesPage, writePage, entryForm, thanksPage, errorPage, deskLogin, deskPage } from './community.mjs';

const enc = new TextEncoder();
const page = (body, status = 200, headers = {}) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...headers } });
const PUBLIC = { 'cache-control': 'public, max-age=300' };
const PRIVATE = { 'x-frame-options': 'DENY', 'x-robots-tag': 'noindex' };
const redirect = (to, headers = {}) => new Response(null, { status: 303, headers: { location: to, 'cache-control': 'no-store', ...headers } });
const missing = () => new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain' } });

// ---------- small helpers ----------
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
async function hmac(key, msg) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', k, enc.encode(msg)));
}
// Compares two secrets without revealing, through timing, where they differ.
async function same(a, b) {
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest('SHA-256', enc.encode(String(s)))));
  return crypto.subtle.timingSafeEqual(x, y);
}
const toB64 = u8 => {
  if (u8.toBase64) return u8.toBase64();
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
};
const fromB64 = s => {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s);
  const bin = atob(s), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return u8;
};
const newId = n => crypto.randomUUID().replace(/-/g, '').slice(0, n);
const slugify = s => String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'entry';
function localStamp(tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

// ---------- pictures: only PNG, JPEG and WebP, recognised by their first bytes ----------
function sniff(b) {
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  return null;
}
function dimensions(b, type) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  try {
    if (type === 'image/png') return [dv.getUint32(16), dv.getUint32(20)];
    if (type === 'image/webp') {
      const f = String.fromCharCode(b[12], b[13], b[14], b[15]);
      if (f === 'VP8X') return [1 + (b[24] | b[25] << 8 | b[26] << 16), 1 + (b[27] | b[28] << 8 | b[29] << 16)];
      if (f === 'VP8L') { const v = dv.getUint32(21, true); return [(v & 0x3FFF) + 1, ((v >>> 14) & 0x3FFF) + 1]; }
      if (f === 'VP8 ') return [dv.getUint16(26, true) & 0x3FFF, dv.getUint16(28, true) & 0x3FFF];
    }
    if (type === 'image/jpeg') {
      let i = 2;
      while (i + 9 < b.length) {
        if (b[i] !== 0xFF) { i++; continue; }
        const m = b[i + 1];
        if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return [dv.getUint16(i + 7), dv.getUint16(i + 5)];
        i += 2 + dv.getUint16(i + 2);
      }
    }
  } catch { /* unreadable header: size unknown */ }
  return [null, null];
}

// ---------- spam limits: a salted hash of the connection's address, kept for one day ----------
async function salt(env) {
  const get = () => env.DB.prepare("SELECT json FROM meta WHERE key = 'salt'").first();
  let row = await get();
  if (!row) { await env.DB.prepare("INSERT OR IGNORE INTO meta (key, json) VALUES ('salt', ?)").bind(JSON.stringify(newId(32))).run(); row = await get(); }
  return JSON.parse(row.json);
}
async function who(request, env) {
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  return b64url(await crypto.subtle.digest('SHA-256', enc.encode(`${await salt(env)}|${ip}`))).slice(0, 22);
}
const since = ms => new Date(Date.now() - ms).toISOString();
const countSince = async (env, key, ms) => (await env.DB.prepare('SELECT count(*) AS n FROM ratelimit WHERE key = ? AND at > ?').bind(key, since(ms)).first()).n;
const mark = (env, key) => env.DB.prepare('INSERT INTO ratelimit (key, at) VALUES (?, ?)').bind(key, new Date().toISOString());

// ---------- the editor's session: a signed cookie, valid for 7 days ----------
async function session(request, env) {
  if (!env.ADMIN_KEY) return null;
  const m = (request.headers.get('cookie') || '').match(/(?:^|;\s*)rh_desk=(\d+)\.([\w-]+)/);
  if (!m || +m[1] < Date.now()) return null;
  if (!(await same(m[2], await hmac(env.ADMIN_KEY, `desk.${m[1]}`)))) return null;
  return { csrf: await hmac(env.ADMIN_KEY, `csrf.${m[1]}`) };
}
const sameOrigin = (request, url) => { const o = request.headers.get('origin'); return !o || o === url.origin; };

// ---------- sending an entry ----------
async function submit(request, env, kind, load) {
  const { r } = await load();
  if (+(request.headers.get('content-length') || 0) > 6000000) return page(errorPage(r, '/', 'That entry is too large', 'Together, the pictures can be at most about 5 MB. Please choose smaller pictures and try again.'), 413);
  let fd;
  try { fd = await request.formData(); } catch { return page(errorPage(r, '/', 'Something went wrong', 'The entry could not be read. Please try again.'), 400); }
  if ((fd.get('website') || '') !== '') return redirect(`/write/thanks?kind=${kind}`); // only bots fill in the hidden field
  const { values, files, errors } = checkEntry(kind, fd);
  const label = slot => FORMS[kind].pictures.slots.find(s => s.name === slot)?.label || 'Picture';
  const pics = [];
  for (const { slot, file } of files) {
    if (file.size > LIMITS.imageBytes) { errors.push(`${label(slot)}: this picture is too large. Please use one under 1.3 MB.`); continue; }
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniff(bytes);
    if (!type) { errors.push(`${label(slot)}: please use a PNG, JPG or WebP picture.`); continue; }
    const [width, height] = dimensions(bytes, type);
    pics.push({ slot, type, width, height, data: toB64(bytes) });
  }
  if (errors.length) return page(entryForm(r, kind, { pre: '/', values, errors }), 400);
  const me = await who(request, env), key = `entry:${me}`;
  const [hour, day, waiting] = await Promise.all([countSince(env, key, 3600e3), countSince(env, key, 86400e3), env.DB.prepare("SELECT count(*) AS n FROM submission WHERE status = 'pending'").first()]);
  if (hour >= LIMITS.perHour || day >= LIMITS.perDay) return page(errorPage(r, '/', 'Please slow down', 'You have sent several entries in a short time. Please wait a while before sending another one.'), 429);
  if (waiting.n >= LIMITS.pending) return page(errorPage(r, '/', 'The editor\u2019s desk is full', 'Many entries are waiting to be read. Please try again in a few days.'), 503);
  const id = newId(16), now = new Date().toISOString();
  const contact = values.contact || null;
  delete values.contact;
  await env.DB.batch([
    env.DB.prepare('INSERT INTO submission (id, kind, status, created, name, contact, json, flags) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(id, kind, 'pending', now, values[FORMS[kind].nameField], contact, JSON.stringify(values), JSON.stringify(flagsFor(values))),
    ...pics.map(p => env.DB.prepare('INSERT INTO media (id, submission_id, slot, type, width, height, data, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(newId(20), id, p.slot, p.type, p.width, p.height, p.data, now)),
    mark(env, key),
    env.DB.prepare('DELETE FROM ratelimit WHERE at < ?').bind(since(86400e3)),
  ]);
  console.log(JSON.stringify({ job: 'entry', kind, id, pictures: pics.length }));
  return redirect(`/write/thanks?kind=${kind}`);
}

// ---------- the desk ----------
const TABS = ['pending', 'published', 'declined'];
async function mediaFor(env, ids) {
  if (!ids.length) return [];
  return (await env.DB.prepare('SELECT id, submission_id, slot, width, height FROM media WHERE submission_id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(ids)).all()).results;
}
const asEntry = (row, media) => ({ id: row.id, kind: row.kind, values: JSON.parse(row.json), media: media.filter(m => m.submission_id === row.id) });

async function deskView(env, r, tab, csrf) {
  const [counts, rows] = await env.DB.batch([
    env.DB.prepare('SELECT status, count(*) AS n FROM submission GROUP BY status'),
    env.DB.prepare('SELECT id, kind, status, created, updated, name, contact, json, flags, note, slug FROM submission WHERE status = ? ORDER BY created DESC LIMIT 30').bind(tab),
  ]);
  const media = await mediaFor(env, rows.results.map(x => x.id));
  const items = rows.results.map(x => ({ ...x, flags: JSON.parse(x.flags || '[]') }));
  const articleFor = it => { try { if (it.kind === 'event') return entryToEvent(asEntry(it, media), { mediaUrl: id => `media/${id}` }); if (it.kind === 'ad') return entryToAd(asEntry(it, media), { date: (it.status === 'published' && it.updated || it.created).slice(0, 16), mediaUrl: id => `media/${id}` }); return entryToArticle(asEntry(it, media), { slug: it.slug || 'preview', date: it.created.slice(0, 16), mediaUrl: id => `media/${id}` }); } catch { return null; } };
  return deskPage(r, { tab, counts: Object.fromEntries(counts.results.map(c => [c.status, c.n])), items, csrf, articleFor });
}

async function act(env, site, fd) {
  const id = String(fd.get('id') || ''), action = String(fd.get('action') || '');
  const row = await env.DB.prepare('SELECT * FROM submission WHERE id = ?').bind(id).first();
  if (!row) return;
  const now = new Date().toISOString();
  if (action === 'publish' && (row.kind === 'ad' || row.kind === 'event')) {
    // Ads and events are not articles: ads show on the Trade page for a set number of days from now,
    // events on the calendar until they are over.
    await env.DB.prepare("UPDATE submission SET status = 'published', slug = NULL, note = NULL, updated = ? WHERE id = ?").bind(now, id).run();
  } else if (action === 'publish') {
    const v = JSON.parse(row.json);
    const slug = row.slug || `${slugify(row.kind === 'character' ? v.name : v.title)}-${row.id.slice(0, 4)}`;
    const a = entryToArticle(asEntry(row, await mediaFor(env, [row.id])), { slug, date: localStamp(site.timezone || 'Europe/Belgrade'), mediaUrl: mid => `media/${mid}` });
    await env.DB.batch([
      env.DB.prepare('INSERT OR REPLACE INTO articles (slug, section, date, json) VALUES (?, ?, ?, ?)').bind(slug, a.section, a.date, JSON.stringify(a)),
      env.DB.prepare("UPDATE submission SET status = 'published', slug = ?, note = NULL, updated = ? WHERE id = ?").bind(slug, now, id),
    ]);
  } else if (action === 'decline') {
    await env.DB.prepare("UPDATE submission SET status = 'declined', note = ?, updated = ? WHERE id = ?").bind(String(fd.get('note') || '').slice(0, 200) || null, now, id).run();
  } else if (action === 'unpublish') {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM articles WHERE slug = ?').bind(row.slug || ''),
      env.DB.prepare("UPDATE submission SET status = 'declined', note = 'Taken down', updated = ? WHERE id = ?").bind(now, id),
    ]);
  } else if (action === 'delete') {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM articles WHERE slug = ?').bind(row.slug || ''),
      env.DB.prepare('DELETE FROM media WHERE submission_id = ?').bind(id),
      env.DB.prepare('DELETE FROM submission WHERE id = ?').bind(id),
    ]);
  }
  console.log(JSON.stringify({ job: 'desk', action, id }));
}

// ---------- routes: returns a Response, or null when the path is not ours ----------
export async function desk(request, env, p, url, load) {
  const get = request.method === 'GET' || request.method === 'HEAD', post = request.method === 'POST';

  if (p.startsWith('/media/') && get) {
    const id = p.slice(7);
    if (!/^[a-f0-9]{20}$/.test(id)) return missing();
    const row = await env.DB.prepare('SELECT m.type, m.data, s.status FROM media m JOIN submission s ON s.id = m.submission_id WHERE m.id = ?').bind(id).first();
    if (!row) return missing();
    const published = row.status === 'published';
    if (!published && !(await session(request, env))) return missing();
    return new Response(fromB64(row.data), { headers: { 'content-type': row.type, 'cache-control': published ? 'public, max-age=86400' : 'private, no-store', 'x-content-type-options': 'nosniff' } });
  }
  if (p === '/rules' && get) return page(rulesPage((await load()).r, '/'), 200, PUBLIC);
  if (p === '/write' && get) return page(writePage((await load()).r, '/'), 200, PUBLIC);
  if (p === '/write/thanks' && get) { const k = url.searchParams.get('kind'); return page(thanksPage((await load()).r, FORMS[k] ? k : 'character', '/')); }
  const kind = { '/write/character': 'character', '/write/column': 'column', '/write/ad': 'ad', '/write/event': 'event' }[p] || null;
  if (kind && get) return page(entryForm((await load()).r, kind, { pre: '/' }), 200, PUBLIC);
  if (kind && post) return submit(request, env, kind, load);

  if (p === '/admin' && get) {
    const { r } = await load();
    if (!env.ADMIN_KEY) return page(deskLogin(r, { notSet: true }), 200, PRIVATE);
    const s = await session(request, env);
    if (!s) return page(deskLogin(r), 200, PRIVATE);
    const tab = TABS.includes(url.searchParams.get('tab')) ? url.searchParams.get('tab') : 'pending';
    return page(await deskView(env, r, tab, s.csrf), 200, PRIVATE);
  }
  if (p === '/admin/login' && post) {
    if (!env.ADMIN_KEY || !sameOrigin(request, url)) return redirect('/admin');
    const { r } = await load();
    const key = `login:${await who(request, env)}`;
    if (await countSince(env, key, 3600e3) >= LIMITS.loginFails) return page(deskLogin(r, { error: 'Too many wrong keys. Please try again in an hour.' }), 429, PRIVATE);
    const fd = await request.formData();
    if (!(await same(String(fd.get('key') || ''), env.ADMIN_KEY))) { await mark(env, key).run(); return page(deskLogin(r, { error: 'That key is not right.' }), 401, PRIVATE); }
    const exp = Date.now() + 7 * 86400e3;
    return redirect('/admin', { 'set-cookie': `rh_desk=${exp}.${await hmac(env.ADMIN_KEY, `desk.${exp}`)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${7 * 86400}` });
  }
  if (p === '/admin/logout' && post) return redirect('/admin', { 'set-cookie': 'rh_desk=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0' });
  if (p === '/admin/action' && post) {
    const s = await session(request, env);
    if (!s || !sameOrigin(request, url)) return redirect('/admin');
    const fd = await request.formData();
    if (!(await same(String(fd.get('csrf') || ''), s.csrf))) return redirect('/admin');
    await act(env, (await load()).site, fd);
    const tab = TABS.includes(String(fd.get('tab'))) ? String(fd.get('tab')) : 'pending';
    return redirect(`/admin?tab=${tab}`);
  }
  return null;
}

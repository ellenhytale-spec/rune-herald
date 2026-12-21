// Pages that let players write for the paper: the rules, the two entry forms, the thank-you page
// and the editor's desk. Pure templates, shared by the preview build and the Worker.
// Every page is wrapped in the paper's own shell (createRenderer().shell).
import { esc, longDate, adCard } from './render.mjs';
import { ZONES, eventTimes, eventCard } from './extras.mjs';

// Pictures are shrunk in the browser before they are sent; this is the most the server accepts.
export const LIMITS = { imageBytes: 1350000, pending: 200, perHour: 3, perDay: 10, loginFails: 10 };
// Trade ads stay on the Trade page for this many days after the editor publishes them.
export const ADS = { days: 14, max: 60 };

// The questions on each form. Used to draw the form and to check what comes back.
export const FORMS = {
  character: {
    nameField: 'player', section: 'roleplay', sectionName: 'Roleplay', what: 'character page',
    title: 'Create a character page',
    intro: 'Answer the questions below and your character gets a page of their own, laid out like a wiki entry. Only the character name and the backstory are required; leave out anything you like. The editor reads every page before it goes up.',
    groups: [
      { legend: 'About you', fields: [
        { name: 'player', label: 'Your in-game name', required: true, min: 2, max: 32, hint: 'Shown as the author. Use your in-game name only, never your real name.' },
        { name: 'contact', label: 'Discord name (optional, private)', max: 60, hint: 'Only the editor sees this, in case they need to ask you something.' },
      ] },
      { legend: 'Your character', fields: [
        { name: 'name', label: 'Character name', required: true, min: 2, max: 60 },
        { name: 'tagline', label: 'Who they are, in one line', max: 120, hint: 'Like a subtitle, for example: Exiled alchemist from the northern peaks.' },
        { name: 'race', label: 'Race or kind', max: 40 },
        { name: 'age', label: 'Age', max: 30, hint: 'In the story, for example: about three hundred winters.' },
        { name: 'guild', label: 'Guild', max: 40 },
        { name: 'home', label: 'Home', max: 60, hint: 'Where do they come from, or where do they live now?' },
        { name: 'occupation', label: 'Occupation', max: 60, hint: 'Class, trade or calling.' },
      ] },
      { legend: 'Their story', fields: [
        { name: 'quote', label: 'Something they would say', max: 200 },
        { name: 'appearance', label: 'Appearance', area: 4, max: 1200, hint: 'What do people notice first when they meet them?' },
        { name: 'personality', label: 'Personality', area: 4, max: 1200, hint: 'How do they treat others? Any habits or quirks?' },
        { name: 'backstory', label: 'Backstory', required: true, area: 9, min: 80, max: 5000, hint: 'Where do they come from, and what made them who they are? Leave an empty line between paragraphs.' },
        { name: 'goals', label: 'Goals and dreams', area: 4, max: 1200, hint: 'What do they want, and what stands in their way?' },
        { name: 'relations', label: 'Friends and rivals', area: 4, max: 1200, hint: 'Allies, rivals, family, guildmates. In-game names only.' },
        { name: 'trivia', label: 'Did you know?', area: 3, max: 800, hint: 'A fun fact, a secret, a favourite thing.' },
      ] },
    ],
    pictures: { legend: 'Pictures', note: 'A portrait of your avatar, plus up to three more pictures for the gallery: in-game screenshots or your own drawings. PNG, JPG or WebP.',
      slots: [{ name: 'avatar', label: 'Portrait of your avatar', caption: false }, { name: 'gallery1', label: 'Gallery picture 1' }, { name: 'gallery2', label: 'Gallery picture 2' }, { name: 'gallery3', label: 'Gallery picture 3' }] },
    send: 'Send my character page',
  },
  column: {
    nameField: 'author', section: 'opinion', sectionName: 'Opinion', what: 'column',
    title: 'Write a column',
    intro: 'Columns are opinion pieces written by players: about the server, your guild, the market, an event, anything on your mind. You write under your in-game name. The editor reads every column before it goes up.',
    groups: [
      { legend: 'About you', fields: [
        { name: 'author', label: 'Your in-game name', required: true, min: 2, max: 32, hint: 'Shown as the columnist. Use your in-game name only, never your real name.' },
        { name: 'bio', label: 'About you, in one line (optional)', max: 200, hint: 'Printed at the end of the column, for example: Ellen trades in rare dyes and writes about the market.' },
        { name: 'contact', label: 'Discord name (optional, private)', max: 60, hint: 'Only the editor sees this, in case they need to ask you something.' },
      ] },
      { legend: 'Your column', fields: [
        { name: 'title', label: 'Title', required: true, min: 5, max: 120 },
        { name: 'standfirst', label: 'In short', max: 240, hint: 'One or two sentences that sum up your column.' },
        { name: 'text', label: 'Your column', required: true, area: 16, min: 200, max: 8000, hint: 'Leave an empty line between paragraphs. Start a line with ## to make a subheading.' },
      ] },
    ],
    pictures: { legend: 'Pictures', note: 'Up to three pictures: in-game screenshots or your own art. The first one goes at the top of the column. PNG, JPG or WebP.',
      slots: [{ name: 'image1', label: 'Picture 1' }, { name: 'image2', label: 'Picture 2' }, { name: 'image3', label: 'Picture 3' }] },
    send: 'Send my column',
  },
  ad: {
    nameField: 'seller', section: 'trade', sectionName: 'Trade', what: 'trade ad',
    title: 'Place a trade ad',
    intro: `Selling something, looking for an item, or offering a service? Place a free ad on the Trade page. Ads are for in-game items, coins and services only. The editor reads every ad before it goes up, and ads come down by themselves after ${ADS.days} days.`,
    groups: [
      { legend: 'About you', fields: [
        { name: 'seller', label: 'Your in-game name', required: true, min: 2, max: 32, hint: 'Printed on the ad, so players know who to look for. Use your in-game name only.' },
        { name: 'contact', label: 'Discord name (optional, private)', max: 60, hint: 'Only the editor sees this, in case they need to ask you something. It is not printed on the ad.' },
      ] },
      { legend: 'Your ad', fields: [
        { name: 'type', label: 'Kind of ad', required: true, choices: [['selling', 'Selling'], ['buying', 'Buying'], ['service', 'Offering a service'], ['swap', 'Swapping']] },
        { name: 'title', label: 'What is it?', required: true, min: 3, max: 70, hint: 'Short, like a headline. For example: Oak logs, 200 pieces.' },
        { name: 'text', label: 'Details', required: true, area: 5, min: 20, max: 600, hint: 'How many, what condition, what you want in return, when you are usually online.' },
        { name: 'price', label: 'Price (optional)', max: 40, hint: 'In coins, ideally close to the market price. For example: 2 copper each, or Best offer. 100 copper make 1 silver.' },
        { name: 'where', label: 'Where to find you (optional)', max: 80, hint: 'Your shop, stall or town, and the world you play in. For example: Bravewind market, stall 4.' },
      ] },
    ],
    pictures: { legend: 'Picture', note: 'One picture of what you are selling or looking for, if you like: an in-game screenshot. PNG, JPG or WebP.',
      slots: [{ name: 'image1', label: 'Picture (optional)', caption: false }] },
    send: 'Send my ad',
  },
  event: {
    nameField: 'organiser', section: 'events', sectionName: 'Events', what: 'event',
    title: 'Add an event to the calendar',
    intro: 'Hosting a guild festival, a contest, a market day or a meet-up on Runeteria? Put it on the calendar in the Events section. The editor reads every event before it goes up, and it comes off the calendar by itself once it is over.',
    groups: [
      { legend: 'About you', fields: [
        { name: 'organiser', label: 'Your in-game name', required: true, min: 2, max: 32, hint: 'Printed as the host, so players know who to ask. Use your in-game name only.' },
        { name: 'guild', label: 'Guild hosting it (optional)', max: 40 },
        { name: 'contact', label: 'Discord name (optional, private)', max: 60, hint: 'Only the editor sees this, in case they need to ask you something.' },
      ] },
      { legend: 'Your event', fields: [
        { name: 'title', label: 'Name of the event', required: true, min: 3, max: 70, hint: 'For example: Starfall winter market.' },
        { name: 'date', label: 'Day', required: true, type: 'date', max: 10 },
        { name: 'start', label: 'Starts at (optional)', type: 'time', max: 5, hint: 'Leave both times empty for an all-day event.' },
        { name: 'end', label: 'Ends at (optional)', type: 'time', max: 5 },
        { name: 'zone', label: 'Time zone of these times', required: true, select: ZONES, max: 40, hint: 'Players see the time in your zone, in UTC and in their own time.' },
        { name: 'where', label: 'Where', max: 80, hint: 'Town, guild hall or meeting point, and the world. For example: Highreach plaza, Orbis.' },
        { name: 'text', label: 'What happens', required: true, area: 5, min: 20, max: 700, hint: 'What players can do, what to bring, any prizes, who can join.' },
      ] },
    ],
    pictures: { legend: 'Poster', note: 'A poster or an in-game screenshot for your event, if you like. PNG, JPG or WebP.',
      slots: [{ name: 'image1', label: 'Poster (optional)', caption: false }] },
    send: 'Send my event',
  },
};
export const CAPTION_MAX = 160;

export const RULES = [
  ['Respect everyone.', 'No racism, sexism, homophobia, transphobia or hate against anyone for who they are.'],
  ['Keep the language clean.', 'No slurs, insults or crude swearing.'],
  ['No harassment.', 'Do not target, mock, call out or threaten other players or guilds, in character or out of it.'],
  ['Keep real life private.', 'No real names, ages, addresses, schools, phone numbers, social media accounts or photos of real people, yours or anyone else\u2019s. Use in-game names only.'],
  ['Keep it suitable for everyone.', 'No sexual content, and no graphic violence or gore.'],
  ['No spam or advertising.', 'No links to other servers, shops or channels, no scams and no real-money trading.'],
  ['Only your own work.', 'Send only writing, screenshots and art you made yourself. Do not copy other people\u2019s text or pictures.'],
  ['Do not pretend to be someone else.', 'No impersonating staff, other players, guilds or the official Runeteria team.'],
  ['No cheats or exploits.', 'Do not describe or promote bugs, exploits or ways around the server rules.'],
  ['Leave real-world politics and religion out.', 'Your character can believe in the gods of Runeteria; the paper is not the place for real-world debates.'],
  ['Follow the server rules too.', 'Everything sent to the paper must also follow the official Runeteria rules.'],
  ['Trade honestly.', 'Ads are for in-game items, coins and services only. Offer only what you really have, at the price you mean, and never ask for real money.'],
  ['Real events only.', 'Add an event only if it is really happening and you are hosting it, or the host said yes. Prizes paid in real money are not allowed.'],
];

const isFile = v => v && typeof v === 'object' && typeof v.arrayBuffer === 'function' && v.size > 0;

// Text with empty lines between paragraphs, and "## " lines as subheadings, as article blocks.
export function textToBlocks(t) {
  return String(t || '').replace(/\r\n?/g, '\n').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean).flatMap(x => {
    if (/^##\s+/.test(x)) {
      const [first, ...rest] = x.split('\n');
      const h = { type: 'h2', text: first.replace(/^##\s+/, '').trim() };
      return rest.length ? [h, { type: 'p', text: rest.join(' ').replace(/\s+/g, ' ').trim() }] : [h];
    }
    return [{ type: 'p', text: x.replace(/\s*\n\s*/g, ' ') }];
  });
}

// Things the editor should look at twice: links and anything that looks like contact details.
const NOT_TEXT = new Set(['date', 'start', 'end', 'zone', 'allDay', 'startUtc', 'endUtc']);
export function flagsFor(values) {
  const all = Object.entries(values).filter(([k]) => !NOT_TEXT.has(k)).map(([, v]) => v).join('\n');
  const f = [];
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|gg|io|xyz|ru|me)\b/i.test(all)) f.push('Contains a link');
  if (/[\w.+-]+@[\w-]+\.[\w.]+/.test(all)) f.push('Contains an email address');
  if (/(\+?\d[\d\s().-]{7,}\d)/.test(all)) f.push('Contains a long number (phone?)');
  if (/discord\.gg|discord\.com\/invite/i.test(all)) f.push('Contains a Discord invite');
  return f;
}

// Checks one form. Returns the cleaned values, the picture slots that were filled, and what is wrong.
export function checkEntry(kind, fd) {
  const form = FORMS[kind];
  const get = n => { const v = fd.get(n); return typeof v === 'string' ? v.replace(/\r\n?/g, '\n').trim() : ''; };
  const values = {}, errors = [];
  for (const g of form.groups) for (const f of g.fields) {
    const v = get(f.name);
    values[f.name] = v;
    if (f.required && !v) { errors.push(`${f.label}: ${f.choices ? 'please choose one' : 'this one is required'}.`); continue; }
    if (f.choices && v && !f.choices.some(([k]) => k === v)) { errors.push(`${f.label}: please choose one of the options.`); continue; }
    if (f.select && v && !f.select.some(([k]) => k === v)) { errors.push(`${f.label}: please choose one of the options.`); continue; }
    if (v && f.min && v.length < f.min) errors.push(`${f.label}: please write at least ${f.min} characters (now ${v.length}).`);
    if (v.length > f.max) errors.push(`${f.label}: please keep it under ${f.max} characters (now ${v.length}).`);
  }
  const files = [];
  for (const slot of form.pictures.slots) {
    const file = fd.get(slot.name);
    if (slot.caption !== false) {
      const c = get(`${slot.name}_caption`);
      values[`${slot.name}_caption`] = c.slice(0, CAPTION_MAX);
    }
    if (isFile(file)) files.push({ slot: slot.name, file });
  }
  if (get('agree') !== 'yes') errors.push('Please confirm that your entry follows the rules.');
  if (kind === 'ad' && get('honest') !== 'yes') errors.push('Please confirm that you really have what you are offering, and will not ask for real money.');
  if (kind === 'event') {
    if (get('real') !== 'yes') errors.push('Please confirm that the event is really happening and that you host it, or the host said yes.');
    const t = eventTimes(values);
    errors.push(...t.errors);
    if (!t.errors.length) Object.assign(values, { allDay: t.allDay, startUtc: t.startUtc, endUtc: t.endUtc });
  }
  if (files.length && get('own') !== 'yes') errors.push('Please confirm that the pictures are your own and show no real people.');
  return { values, files, errors };
}

// A stored entry as an article, the way it will look once published.
// sub: { id, kind, values, media: [{ id, slot, width, height }] }; mediaUrl(id) gives the picture's address.
export function entryToArticle(sub, { slug, date, mediaUrl }) {
  const v = sub.values, pic = slot => sub.media.find(m => m.slot === slot);
  const img = (m, extra) => m ? { src: mediaUrl(m.id), width: m.width || undefined, height: m.height || undefined, natural: true, ...extra } : null;
  if (sub.kind === 'character') {
    const av = pic('avatar');
    return {
      slug, date, section: 'roleplay', kind: 'character', author: v.player, headline: v.name, standfirst: v.tagline || '',
      image: av ? img(av, { alt: `Portrait of ${v.name}`, avatar: true }) : null,
      character: Object.fromEntries(['tagline', 'race', 'age', 'guild', 'home', 'occupation', 'quote', 'appearance', 'personality', 'backstory', 'goals', 'relations', 'trivia'].filter(k => v[k]).map(k => [k, v[k]])),
      gallery: ['gallery1', 'gallery2', 'gallery3'].map(s => pic(s) && img(pic(s), { alt: v[`${s}_caption`] || `Picture of ${v.name}`, caption: v[`${s}_caption`] || '', credit: `Picture: ${v.player}` })).filter(Boolean),
    };
  }
  const blocks = textToBlocks(v.text);
  const first = pic('image1');
  const extra = ['image2', 'image3'].map(s => pic(s) && { type: 'img', ...img(pic(s), { alt: v[`${s}_caption`] || 'Picture from the columnist', caption: v[`${s}_caption`] || '', credit: `Picture: ${v.author}` }) }).filter(Boolean);
  const paraIdx = blocks.map((b, i) => b.type === 'p' ? i : -1).filter(i => i >= 0);
  const at = extra.map((_, i) => paraIdx[Math.max(0, Math.floor(paraIdx.length * (i + 1) / (extra.length + 1)) - 1)] ?? blocks.length - 1);
  const body = [];
  blocks.forEach((b, i) => { body.push(b); extra.forEach((e, j) => { if (at[j] === i) body.push(e); }); });
  const firstPara = blocks.find(b => b.type === 'p')?.text || '';
  return {
    slug, date, section: 'opinion', kind: 'column', author: v.author, headline: v.title,
    standfirst: v.standfirst || (firstPara.length > 220 ? `${firstPara.slice(0, 217).replace(/\s+\S*$/, '')}\u2026` : firstPara),
    image: first ? img(first, { alt: v.image1_caption || 'Picture from the columnist', caption: v.image1_caption || '', credit: `Picture: ${v.author}` }) : null,
    body, bio: v.bio || '',
  };
}

// A stored ad, the way the Trade page shows it.
export const entryToAd = (sub, { date, mediaUrl }) => {
  const v = sub.values, m = sub.media.find(x => x.slot === 'image1');
  return { kind: 'ad', id: sub.id, type: v.type, title: v.title, text: v.text, price: v.price || '', where: v.where || '', seller: v.seller, date,
    image: m ? { src: mediaUrl(m.id), width: m.width || undefined, height: m.height || undefined, alt: `Picture for the ad: ${v.title}` } : null };
};

// A stored event, the way the calendar shows it.
export const entryToEvent = (sub, { mediaUrl }) => {
  const v = sub.values, m = sub.media.find(x => x.slot === 'image1');
  return { kind: 'event', id: sub.id, title: v.title, text: v.text, organiser: v.organiser, guild: v.guild || '', where: v.where || '',
    date: v.date, zone: v.zone, allDay: !!v.allDay, startUtc: v.startUtc, endUtc: v.endUtc,
    image: m ? { src: mediaUrl(m.id), width: m.width || undefined, height: m.height || undefined, alt: `Poster for ${v.title}` } : null };
};

// ---------- pages ----------

const ruleList = () => `<ol class="rules">${RULES.map(([h, t]) => `<li><strong>${esc(h)}</strong> ${esc(t)}</li>`).join('')}</ol>`;

export function rulesPage(r, pre) {
  return r.shell({ title: 'Community rules | The Rune Herald', description: 'The rules for character pages, columns, trade ads, events and pictures sent to the paper.', pre, current: null, body: `
<div class="wrap"><article class="article pagebody">
  <h1>Community rules</h1>
  <p class="stand">The Rune Herald is written by players, for players. These rules apply to everything sent to the paper: character pages, columns, trade ads, events, pictures and captions.</p>
  <div class="prose">
    ${ruleList()}
    <p>The official rules are at <a class="inlink" href="https://runeteria.com/rules" target="_blank" rel="noopener">runeteria.com/rules</a>.</p>
    <h2>How entries are checked</h2>
    <p>The editor reads every entry before it appears in the paper. Entries that break these rules, or do not fit the paper, are declined. Anything already published can be taken down later. Players who keep breaking the rules will not be published again.</p>
    <h2>Your entry, your name</h2>
    <p>When you send an entry, you agree that the paper publishes it under your in-game name, together with your pictures. If you want something taken down, ask Ellen in game and it will be removed.</p>
    <h2>Privacy</h2>
    <p>The Discord name you give is seen only by the editor and is never printed. To stop spam, the paper keeps a scrambled form of your connection\u2019s address for one day. Nothing else about you is stored.</p>
    <p>${esc(r.NOT_AFFILIATED)}</p>
  </div>
  <p class="wb-links"><a class="button" href="${pre}write/character.html">Create a character page</a><a class="button" href="${pre}write/column.html">Write a column</a><a class="button" href="${pre}write/ad.html">Place a trade ad</a><a class="button" href="${pre}write/event.html">Add an event</a></p>
</article></div>` });
}

export function writePage(r, pre) {
  return r.shell({ title: 'Write for us | The Rune Herald', description: 'Send the paper a character page, a column, a trade ad or an event.', pre, current: null, body: `
<div class="wrap"><article class="article pagebody">
  <h1>Write for the Herald</h1>
  <p class="stand">The paper prints what players send in. There are four ways to take part.</p>
  <div class="wb-grid four">
    <div><h2>A character page</h2><p>Fill in a short template about your character, add a portrait of your avatar, and they get a page in the Roleplay section, laid out like a wiki entry.</p><a class="button" href="${pre}write/character.html">Create a character page</a></div>
    <div><h2>A column</h2><p>Write about life on the server, your guild, the market or an event, under your in-game name and with your own pictures. Columns appear in the Opinion section.</p><a class="button" href="${pre}write/column.html">Write a column</a></div>
    <div><h2>A trade ad</h2><p>Selling, buying, swapping or offering a service? Place a free ad on the Trade page. It stays up for ${ADS.days} days.</p><a class="button" href="${pre}write/ad.html">Place a trade ad</a></div>
    <div><h2>An event</h2><p>Hosting a festival, a contest or a meet-up? Put it on the calendar in the Events section, with the time shown for every player in their own time zone.</p><a class="button" href="${pre}write/event.html">Add an event</a></div>
  </div>
  <div class="prose"><p>The editor reads every entry before it goes up. Please read the <a class="inlink" href="${pre}rules.html">community rules</a> first.</p></div>
</article></div>` });
}

const field = (f, value) => {
  const id = `f-${f.name}`, hint = f.hint ? `<span class="hint" id="${id}-h">${esc(f.hint)}</span>` : '';
  if (f.choices) return `<fieldset class="field choices"><legend>${esc(f.label)}${f.required ? ' <span class="req">required</span>' : ''}</legend>${hint}<div class="choicerow">${f.choices.map(([k, l], i) => `<label class="choice"><input type="radio" name="${f.name}" value="${k}"${(value || (f.required ? f.choices[0][0] : '')) === k ? ' checked' : ''}${f.required && i === 0 ? ' required' : ''}> ${esc(l)}</label>`).join('')}</div></fieldset>`;
  const attrs = `id="${id}" name="${f.name}"${f.type || f.select ? '' : ` maxlength="${f.max}"`}${f.min ? ` minlength="${f.min}"` : ''}${f.required ? ' required' : ''}${f.hint ? ` aria-describedby="${id}-h"` : ''}`;
  const input = f.select ? `<select ${attrs}><option value=""${value ? '' : ' selected'}>Choose one</option>${f.select.map(([k, l]) => `<option value="${esc(k)}"${value === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`
    : f.area ? `<textarea ${attrs} rows="${f.area}">${esc(value || '')}</textarea>` : `<input type="${f.type || 'text'}" ${attrs} value="${esc(value || '')}" autocomplete="off">`;
  return `<div class="field${f.area ? ' long' : ''}${f.type ? ` short ${f.type}` : ''}"><label for="${id}">${esc(f.label)}${f.required ? ' <span class="req">required</span>' : ''}</label>${hint}${input}${f.area ? '<span class="count" aria-hidden="true"></span>' : ''}</div>`;
};

export function entryForm(r, kind, { pre, values = {}, errors = [], preview = false }) {
  const form = FORMS[kind];
  const P = form.pictures;
  const body = `
<div class="wrap"><article class="article pagebody">
  <a class="kicker" href="${pre}section/${form.section}.html">${form.sectionName}</a>
  <h1>${esc(form.title)}</h1>
  <p class="stand">${esc(form.intro)}</p>
  <p class="formrules">Before you start, read the <a href="${pre}rules.html">community rules</a>. In short: be kind, keep it clean, keep real life private, and send only your own work.</p>
  ${preview ? '<p class="formnote">This is the preview of the paper. You can look at the form here, but entries can only be sent on the live site.</p>' : ''}
  ${errors.length ? `<div class="formerrors" role="alert"><h2>Please fix these and send again</h2><ul>${errors.map(e => `<li>${esc(e)}</li>`).join('')}</ul><p>For safety, pictures have to be chosen again.</p></div>` : ''}
  <form class="wform" method="post" action="/write/${kind}" enctype="multipart/form-data"${preview ? ' data-preview="1"' : ''}>
    ${form.groups.map(g => `<fieldset><legend>${esc(g.legend)}</legend>${g.fields.map(f => field(f, values[f.name])).join('')}</fieldset>`).join('')}
    <fieldset><legend>${esc(P.legend)}</legend><p class="hint">${esc(P.note)} Large pictures are made smaller before they are sent.</p>
      <div class="imgfields">${P.slots.map(s => `<div class="imgfield"><label for="f-${s.name}">${esc(s.label)}</label><input type="file" id="f-${s.name}" name="${s.name}" accept="image/png,image/jpeg,image/webp"><div class="thumb"></div><span class="imgnote" aria-live="polite"></span>${s.caption === false ? '' : `<label class="sub" for="f-${s.name}_caption">Caption</label><input type="text" id="f-${s.name}_caption" name="${s.name}_caption" maxlength="${CAPTION_MAX}" value="${esc(values[`${s.name}_caption`] || '')}" autocomplete="off">`}</div>`).join('')}</div>
    </fieldset>
    <fieldset><legend>Before you send</legend>
      <label class="check"><input type="checkbox" name="agree" value="yes" required> I have read the <a href="${pre}rules.html" target="_blank">community rules</a>, and my entry follows them.</label>
      <label class="check"><input type="checkbox" name="own" value="yes"> The pictures are my own (screenshots I took or art I made) and show no real people.</label>${kind === 'ad' ? '\n      <label class="check"><input type="checkbox" name="honest" value="yes" required> I really have what I am offering, and I will not ask for real money.</label>' : ''}${kind === 'event' ? '\n      <label class="check"><input type="checkbox" name="real" value="yes" required> The event is really happening, and I host it or the host said yes.</label>' : ''}
      <div class="hp" aria-hidden="true"><label>Leave this empty <input type="text" name="website" tabindex="-1" autocomplete="off"></label></div>
      <p class="hint">The editor reads your entry before it appears. This can take a few days.</p>
      <button class="button" type="submit"${preview ? ' disabled' : ''}>${esc(form.send)}</button>
    </fieldset>
  </form>
</article></div>
<script src="${pre}assets/submit.js" defer></script>`;
  return r.shell({ title: `${form.title} | The Rune Herald`, description: form.intro, pre, current: form.section, body });
}

export function thanksPage(r, kind, pre) {
  const form = FORMS[kind] || FORMS.character, what = form.what;
  return r.shell({ title: 'Thank you | The Rune Herald', description: 'Your entry has reached the editor.', pre, current: null, body: `
<div class="wrap"><article class="article pagebody thanks">
  <h1>Thank you!</h1>
  <p class="stand">Your ${what} has reached the editor\u2019s desk. Once it has been read and approved, it will appear ${kind === 'event' ? 'on the calendar in the Events section until it is over' : `in the ${form.sectionName} section${kind === 'ad' ? ` and stay up for ${ADS.days} days` : ''}`}.</p>
  <p class="wb-links"><a class="button" href="${pre}index.html">Back to the front page</a><a href="${pre}write.html">Send something else</a></p>
</article></div>` });
}

export function errorPage(r, pre, title, text) {
  return r.shell({ title: `${title} | The Rune Herald`, description: title, pre, current: null, body: `
<div class="wrap"><article class="article pagebody thanks"><h1>${esc(title)}</h1><p class="stand">${esc(text)}</p><p class="wb-links"><a class="button" href="${pre}write.html">Back</a></p></article></div>` });
}

// ---------- the editor's desk ----------

export function deskLogin(r, { notSet = false, error = '' } = {}) {
  return r.shell({ title: 'Editor\u2019s desk | The Rune Herald', description: 'Editor login', pre: '/', current: null, body: `
<div class="wrap"><article class="article pagebody desk">
  <h1>Editor\u2019s desk</h1>
  ${notSet ? `<div class="formerrors"><h2>The desk is not set up yet</h2><p>Add a secret called ADMIN_KEY to the rune-herald Worker in the Cloudflare dashboard (Workers &amp; Pages, rune-herald, Settings, Variables and Secrets, Add, type Secret), then select Deploy. Its value is the key you log in with here.</p></div>` : `
  ${error ? `<div class="formerrors" role="alert"><p>${esc(error)}</p></div>` : ''}
  <form class="wform login" method="post" action="/admin/login">
    <div class="field"><label for="f-key">Editor key</label><input type="password" id="f-key" name="key" required autocomplete="current-password"></div>
    <button class="button" type="submit">Log in</button>
  </form>`}
</article></div>` });
}

const KIND = { character: 'Character page', column: 'Column', ad: 'Trade ad', event: 'Event' };
const stamp = iso => { const d = new Date(iso); return `${longDate(d.toISOString().slice(0, 10))}, ${d.toISOString().slice(11, 16)} UTC`; };

export function deskPage(r, { tab, counts, items, csrf, articleFor }) {
  const tabs = [['pending', 'Waiting'], ['published', 'Published'], ['declined', 'Declined']];
  const act = (id, action, label, cls = '', extra = '') => `<form method="post" action="/admin/action" class="deskact${cls ? ` ${cls}` : ''}"${action === 'delete' ? ' onsubmit="return confirm(\'Delete this entry and its pictures for good?\')"' : ''}><input type="hidden" name="csrf" value="${esc(csrf)}"><input type="hidden" name="id" value="${esc(id)}"><input type="hidden" name="action" value="${action}"><input type="hidden" name="tab" value="${esc(tab)}">${extra}<button class="button${cls === 'quiet' ? ' quiet' : ''}" type="submit">${esc(label)}</button></form>`;
  const list = items.map(it => {
    const a = articleFor(it);
    const actions = it.status === 'pending'
      ? `${act(it.id, 'publish', 'Publish')}${act(it.id, 'decline', 'Decline', 'quiet', '<input type="text" name="note" maxlength="200" placeholder="Reason (only you see it)" aria-label="Reason for declining">')}`
      : it.status === 'published' ? `${act(it.id, 'unpublish', 'Take down', 'quiet')}${a ? `<a class="button quiet" href="${it.kind === 'ad' ? `/section/trade#ad-${esc(it.id)}` : it.kind === 'event' ? `/section/events#ev-${esc(it.id)}` : `/article/${esc(it.slug)}`}">Open the page</a>` : ''}`
      : act(it.id, 'publish', 'Publish after all');
    return `<section class="deskitem" id="e-${esc(it.id)}">
  <header class="deskmeta"><span class="kind">${esc(KIND[it.kind] || it.kind)}</span><span>by <strong>${esc(it.name)}</strong></span><span>sent ${esc(stamp(it.created))}</span>${it.contact ? `<span>Discord: ${esc(it.contact)}</span>` : ''}${it.note ? `<span>Note: ${esc(it.note)}</span>` : ''}${it.kind === 'event' && a?.endUtc ? `<span>${Date.parse(a.endUtc) > Date.now() ? 'On the calendar until' : 'Ended on'} ${esc(stamp(a.endUtc))}</span>` : ''}${it.kind === 'ad' && it.status === 'published' && it.updated ? `<span>${Date.parse(it.updated) + ADS.days * 86400e3 > Date.now() ? 'On the Trade page until' : 'Expired on'} ${esc(stamp(new Date(Date.parse(it.updated) + ADS.days * 86400e3).toISOString()))}</span>` : ''}</header>
  ${it.flags?.length ? `<p class="flags">Check: ${it.flags.map(esc).join(', ')}</p>` : ''}
  <div class="deskpreview">${!a ? '<p>This entry could not be shown.</p>' : a.kind === 'ad' ? `<div class="classifieds solo">${adCard(a, '/')}</div>` : a.kind === 'event' ? `<div class="events solo">${eventCard(a, { pre: '/' })}</div>` : r.articleBody(a, '/')}</div>
  <div class="deskactions">${actions}${act(it.id, 'delete', 'Delete', 'quiet')}</div>
</section>`;
  }).join('\n');
  return r.shell({ title: 'Editor\u2019s desk | The Rune Herald', description: 'Editor\u2019s desk', pre: '/', current: null, body: `
<div class="wrap desk">
<header class="sechead deskhead"><h1>Editor\u2019s desk</h1><p>Entries from players. Nothing appears in the paper until you publish it.</p>
<form method="post" action="/admin/logout" class="deskact"><button class="button quiet" type="submit">Log out</button></form></header>
<nav class="desktabs" aria-label="Entries">${tabs.map(([k, l]) => `<a href="/admin?tab=${k}"${tab === k ? ' aria-current="page"' : ''}>${l} <b>${counts[k] || 0}</b></a>`).join('')}</nav>
${list || `<p class="empty">${tab === 'pending' ? 'Nothing waiting. New entries will appear here.' : 'Nothing here yet.'}</p>`}
</div>` });
}

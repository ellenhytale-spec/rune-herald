// Page templates for The Rune Herald, shared by the local preview build (src/build.mjs)
// and the Cloudflare Worker (worker/worker.mjs). Pure functions: data in, HTML out.
//
// createRenderer({ site, guilds, market, pre, fontsHref, liveNote })
//   site    content/site.json (meta, sections, articles)
//   guilds  content/guilds.json, or null
//   market  market summary (see worker summarize()), or null
//   pre     link prefix: '../'-style relative paths for the static preview, '/' for the Worker
//   fontsHref  stylesheet URL for web fonts when the fonts are not stored with the site
//   week    the weekly players page (see extras.mjs buildWeek), or null; events: calendar entries
//   avatar  name -> picture URL for the weekly page, or null; exclude: names left off it; ics: event -> .ics URL
import { weekBody, weekBand, adviceItems, adviceBody, adviceBand, calendarBand } from './extras.mjs';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Article dates are local times written as "YYYY-MM-DDTHH:MM"; they are shown as written.
const parts = d => { const [y, m, day, hh = '00', mm = '00'] = d.split(/[-T:]/); return { y: +y, m: +m - 1, day: +day, hh, mm }; };
export const longDate = d => { const p = parts(d); return `${MONTHS[p.m]} ${p.day}, ${p.y}`; };
const shortStamp = d => { const p = parts(d); return `${MONTHS[p.m].slice(0, 3)} ${p.day}, ${p.hh}:${p.mm}`; };
const fmt = n => Number(n).toLocaleString('en-US');

// Coins: 100 copper = 1 silver, 100 silver = 1 gold (runeteria.com wiki, Coins and Wallet)
export const coinLabel = c => {
  if (c == null) return '—';
  if (c === 0) return 'Free';
  const g = Math.floor(c / 10000), s = Math.floor((c % 10000) / 100), k = c % 100;
  return [g && `${fmt(g)}g`, s && `${s}s`, k && `${k}c`].filter(Boolean).join(' ');
};

// Old newsprint is thin, so the page printed on the back shows through, mirrored and blurred.
export function showThroughSvg() {
  let seed = 11;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const W = 1240, H = 1680, cols = 4, gap = 36, colW = (W - gap * (cols + 1)) / cols;
  const out = [];
  for (let c = 0; c < cols; c++) {
    const x0 = gap + c * (colW + gap);
    let y = 40 + rnd() * 60;
    while (y < H - 40) {
      if (rnd() < 0.07) {
        const n = 1 + Math.floor(rnd() * 2);
        for (let i = 0; i < n; i++) { let x = x0; while (x < x0 + colW - 40) { const w = 30 + rnd() * 70; if (x + w > x0 + colW) break; out.push(`<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${w.toFixed(0)}" height="15" rx="3"/>`); x += w + 12; } y += 26; }
        y += 10; continue;
      }
      if (rnd() < 0.05) { out.push(`<rect x="${x0.toFixed(0)}" y="${(y + 4).toFixed(0)}" width="${colW.toFixed(0)}" height="1.5"/>`); y += 16; continue; }
      const lines = 4 + Math.floor(rnd() * 9);
      for (let l = 0; l < lines && y < H - 40; l++) {
        let x = x0 + (l === 0 ? 14 : 0);
        const end = l === lines - 1 ? x0 + colW * (0.35 + rnd() * 0.5) : x0 + colW;
        while (x < end - 12) { const w = Math.min(10 + rnd() * 46, end - x); out.push(`<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${w.toFixed(0)}" height="6" rx="1.5"/>`); x += w + 5 + rnd() * 3; }
        y += 15;
      }
      y += 9;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs><filter id="b"><feGaussianBlur stdDeviation="1.1"/></filter></defs>
<g transform="translate(${W} 0) scale(-1 1)" fill="#3b2c1a" fill-opacity=".043" filter="url(#b)">
${out.join('')}
</g></svg>
`;
}

// Placeholder stories for sections that have no real articles yet (site.placeholders = true).
// Every section listed in site.realSections is left out. Same slugs and dates every time.
export function placeholderArticles(site) {
  const real = new Set(site.realSections || []);
  const heads = ['{S} headline, kept to one clear line', 'A longer {s} headline that runs onto a second line, so the layout can be checked at full length', 'Short {s} headline', '{S} headline of medium length, written as a plain statement', 'Second-tier {s} headline sits here'];
  const body = [
    { type: 'p', text: 'The first paragraph of the article starts here. It answers the main question in a sentence or two: what happened, who was involved, and why readers should care.' },
    { type: 'p', text: 'Body paragraphs follow at a comfortable reading width. Keep them short, two to four sentences each, so the page stays easy to read on a phone.' },
    { type: 'h2', text: 'A subheading breaks up longer pieces' },
    { type: 'p', text: 'Use subheadings when an article runs past six or seven paragraphs. They help readers find the part they came for.' },
    { type: 'quote', text: 'A pull quote lifts one strong line from the article and sets it large.', cite: 'Name of the person quoted' },
    { type: 'p', text: 'The closing paragraph can point to what happens next, where to find more, or who to contact.' },
  ];
  const out = []; let n = 0;
  site.sections.forEach((s, si) => {
    const count = s.slug === 'news' ? 7 : 5;
    for (let i = 0; i < count; i++, n++) {
      if (real.has(s.slug)) continue;
      const h = heads[(i + si) % heads.length].replace('{s}', s.name.toLowerCase()).replace('{S}', s.name);
      const d = new Date(Date.UTC(2026, 11, 18 - (n % 9), 8 + (n * 3) % 12, (n * 17) % 60));
      out.push({
        slug: `${s.slug}-placeholder-${i + 1}`, section: s.slug, headline: h.charAt(0).toUpperCase() + h.slice(1),
        standfirst: 'A one- or two-sentence summary that tells readers why this story matters.', author: site.placeholderAuthor || 'Ellen',
        date: d.toISOString().slice(0, 16), image: s.slug !== 'opinion' ? { caption: 'Photo caption describes what the picture shows.', credit: 'Photo credit' } : null,
        featured: s.slug === 'news' && i === 0 ? 'lead' : (s.slug === 'news' && (i === 1 || i === 2)) ? 'top' : undefined, body,
      });
    }
  });
  return out;
}

// One classified ad, as printed on the Trade page and on the editor's desk.
export const AD_TYPES = { selling: 'For sale', buying: 'Wanted', service: 'Services', swap: 'Swap' };
export function adCard(ad, pre) {
  const img = ad.image?.src ? `<img class="adpic" src="${esc(pre + ad.image.src)}" alt="${esc(ad.image.alt || '')}"${ad.image.width && ad.image.height ? ` width="${+ad.image.width}" height="${+ad.image.height}"` : ''} loading="lazy">` : '';
  const text = String(ad.text || '').split(/\n\s*\n/).map(x => x.trim()).filter(Boolean).map(x => `<p>${esc(x).replace(/\n/g, '<br>')}</p>`).join('');
  return `<article class="ad" id="ad-${esc(ad.id)}" data-type="${esc(ad.type)}">
  <p class="adtype">${esc(AD_TYPES[ad.type] || 'Trade')}${ad.example ? ' <span class="adexample">Example</span>' : ''}</p>
  ${img}<h3>${esc(ad.title)}</h3>
  <div class="adtext">${text}</div>
  ${ad.price || ad.where ? `<dl class="adfacts">${ad.price ? `<div><dt>Price</dt><dd>${esc(ad.price)}</dd></div>` : ''}${ad.where ? `<div><dt>Find me</dt><dd>${esc(ad.where)}</dd></div>` : ''}</dl>` : ''}
  <p class="adby"><span>${esc(ad.seller)}</span>${ad.date ? `<time datetime="${esc(ad.date)}">${esc(longDate(ad.date))}</time>` : ''}</p>
</article>`;
}

export function createRenderer({ site, guilds = null, market = null, ads = [], adDays = 14, pre: root = '', fontsHref = null, week = null, events = [], avatar = null, exclude = [], ics = null, example = false }) {
  const sections = site.sections;
  const secBySlug = Object.fromEntries(sections.map(s => [s.slug, s]));
  const all = site.placeholders ? [...site.articles, ...placeholderArticles(site)] : site.articles;
  const articles = [...all].sort((a, b) => b.date.localeCompare(a.date));
  const inSection = slug => articles.filter(a => a.section === slug);
  const NOT_AFFILIATED = `${site.name} is an independent community newspaper and is not affiliated with the official Runeteria server or runeteria.com.`;
  const extLink = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;
  const srcLink = src => src.url ? extLink(src.url, src.label) : esc(src.label);
  const sampleNote = () => {
    const real = (site.realSections || []).map(slug => secBySlug[slug]?.name).filter(Boolean);
    const list = real.length < 2 ? real.join('') : `${real.slice(0, -1).join(', ')} and ${real[real.length - 1]}`;
    const ph = site.placeholders && real.length ? `Stories outside the ${list} section${real.length > 1 ? 's' : ''} are placeholders. ` : '';
    return esc(`${ph}Facts and figures about the game come from runeteria.com; this paper is not affiliated with it.`);
  };

  // depth 0 pages sit at the root, depth 1 pages one folder down (section/, article/)
  const P = depth => root === '/' ? '/' : (depth ? '../' : '');
  const articleHref = (a, pre) => `${pre}article/${a.slug}.html`;
  const sectionHref = (slug, pre) => `${pre}section/${slug}.html`;

  const picture = (img, pre, wide = false) => {
    if (!img) return '';
    if (img.tag) return `<div class="plate tagplate${wide ? ' wide' : ''}" role="img" aria-label="Guild tag ${esc(img.tag)}"><span>${esc(img.tag)}</span></div>`;
    if (!img.src) return `<div class="plate${wide ? ' wide' : ''}" role="img" aria-label="Image placeholder">Image</div>`;
    const dims = img.natural ? (img.width && img.height ? ` width="${+img.width}" height="${+img.height}"` : '') : ' width="1600" height="900"';
    return `<img class="photo${img.natural ? ' natural' : wide ? ' wide' : ''}${img.avatar ? ' avatar' : ''}${img.portrait ? ' portrait' : ''}" src="${esc(pre + img.src)}" alt="${esc(img.alt || '')}"${dims} loading="lazy">`;
  };
  // Lists and front pages show every picture in the same frame; the article itself shows it whole.
  const cropped = img => img && img.natural ? { ...img, natural: false } : img;
  const kicker = (a, pre, link = false) => {
    const s = secBySlug[a.section];
    if (!s) return '';
    return link ? `<a class="kicker" href="${sectionHref(s.slug, pre)}">${esc(a.kicker || s.name)}</a>` : `<span class="kicker">${esc(a.kicker || s.name)}</span>`;
  };
  const card = (a, pre, { level = 'h3', image = true, kick = false, stand = false, wide = false, author = false } = {}) => `
<article class="story"><a href="${articleHref(a, pre)}">
  ${image ? picture(cropped(a.image), pre, wide) : ''}
  ${author ? `<span class="author">${esc(a.author)}</span>` : ''}
  ${kick ? kicker(a, pre) : ''}
  <${level}>${esc(a.headline)}</${level}>
  ${stand ? `<p class="stand">${esc(a.standfirst)}</p>` : ''}
</a>${stand ? `<p class="meta">By ${esc(a.author)}</p>` : ''}</article>`;
  const latestList = (list, pre, title = 'Latest') => `
<aside class="latest" aria-label="${esc(title)}"><h4>${esc(title)}</h4><ol>
${list.map(a => `<li><a href="${articleHref(a, pre)}"><time datetime="${esc(a.date)}">${esc(shortStamp(a.date))}</time><span class="hl">${esc(a.headline)}</span></a></li>`).join('\n')}
</ol></aside>`;

  // Link previews (Discord and other apps): a picture and title for every page; listed articles have their own card.
  const SITE_URL = String(site.url || '').replace(/\/+$/, '');
  const abs = p => /^https?:/.test(p) ? p : `${SITE_URL}/${String(p).replace(/^(\.\.\/|\/)+/, '')}`;
  const cardFor = slug => (site.cards || []).includes(slug) ? `assets/images/og-${slug}.jpg` : '';
  const og = ({ title, description, path, image, card, type }) => {
    if (!SITE_URL) return '';
    const pic = card || image || 'assets/images/og-default.jpg', sized = !!card || !image;
    return `<meta property="og:site_name" content="${esc(site.name)}">
<meta property="og:type" content="${type || 'website'}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
${path !== undefined ? `<meta property="og:url" content="${esc(abs(path))}">\n` : ''}<meta property="og:image" content="${esc(abs(pic))}">
${sized ? '<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n' : ''}<meta name="twitter:card" content="summary_large_image">`;
  };
  // The winter look (winter.css, winter.js): on while today is within site.winter {from, until}.
  const day = new Date().toISOString().slice(0, 10), W = site.winter;
  const winter = !!W && day >= W.from && day <= W.until;
  const greeting = () => winter ? `<section class="greeting" data-year="${+W.year}" aria-label="Season’s greetings"><div><b>Merry Christmas and a Happy New Year!</b><span>From everyone at The Rune Herald.</span></div></section>` : '';
  const page = ({ title, description, pre, current, body, share = {} }) => `<!DOCTYPE html>
<html lang="${esc(site.language || 'en')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="claude:search" content="A newspaper-style website for a game server community, with a blackletter masthead, section navigation, a three-column front page with a lead story, section pages, article pages and a market board of item prices. The Guilds and Events sections and the market board use public data from the server's site, with sources linked; the News section holds interviews with players; the Roleplay and Opinion sections hold character pages and columns, and the Trade page holds classified ads, all sent in by players and approved by the editor.">
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#7d2420">
${og({ title: share.title || title, description, ...share })}
${fontsHref ? `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="${esc(fontsHref)}">` : `<link rel="preload" href="${pre}assets/fonts/unifrakturcook-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${pre}assets/fonts/im-fell-double-pica-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>`}
<link rel="stylesheet" href="${pre}assets/style.css">${winter ? `\n<link rel="stylesheet" href="${pre}assets/winter.css">` : ''}
</head>
<body${winter ? ' class="winter"' : ''}>
<a class="skip" href="#main">Skip to content</a>
<div class="ambient" aria-hidden="true"><div class="shafts"></div><div class="light"></div><canvas></canvas></div>
${winter ? '<div class="garland" aria-hidden="true"><i></i><i class="la"></i><i class="lb"></i></div>\n' : ''}<header class="wrap masthead"><a href="${pre}index.html">${esc(site.name)}</a><p>${esc(site.tagline)}</p></header>
<div class="wrap"><div class="dateline"><span>${esc(site.edition || '')}</span><span id="today">${esc(longDate(articles[0]?.date || '2026-01-01'))}</span><span>${esc((winter && W.note) || site.editionNote || '')}</span></div></div>
<nav class="nav" aria-label="Sections"><ul>
${sections.map(s => `<li><a href="${sectionHref(s.slug, pre)}"${current === s.slug ? ' aria-current="page"' : ''}>${esc(s.name)}</a></li>`).join('')}
${market ? `<li><a href="${pre}market.html"${current === 'market' ? ' aria-current="page"' : ''}>Market</a></li>` : ''}
${week ? `<li><a href="${pre}week.html"${current === 'week' ? ' aria-current="page"' : ''}>This week</a></li>` : ''}
</ul></nav>
<main id="main">
${body}
</main>
${winter ? '<div class="village" aria-hidden="true"></div>\n' : ''}<footer class="wrap foot">
<div class="footmain">
<div><p class="name">${esc(site.name)}</p><p>${esc(site.tagline)}</p></div>
<ul>
${sections.map(s => `<li><a href="${sectionHref(s.slug, pre)}">${esc(s.name)}</a></li>`).join('')}
${market ? `<li><a href="${pre}market.html">Market</a></li>` : ''}
${week ? `<li><a href="${pre}week.html">This week</a></li>` : ''}
<li><a href="${pre}advice.html">Advice for new players</a></li>
<li><a href="${pre}write.html">Write for us</a></li>
<li><a href="${pre}rules.html">Rules</a></li>
<li><a href="${pre}about.html">About</a></li>
</ul>
</div>
${site.disclaimer ? `<p class="disclaimer">${esc(site.disclaimer)}</p>` : ''}${winter ? '\n<button class="snowtoggle" type="button" hidden>Stop the snow</button>' : ''}
</footer>
<script src="${pre}assets/${winter ? 'winter' : 'ambient'}.js" defer></script>
<script>{const t=document.getElementById('today');try{t.textContent=new Date().toLocaleDateString('en-US',{weekday:'long',year:'numeric',month:'long',day:'numeric'})}catch(e){}}</script>
</body>
</html>
`;

  // ---------- Guilds by the numbers ----------
  function guildNumbers(compact = false) {
    if (!guilds?.totals) return '';
    const t = guilds.totals, all = t.all;
    const split = Object.entries(t).filter(([k]) => k !== 'all').sort((a, b) => b[1] - a[1]);
    const srcNote = `<p class="gsrc">From the ${extLink(guilds.source, 'guild list on runeteria.com')}, ${esc(longDate(guilds.retrieved))}. Not affiliated with the official server.</p>`;
    if (compact) return `<div class="figures" aria-label="Guilds by the numbers">
<div class="fig big"><b>${fmt(all)}</b><span>guilds on the server</span></div>
${split.map(([k, v]) => `<div class="fig"><b>${fmt(v)}</b><span>${esc(k)}</span></div>`).join('')}
</div>${srcNote}`;
    const rank = (list, key) => `<ol>${list.map(x => `<li><span>${esc(x.name)}</span><b>${esc(String(x[key]))}</b></li>`).join('')}</ol>`;
    return `<aside class="gnum" aria-labelledby="gnum-h">
<h4 id="gnum-h">Guilds by the numbers</h4>
<p class="total"><b>${fmt(all)}</b> guilds on Runeteria</p>
<div class="bars">${split.map(([k, v]) => `<div class="bar"><span class="k">${esc(k)}</span><span class="track"><span style="width:${(v / all * 100).toFixed(1)}%"></span></span><span class="v">${fmt(v)}</span></div>`).join('')}</div>
${guilds.byXp ? `<h5>Most XP</h5>${rank(guilds.byXp, 'xp')}` : ''}
${guilds.byMembers ? `<h5>Most members</h5>${rank(guilds.byMembers, 'members')}` : ''}
${srcNote}
</aside>`;
  }

  // ---------- Market pieces ----------
  const ago = iso => {
    const m = Math.round((Date.now() - Date.parse(iso)) / 60000);
    return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`;
  };
  const utcStamp = iso => { const d = new Date(iso); return `${MONTHS[d.getUTCMonth()].slice(0, 3)} ${d.getUTCDate()}, ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`; };
  const marketSrc = () => market ? `<p class="gsrc">From the public ${extLink('https://runeteria.com/market', 'market')} and ${extLink('https://runeteria.com/rankings?group=general&board=general.gold', 'wealth ranking')} on runeteria.com. Read ${esc(utcStamp(market.updated))} (<span data-ago="${esc(market.updated)}">${esc(ago(market.updated))}</span>), refreshed every 30 minutes. Not affiliated with the official server.</p>` : '';
  const change = it => {
    if (it.change == null) return '<span class="chg flat">new</span>';
    if (it.change === 0) return '<span class="chg flat">0%</span>';
    const up = it.change > 0;
    return `<span class="chg ${up ? 'up' : 'down'}">${up ? '▲' : '▼'} ${Math.abs(it.change).toFixed(it.change > -10 && it.change < 10 ? 1 : 0)}%</span>`;
  };
  const spark = it => {
    const v = (it.spark || []).filter(x => x != null);
    if (v.length < 2) return '<span class="spark none">collecting</span>';
    const min = Math.min(...v), max = Math.max(...v), w = 96, h = 24;
    const pts = v.map((x, i) => `${(i / (v.length - 1) * w).toFixed(1)},${max === min ? h / 2 : (h - 2 - (x - min) / (max - min) * (h - 4)).toFixed(1)}`).join(' ');
    return `<svg class="spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Price trend"><polyline points="${pts}"/></svg>`;
  };
  const priceCell = it => it.unreliable ? `<span class="pr odd" title="${esc(it.unreliable)}">${esc(coinLabel(it.price))}*</span>` : `<span class="pr">${esc(coinLabel(it.price))}</span>`;
  const weeks = it => it.weeks == null ? '—' : it.weeks >= 100 ? '100+' : it.weeks < 0.1 ? '<0.1' : it.weeks.toFixed(1);
  const itemLink = it => extLink(`https://runeteria.com/market?item=${encodeURIComponent(it.id)}`, it.name);

  function marketFigures() {
    if (!market) return '';
    const t = market.totals || {};
    const top = market.lists?.bestSellers?.[0];
    return `<div class="figures" aria-label="Market at a glance">
<div class="fig big"><b>${t.soldToday != null ? fmt(t.soldToday) : '—'}</b><span>sales in 24h</span></div>
<div class="fig"><b>${t.shops != null ? fmt(t.shops) : '—'}</b><span>shops</span></div>
<div class="fig"><b>${t.listings != null ? fmt(t.listings) : '—'}</b><span>listings</span></div>
<div class="fig"><b>${top ? esc(top.name) : '—'}</b><span>top seller this week</span></div>
<div class="fig"><b>${market.wealth?.[0] ? esc(market.wealth[0].name) : '—'}</b><span>richest player</span></div>
</div>${marketSrc()}`;
  }

  const miniList = (title, list, val, note) => `<section class="mlist"><h3>${esc(title)}</h3>${note ? `<p class="mnote">${esc(note)}</p>` : ''}<ol>${(list || []).map(it => `<li><span>${itemLink(it)}</span><b>${val(it)}</b></li>`).join('') || '<li><span>Not enough data yet</span></li>'}</ol></section>`;

  function marketBoxes() {
    if (!market) return '';
    const L = market.lists || {};
    return `<div class="mboxes">
${miniList('Best sellers this week', L.bestSellers, it => `${fmt(it.soldWeek)} sold`)}
${miniList('Selling out', L.sellingOut, it => `${weeks(it)} wk left`, 'Least stock left for how fast it sells.')}
${miniList('Not worth selling', L.glut, it => `${weeks(it)} wk of stock`, 'Huge stock, near-zero price.')}
${miniList('Biggest price moves', L.movers, it => change(it), 'Change since the oldest reading in the last 24 hours.')}
<section class="mlist rich"><h3>Richest players</h3><ol>${(market.wealth || []).map(p => `<li><span>${esc(p.rank)}. ${esc(p.name)}</span><b>${esc(p.label)}</b></li>`).join('') || '<li><span>Not read yet</span></li>'}</ol></section>
</div>`;
  }

  function marketTable() {
    if (!market) return '';
    return `<div class="scroll"><table class="mtable">
<thead><tr><th scope="col">Item</th><th scope="col">Lowest price</th><th scope="col">Change 24h</th><th scope="col">Trend</th><th scope="col">Sold this week</th><th scope="col">In stock</th><th scope="col">Weeks of stock</th></tr></thead>
<tbody>${market.items.map(it => `<tr><td class="nm">${itemLink(it)}</td><td>${priceCell(it)}</td><td>${change(it)}</td><td>${spark(it)}</td><td>${fmt(it.soldWeek)}</td><td>${fmt(it.available)}</td><td>${weeks(it)}</td></tr>`).join('')}</tbody>
</table></div>
<p class="mnote">* Price not reliable: ${esc(market.unreliableNote || 'only one or two units listed, or a price above what any wallet can hold.')}</p>`;
  }

  // What the weekly page, the advice page and the calendar need from the renderer.
  const xh = pre => ({ pre, avatar, exclude, ics: ics ? e => ics(e, pre) : null });

  // ---------- Front page ----------
  function frontPage() {
    const pre = P(0);
    const lead = articles.find(a => a.featured === 'lead') || articles[0];
    const used = new Set([lead.slug]);
    const top = articles.filter(a => a.featured === 'top' && !used.has(a.slug)).slice(0, 2);
    for (const a of articles) { if (top.length >= 2) break; if (!used.has(a.slug) && !top.includes(a)) top.push(a); }
    top.forEach(a => used.add(a.slug));
    const latest = articles.filter(a => !used.has(a.slug)).slice(0, 6);
    const bands = sections.filter(s => s.slug !== 'opinion').map(s => {
      const list = inSection(s.slug).filter(a => !used.has(a.slug)).slice(0, 4);
      if (!list.length) return '';
      return `<section class="wrap band" aria-labelledby="band-${s.slug}">
<header><h2 id="band-${s.slug}">${esc(s.name)}</h2><a class="more" href="${sectionHref(s.slug, pre)}">All ${esc(s.name.toLowerCase())}</a></header>
${s.slug === 'guilds' ? guildNumbers(true) : ''}${s.slug === 'trade' && market ? `${marketFigures()}<p class="mlink"><a href="${pre}market.html">Open the market board</a></p>` : ''}${s.slug === 'events' ? calendarBand(events, xh(pre), { compact: true }) : ''}
<div class="grid4">${list.map(a => card(a, pre)).join('')}</div>
</section>`;
    }).join('\n');
    const op = secBySlug.opinion ? inSection('opinion').slice(0, 4) : [];
    const opinion = op.length ? `<section class="wrap band voices" aria-labelledby="band-opinion">
<header><h2 id="band-opinion">${esc(secBySlug.opinion.name)}</h2><a class="more" href="${sectionHref('opinion', pre)}">All opinion</a></header>
<div class="grid4">${op.map(a => card(a, pre, { image: false, author: true })).join('')}</div>
</section>` : '';
    const body = `${greeting()}
<div class="wrap">
<section class="front" aria-label="Top stories">
  <div class="side">${top.map(a => card(a, pre, { kick: true, stand: true, image: false })).join('')}</div>
  <div class="lead story"><a href="${articleHref(lead, pre)}">${picture(cropped(lead.image), pre, true)}${kicker(lead, pre)}<h2>${esc(lead.headline)}</h2><p class="stand">${esc(lead.standfirst)}</p></a><p class="meta">By ${esc(lead.author)}</p></div>
  ${latestList(latest, pre)}
</section>
<p class="sample">${sampleNote()}</p>
</div>
${weekBand(week, xh(pre))}
${bands}
${adviceBand(adviceItems(articles), xh(pre))}
${opinion}
${writeBand(pre)}`;
    return page({ title: `${site.name}: ${site.tagline}`, description: site.tagline, pre, current: null, body, share: { title: site.name, path: '' } });
  }

  // ---------- Writing for the paper ----------
  const CTA = {
    roleplay: { text: 'Bring your character to the paper. Answer a few questions about them, add a portrait of your avatar, and they get their own page in the style of a wiki.', href: 'write/character.html', label: 'Create a character page', empty: 'No character pages yet. Yours could be the first.' },
    opinion: { text: 'Have something to say about life on Runeteria? Write a column under your in-game name, with pictures if you like.', href: 'write/column.html', label: 'Write a column', empty: 'No columns yet. Yours could be the first.' },
  };
  // The classified ads on the Trade page, with buttons to show one kind at a time.
  const classifieds = pre => {
    const kinds = Object.entries(AD_TYPES).filter(([k]) => ads.some(a => a.type === k));
    return `<section class="band adsband" aria-labelledby="ads-h">
<header><h2 id="ads-h">Classified ads</h2><a class="more" href="${pre}rules.html">Rules</a></header>
<div class="adsintro"><p>Ads from players: things to buy, sell and swap, and services on offer. Placing an ad is free. The editor checks every ad, and each one comes down after ${adDays} days. Deals are between players; the paper does not check items or prices.</p><a class="button" href="${pre}write/ad.html">Place an ad</a></div>
${ads.length ? `${kinds.length > 1 ? `<div class="adfilter" role="group" aria-label="Show ads"><button type="button" aria-pressed="true" data-f="">All <b>${ads.length}</b></button>${kinds.map(([k, l]) => `<button type="button" aria-pressed="false" data-f="${k}">${esc(l)} <b>${ads.filter(a => a.type === k).length}</b></button>`).join('')}</div>` : ''}
<div class="classifieds">${ads.map(a => adCard(a, pre)).join('\n')}</div>
<script>{const g=document.currentScript.previousElementSibling,b=g.previousElementSibling;if(b&&b.classList.contains('adfilter'))b.addEventListener('click',e=>{const t=e.target.closest('button');if(!t)return;for(const x of b.children)x.setAttribute('aria-pressed',x===t);for(const a of g.children)a.hidden=!!t.dataset.f&&a.dataset.type!==t.dataset.f})}</script>` : `<p class="empty">No ads at the moment. Yours could be the first.</p>`}
</section>`;
  };
  const writeBox = (slug, pre) => CTA[slug] ? `<aside class="writebox"><p>${esc(CTA[slug].text)} The editor reads every entry before it goes up.</p><p class="wb-links"><a class="button" href="${pre}${CTA[slug].href}">${esc(CTA[slug].label)}</a><a href="${pre}rules.html">Read the rules</a></p></aside>` : '';
  const writeBand = pre => `<section class="wrap band writeband" aria-labelledby="band-write">
<header><h2 id="band-write">Write for the Herald</h2><a class="more" href="${pre}rules.html">Rules</a></header>
<div class="wb-grid four">
<div><h3>Your character, in print</h3><p>Fill in a short template and your character gets a wiki-style page with your avatar.</p><a class="button" href="${pre}write/character.html">Create a character page</a></div>
<div><h3>Your column</h3><p>Write about life on the server under your in-game name, with pictures.</p><a class="button" href="${pre}write/column.html">Write a column</a></div>
<div><h3>Your trade ad</h3><p>Selling, buying, swapping or offering a service? Place a free ad on the Trade page.</p><a class="button" href="${pre}write/ad.html">Place an ad</a></div>
<div><h3>Your event</h3><p>Hosting a festival, contest or meet-up? Put it on the calendar so the whole server knows.</p><a class="button" href="${pre}write/event.html">Add an event</a></div>
</div>
</section>`;

  // ---------- Section pages ----------
  function sectionPage(slug) {
    const s = secBySlug[slug];
    if (!s) return null;
    const pre = P(1);
    const [lead, ...rest] = inSection(s.slug);
    const others = articles.filter(a => a.section !== s.slug).slice(0, 6);
    const tradeTop = s.slug === 'trade' && market ? `<section class="tradeboard" aria-label="Market board">${marketFigures()}${marketBoxes()}<p class="mlink"><a href="${pre}market.html">See all ${market.items.length} most traded items</a></p></section>` : '';
    const body = `
<div class="wrap">
<header class="sechead"><h1>${esc(s.name)}</h1>${s.blurb ? `<p>${esc(s.blurb)}</p>` : ''}</header>
${tradeTop}${s.slug === 'trade' ? classifieds(pre) : s.slug === 'events' ? calendarBand(events, xh(pre)) : writeBox(s.slug, pre)}
${!lead && s.slug === 'trade' ? `<section class="related" aria-labelledby="else-h"><h2 id="else-h">Elsewhere in the paper</h2><div class="grid4">${others.slice(0, 4).map(o => card(o, pre)).join('')}</div></section>` : `<div class="secgrid">
  <div>
    ${lead ? `<div class="lead story"><a href="${articleHref(lead, pre)}">${picture(cropped(lead.image), pre, true)}<h2>${esc(lead.headline)}</h2><p class="stand">${esc(lead.standfirst)}</p></a><p class="meta">By ${esc(lead.author)}, ${esc(longDate(lead.date))}</p></div>` : `<p class="empty">${CTA[s.slug] ? esc(CTA[s.slug].empty) : 'No stories in this section yet.'}</p>`}
    <div class="list">${rest.map(a => `<article class="story"><div><a href="${articleHref(a, pre)}"><h3>${esc(a.headline)}</h3><p class="stand">${esc(a.standfirst)}</p></a><p class="meta">By ${esc(a.author)}, ${esc(longDate(a.date))}</p></div>${a.image ? `<a href="${articleHref(a, pre)}" tabindex="-1" aria-hidden="true">${picture(cropped(a.image), pre)}</a>` : ''}</article>`).join('')}</div>
  </div>
  <div>${s.slug === 'guilds' ? guildNumbers() : ''}${latestList(others, pre, 'Elsewhere in the paper')}</div>
</div>`}
</div>`;
    return page({ title: `${s.name} | ${site.name}`, description: s.blurb || s.name, pre, current: s.slug, body, share: { path: `section/${s.slug}.html` } });
  }

  // ---------- Market page ----------
  function marketPage() {
    if (!market) return null;
    const pre = P(0);
    const body = `
<div class="wrap">
<header class="sechead"><h1>Market board</h1><p>The ${market.items.length} most traded items on the Runeteria market, with prices tracked every 30 minutes.</p></header>
<section class="tradeboard">${marketFigures()}${marketBoxes()}</section>
<section class="band" aria-labelledby="mt-h"><header><h2 id="mt-h">Most traded items</h2></header>${marketTable()}</section>
<aside class="sources"><h2>How this board works</h2><p>Every 30 minutes the paper reads the public market page and the wealth ranking on runeteria.com. Prices are the lowest listing at that moment. Price history, changes and trends are kept by this paper from those readings, so they start from the day the board began. Coins: 100 copper make 1 silver, 100 silver make 1 gold.</p><p>${esc(NOT_AFFILIATED)}</p></aside>
</div>
<script>{const f=m=>m<1?'just now':m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' days ago';for(const e of document.querySelectorAll('[data-ago]'))e.textContent=f(Math.round((Date.now()-Date.parse(e.dataset.ago))/60000))}</script>`;
    return page({ title: `Market board | ${site.name}`, description: 'Prices and trade on the Runeteria market', pre, current: 'market', body, share: { path: 'market.html' } });
  }

  // ---------- Article pages ----------
  const cell = v => Array.isArray(v) ? v.map(x => x.url ? extLink(x.url, x.text) : esc(x.text)).join(', ') : esc(v);
  const caption = img => img.caption || img.credit ? `<figcaption>${esc(img.caption || '')} ${img.credit ? `<span>${esc(img.credit)}</span>` : ''}</figcaption>` : '';
  const block = (b, pre) => {
    if (b.type === 'h2') return `<h2>${esc(b.text)}</h2>`;
    if (b.type === 'img') return `<figure class="inline${b.natural ? ' poster' : ''}">${picture(b, pre, true)}${caption(b)}</figure>`;
    if (b.type === 'facts') return `<aside class="facts${b.columns === 1 ? ' one' : ''}"><h3>${esc(b.title)}</h3><dl>${b.rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${cell(v)}</dd></div>`).join('')}</dl>${b.source ? `<p class="factsrc">From ${srcLink(b.source)}. Not affiliated with the official server.</p>` : ''}</aside>`;
    if (b.type === 'quote') return `<blockquote><p>${esc(b.text)}</p>${b.cite ? `<cite>${esc(b.cite)}</cite>` : ''}</blockquote>`;
    return `<p>${esc(b.text)}</p>`;
  };
  const exampleNote = what => `<p class="examplenote">Example ${esc(what)}: this shows what an entry from a player looks like once the editor publishes it. It is not a real entry.</p>`;
  const paras = t => String(t || '').split(/\n\s*\n/).map(x => x.trim().replace(/\s*\n\s*/g, ' ')).filter(Boolean).map(x => `<p>${esc(x)}</p>`).join('');
  const CHAR_SECTIONS = [['appearance', 'Appearance'], ['personality', 'Personality'], ['backstory', 'Backstory'], ['goals', 'Goals and dreams'], ['relations', 'Friends and rivals'], ['trivia', 'Did you know?']];
  function characterBody(a, pre) {
    const c = a.character || {};
    const rows = [['Player', a.author], ['Race', c.race], ['Age', c.age], ['Guild', c.guild], ['Home', c.home], ['Occupation', c.occupation]].filter(([, v]) => v);
    const secs = CHAR_SECTIONS.filter(([k]) => c[k]);
    const gallery = (a.gallery || []).filter(g => g.src);
    const initials = String(a.headline || '?').replace(/^Example:\s*/, '').split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase();
    return `<article class="article charpage">
  ${kicker(a, pre, true)}
  ${a.example ? exampleNote('character page') : ''}
  <h1>${esc(a.headline)}</h1>
  ${a.standfirst ? `<p class="stand">${esc(a.standfirst)}</p>` : ''}
  <div class="byline"><span>Character page by <strong>${esc(a.author)}</strong></span><time datetime="${esc(a.date)}">${esc(longDate(a.date))}</time></div>
  <div class="wiki">
    <aside class="infobox" aria-label="Character facts">
      <p class="ibtitle">${esc(a.headline)}</p>
      ${a.image?.src ? `<figure>${picture({ ...a.image, natural: true }, pre)}</figure>` : `<div class="monogram" aria-hidden="true">${esc(initials)}</div>`}
      <dl>${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
    </aside>
    ${c.quote ? `<blockquote class="charquote"><p>${esc(c.quote)}</p><cite>${esc(a.headline)}</cite></blockquote>` : ''}
    ${secs.length > 1 ? `<nav class="toc" aria-label="Contents"><p>Contents</p><ol>${secs.map(([k, t]) => `<li><a href="#${k}">${t}</a></li>`).join('')}${gallery.length ? '<li><a href="#gallery">Gallery</a></li>' : ''}</ol></nav>` : ''}
    <div class="prose">${secs.map(([k, t]) => `<h2 id="${k}">${t}</h2>${paras(c[k])}`).join('\n')}
    ${gallery.length ? `<h2 id="gallery">Gallery</h2><div class="gallery">${gallery.map(g => `<figure>${picture({ ...g, natural: true }, pre)}${caption(g)}</figure>`).join('')}</div>` : ''}</div>
  </div>
  <aside class="sources"><h2>About this page</h2><p>This character page was written by ${esc(a.author)} and checked by the editor before it went up. Roleplay pages are fiction. ${esc(NOT_AFFILIATED)}</p></aside>
</article>`;
  }
  // A written interview: the player's box with avatar and profile facts, an introduction, then questions and answers.
  function interviewBody(a, pre) {
    const iv = a.interview || {};
    const who = iv.name || a.headline, asker = iv.asker || a.author;
    const label = (name, html) => html.replace('<p>', `<p><span class="who">${esc(name)}</span> `).replace(/~~(.+?)~~/g, '<del>$1</del>');
    const qas = (iv.qa || []).map((x, i) => `<div class="qa"><p class="q"><span class="who">${esc(asker)}</span> ${esc(x.q)}</p><div class="a">${label(who, paras(x.a))}${x.ooc ? `<p class="ooc"><span class="who">Out of character</span> ${esc(x.ooc)}</p>` : ''}</div></div>${iv.pull && iv.pull.after === i ? `<blockquote class="pull"><p>${esc(iv.pull.text)}</p><cite>${esc(who)}</cite></blockquote>` : ''}`).join('\n');
    const prof = iv.profile;
    return `<article class="article charpage interview">
  ${kicker(a, pre, true)}
  <h1>${esc(a.headline)}</h1>
  <p class="stand">${esc(a.standfirst)}</p>
  <div class="byline"><span>Interview by <strong>${esc(a.author)}</strong></span><time datetime="${esc(a.date)}">${esc(longDate(a.date))}</time>${prof ? `<span class="srcline">Profile: ${extLink(prof.url, `${prof.handle || who} on runeteria.com`)}</span>` : ''}</div>
  <div class="wiki">
    <aside class="infobox" aria-label="About ${esc(who)}">
      <p class="ibtitle">${esc(who)}</p>
      ${a.image?.src ? `<figure>${picture({ ...a.image, natural: true }, pre)}</figure>` : ''}
      <dl>${(iv.facts || []).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${cell(v)}</dd></div>`).join('')}</dl>
      ${prof ? `<p class="ibsrc">From ${extLink(prof.url, `the public profile of ${prof.handle || who}`)} on runeteria.com, read ${esc(prof.read)}.${iv.factsNote ? ` ${esc(iv.factsNote)}` : ''}</p>` : ''}
    </aside>
    <div class="prose">${paras(iv.intro)}
    ${qas}${iv.tip ? `
    <p class="protip"><b>Pro tip</b> ${esc(iv.tip)}</p>` : ''}</div>
  </div>
  <aside class="sources"><h2>How this interview was done</h2><p>${esc(iv.method || '')} ${esc(NOT_AFFILIATED)}</p></aside>
</article>`;
  }
  function articleBody(a, pre) {
    if (a.kind === 'character') return characterBody(a, pre);
    if (a.kind === 'interview') return interviewBody(a, pre);
    const fig = a.image ? `<figure>${picture(a.image, pre, true)}${caption(a.image)}</figure>` : '';
    return `<article class="article">
  ${kicker(a, pre, true)}
  ${a.example ? exampleNote('column') : ''}
  <h1>${esc(a.headline)}</h1>
  <p class="stand">${esc(a.standfirst)}</p>
  <div class="byline"><span>By <strong>${esc(a.author)}</strong></span><time datetime="${esc(a.date)}">${esc(longDate(a.date))}, ${esc(parts(a.date).hh)}:${esc(parts(a.date).mm)}</time>${a.sources?.length ? `<span class="srcline">Source: ${a.sources[0].url ? extLink(a.sources[0].url, a.sources[0].label + ' on runeteria.com') : esc(a.sources[0].label)}</span>` : ''}</div>
  ${fig}
  <div class="prose">${(a.body || []).map(b => block(b, pre)).join('\n')}</div>
  ${a.sources?.length ? `<aside class="sources" aria-label="Sources"><h2>Sources</h2><ul>${a.sources.map(x => x.url ? `<li>${extLink(x.url, x.label)} <span>${esc(x.url.replace('https://', ''))}</span></li>` : `<li>${esc(x.label)}</li>`).join('')}</ul><p>${esc(a.sourceNote || `Figures were read from these public pages on ${a.sourceDate || longDate(a.date)} and change every day.`)} ${esc(NOT_AFFILIATED)}</p></aside>` : ''}
  ${a.kind === 'column' ? `${a.bio ? `<aside class="colbio"><h2>About the columnist</h2><p>${esc(a.bio)}</p></aside>` : ''}<p class="opnote">Columns are the views of their authors, not of ${esc(site.name)}. The editor checks every column before it goes up. ${esc(NOT_AFFILIATED)}</p>` : ''}
</article>`;
  }
  function articlePage(slug) {
    const a = articles.find(x => x.slug === slug);
    if (!a) return null;
    const pre = P(1);
    const related = inSection(a.section).filter(x => x.slug !== a.slug).slice(0, 4);
    const body = `
<div class="wrap">
${articleBody(a, pre)}
${related.length ? `<section class="related" aria-labelledby="rel"><h2 id="rel">More in ${esc(secBySlug[a.section]?.name || 'this section')}</h2><div class="grid4">${related.map(r => card(r, pre)).join('')}</div></section>` : ''}
</div>`;
    return page({ title: `${a.headline} | ${site.name}`, description: a.standfirst || a.headline, pre, current: a.section, body, share: { title: a.headline, path: `article/${a.slug}.html`, type: 'article', card: cardFor(a.slug), image: a.image?.src || '' } });
  }

  // ---------- This week, advice ----------
  function weekPage() {
    if (!week) return null;
    const pre = P(0);
    return page({ title: `This week on Runeteria | ${site.name}`, description: 'Who played, levelled and earned the most this week, and which guilds grew fastest.', pre, current: 'week', body: weekBody(week, xh(pre), { example }), share: { path: 'week.html', card: cardFor('week') } });
  }
  function advicePage() {
    const pre = P(0);
    return page({ title: `Advice from veterans | ${site.name}`, description: 'What experienced players tell someone logging in to Runeteria for the first time.', pre, current: null, body: adviceBody(adviceItems(articles), xh(pre)), share: { path: 'advice.html', card: cardFor('advice') } });
  }

  // ---------- About and 404 ----------
  const about = () => {
    const ab = site.about, pre = P(0);
    if (!ab) return page({ title: `About | ${site.name}`, description: 'About', pre, current: null, body: `<div class="wrap"><div class="article"><h1>About ${esc(site.name)}</h1><p class="stand">${esc(site.tagline)}.</p><div class="prose" style="margin-top:24px">${site.disclaimer ? `<p>${esc(site.disclaimer)}</p>` : ''}</div></div></div>` });
    const per = ab.person || {}, prof = per.profile;
    const box = per.name ? `<aside class="infobox" aria-label="About ${esc(per.name)}">
      <p class="ibtitle">${esc(per.name)}</p>
      ${per.image?.src ? `<figure>${picture({ ...per.image, natural: true }, pre)}</figure>` : ''}
      <dl>${(per.facts || []).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${cell(v)}</dd></div>`).join('')}</dl>
      ${prof ? `<p class="ibsrc">From ${extLink(prof.url, `the public profile of ${prof.handle || per.name}`)} on runeteria.com, read ${esc(prof.read)}.${per.factsNote ? ` ${esc(per.factsNote)}` : ''}</p>` : ''}
    </aside>` : '';
    return page({ title: `About | ${site.name}`, description: ab.standfirst || 'About', pre, current: null, share: { path: 'about.html', card: cardFor('about') }, body: `<div class="wrap"><article class="article charpage interview aboutpage">
  <h1>About ${esc(site.name)}</h1>
  <p class="stand">${esc(ab.standfirst || '')}</p>
  ${per.name ? `<div class="byline"><span>By <strong>${esc(per.name)}</strong>, editor</span></div>` : ''}
  <div class="wiki">${box}
    <div class="prose">${(ab.body || []).map(b => block(b, pre)).join('')}</div>
  </div>
</article></div>` });
  };
  const notFound = () => page({ title: `Page not found | ${site.name}`, description: 'Page not found', pre: '/', current: null, body: `<div class="wrap notfound"><h1>This page doesn't exist</h1><p>The story may have moved, or the link has a typo.</p><p><a href="/">Go to the front page</a></p></div>` });

  return { frontPage, sectionPage, articlePage, marketPage, weekPage, advicePage, about, notFound, sections, articles, shell: page, P, articleBody, NOT_AFFILIATED };
}

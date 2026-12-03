#!/usr/bin/env node
/**
 * build-seo.mjs — turn the map's DATA into crawlable text and deployable pages.
 *
 *   node scripts/build-seo.mjs
 *
 * Reads DATA from poker-island.html (no dependencies), then:
 *   1. fills the text guide (zh + en) and JSON-LD between the seo:* markers in poker-island.html
 *   2. writes poker-island-standalone.html: a full document with an SEO <head> that also opens with a double-click
 *   3. writes docs/ (served by GitHub Pages from main /docs): index.html (zh-Hant), en/index.html,
 *      robots.txt, sitemap.xml, llms.txt, CNAME and .nojekyll; docs/og-image.jpg is kept as is
 *
 * Fill DATA.meta.siteUrl first: canonical, hreflang, Open Graph and sitemap URLs need an absolute address.
 * Run it again after every DATA change so the text guide stays in step with the map, then commit and push.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'poker-island.html');
const DIST = path.join(ROOT, 'docs');
const LANGS = {
  zh: { code: 'zh-Hant', og: 'zh_TW', idx: 0, path: '/', colon: '：' },
  en: { code: 'en', og: 'en_US', idx: 1, path: '/en/', colon: ': ' },
};
const CIRCLED = '①②③④⑤⑥⑦⑧⑨⑩';

let page = fs.readFileSync(SRC, 'utf8');
const DATA = readData(page);
const M = DATA.meta || {};
const site = (M.siteUrl || '').replace(/\/+$/, '');

/* ---------- helpers ---------- */
function readData(html) {
  const js = html.split('<script>')[1].split('</script>')[0];
  const ctx = vm.createContext({});
  vm.runInContext(`${js}\n;globalThis.__DATA = DATA;`, ctx);
  return ctx.__DATA;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tx = (v, lang) => (Array.isArray(v) ? v[LANGS[lang].idx] : v);
const term = (k, lang) => tx(DATA.terms[k], lang);
const pad2 = n => String(n).padStart(2, '0');
const abs = p => (site ? site + p : p);
const islandName = (id, lang) => tx(DATA.islands.find(i => i.id === id).name, lang);
const totalItems = () => DATA.islands.reduce((a, i) => a + i.items.length, 0);
function phaseLabel(item, lang) {
  const list = Array.isArray(item.phase) ? item.phase : [item.phase];
  const p = DATA.phases[list.join(',')] || DATA.phases[list[0]];
  return p ? tx(p, lang) : '';
}
function fill(html, name, content) {
  const a = `<!-- seo:${name}:start -->`, b = `<!-- seo:${name}:end -->`;
  const i = html.indexOf(a), j = html.indexOf(b);
  if (i < 0 || j < i) throw new Error(`poker-island.html is missing the seo:${name} markers`);
  return `${html.slice(0, i + a.length)}\n${content}\n${html.slice(j)}`;
}

/* ---------- the text guide: every theme, decision, fact, link and FAQ as plain HTML ---------- */
function guideHTML(lang) {
  const L = LANGS[lang];
  const title = lang === 'en'
    ? `${tx(DATA.city.title, lang)}: ${DATA.islands.length} themes, ${totalItems()} Texas Hold’em decisions`
    : `${tx(DATA.city.title, lang)}：${DATA.islands.length} 個主題、${totalItems()} 個德州撲克決策`;
  const out = [];
  out.push(`<article class="guide-body" data-guide-lang="${lang}" lang="${L.code}">`);
  out.push(`<header><p class="eyebrow">${esc(term('guide', lang))}</p><h2>${esc(title)}</h2></header>`);
  out.push(`<p>${esc(tx(M.intro, lang))}</p>`);
  out.push(`<p class="meta">${esc(tx(M.method, lang))} ${esc(term('guideUpdated', lang))}${L.colon}<time datetime="${esc(M.updated)}">${esc(M.updated)}</time></p>`);
  out.push(`<nav class="guide-toc" aria-label="${esc(term('guideToc', lang))}">${DATA.islands.map(i => `<a href="#${lang}-t-${i.id}">${pad2(i.no)} ${esc(tx(i.name, lang))}</a>`).join('')}</nav>`);
  for (const isl of DATA.islands) {
    out.push(`<section class="guide-sec" id="${lang}-t-${isl.id}"><h3>${pad2(isl.no)} ${esc(tx(isl.name, lang))}</h3><p>${esc(tx(isl.summary, lang))}</p><dl>`);
    isl.items.forEach((it, k) => {
      out.push(`<dt id="${lang}-d-${it.id}"><span>${CIRCLED[k] || ''} ${esc(tx(it.name, lang))}</span><span class="ph">${esc(phaseLabel(it, lang))}</span></dt>`);
      out.push(`<dd><p>${esc(tx(it.desc, lang))}</p><ul>${it.facts.map(f => `<li>${esc(tx(f, lang))}</li>`).join('')}</ul><button type="button" class="guide-goto" data-item="${it.id}">${esc(term('guideGoto', lang))} →</button></dd>`);
    });
    out.push('</dl></section>');
  }
  const basis = term('basis', lang);
  out.push(`<section class="guide-sec" id="${lang}-links"><h3>${esc(term('guideLinks', lang))}</h3><ul>${DATA.flows.map(f => {
    const ev = tx(DATA.evidence[f.evidence], lang);
    const tail = lang === 'en' ? ` (${basis}: ${ev})` : `（${basis}：${ev}）`;
    return `<li><strong>${esc(islandName(f.from, lang))} → ${esc(islandName(f.to, lang))}</strong>${L.colon}${esc(tx(f.note, lang))}${esc(tail)}</li>`;
  }).join('')}</ul></section>`);
  out.push(`<section class="guide-sec guide-faq" id="${lang}-faq"><h3>${esc(term('guideFaq', lang))}</h3>${(DATA.faq || []).map(([q, a]) => `<div class="qa"><h4>${esc(tx(q, lang))}</h4><p>${esc(tx(a, lang))}</p></div>`).join('')}</section>`);
  out.push('</article>');
  return out.join('\n');
}

/* ---------- structured data (schema.org JSON-LD) ---------- */
function jsonLd(lang) {
  const L = LANGS[lang], url = abs(L.path);
  const id = s => (site ? `${url}#${s}` : `#${s}`);
  const desc = tx(M.description, lang);
  const author = M.author ? { '@type': 'Person', name: M.author } : undefined;
  const graph = [
    { '@type': 'WebSite', '@id': id('website'), name: tx(DATA.city.title, lang), url: site ? url : undefined, inLanguage: L.code, description: desc, author },
    {
      '@type': 'WebApplication', '@id': id('app'), name: tx(M.seoTitle || DATA.city.title, lang), url: site ? url : undefined,
      applicationCategory: 'EducationalApplication', operatingSystem: 'Any', browserRequirements: 'Requires JavaScript and WebGL',
      isAccessibleForFree: true, inLanguage: L.code, description: desc, dateModified: M.updated, author,
      image: site ? `${site}/og-image.jpg` : undefined,
    },
    {
      '@type': 'LearningResource', '@id': id('guide'), name: `${term('guide', lang)} · ${tx(DATA.city.title, lang)}`,
      learningResourceType: lang === 'en' ? 'Interactive map and text guide' : '互動地圖與文字手冊',
      educationalLevel: lang === 'en' ? 'Beginner to intermediate' : '入門到進階', inLanguage: L.code,
      about: { '@type': 'Thing', name: lang === 'en' ? 'No-Limit Texas Hold’em' : '無限注德州撲克' },
      teaches: DATA.islands.map(i => tx(i.name, lang)), keywords: (M.keywords || []).join(', '), dateModified: M.updated,
      hasPart: { '@id': id('decisions') }, author,
    },
    {
      '@type': 'DefinedTermSet', '@id': id('decisions'),
      name: lang === 'en' ? `${totalItems()} Texas Hold’em decisions` : `${totalItems()} 個德州撲克決策`,
      hasDefinedTerm: DATA.islands.flatMap(isl => isl.items.map(it => ({
        '@type': 'DefinedTerm', '@id': id(`d-${it.id}`), termCode: it.id, name: tx(it.name, lang),
        description: `${tx(it.desc, lang)} ${it.facts.map(f => tx(f, lang)).join(lang === 'en' ? '; ' : '；')}`,
        inDefinedTermSet: { '@id': id('decisions') },
      }))),
    },
    {
      '@type': 'FAQPage', '@id': id('faq'), inLanguage: L.code,
      mainEntity: (DATA.faq || []).map(([q, a]) => ({ '@type': 'Question', name: tx(q, lang), acceptedAnswer: { '@type': 'Answer', text: tx(a, lang) } })),
    },
  ];
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}
const ldScript = lang => `<script type="application/ld+json">${jsonLd(lang)}</script>`;

/* ---------- full documents ---------- */
function head(lang) {
  const L = LANGS[lang], other = lang === 'en' ? 'zh' : 'en';
  const title = tx(M.seoTitle || DATA.city.title, lang), desc = tx(M.description, lang), url = abs(L.path);
  return [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(desc)}">`,
    '<meta name="robots" content="index, follow, max-image-preview:large">',
    M.author && `<meta name="author" content="${esc(M.author)}">`,
    '<meta name="theme-color" content="#edddcf">',
    site && `<link rel="canonical" href="${url}">`,
    site && `<link rel="alternate" hreflang="zh-Hant" href="${abs('/')}">`,
    site && `<link rel="alternate" hreflang="en" href="${abs('/en/')}">`,
    site && `<link rel="alternate" hreflang="x-default" href="${abs('/')}">`,
    '<meta property="og:type" content="website">',
    `<meta property="og:title" content="${esc(title)}">`,
    `<meta property="og:description" content="${esc(desc)}">`,
    `<meta property="og:site_name" content="${esc(tx(DATA.city.title, lang))}">`,
    `<meta property="og:locale" content="${L.og}">`,
    `<meta property="og:locale:alternate" content="${LANGS[other].og}">`,
    site && `<meta property="og:url" content="${url}">`,
    site && `<meta property="og:image" content="${site}/og-image.jpg">`,
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="twitter:title" content="${esc(title)}">`,
    `<meta name="twitter:description" content="${esc(desc)}">`,
    site && `<meta name="twitter:image" content="${site}/og-image.jpg">`,
    '<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>',
    ldScript(lang),
    '<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}</style>',
  ].filter(Boolean).join('\n');
}
function documentFor(lang, body) {
  const attrs = lang === 'en' ? ' lang="en" data-default-lang="en"' : ' lang="zh-Hant"';
  return `<!DOCTYPE html>\n<html${attrs}>\n<head>\n${head(lang)}\n</head>\n<body>\n${body}\n</body>\n</html>\n`;
}
// body of a full document: the page without its own <title> (the <head> has it) or body JSON-LD
const bodyOf = (html, guide) => fill(fill(html.replace(/<title>[^<]*<\/title>\n?/, ''), 'jsonld', ''), 'guide', guide);

/* ---------- llms.txt: a plain summary for AI assistants ---------- */
function llmsTxt() {
  const lines = [`# ${tx(DATA.city.title, 'zh')} ${tx(DATA.city.title, 'en')}`, '', `> ${tx(M.description, 'zh')}`, `> ${tx(M.description, 'en')}`, '',
    tx(M.intro, 'zh'), '', tx(M.method, 'zh'), `最後更新：${M.updated}`, '',
    '## 頁面 Pages', `- [中文版](${abs('/')}): 3D 互動地圖與完整文字版`, `- [English](${abs('/en/')}): 3D interactive map with a full text guide`, '',
    `## ${DATA.islands.length} 個決策主題`];
  for (const isl of DATA.islands) {
    lines.push('', `### ${pad2(isl.no)} ${tx(isl.name, 'zh')}（${tx(isl.name, 'en')}）`, tx(isl.summary, 'zh'));
    for (const it of isl.items) lines.push(`- ${tx(it.name, 'zh')}：${tx(it.desc, 'zh')} ${it.facts.map(f => tx(f, 'zh')).join('；')}`);
  }
  lines.push('', '## 常見問題與公式');
  for (const [q, a] of DATA.faq || []) lines.push(`- **${tx(q, 'zh')}** ${tx(a, 'zh')}`);
  lines.push('', '## Questions and formulas (English)');
  for (const [q, a] of DATA.faq || []) lines.push(`- **${tx(q, 'en')}** ${tx(a, 'en')}`);
  return `${lines.join('\n')}\n`;
}

/* ---------- write everything ---------- */
page = fill(page, 'guide', `${guideHTML('zh')}\n${guideHTML('en')}`);
page = fill(page, 'jsonld', ldScript('zh'));
fs.writeFileSync(SRC, page);

fs.writeFileSync(path.join(ROOT, 'poker-island-standalone.html'), documentFor('zh', bodyOf(page, `${guideHTML('zh')}\n${guideHTML('en')}`)));

fs.mkdirSync(path.join(DIST, 'en'), { recursive: true });
fs.writeFileSync(path.join(DIST, 'index.html'), documentFor('zh', bodyOf(page, guideHTML('zh'))));
fs.writeFileSync(path.join(DIST, 'en', 'index.html'), documentFor('en', bodyOf(page, guideHTML('en'))));
fs.writeFileSync(path.join(DIST, 'robots.txt'), `User-agent: *\nAllow: /\n${site ? `\nSitemap: ${site}/sitemap.xml\n` : ''}`);
fs.writeFileSync(path.join(DIST, 'llms.txt'), llmsTxt());
fs.writeFileSync(path.join(DIST, '.nojekyll'), '');                       // serve files as they are
if (site) fs.writeFileSync(path.join(DIST, 'CNAME'), `${new URL(site).host}\n`);   // custom domain for GitHub Pages
if (site) {
  const alt = `<xhtml:link rel="alternate" hreflang="zh-Hant" href="${abs('/')}"/><xhtml:link rel="alternate" hreflang="en" href="${abs('/en/')}"/>`;
  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
  <url><loc>${abs('/')}</loc><lastmod>${M.updated}</lastmod>${alt}</url>
  <url><loc>${abs('/en/')}</loc><lastmod>${M.updated}</lastmod>${alt}</url>
</urlset>
`);
}

console.log(`Text guide: ${DATA.islands.length} themes, ${totalItems()} decisions, ${(DATA.faq || []).length} FAQs (zh + en)`);
console.log('Wrote poker-island.html, poker-island-standalone.html, docs/index.html, docs/en/index.html, docs/robots.txt, docs/llms.txt, docs/.nojekyll' + (site ? ', docs/sitemap.xml, docs/CNAME' : ''));
if (!site) console.warn('Note: DATA.meta.siteUrl is empty, so canonical, hreflang, og:url/og:image and sitemap.xml were skipped. Set it to your domain and run again.');

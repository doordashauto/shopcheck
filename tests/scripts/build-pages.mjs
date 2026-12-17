// Генерирует статические страницы app/privacy.html, app/terms.html, app/cookies.html из app/policies.js и app/data.json.
// Запуск: node scripts/build-pages.mjs (выполняется и при сборке Docker).
import {readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const app = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../app');
await import(path.join(app, 'policies.js'));
const site = JSON.parse(readFileSync(path.join(app, 'data.json'), 'utf8')).site;
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const P = globalThis.AVTO_POLICIES(site, esc);
const titles = {privacy: 'Политика конфиденциальности', terms: 'Пользовательское соглашение и правила размещения', cookies: 'Использование cookie'};
const logo = readFileSync(path.join(app, 'favicon.svg'), 'utf8').replace('<svg ', '<svg aria-hidden="true" ');

export function page(key) {
  const body = P[key].replace('<h2 id="polTitle">', '<h1>').replace(/<\/h2>/, '</h1>');
  const links = Object.entries(titles).map(([k, t]) => k === key ? `<li><b>${t}</b></li>` : `<li><a href="/${k}.html">${t}</a></li>`).join('');
  return `<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${titles[key]} — ${esc(site.name)}</title>
<meta name="description" content="${titles[key]} сайта «${esc(site.name)}».">
<meta name="theme-color" content="#111920">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/style.css">
<script src="/theme.js"></script>
</head>
<body>
<header class="hdr"><div class="wrap"><a class="logo" href="/">${logo}<span class="logo-t">${esc(site.name).toUpperCase()}<small>КАЗАХСТАН</small></span></a><div class="hdr-right"><a class="btn btn-primary btn-sm" href="/">← К объявлениям</a></div></div></header>
<main class="wrap doc"><article class="policy">${body}</article></main>
<footer><div class="wrap"><div class="legal"><span>© ${new Date().getFullYear()} ${esc(site.name)}</span><ul class="doc-links">${links}</ul></div></div></footer>
</body>
</html>
`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const k of Object.keys(titles)) writeFileSync(path.join(app, `${k}.html`), page(k));
  console.log('Страницы privacy.html, terms.html, cookies.html обновлены.');
}

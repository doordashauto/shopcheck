import {readFileSync, existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const CITIES = ['Алматы', 'Астана', 'Шымкент', 'Караганда', 'Актобе', 'Тараз', 'Павлодар', 'Усть-Каменогорск', 'Семей', 'Атырау', 'Костанай', 'Кызылорда', 'Уральск', 'Петропавловск', 'Актау', 'Талдыкорган', 'Туркестан', 'Кокшетау', 'Экибастуз', 'Жезказган', 'Кордай', 'Арыс', 'Бурное', 'Байконур', 'Кентау', 'Кульсары'];
export const BODIES = ['Седан', 'Хэтчбек', 'Универсал', 'Кроссовер', 'Внедорожник', 'Минивэн', 'Купе', 'Пикап', 'Микроавтобус', 'Фургон'];
export const PHOTO_RE = /^images\/[A-Za-z0-9_-]{1,80}\.(?:webp|jpg|jpeg|png|avif)$/;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const str = (v, max = 300) => typeof v === 'string' && v.trim().length > 0 && v.length <= max;
const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

/** Returns readable problems; an empty list means app/data.json is valid. */
export function validateData(data, {appDir = path.join(root, 'app')} = {}) {
  const errors = [];
  const err = (w, m) => errors.push(`${w}: ${m}`);
  if (!data || typeof data !== 'object') return ['data.json: ожидается объект {site, listings}'];
  const {site, listings} = data;
  if (!site || typeof site !== 'object') err('site', 'нет раздела site');
  else {
    if (!str(site.name, 60)) err('site.name', 'название сайта');
    if (!site.telegram || !/^https:\/\/t\.me\/[A-Za-z0-9_+\/-]{4,80}$/.test(site.telegram)) err('site.telegram', 'ссылка вида https://t.me/...');
    if (site.bot && !/^[A-Za-z][A-Za-z0-9_]{3,30}bot$/i.test(site.bot)) err('site.bot', 'имя бота без @, оканчивается на bot');
  }
  const ids = new Set();
  if (!Array.isArray(listings)) err('listings', 'ожидается список');
  else listings.forEach((o, i) => {
    const w = `listings[${i}]${o && o.id ? ` (${o.id})` : ''}`;
    if (!o || typeof o !== 'object') return err(w, 'ожидается объект');
    if (typeof o.id !== 'string' || !/^A-\d{4}$/.test(o.id)) err(w, 'id в формате A-0001');
    else if (ids.has(o.id)) err(w, 'id повторяется'); else ids.add(o.id);
    if (!str(o.brand, 40)) err(w, 'brand — марка, например Toyota');
    if (!str(o.model, 60)) err(w, 'model — модель');
    if (!int(o.year, 1960, 2100)) err(w, 'year — год выпуска');
    if (o.engine !== undefined && !(typeof o.engine === 'number' && o.engine > 0 && o.engine < 10)) err(w, 'engine — объём двигателя в литрах, например 3.5');
    if (o.mileage !== undefined && !int(o.mileage, 0, 2000000)) err(w, 'mileage — пробег в км');
    if (o.body !== undefined && !BODIES.includes(o.body)) err(w, `body — один из: ${BODIES.join(', ')}`);
    if (!CITIES.includes(o.city)) err(w, `city — один из: ${CITIES.join(', ')}`);
    if (!(typeof o.priceKzt === 'number' && o.priceKzt > 0)) err(w, 'priceKzt — цена в тенге');
    if (!str(o.description, 2000)) err(w, 'нет описания');
    if (!str(o.sellerPhone, 30) || o.sellerPhone.replace(/\D/g, '').length < 10) err(w, 'sellerPhone — телефон продавца');
    if (o.sellerPhone2 !== undefined && (!str(o.sellerPhone2, 30) || o.sellerPhone2.replace(/\D/g, '').length < 10)) err(w, 'sellerPhone2 — второй телефон (необязательно)');
    if (o.contactVia !== undefined && !['phone', 'messengers'].includes(o.contactVia)) err(w, 'contactVia — "phone" или "messengers" (только WhatsApp/Telegram)');
    if (o.status !== undefined && o.status !== 'active' && o.status !== 'sold') err(w, 'status — "active" или "sold"');
    if (!Array.isArray(o.photos)) err(w, 'photos — список фото');
    else o.photos.forEach(p => {
      if (typeof p !== 'string' || !PHOTO_RE.test(p)) err(w, `фото "${p}" — имя вида images/a-0001-1.webp`);
      else if (!existsSync(path.join(appDir, p))) err(w, `файл app/${p} не найден`);
    });
  });
  return errors;
}

export function loadData(appDir = path.join(root, 'app')) {
  const data = JSON.parse(readFileSync(path.join(appDir, 'data.json'), 'utf8'));
  const errors = validateData(data, {appDir});
  if (errors.length) throw new Error(`app/data.json содержит ошибки:\n- ${errors.join('\n- ')}`);
  return data;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { const d = loadData(); console.log(`data.json в порядке: ${d.listings.length} авто.`); }
  catch (e) { console.error(e.message); process.exitCode = 1; }
}

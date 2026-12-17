# АВТОРЫНОК — Railway

Сайт объявлений о продаже автомобилей с пробегом в Казахстане (русский язык, мобильная версия, светлая/тёмная тема).
Объявления, ссылка на Telegram-канал и имя бота — в `app/data.json`. Заявки «Продать авто» и интерес к объявлениям сохраняются в SQLite (`/data/leads.sqlite`) и видны на `/admin`.

## Добавить автомобиль
1. Фото положите в `app/images/` с именами `a-0002-1.webp`, `a-0002-2.webp`, ...
2. В `app/data.json` → `listings` добавьте блок: `id` (A-0002), `brand`, `model`, `year`, `engine` (литры), `transmission`, `body` (Седан, Кроссовер, ...), `mileage` (км, необязательно), `city`, `registration` (KZ, AM, RU, KG, UZ…), `origin` (например «США (американец)», необязательно), `sellerPhone2` (второй телефон, необязательно), `contactVia: "messengers"` (если владелец просит только WhatsApp/Telegram), `fuel` (например «Бензин / газ (ГБО)»), `drive` (например «Полный (quattro)»), `priceKzt`, `condition`, `minuses`, `description`, `sellerPhone`, `addedAt` (ГГГГ-ММ-ДД), `photos`.
3. Проданное авто: `"status": "sold"` — останется на сайте с пометкой «Продано».
4. Проверка: `npm run check-data`, затем Commit и Push.

## Railway
Два сервиса из одного репозитория: сайт (Dockerfile, railway.json, Volume /data, домен) и бот (Dockerfile.bot, `node bot/worker.mjs`, свой Volume /data, без домена). Переменные — с префиксом `AVTO_`.
Имя бота: `node scripts/set-bot.mjs ИмяБота`. Тексты для @BotFather — `telegram/BOTFATHER-RU.txt`.

Номера автомобилей на фото закрывайте перед публикацией.

## Документы и модерация Telegram
Тексты политики, соглашения и cookie — `app/policies.js` (один источник для окон на сайте и страниц `/privacy.html`, `/terms.html`, `/cookies.html`).
Данные оператора и контакты — `app/data.json` → `site.operator`, `site.email`, `site.phone`, `site.policyDate`. После изменения: `node scripts/build-pages.mjs` (в Docker выполняется автоматически).
Ссылку `/privacy.html` укажите в @BotFather как Privacy Policy бота.

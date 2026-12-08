# SwiftDrop

SwiftDrop: веб-приложение и информационная система курьерской доставки.

## Требования

- Node.js 24 (версия задана в `.nvmrc`, с nvm: `nvm use`).
- Docker с Docker Compose (PostgreSQL и S3-совместимое хранилище для разработки).
- Stripe CLI, если нужно проверять оплату локально (см. раздел «Платежи»).

## Запуск разработки

1. Создайте `.env` в корне репозитория из шаблона и заполните пустые значения (см. таблицу ниже):

```bash
   cp .env.example .env
```

Файл `.env` один на весь репозиторий: backend и drizzle-kit читают `../.env`, frontend получает его через `envDir: '..'` в `vite.config.ts`.

2. Установите зависимости:

```bash
   cd backend && npm install
   cd ../frontend && npm install
```

3. Поднимите PostgreSQL и хранилище (из корня репозитория):

```bash
   docker compose -f docker-compose.dev.yml up -d
```

Примечание по локальному RustFS (`swiftdrop-storage`): порт S3 `9000` (и консоль `9001`) должен оставаться доступным; `healthcheck` контейнера `storage` уже настроен в `docker-compose.dev.yml`. Периодическая фоновая задача сверки и очистки потерянных объектов в RustFS (по связям в БД с безопасным grace-окном, без общего TTL на бакет) запланирована в предрелизном списке перед выходом в production.

4. Примените миграции и заполните справочники (роли, тариф, зона Минска, администратор из `SEED_ADMIN_*`):

```bash
   cd backend
   npm run db:migrate
   npm run db:seed
```

5. Запустите backend (API на `http://localhost:8080`, порт из `PORT`):

```bash
   cd backend && npm run start:dev
```

6. Запустите frontend в отдельном терминале (`http://localhost:5173`, запросы `/api` проксируются на backend):

```bash
   cd frontend && npm run dev
```

## Переменные окружения

Шаблон: `.env.example` в корне. Значения ниже подходят для локальной разработки; секреты в репозиторий не коммитятся.

| Переменная              | Назначение                                                               | Пример                                                           |
| ----------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `NODE_ENV`              | Окружение: `development`, `test` или `production`                        | `development`                                                    |
| `PORT`                  | Порт backend                                                             | `8080`                                                           |
| `APP_URL`               | Публичный адрес frontend, на него Stripe возвращает клиента после оплаты | `http://localhost:5173`                                          |
| `POSTGRES_USER`         | Пользователь PostgreSQL в docker compose                                 | `swiftdrop`                                                      |
| `POSTGRES_PASSWORD`     | Пароль PostgreSQL в docker compose                                       | `swiftdrop`                                                      |
| `POSTGRES_DB`           | Имя основной базы                                                        | `swiftdrop`                                                      |
| `POSTGRES_PORT`         | Порт PostgreSQL на хосте                                                 | `5432`                                                           |
| `DATABASE_URL`          | Подключение backend и drizzle-kit к базе                                 | `postgresql://swiftdrop:swiftdrop@localhost:5432/swiftdrop`      |
| `TEST_DATABASE_URL`     | База для тестов, имя должно оканчиваться на `_test`                      | `postgresql://swiftdrop:swiftdrop@localhost:5432/swiftdrop_test` |
| `S3_ENDPOINT`           | Адрес S3-хранилища                                                       | `http://localhost:9000`                                          |
| `S3_REGION`             | Регион S3 для подписи SigV4                                              | `us-east-1`                                                      |
| `S3_ACCESS_KEY`         | Ключ доступа хранилища (контейнер `storage`)                             | `swiftdrop`                                                      |
| `S3_SECRET_KEY`         | Секретный ключ хранилища (контейнер `storage`)                           | `swiftdrop123`                                                   |
| `S3_BUCKET`             | Имя бакета                                                               | `swiftdrop`                                                      |
| `S3_FORCE_PATH_STYLE`   | Path-style адресация S3 (`true` для RustFS)                              | `true`                                                           |
| `S3_TIMEOUT_MS`         | Таймаут операций S3 в миллисекундах (1000–60000)                         | `10000`                                                          |
| `S3_SIGNED_URL_TTL_SECONDS` | Время жизни временной ссылки GET в секундах (1–300)                  | `60`                                                             |
| `OSRM_URL`              | Адрес сервиса маршрутизации OSRM                                         | `https://routing.openstreetmap.de`                               |
| `SEED_ADMIN_EMAIL`      | Email администратора, которого создаёт `db:seed`                         | `admin@swiftdrop.local`                                          |
| `SEED_ADMIN_PASSWORD`   | Пароль этого администратора                                              | `Admin12345`                                                     |
| `SEED_MANAGER_EMAIL`    | Необязательный email менеджера для `db:seed`                             | пусто                                                            |
| `SEED_MANAGER_PASSWORD` | Пароль этого менеджера (если указан `SEED_MANAGER_EMAIL`)                | пусто                                                            |
| `SEED_COURIER_EMAIL`    | Необязательный email курьера для `db:seed`                               | пусто                                                            |
| `SEED_COURIER_PASSWORD` | Пароль этого курьера (если указан `SEED_COURIER_EMAIL`)                  | пусто                                                            |
| `JWT_ACCESS_SECRET`     | Секрет подписи access-токенов, не короче 32 символов                     | случайная строка                                                 |
| `OTP_HMAC_SECRET`       | Секрет HMAC одноразовых OTP-кодов подтверждения/смены email (от 32 симв.) | случайная строка                                                 |
| `GOOGLE_CLIENT_ID`      | OAuth-клиент Google                                                      | из Google Cloud Console                                          |
| `GOOGLE_CLIENT_SECRET`  | Секрет OAuth-клиента Google                                              | из Google Cloud Console                                          |
| `GOOGLE_CALLBACK_URL`   | Адрес возврата после входа через Google                                  | `http://localhost:5173/api/auth/google/callback`                 |
| `YANDEX_CLIENT_ID`      | OAuth-клиент Яндекса                                                     | из Яндекс OAuth                                                  |
| `YANDEX_CLIENT_SECRET`  | Секрет OAuth-клиента Яндекса                                             | из Яндекс OAuth                                                  |
| `YANDEX_CALLBACK_URL`   | Адрес возврата после входа через Яндекс                                  | `http://localhost:5173/api/auth/yandex/callback`                 |
| `STRIPE_SECRET_KEY`     | Секретный ключ Stripe тестового режима, начинается с `sk_test_`          | из Stripe Dashboard                                              |
| `STRIPE_WEBHOOK_SECRET` | Секрет подписи вебхука, начинается с `whsec_`                            | вывод `stripe listen --print-secret`                             |
| `VITE_MAPBOX_TOKEN`     | Публичный токен Mapbox для frontend                                      | `pk....`                                                         |
| `MAIL_HOST`             | SMTP-сервер; пустой вне production: письма не уходят, только запись в лог | `smtp.gmail.com`                                                 |
| `MAIL_PORT`             | Порт SMTP                                                                | `465`                                                            |
| `MAIL_SECURE`           | TLS с начала соединения: `true` или `false`                              | `true`                                                           |
| `MAIL_USER`             | Логин SMTP                                                               | адрес ящика                                                      |
| `MAIL_PASSWORD`         | Пароль SMTP (для Gmail пароль приложения)                                | из настроек аккаунта                                             |
| `MAIL_FROM`             | Отправитель писем                                                        | `SwiftDrop <no-reply@example.com>`                               |

Отдельно:

- `OSRM_URL` обязателен: backend не стартует без него, и через него считается маршрут для расчёта стоимости.
- `VITE_MAPBOX_TOKEN` нужен для карты и поиска адресов; без него вместо карты показывается заглушка. Токен вшивается в сборку frontend на этапе `npm run build`, поэтому в CI и Docker его нужно передавать при сборке, а не при запуске.
- `NODE_ENV` обязателен: в `production` cookie сессии получают флаг `Secure`. Тесты Jest задают `test` сами.
- Backend при старте проверяет `NODE_ENV`, `APP_URL`, `DATABASE_URL`, `OSRM_URL`, `JWT_ACCESS_SECRET`, `OTP_HMAC_SECRET`, `STRIPE_*` и все `GOOGLE_*`, `YANDEX_*`: без них он не запустится. Ключ Stripe должен начинаться с `sk_`, секрет вебхука с `whsec_`. В `production` также обязательны `S3_*` (с HTTPS-эндпоинтом и без dev-учётных данных) и `MAIL_*`.

## Платежи (Stripe, тестовый режим)

Оплата идёт через Stripe Checkout: клиент попадает на страницу Stripe, данные карты вводит только там. Заказ в рублях, Stripe списывает доллары по актуальному курсу Нацбанка РБ. Заказ становится оплаченным только после вебхука от Stripe, а не после возврата клиента на сайт.

Stripe не может достучаться до `localhost`, поэтому локально события пересылает Stripe CLI:

1. Установите Stripe CLI (на Windows: `winget install Stripe.StripeCli`, либо архив со страницы релизов `stripe/stripe-cli` на GitHub) и войдите в аккаунт тестового режима:

```bash
   stripe login
```

2. Получите секрет подписи вебхука и сохраните его в `.env` как `STRIPE_WEBHOOK_SECRET`:

```bash
   stripe listen --print-secret
```

3. В отдельном терминале запустите пересылку событий на backend (напрямую на порт API, не через frontend) и оставьте его работать, пока проверяете оплату:

```bash
   stripe listen --forward-to localhost:8080/api/payments/webhook --events "checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.expired"
```

4. Оформите заказ и оплатите его на странице Stripe тестовой картой:

   | Карта                 | Результат       |
   | --------------------- | --------------- |
   | `4242 4242 4242 4242` | оплата проходит |
   | `4000 0000 0000 0002` | карта отклонена |

   Срок действия любой будущий, CVC любой, имя и почта любые.

Как это работает:

- Неоплаченный заказ отменяется через 30 минут, сессия оплаты закрывается.
- Отмена оплаченного заказа возвращает деньги автоматически.
- Если оплата пришла за уже отменённый заказ, деньги возвращаются автоматически.
- В тестах e2e Stripe не вызывается: платёжный шлюз подменяется, Stripe CLI для тестов не нужен.

## Проверки

В каждом из пакетов (`backend` и `frontend`):

```bash
npm run lint
npm run build
```

Тесты backend:

```bash
cd backend
npm test                 # unit
npm run test:e2e         # e2e (изолированная база TEST_DATABASE_URL)
npm run db:check         # проверка консистентности миграций и снимков Drizzle
```

E2e-тесты работают с отдельной базой `swiftdrop_test` из `TEST_DATABASE_URL` (имя обязано оканчиваться на `_test`, миграции применяются автоматически, данные очищаются между тестами). Docker compose создаёт только основную базу, тестовую нужно создать один раз:

```bash
docker exec swiftdrop-postgres createdb -U swiftdrop swiftdrop_test
```

## Frontend

Код в `frontend/src` разложен по слоям Feature-Sliced Design, сверху вниз:

| Слой        | Что лежит                                                             |
| ----------- | --------------------------------------------------------------------- |
| `app/`      | точка входа, роутер, макеты, глобальные стили и подписки              |
| `pages/`    | страницы, их логика и UI                                              |
| `features/` | действия пользователя, которые нужны нескольким страницам             |
| `entities/` | доменные модели, которые нужны нескольким срезам                      |
| `shared/`   | инфраструктура без бизнес-логики: UI-кит, API-клиент, сессия, утилиты |

Правила:

- Импорт только вниз: слой берёт код лишь из слоёв ниже себя, срезы одного слоя друг друга не импортируют.
- Срез отдаёт наружу только то, что экспортирует его `index.ts` (в `shared` свой `index.ts` у каждого сегмента); импорт внутренних файлов чужого среза запрещён.
- Импорты идут через алиасы `@/app`, `@/pages`, `@/features`, `@/entities`, `@/shared`.

Проверки (из `frontend`):

```bash
npm run lint       # oxlint
npm run lint:fsd   # Steiger, правила FSD
npm run typecheck  # проверка типов app, node и e2e
npm run build      # проверка типов и production-сборка Vite
npm run test:unit  # unit-тесты моделей (src/**/*.test.ts) в Node через Playwright Test, без браузера и серверов
npm run test:e2e   # сквозные тесты Playwright (проекты chromium, admin, courier): нужен PostgreSQL, миграции и TEST_DATABASE_URL
```

## Структура репозитория

```text
backend/                 API на NestJS, Drizzle ORM, миграции в backend/drizzle, тесты в backend/test
frontend/                SPA на React, Vite и Tailwind CSS, слои FSD в frontend/src (см. раздел «Frontend»)
.github/workflows/ci.yml CI: lint, build, unit и e2e тесты backend (включая RustFS), lint, lint:fsd, typecheck, test:unit, build и Playwright e2e frontend
docker-compose.dev.yml   PostgreSQL и S3-хранилище для разработки
.env.example             шаблон единого .env
.nvmrc                   версия Node.js
```

Импорты в backend: внутри своего модуля (`src/modules/<feature>`, `src/integrations/<name>`, `src/common/<area>`) пути относительные (`./`, `../`), за его пределами — через алиасы `@/` (`backend/src`) и `@test/` (`backend/test`). Импорты `../../` и глубже запрещены правилом `no-restricted-imports` в `backend/.oxlintrc.json`.

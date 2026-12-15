# SwiftDrop

SwiftDrop: веб-приложение и информационная система курьерской доставки.

## Требования

- Node.js 24 (версия задана в `.nvmrc`, с nvm: `nvm use`).
- Docker с Docker Compose (`postgres:17-alpine` и `rustfs/rustfs:1.0.0` для разработки).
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

| Переменная                  | Назначение                                                                | Пример                                                           |
| --------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `NODE_ENV`                  | Окружение: `development`, `test` или `production`                         | `development`                                                    |
| `PORT`                      | Порт backend                                                              | `8080`                                                           |
| `APP_URL`                   | Публичный адрес frontend, на него Stripe возвращает клиента после оплаты  | `http://localhost:5173`                                          |
| `POSTGRES_USER`             | Пользователь PostgreSQL в docker compose                                  | `swiftdrop`                                                      |
| `POSTGRES_PASSWORD`         | Пароль PostgreSQL в docker compose                                        | `swiftdrop`                                                      |
| `POSTGRES_DB`               | Имя основной базы                                                         | `swiftdrop`                                                      |
| `POSTGRES_PORT`             | Порт PostgreSQL на хосте                                                  | `5432`                                                           |
| `DATABASE_URL`              | Подключение backend и drizzle-kit к базе                                  | `postgresql://swiftdrop:swiftdrop@localhost:5432/swiftdrop`      |
| `TEST_DATABASE_URL`         | База для тестов, имя должно оканчиваться на `_test`                       | `postgresql://swiftdrop:swiftdrop@localhost:5432/swiftdrop_test` |
| `S3_ENDPOINT`               | Адрес S3-хранилища                                                        | `http://localhost:9000`                                          |
| `S3_REGION`                 | Регион S3 для подписи SigV4                                               | `us-east-1`                                                      |
| `S3_ACCESS_KEY`             | Ключ доступа хранилища (контейнер `storage`)                              | `swiftdrop`                                                      |
| `S3_SECRET_KEY`             | Секретный ключ хранилища (контейнер `storage`)                            | `swiftdrop123`                                                   |
| `S3_BUCKET`                 | Имя бакета                                                                | `swiftdrop`                                                      |
| `S3_FORCE_PATH_STYLE`       | Path-style адресация S3 (`true` для RustFS)                               | `true`                                                           |
| `S3_TIMEOUT_MS`             | Таймаут операций S3 в миллисекундах (1000–60000)                          | `10000`                                                          |
| `S3_SIGNED_URL_TTL_SECONDS` | Время жизни временной ссылки GET в секундах (1–300)                       | `60`                                                             |
| `OSRM_URL`                  | Адрес сервиса маршрутизации OSRM                                          | `https://routing.openstreetmap.de`                               |
| `SEED_ADMIN_EMAIL`          | Email администратора, которого создаёт `db:seed`                          | `admin@swiftdrop.local`                                          |
| `SEED_ADMIN_PASSWORD`       | Пароль этого администратора                                               | `Admin12345`                                                     |
| `SEED_MANAGER_EMAIL`        | Необязательный email менеджера для `db:seed`                              | пусто                                                            |
| `SEED_MANAGER_PASSWORD`     | Пароль этого менеджера (если указан `SEED_MANAGER_EMAIL`)                 | пусто                                                            |
| `SEED_COURIER_EMAIL`        | Необязательный email курьера для `db:seed`                                | пусто                                                            |
| `SEED_COURIER_PASSWORD`     | Пароль этого курьера (если указан `SEED_COURIER_EMAIL`)                   | пусто                                                            |
| `JWT_ACCESS_SECRET`         | Секрет подписи access-токенов, не короче 32 символов                      | случайная строка                                                 |
| `OTP_HMAC_SECRET`           | Секрет HMAC одноразовых OTP-кодов подтверждения/смены email (от 32 симв.) | случайная строка                                                 |
| `GOOGLE_CLIENT_ID`          | OAuth-клиент Google                                                       | из Google Cloud Console                                          |
| `GOOGLE_CLIENT_SECRET`      | Секрет OAuth-клиента Google                                               | из Google Cloud Console                                          |
| `GOOGLE_CALLBACK_URL`       | Адрес возврата после входа через Google                                   | `http://localhost:5173/api/auth/google/callback`                 |
| `YANDEX_CLIENT_ID`          | OAuth-клиент Яндекса                                                      | из Яндекс OAuth                                                  |
| `YANDEX_CLIENT_SECRET`      | Секрет OAuth-клиента Яндекса                                              | из Яндекс OAuth                                                  |
| `YANDEX_CALLBACK_URL`       | Адрес возврата после входа через Яндекс                                   | `http://localhost:5173/api/auth/yandex/callback`                 |
| `STRIPE_SECRET_KEY`         | Секретный ключ Stripe тестового режима, начинается с `sk_test_`           | из Stripe Dashboard                                              |
| `STRIPE_WEBHOOK_SECRET`     | Секрет подписи вебхука, начинается с `whsec_`                             | вывод `stripe listen --print-secret`                             |
| `VITE_MAPBOX_TOKEN`         | Публичный токен Mapbox для frontend                                       | `pk....`                                                         |
| `MAIL_HOST`                 | SMTP-сервер; пустой вне production: письма не уходят, только запись в лог | `smtp.gmail.com`                                                 |
| `MAIL_PORT`                 | Порт SMTP                                                                 | `465`                                                            |
| `MAIL_SECURE`               | TLS с начала соединения: `true` или `false`                               | `true`                                                           |
| `MAIL_USER`                 | Логин SMTP                                                                | адрес ящика                                                      |
| `MAIL_PASSWORD`             | Пароль SMTP (для Gmail пароль приложения)                                 | из настроек аккаунта                                             |
| `MAIL_FROM`                 | Отправитель писем                                                         | `SwiftDrop <no-reply@example.com>`                               |

Отдельно:

- `OSRM_URL` обязателен: backend не стартует без него, и через него считается маршрут для расчёта стоимости.
- `VITE_MAPBOX_TOKEN` нужен для карты и поиска адресов; без него вместо карты показывается заглушка. Токен вшивается в сборку frontend на этапе `npm run build`, поэтому в CI и Docker его нужно передавать при сборке, а не при запуске.
- `NODE_ENV` обязателен: в `production` cookie сессии получают флаг `Secure`. Тесты Jest задают `test` сами.
- Backend при старте проверяет `NODE_ENV`, `APP_URL`, `DATABASE_URL`, `OSRM_URL`, `JWT_ACCESS_SECRET`, `OTP_HMAC_SECRET`, `STRIPE_*` и все `GOOGLE_*`, `YANDEX_*`: без них он не запустится. Ключ Stripe должен начинаться с `sk_`, секрет вебхука с `whsec_`. В `production` также обязательны `S3_*` (с HTTPS-эндпоинтом и без dev-учётных данных) и `MAIL_*`.

## Аутентификация, карты, зоны и рассылка писем

- **Аутентификация и безопасность:** регистрация и вход по email и паролю, OAuth Google и Яндекс (`GOOGLE_*`, `YANDEX_*`), подтверждение email одноразовым OTP-кодом, восстановление пароля по одноразовой ссылке (30 минут) и приглашения/сброс пароля сотрудникам (72 часа). Сессии работают на HttpOnly cookie (`access_token`, `refresh_token`) с защитой от CSRF.
- **Транзакционные письма:** при заполненном `MAIL_HOST` отправка идёт по SMTP (`nodemailer`), вне `production` без SMTP-настроек письма пишутся в лог (`LogMailGateway`). Единый брендовый HTML- и plain-text шаблон используется для всех 7 типов писем (`invitation`, `password_reset_by_admin`, `password_recovery`, `email_verification`, `email_change`, `identity_verification`, `security_alert`).
- **Карты, зоны и расчёт цены:** геокодирование и отображение карт на frontend используют Mapbox (`VITE_MAPBOX_TOKEN`), построение маршрутов, расстояния и времени на backend выполняет OSRM (`OSRM_URL`). Менеджер задаёт полигоны зон обслуживания и связывает их с тарифами; тариф при оформлении заказа выбирается автоматически по активной зоне адреса забора (при наложении учитывается приоритет зоны), а клиент перед оплатой видит предварительную (и при изменении тарифа или спроса уточнённую) стоимость доставки.
- **Публичные страницы документов:** разделы `/terms` («Условия использования») и `/privacy` («Политика конфиденциальности») с оглавлением, навигацией по разделам и кнопкой возврата на главную доступны со ссылок в футере, форме регистрации и согласии OAuth на вкладке входа без сброса черновика заказа.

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
   stripe listen --forward-to localhost:8080/api/payments/webhook --events "checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.expired,refund.created,refund.updated,refund.failed"
```

4. Оформите заказ и оплатите его на странице Stripe тестовой картой:

   | Карта                 | Результат       |
   | --------------------- | --------------- |
   | `4242 4242 4242 4242` | оплата проходит |
   | `4000 0000 0000 0002` | карта отклонена |

   Срок действия любой будущий, CVC любой, имя и почта любые.

Как это работает:

- Неоплаченный заказ отменяется через 30 минут, сессия оплаты закрывается.
- После оплаты автопоиск курьера выполняется до 10 минут, затем заказ доступен для ручного назначения менеджером до 20 минут с момента оплаты; если курьер не назначен, заказ автоматически отменяется и запускает возврат.
- Возврат переходит в `refunded` только после подтверждённого полного возврата (`status = 'succeeded'`); статусы `pending` и `requires_action` сохраняются без преждевременного завершения, а `failed`/`canceled` переводятся в ручную проверку (`refund_requires_review`).
- Автоматическая сверка платежей (`PaymentReconciliationJob`) выполняется раз в 5 минут пакетами до 50 записей (закрытие просроченных незавершённых попыток, отслеживание `pending`/`requires_action` возвратов, восстановление после сбоев и возврат дублирующих платежей).
- Если оплата пришла за уже отменённый заказ, деньги возвращаются автоматически.
- В тестах e2e Stripe не вызывается: платёжный шлюз подменяется, Stripe CLI для тестов не нужен.

## Проверки

Backend (из каталога `backend`):

```bash
npx prettier --check "src/**/*.ts" "test/**/*.ts"
npx tsc --noEmit -p tsconfig.json
npm run lint
npm run build
npm test                        # unit-тесты (Jest)
npm run test:e2e -- --runInBand # e2e-тесты (один воркер, изолированная база TEST_DATABASE_URL)
npm run db:check                # проверка консистентности миграций и снимков Drizzle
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
npx prettier --check "src/**/*.{ts,tsx,css}" vite.config.ts
npm run lint       # oxlint
npm run lint:fsd   # Steiger, правила FSD
npm run typecheck  # проверка типов app, node и e2e
npm run build      # проверка типов и production-сборка Vite
npm run test:unit  # unit-тесты (src/**/*.test.ts) в Node через Playwright Test, без браузера и серверов
npm run test:e2e   # сквозные тесты Playwright (проекты chromium, admin, courier): нужен PostgreSQL, RustFS и TEST_DATABASE_URL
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

Импорты в backend: внутри своего модуля (`src/modules/<feature>`, `src/integrations/<name>`, `src/common/<area>`) пути относительные (`./`, `../`), за его пределами через алиасы `@/` (`backend/src`) и `@test/` (`backend/test`). Импорты `../../` и глубже запрещены правилом `no-restricted-imports` в `backend/.oxlintrc.json`.

## Эксплуатация и выпуск (Production Readiness)

### Обязательные предпосылки перед публичным выпуском

- При `NODE_ENV=production` валидация старта (`backend/src/config/env.validation.ts`, `storage-env.validation.ts`) требует заполнения всех ключей PostgreSQL, OAuth, Stripe, SMTP (`MAIL_HOST`, `MAIL_PORT`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_FROM`, `MAIL_SECURE`) и приватного S3/RustFS (`S3_ENDPOINT` с протоколом `https:`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`). Длина `JWT_ACCESS_SECRET` и `OTP_HMAC_SECRET` должна быть не менее 32 символов, а dev-ключи RustFS (`swiftdrop` / `swiftdrop123`) отклоняются.
- В каталоге `nginx/` хранится только `.gitkeep`: reverse proxy (TLS, маршрутизация `/api` и `/socket.io` в одном origin с frontend) должен быть развёрнут и настроен перед публичным запуском. На уровне прокси обязательны `Strict-Transport-Security` (HSTS) и `Content-Security-Policy` с учётом inline-инициализатора темы в `frontend/index.html`, Mapbox (`api.mapbox.com`), OAuth Google/Yandex, Stripe Checkout и WebSocket. Backend отключает `X-Powered-By` и задаёт `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`.
- Текущая startup-валидация не требует `https:` или `sslmode` в строках `APP_URL`, `GOOGLE_CALLBACK_URL`, `YANDEX_CALLBACK_URL` и `DATABASE_URL`, а в `backend/src/main.ts` не настроен `trust proxy`. Перед публичным выпуском необходимо проверить протоколы в окружении и передачу клиентского IP за reverse proxy, иначе rate limiting будет опираться на адрес прокси.
- В приложении нет эндпоинта `/health` или `/ready`. Запрос `GET /api/auth/me` (статус `401` без сессии) проверяет только доступность HTTP-процесса и маршрутизации, но не является полноценным readiness-зондом состояния PostgreSQL, S3/RustFS и смежных сервисов.

### Резервное копирование и границы проверки восстановления

- Бэкап PostgreSQL выполняется через `pg_dump -Fc`, восстановление через `pg_restore --no-owner --no-privileges` с последующим применением миграций Drizzle. Восстановление PostgreSQL проверено на изолированной тестовой БД; работа объектного хранилища RustFS проверена отдельными storage E2E-тестами.
- Согласованное многокомпонентное восстановление связки «PostgreSQL + S3/RustFS» в единой репетиции не проводилось. Поскольку БД хранит ключи файлов (`users.avatar_key`, `messages.attachment_key`, `support_messages.attachment_key`), снимки БД и бакета должны сниматься и восстанавливаться из одного временного окна: старая БД поверх нового бакета оставит осиротевшие объекты, а новая БД поверх старого бакета приведёт к ошибкам чтения отсутствующих файлов.

### Сверка платежей Stripe и внешние интеграции

- При отменённых заказах, ожидающих возвратах (`pending`, `requires_action`), прерванных попытках возврата и дублирующих платежах автоматическая фоновая сверка запускается каждые 5 минут (до 50 записей за цикл с защитой от параллельного выполнения `FOR UPDATE SKIP LOCKED`), а ручной однократный запуск без фонового планировщика выполняется из каталога `backend` командой `npm run payments:reconcile` (`src/modules/payments/scripts/reconcile-payments.ts`).
- Webhook и reconciliation проверяют соответствие `orderId`, `PaymentIntent`, валюты (`usd`) и целочисленной суммы в центах (`amount`), отклоняя частичные возвраты или несовпадения без перевода оплаты в `refunded`. Постоянно проблемные записи и терминальные ошибки (`failed`, `canceled`, расхождения сумм/ссылок, исчерпанные повторы) помечаются флагом `refund_requires_review`, фиксируются в `service_failures` и исключаются из автоматических повторов до разбора оператором в Stripe Dashboard.
- Перед выкатыванием миграции `0046_payment_refund_lifecycle.sql` исторические записи со статусом `refunded` сохраняются с `stripe_refund_id = NULL` и `refund_status = NULL`; после применения миграции рекомендуется выполнить безопасный read-only аудит расхождений по `status = 'refunded' AND (stripe_refund_id IS NULL OR refund_status IS DISTINCT FROM 'succeeded')`.
- Внешние интеграции защищены таймаутами и резервными режимами: OSRM (кэш маршрутов, таймаут 5 с, circuit breaker), НБРБ API (кэш и fallback к последнему курсу из `exchange_rates`), SMTP (таймаут 10 с и запись инцидентов в `service_failures`), Stripe, Mapbox, Google/Yandex OAuth и S3/RustFS. В автоматических тестах реальные внешние аккаунты и сервисы (Stripe, SMTP, OAuth Google/Yandex, Mapbox, OSRM и НБРБ) не вызывались: проверка выполнялась по контрактам через тестовые адаптеры и заглушки, кроме локального контейнера PostgreSQL и RustFS.
- Манифесты `backend/package.json` и `frontend/package.json` используют техническую версию `0.0.1`; релизная нумерация ведётся по веткам и тегам репозитория.

## Статус функциональности и дальнейшее развитие

### Реализованная функциональность

- Адаптивная вёрстка без горизонтального переполнения на `1440px`, `1024px`, `768px`, `375px` и `320px`, единая двухпанельная рабочая область «Поддержка» менеджера с изменяемой шириной очереди, исправленное позиционирование Popover-фильтров на карте, согласованная иерархия кнопок, напоминание о post-delivery отзыве (`PostDeliveryPrompt` с безопасным нижним отступом списка заказов на мобильных экранах), единый компонент `ActionMenu`, доступность и вложенность `Dialog`/`Sheet`/пагинации/вкладок (включая двустороннее затухание при горизонтальной прокрутке вкладок), 44px области нажатия в отзывах курьера, компактный индикатор уведомлений в сайдбаре и мобильная панель поиска уведомлений.
- Удалена устаревшая постоянная категория уведомлений `chat` с миграцией `0044` (realtime-чат, тосты и настройка звука сохранены); номера заказов и обращений приведены к формату `№`.
- Добавлен пер-раундовый частичный индекс принятых откликов (`0045`), таблица и жизненный цикл возвратов Stripe (`0046`), строгая сверка суммы, валюты и метаданных в Stripe webhook, автоматическая отмена просроченных оплаченных заказов без курьера, фоновая сверка платежей, таймер подбора курьера, защита от изменения цены на этапе checkout, слой зон обслуживания на карте менеджера, улучшенное размещение подписей маршрута и адаптивные таблицы тарифов.
- Пер-email throttling входа и восстановления пароля, усиление проверок RBAC, IDOR и границ сессий.
- Внедрён единый брендовый визуальный и plain-text шаблон транзакционных писем для всех 7 видов рассылок (`invitation`, `password_reset_by_admin`, `password_recovery`, `email_verification`, `email_change`, `identity_verification`, `security_alert`) с оптимизацией OTP-кодов и публикацией графических ассетов писем, а также реализованы публичные страницы `/terms` и `/privacy` с адаптивным содержанием.

### Ограничения и дальнейшее развитие

- **Архитектура и безопасность:** вынос HTTP-вызовов Stripe и НБРБ за пределы транзакций БД; мгновенная инвалидация access JWT и WebSocket-сессий при отзыве отдельных сеансов; пересмотр короткого grace-периода конкурентного обновления refresh-токена; строгая production-проверка `https:`/`sslmode` в `validateEnv`, настройка `trust proxy`, конфигурация `nginx/` с `CSP` и `HSTS`; полноценный readiness-эндпоинт `/health` (`/ready`) и фоновая очистка потерянных объектов в RustFS; дополнительные `CHECK`-ограничения БД; согласованное обновление производственных зависимостей (`react-router`, `exceljs`, `socket.io-client`).
- **Продукт и UI/UX:** панель быстрого просмотра карточки курьера для менеджера и сценарии модерации аватаров курьеров; привязка `Tooltip` через `aria-describedby`, увеличенные области нажатия ссылок в мобильном футере/формах входа и закрепляемые колонки таблиц с индикатором прокрутки; выравнивание версий пакетов к `v1.0.0`.

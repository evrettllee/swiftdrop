# SwiftDrop

SwiftDrop: веб-приложение и информационная система курьерской доставки.

## Требования

- Node.js 24 (версия задана в `.nvmrc`, с nvm: `nvm use`).
- Docker с Docker Compose (`postgres:17-alpine` и `rustfs/rustfs:1.0.0` для разработки).
- Stripe CLI, если нужно проверять оплату локально (см. раздел «Платежи»).

## Вариант 1: Запуск в режиме разработки (Node.js + Vite)

1. Создайте `.env` в корне репозитория из шаблона и заполните пустые значения (в **Windows PowerShell** или CMD):

```powershell
Copy-Item .env.example .env
```

Файл `.env` один на весь репозиторий: backend и drizzle-kit читают `../.env`, frontend получает его через `envDir: '..'` в `vite.config.ts`.

2. Установите зависимости:

```powershell
cd backend; npm install
cd ..\frontend; npm install
cd ..
```

3. Поднимите PostgreSQL и хранилище (из корня репозитория):

```powershell
docker compose -f docker-compose.dev.yml up -d
```

Примечание по локальному RustFS (`swiftdrop-storage`): порты `127.0.0.1:9000` (S3) и `127.0.0.1:9001` (консоль) привязаны только к localhost; `healthcheck` контейнера `storage` настроен в `docker-compose.dev.yml`. PostgreSQL (`127.0.0.1:5432`) также доступен только локально. Периодическая фоновая задача очистки потерянных объектов в RustFS отложена для дальнейшего развития.

4. Примените миграции и заполните справочники (роли, тариф, зона Минска, администратор из `SEED_ADMIN_*`):

```powershell
cd backend
npm run db:migrate
npm run db:seed
cd ..
```

5. Запустите backend (API на `http://localhost:8080`, порт из `PORT`):

```powershell
cd backend; npm run start:dev
```

6. Запустите frontend в отдельном терминале (`http://localhost:5173`, запросы `/api` проксируются на backend):

```powershell
cd frontend; npm run dev
```

## Вариант 2: Полный локальный запуск в Docker Compose (HTTPS)

Стек `docker-compose.yml` собирает и запускает PostgreSQL 17 (`postgres`), приватный RustFS (`storage`), одноразовый сервис миграций Drizzle (`migrator`), скомпилированный NestJS backend (`backend`) и `nginx` со статической сборкой frontend, открывая приложение по HTTPS на `https://localhost` (порт `443`) с редиректом с `http://localhost` (порт `80`, код `308`) и защищёнными WebSocket-соединениями (`wss://localhost/api/socket.io`) без локального запуска Node.js или Vite на хосте. HSTS для `localhost` не включается, чтобы не блокировать обычный HTTP-режим разработки Vite (`http://localhost:5173`).

Стек использует отдельный Compose-проект `swiftdrop-local` и изолированные тома `postgres_local_data` и `storage_local_data`, поэтому не затрагивает базу и хранилище разработки из `docker-compose.dev.yml` (`postgres_data`, `storage_data`). При этом в обычном режиме разработки (`npm run dev` + `docker-compose.dev.yml`) приложение продолжает работать по HTTP на `http://localhost:5173` и `http://localhost:8080`, а `docker-compose.yml` автоматически переопределяет `APP_URL`, `GOOGLE_CALLBACK_URL`, `YANDEX_CALLBACK_URL` и `TRUST_PROXY` для работы по HTTPS.

1. Подготовьте `.env` в корне (обязательные секреты и интеграции из `.env.example`, включая `JWT_ACCESS_SECRET`, `OTP_HMAC_SECRET`, `OSRM_URL`, `STRIPE_*`, `GOOGLE_*`, `YANDEX_*` и `VITE_MAPBOX_TOKEN`; параметры SMTP `MAIL_*` при пустом `MAIL_HOST` не обязательны, письма пишутся в лог `backend`). Контейнеры `backend` и `migrator` внутри Compose-сети автоматически переопределяют `DATABASE_URL` на `postgres:5432` и `S3_ENDPOINT` на `http://storage:9000`, поэтому менять значения `localhost` в `.env` для хостовой разработки не нужно.
2. На хосте Windows установите `mkcert` (например, `winget install FiloSottile.mkcert` или официальный бинарный файл со страницы релизов `FiloSottile/mkcert`), установите локальный корневой центр сертификации (CA) в доверенное хранилище и выпустите серверный сертификат в `nginx/certs/` (каталог исключён из Git и Docker-образов):

```powershell
mkcert -install
New-Item -ItemType Directory -Path nginx\certs -Force | Out-Null
mkcert -cert-file nginx\certs\localhost.pem -key-file nginx\certs\localhost-key.pem localhost 127.0.0.1 "::1"
```

   Для нового компьютера повторите установку `mkcert`, `mkcert -install` и генерацию сертификата (приватный ключ локального CA никогда не переносится между машинами и не копируется в репозиторий). Для перевыпуска/обновления сертификата повторно выполните команду `mkcert -cert-file ...` и перезапустите `nginx` (`docker compose restart nginx`). Для удаления доверия локального CA выполните `mkcert -uninstall`.

3. Запустите сборку и старт всего стека из корня репозитория (**Windows PowerShell**):

```powershell
docker compose up -d --build
```

   На этапе запуска `migrator` автоматически применяет миграции Drizzle, `backend` создаёт приватный бакет в RustFS и дожидается готовности `/api/ready`, после чего `nginx` (с проверкой наличия сертификатов в `./nginx/certs/`) открывает `https://localhost`. Если сертификаты не созданы, контейнер `nginx` завершится с понятной ошибкой в логах.

4. Заполните справочники и начальные учётные записи из `.env` (`SEED_ADMIN_*` и опциональные `SEED_MANAGER_*`, `SEED_COURIER_*`) безопасным идемпотентным сидером (существующие записи не перезаписываются):

```powershell
docker compose exec backend node dist/database/seed.js
```

5. Для входа через OAuth в Docker-режиме зарегистрируйте в Google Cloud Console и Яндекс OAuth адреса возврата `https://localhost/api/auth/google/callback` и `https://localhost/api/auth/yandex/callback`.
6. При проверке оплаты в полном Docker-режиме пересылайте события Stripe CLI на HTTPS-адрес (`nginx` проксирует `/api/payments/webhook` с сохранением сырого тела запроса):

```powershell
stripe listen --forward-to https://localhost/api/payments/webhook --events "checkout.session.completed,checkout.session.async_payment_succeeded,checkout.session.expired,refund.created,refund.updated,refund.failed"
```

7. Проверка состояния и остановка без удаления данных:

```powershell
docker compose ps
docker compose logs -f backend
Invoke-RestMethod https://localhost/healthz
Invoke-RestMethod https://localhost/api/ready
docker compose down
```

   **Диагностика типичных проблем:**
   - **Предупреждение браузера о сертификате**: убедитесь, что `mkcert -install` выполнен на том же хосте Windows, что и браузер, и перезапустите браузер.
   - **Порты `80` или `443` заняты на Windows**: проверьте процессы через `netstat -ano | Select-String ":80 |:443 "` (например, IIS или системные службы HTTP.sys) и освободите порты перед запуском `docker compose up`.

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
| `MAIL_HOST`                 | SMTP-сервер; пустой вне production: отправка пропускается, в лог пишется только тип письма | `smtp.gmail.com`                                                 |
| `MAIL_PORT`                 | Порт SMTP                                                                 | `465`                                                            |
| `MAIL_SECURE`               | TLS с начала соединения: `true` или `false`                               | `true`                                                           |
| `MAIL_USER`                 | Логин SMTP                                                                | адрес ящика                                                      |
| `MAIL_PASSWORD`             | Пароль SMTP (для Gmail пароль приложения)                                 | из настроек аккаунта                                             |
| `MAIL_FROM`                 | Отправитель писем                                                         | `SwiftDrop <no-reply@example.com>`                               |

Отдельно:

- `OSRM_URL` обязателен: backend не стартует без него, и через него считается маршрут для расчёта стоимости.
- `VITE_MAPBOX_TOKEN` нужен для карты и поиска адресов; без него вместо карты показывается заглушка. Токен вшивается в клиентскую сборку Vite на этапе `npm run build`.
- `NODE_ENV` обязателен: локально используется `development`, а тесты Jest задают `test` сами.
- Backend при старте проверяет `NODE_ENV`, `APP_URL`, `DATABASE_URL`, `OSRM_URL`, `JWT_ACCESS_SECRET`, `OTP_HMAC_SECRET`, `STRIPE_*` и все `GOOGLE_*`, `YANDEX_*`: без них он не запустится. Ключ Stripe должен начинаться с `sk_`, секрет вебхука с `whsec_`. В режиме `production` также обязательны `S3_*` (с HTTPS-эндпоинтом и без dev-учётных данных) и `MAIL_*`.
- В приложении доступны эндпоинты проверки состояния `GET /api/health` (доступность API) и `GET /api/ready` (проверка подключения PostgreSQL и RustFS).

## Аутентификация, карты, зоны и рассылка писем

- **Аутентификация и безопасность:** регистрация и вход по email и паролю, OAuth Google и Яндекс (`GOOGLE_*`, `YANDEX_*`) для клиентов, безопасная единая привязка внешних сервисов при первом входе в существующий клиентский аккаунт (`/auth/link`: автоматическая отправка 6-значного email OTP-кода на подтверждённую почту как для Google, так и для Яндекса без предварительного экрана согласия и без ввода пароля от SwiftDrop, либо подсказка `verify_email_first` при неподтверждённой почте), раздел «Способы входа» в профиле клиента (подключение и отключение провайдеров через OTP-подтверждение на email, защита от удаления последнего способа входа, создание пароля в профиле или через «Забыли пароль?» для OAuth-аккаунтов) и уведомления безопасности (`security_oauth_linked`, `security_oauth_unlinked`), подтверждение email одноразовым OTP-кодом, восстановление пароля по одноразовой ссылке (30 минут) и приглашения/сброс пароля сотрудникам (72 часа). Сессии работают на HttpOnly cookie (`access_token`, `refresh_token`) с явным алгоритмом подписи `HS256` и защитой от CSRF; серверная проверка сессий (HTTP и WebSocket) валидирует `sid` и активную запись в `refresh_tokens`, а обычный выход отзывает сессию и закрывает только её WebSocket-соединения (комната `session:<hash>`). Между вкладками одного браузера состояние входа, выхода и смены аккаунта синхронизируется через `BroadcastChannel` (с резервным fallback на событие `storage`), а после переподключения WebSocket и возврата на вкладку актуальные данные восстанавливаются автоматически. Мгновенное закрытие сокетов рассчитано на развёртывание с **одним экземпляром backend** (стандартный in-memory адаптер Socket.IO без Redis); при горизонтальном масштабировании потребуется распределённый адаптер. Для курьеров, менеджеров и администраторов OAuth-вход и привязка провайдеров отключены.
- **Транзакционные письма:** при заполненном `MAIL_HOST` отправка идёт по SMTP (`nodemailer`), вне `production` без SMTP-настроек `LogMailGateway` пропускает отправку и записывает в лог только тип письма (`message.kind`), без получателей, кодов, ссылок и текста. Единый брендовый HTML- и plain-text шаблон используется для всех 7 типов писем (`invitation`, `password_reset_by_admin`, `password_recovery`, `email_verification`, `email_change`, `identity_verification`, `security_alert`).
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

3. В отдельном терминале запустите пересылку событий на backend (в режиме разработки напрямую на порт 8080, в полном Docker Compose на `https://localhost/api/payments/webhook`) и оставьте его работать, пока проверяете оплату:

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

- Неоплаченный заказ (`pending`) отменяется через 30 минут, сессия оплаты закрывается.
- После успешного вебхука Stripe заказ переходит в статус `awaiting_confirmation` (фиксируется `paid_at`) и поступает в очередь подтверждения менеджера.
- На подтверждение отводится 5 минут с момента оплаты (`paid_at`). Пока заказ ожидает подтверждения, клиент может отменить его с полным возвратом средств, а менеджер может подтвердить заказ (`confirmed`) или отклонить его с обязательным указанием причины (`rejected`, инициируется возврат).
- Если менеджер не успел принять решение за 5 минут, фоновая задача автоматически отменяет заказ с причиной истечения срока подтверждения, уведомляет клиента и менеджера и запускает возврат средств через Stripe.
- После подтверждения (`confirmed`) автопоиск курьера выполняется до 10 минут от `confirmed_at` (до 5 откликов за раунд), но не дольше общего 20-минутного окна от `paid_at`; далее заказ переходит в ручной подбор до истечения 20 минут с момента оплаты, после чего автоматически отменяется с возвратом средств.
- Возврат переходит в `refunded` только после подтверждённого полного возврата (`status = 'succeeded'`); статусы `pending` и `requires_action` сохраняются без преждевременного завершения, а `failed`/`canceled` переводятся в ручную проверку (`refund_requires_review`).
- Автоматическая сверка платежей (`PaymentReconciliationJob`) выполняется раз в 5 минут пакетами до 50 записей (закрытие просроченных незавершённых попыток, отслеживание `pending`/`requires_action` возвратов, восстановление после сбоев и возврат дублирующих платежей).
- Если оплата пришла за уже отменённый заказ или дублирует оплату, а также при позднем вебхуке после истечения окна подтверждения, деньги возвращаются автоматически.
- Исторические заказы, перешедшие в доставку до внедрения модерации (`0047`), сохраняются в исходной консистентности без дописывания фиктивной истории модерации.
- В тестах e2e Stripe не вызывается: платёжный шлюз подменяется (а на сквозном e2e-стенде сидер также создаёт тестового менеджера по `E2E_MANAGER_EMAIL` / `E2E_MANAGER_PASSWORD`), Stripe CLI для тестов не нужен.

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
backend/                 API на NestJS, Drizzle ORM, миграции в backend/drizzle, тесты в backend/test, Dockerfile
frontend/                SPA на React, Vite и Tailwind CSS, слои FSD в frontend/src (см. раздел «Frontend»), Dockerfile
.github/workflows/ci.yml CI: lint, build, unit и e2e тесты backend (включая RustFS), lint, lint:fsd, typecheck, test:unit, build и Playwright e2e frontend
docker-compose.yml       полное локальное развёртывание (postgres, storage, migrator, backend, nginx) на https://localhost
docker-compose.dev.yml   PostgreSQL 17, RustFS и опциональный локальный Nginx (профиль nginx) для разработки
nginx/                   конфигурация Nginx (dev и compose) и общие snippets для раздачи SPA и проксирования API/WebSocket
.env.example             шаблон единого .env для локального запуска
.nvmrc                   версия Node.js
```

Импорты в backend: внутри своего модуля (`src/modules/<feature>`, `src/integrations/<name>`, `src/common/<area>`) пути относительные (`./`, `../`), за его пределами через алиасы `@/` (`backend/src`) и `@test/` (`backend/test`). Импорты `../../` и глубже запрещены правилом `no-restricted-imports` в `backend/.oxlintrc.json`.

## Опциональная локальная демонстрация через Nginx

Проект работает на `http://localhost:5173` и для курсовой демонстрации может запускаться за локальным Nginx (без сертификатов, публичных доменов и отдельного экземпляра backend). Обычный dev-сервер Vite и локальный Nginx используют один порт `5173`, поэтому запускаются по очереди.

1. Оставьте запущенными `postgres`, `storage` и локальный `backend` (`http://localhost:8080`). При необходимости пересылки платежей оставьте работать `stripe listen`.
2. Остановите Vite (`Ctrl+C`), если он запущен на порту `5173`.
3. Соберите статическую версию frontend (из корня репозитория в **Windows CMD**):

```cmd
cd frontend && npm run build && cd ..
```

4. Запустите опциональный профиль Nginx из корня репозитория:

```cmd
docker compose -f docker-compose.dev.yml --profile nginx up -d nginx
```

Что делает локальный Nginx (`nginx/nginx.conf`, `nginx/default.conf`, `nginx/compose.conf` и `nginx/snippets/`):

- Слушает только `http://127.0.0.1:5173` (без HSTS и без редиректа на HTTPS).
- Раздаёт статические файлы `frontend/dist` с поддержкой прямых переходов и обновления страниц React SPA (`/terms`, `/orders/...`, `/set-password/...`) и кэшированием `/assets/*` и `/email/*`.
- Проксирует `/api/` и WebSocket `/api/socket.io` на работающий на хосте backend (`host.docker.internal:8080`), сохраняя тело вебхуков Stripe, заголовки и загрузку файлов.
- Предоставляет локальный зонд `http://localhost:5173/healthz` и проксирует `GET /api/health` и `GET /api/ready`.
- Добавляет базовые HTTP-заголовки безопасности (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) и отключает избыточное логирование доступа (`access_log off`).

Проверка синтаксиса и работы локального Nginx (из корня репозитория в **Windows CMD**):

```cmd
docker compose -f docker-compose.dev.yml --profile nginx exec nginx nginx -t
curl http://localhost:5173/healthz
curl http://localhost:5173/api/ready
```

Остановка Nginx и возврат к режиму разработки Vite:

```cmd
docker compose -f docker-compose.dev.yml --profile nginx stop nginx
docker compose -f docker-compose.dev.yml --profile nginx rm -f nginx
cd frontend && npm run dev
```

### Сверка платежей Stripe и внешние интеграции

- При отменённых заказах, ожидающих возвратах (`pending`, `requires_action`), прерванных попытках возврата и дублирующих платежах автоматическая фоновая сверка запускается каждые 5 минут (до 50 записей за цикл с защитой от параллельного выполнения `FOR UPDATE SKIP LOCKED`), а ручной однократный запуск без фонового планировщика выполняется из каталога `backend` командой `npm run payments:reconcile` (`src/modules/payments/scripts/reconcile-payments.ts`).
- Webhook и reconciliation проверяют соответствие `orderId`, `PaymentIntent`, валюты (`usd`) и целочисленной суммы в центах (`amount`), отклоняя частичные возвраты или несовпадения без перевода оплаты в `refunded`. Постоянно проблемные записи и терминальные ошибки (`failed`, `canceled`, расхождения сумм/ссылок, исчерпанные повторы) помечаются флагом `refund_requires_review`, фиксируются в `service_failures` и исключаются из автоматических повторов до разбора оператором в Stripe Dashboard.
- Перед выкатыванием миграции `0046_payment_refund_lifecycle.sql` исторические записи со статусом `refunded` сохраняются с `stripe_refund_id = NULL` и `refund_status = NULL`; после применения миграции рекомендуется выполнить безопасный read-only аудит расхождений по `status = 'refunded' AND (stripe_refund_id IS NULL OR refund_status IS DISTINCT FROM 'succeeded')`.
- Внешние интеграции защищены таймаутами и резервными режимами: OSRM (кэш маршрутов, таймаут 5 с, circuit breaker), НБРБ API (кэш и fallback к последнему курсу из `exchange_rates`), SMTP (таймаут 10 с и запись инцидентов в `service_failures`), Stripe, Mapbox, Google/Yandex OAuth и S3/RustFS. В автоматических тестах реальные внешние аккаунты и сервисы (Stripe, SMTP, OAuth Google/Yandex, Mapbox, OSRM и НБРБ) не вызывались: проверка выполнялась по контрактам через тестовые адаптеры и заглушки, кроме локального контейнера PostgreSQL и RustFS.
- Манифесты `backend/package.json` и `frontend/package.json` используют техническую версию `0.0.1`; релизная нумерация ведётся по веткам и тегам репозитория.

## Статус функциональности и дальнейшее развитие

### Реализованная функциональность

- Адаптивная вёрстка без горизонтального переполнения на `1440px`, `1024px`, `768px`, `375px` и `320px`, единая двухпанельная рабочая область «Поддержка» менеджера с изменяемой шириной очереди, исправленное позиционирование Popover-фильтров на карте, согласованная иерархия кнопок, единое встроенное напоминание об оценке доставленных заказов на странице «Мои заказы», единый компонент `ActionMenu`, доступность и вложенность `Dialog`/`Sheet`/пагинации/вкладок (включая двустороннее затухание при горизонтальной прокрутке вкладок), 44px области нажатия в отзывах курьера, компактный индикатор уведомлений в сайдбаре и мобильная панель поиска уведомлений.
- Удалена устаревшая постоянная категория уведомлений `chat` с миграцией `0044` (realtime-чат, тосты и настройка звука сохранены); номера заказов и обращений приведены к формату `№`.
- Добавлен пер-раундовый частичный индекс принятых откликов (`0045`), таблица и жизненный цикл возвратов Stripe (`0046`), строгая сверка суммы, валюты и метаданных в Stripe webhook, автоматическая отмена просроченных оплаченных заказов без курьера, фоновая сверка платежей, таймер подбора курьера, защита от изменения цены на этапе checkout, слой зон обслуживания на карте менеджера, улучшенное размещение подписей маршрута и адаптивные таблицы тарифов.
- Пер-email throttling входа и восстановления пароля, усиление проверок RBAC, IDOR и границ сессий.
- Внедрён единый брендовый визуальный и plain-text шаблон транзакционных писем для всех 7 видов рассылок (`invitation`, `password_reset_by_admin`, `password_recovery`, `email_verification`, `email_change`, `identity_verification`, `security_alert`) с оптимизацией OTP-кодов и публикацией графических ассетов писем, а также реализованы публичные страницы `/terms` и `/privacy` с адаптивным содержанием.
- Внедрена обязательная ручная модерация оплаченных заказов менеджером (`awaiting_confirmation`, `rejected`, 5-минутное окно подтверждения с обратным отсчётом у клиента и менеджера, диалоги подтверждения и отклонения с причиной, автоматическая отмена с возвратом средств по таймауту, realtime-обновления очереди и аналитики с учётом модерации, версионирование расчёта ETA и защита жизненного цикла карт Leaflet).
- Добавлена явная привязка первичного оплаченного платежа заказа (`orders.settled_payment_id`, миграция `0048`) для однозначной защиты от дублирующих списаний и безопасного возврата избыточных платежей, а также унифицированы кнопки действий, подсказки проверки оплаты и отображение таймеров на страницах заказа.
- Реализована единая модель привязки OAuth-аккаунтов Google и Яндекс для клиентов (миграции `0049_oauth_account_linking`, `0050_oauth_link_confirmation_method`, `0051_oauth_link_otp_sent_at`, таблица `oauth_link_requests`, ограничение уникальности `(user_id, provider)`), страница подтверждения `/auth/link` (единый сценарий email OTP с автоматической первичной отправкой кода без экрана согласия и без ввода пароля от SwiftDrop, cooldown повторной отправки по `otp_sent_at` с сохранением счётчика попыток и абсолютного срока жизни запроса), раздел «Способы входа» в профиле с OTP-подтверждением подключения/отключения, защитой последнего способа входа, поддержкой создания пароля и «Забыли пароль?» для OAuth-клиентов и уведомлениями безопасности.
- Усилены управление сессиями и устойчивость интерфейса: серверная инвалидация отдельных сессий в HTTP и WebSocket, межвкладочная синхронизация входа/выхода/смены аккаунта с изоляцией кэшей и черновиков, автоматическое восстановление данных заказов, уведомлений, чатов и поддержки после переподключения WebSocket и возврата на вкладку.
- Выполнены меры по минимизации и защите персональных данных: очистка координат, данных автомобиля и временных записей аутентификации при удалении аккаунта курьера, очистка кода выдачи заказа на терминальных переходах, скрытие номера квартиры в истории выполненных доставок курьера при сохранении карты маршрута, уточнение текстов `/terms` и `/privacy` (включая уведомление получателю) и явная фиксация алгоритма `HS256` для JWT в HTTP и WebSocket.
- Добавлена карточка быстрого просмотра курьера для менеджера, проекция аватаров в аналитике курьеров, зона перетаскивания фото при создании обращения в поддержку, ленивая загрузка сессионных и WebSocket-модулей и единый текстовый стиль ссылки «На главную» на `/terms` и `/privacy`.

### Ограничения и дальнейшее развитие

- **Архитектура и безопасность:** вынос HTTP-вызовов Stripe и НБРБ за пределы транзакций БД; распределённый адаптер Socket.IO (например, Redis) при горизонтальном масштабировании нескольких экземпляров backend; пересмотр короткого grace-периода конкурентного обновления refresh-токена; фоновая очистка потерянных объектов в RustFS; дополнительные `CHECK`-ограничения БД; согласованное обновление производственных зависимостей (`react-router`, `exceljs`, `socket.io-client`).
- **Продукт и UI/UX:** сценарии модерации аватаров курьеров; привязка `Tooltip` через `aria-describedby`, увеличенные области нажатия ссылок в мобильном футере/формах входа и закрепляемые колонки таблиц с индикатором прокрутки; выравнивание версий пакетов к `v1.0.0`.

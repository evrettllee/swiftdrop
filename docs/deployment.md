# Руководство по развёртыванию SwiftDrop на VPS

Это руководство описывает подготовку, первичное развёртывание и сопровождение SwiftDrop на одном Linux VPS с использованием Docker Compose, Nginx, PostgreSQL 17, RustFS и Let's Encrypt. В качестве примера доменов указаны `example.com` и `storage.example.com`: замените их на свои реальные домены через `.env.production`.

> Примечание: текущее развёртывание предназначено для учебного и демонстрационного проекта. Платежи работают через Stripe Checkout в тестовом режиме (`sk_test_...`), реальные коммерческие платежи не настроены.

## 1. Характеристики VPS и ОС

- **Операционная система:** Ubuntu Server 24.04 LTS (64-bit).
- **Минимальная конфигурация:** 2 vCPU, 4 ГБ ОЗУ, 25 ГБ SSD, 1 публичный IPv4-адрес.
- **Рекомендуемая конфигурация:** 2–4 vCPU, 4–8 ГБ ОЗУ, 40+ ГБ NVMe SSD (с учётом снимков PostgreSQL, загруженных фото в RustFS и локальных резервных копий).
- **Сеть и брандмауэр:** открыты только входящие порты TCP `80`, `443` (HTTP/HTTPS на `nginx`) и порт SSH; исходящий доступ по TCP `443`/`465`/`587` открыт для Stripe, Google, Яндекс, OSRM, НБРБ и SMTP. Порты `5432` (PostgreSQL), `8080` (NestJS) и `9000`/`9001` (RustFS) наружу не публикуются.

## 2. Необходимое ПО на сервере

Установите Docker Engine, плагин Docker Compose v2, OpenSSL и Git на Ubuntu 24.04 LTS по официальным пакетам:

```bash
sudo apt-get update
sudo apt-get install -y ca-certificates curl git openssl
```

Установите Docker Engine и `docker-compose-plugin` согласно официальной документации Docker для Ubuntu, затем проверьте версии:

```bash
docker --version
docker compose version
```

Убедитесь, что `scripts/backup.sh` и `scripts/restore.sh` исполняемы:

```bash
chmod +x scripts/backup.sh scripts/restore.sh
```

## 3. Домены и DNS

Создайте две DNS-записи типа `A`, указывающие на публичный IPv4-адрес вашего VPS:

| Домен | Назначение | Запись |
| --- | --- | --- |
| `example.com` | Веб-приложение, API, `/api/socket.io`, письма (`/email/*`) | `A -> <IPv4 VPS>` |
| `storage.example.com` | Доступ к объектному хранилищу RustFS по HTTPS (временные подписанные URL) | `A -> <IPv4 VPS>` |

Дождитесь распространения DNS перед запуском Certbot. Проверить можно командой `dig +short example.com` и `dig +short storage.example.com`.

## 4. Подготовка репозитория и `.env.production`

Клонируйте репозиторий на VPS и перейдите в ветку релиза:

```bash
git clone <URL_РЕПОЗИТОРИЯ> swiftdrop
cd swiftdrop
```

Создайте файл конфигурации `.env.production` из шаблона (файл игнорируется Git и контекстами сборки Docker):

```bash
cp .env.production.example .env.production
chmod 600 .env.production
```

### Генерация надёжных секретов

Сгенерируйте случайные значения длиной не менее 32 символов для `JWT_ACCESS_SECRET`, `OTP_HMAC_SECRET`, пароля PostgreSQL и ключей RustFS (`S3_ACCESS_KEY`, `S3_SECRET_KEY`):

```bash
openssl rand -hex 32
openssl rand -hex 24
```

### Заполнение `.env.production`

Проверьте ключевые группы переменных в `.env.production`:

- **Домены и TLS:** `APP_DOMAIN=example.com`, `STORAGE_DOMAIN=storage.example.com`, `CERTBOT_EMAIL=admin@example.com`.
- **Приложение:** `NODE_ENV=production`, `PORT=8080`, `APP_URL=https://example.com`.
- **PostgreSQL:** `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` и строка `DATABASE_URL=postgresql://<user>:<password>@postgres:5432/<db>`.
- **Безопасность:** `JWT_ACCESS_SECRET` и `OTP_HMAC_SECRET` (минимум 32 непробельных символа).
- **OAuth:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL=https://example.com/api/auth/google/callback`, `YANDEX_CLIENT_ID`, `YANDEX_CLIENT_SECRET`, `YANDEX_CALLBACK_URL=https://example.com/api/auth/yandex/callback`.
- **Stripe (тестовый режим):** `STRIPE_SECRET_KEY` (начинается с `sk_test_`) и `STRIPE_WEBHOOK_SECRET` (начинается с `whsec_`).
- **SMTP:** в `production` обязательны все ключи `MAIL_HOST`, `MAIL_PORT`, `MAIL_SECURE`, `MAIL_USER`, `MAIL_PASSWORD`, `MAIL_FROM`.
- **Mapbox (этап сборки frontend):** `VITE_MAPBOX_TOKEN=pk....` передаётся только в сборщик `nginx`/`frontend` как build-arg и не попадает в backend. Ограничьте токен в кабинете Mapbox по вашему домену `https://example.com/*`; учтите, что текущий заголовок ответа `Referrer-Policy: no-referrer` может потребовать корректировки ограничений токена в Mapbox или настройки заголовка на стороне прокси, если включена строгая проверка `Referer`.
- **OSRM:** `OSRM_URL=https://routing.openstreetmap.de`.
- **RustFS:** `S3_ENDPOINT=https://storage.example.com`, `S3_REGION=us-east-1`, `S3_BUCKET=swiftdrop`, `S3_ACCESS_KEY` и `S3_SECRET_KEY` (не должны совпадать с dev-значениями `swiftdrop`/`swiftdrop123`), `S3_FORCE_PATH_STYLE=true`.
- **Первоначальный seed:** `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD` (и при необходимости `SEED_MANAGER_*`, `SEED_COURIER_*`).
- **Резервное копирование:** `BACKUP_DIR=./backups`, `BACKUP_RETENTION_DAYS=14`.

## 5. Сборка образов

Соберите production-образы (`backend`, `migrator` и `nginx` со встроенным собранным frontend):

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml build
docker compose --env-file .env.production -f docker-compose.prod.yml --profile ops build migrator
```

Убедитесь, что `VITE_MAPBOX_TOKEN` задан в `.env.production` до сборки `nginx`: токен встраивается в статические файлы Vite во время `docker compose build`.

## 6. Первичное развёртывание (пошагово)

> Примечание: при первом развёртывании сервисы поднимаются поэтапно, а миграции, seed и инициализация бакета всегда запускаются пользователем вручную.

### Шаг 1. Запуск PostgreSQL и RustFS

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d postgres storage
docker compose --env-file .env.production -f docker-compose.prod.yml ps
```

Дождитесь статуса `healthy` у обоих контейнеров.

### Шаг 2. Инициализация приватного бакета RustFS

В `production` backend не создаёт бакет автоматически и проверяет его наличие и приватность при старте. Выполните однократную инициализацию по внутренней сети Docker (`http://storage:9000`):

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml --profile ops run --rm \
  -e S3_INIT_ENDPOINT=http://storage:9000 \
  migrator node dist/integrations/storage/scripts/init-bucket.js
```

Ожидаемый результат в логе: `Private storage bucket created` или `Storage bucket verified`.

### Шаг 3. Применение миграций и начальный seed (вручную)

Примените все миграции Drizzle из `backend/drizzle` в PostgreSQL:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml --profile ops run --rm \
  migrator npm run db:migrate
```

Заполните справочные данные (роли, базовый тариф, зону Минска и первого администратора из `SEED_ADMIN_*`):

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml --profile ops run --rm \
  migrator node dist/database/seed.js
```

После завершения seed удалите или оставьте пустыми необязательные пароли seed-сотрудников, а пароль администратора смените после первого входа.

### Шаг 4. Начальный HTTP bootstrap для ACME HTTP-01

Пока TLS-сертификатов нет, `nginx` автоматически выбирает `nginx/templates/bootstrap.conf.template` (порт `80`, раздача `/.well-known/acme-challenge/` и ответ `503` на прочие пути, без HSTS):

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml up -d nginx
curl -i http://127.0.0.1/healthz
```

### Шаг 5. Выпуск сертификатов Let's Encrypt

Выпустите единый SAN-сертификат для основного домена и поддомена хранилища (подставьте домены и email из `.env.production`):

```bash
APP_DOMAIN="$(grep -E '^APP_DOMAIN=' .env.production | tail -n 1 | cut -d '=' -f 2- | tr -d '\r')"
STORAGE_DOMAIN="$(grep -E '^STORAGE_DOMAIN=' .env.production | tail -n 1 | cut -d '=' -f 2- | tr -d '\r')"
CERTBOT_EMAIL="$(grep -E '^CERTBOT_EMAIL=' .env.production | tail -n 1 | cut -d '=' -f 2- | tr -d '\r')"
docker compose --env-file .env.production -f docker-compose.prod.yml --profile ops run --rm certbot certonly \
  --webroot -w /var/www/certbot \
  -d "${APP_DOMAIN}" -d "${STORAGE_DOMAIN}" \
  --email "${CERTBOT_EMAIL}" \
  --agree-tos --no-eff-email
```

### Шаг 6. Переключение Nginx на HTTPS и запуск backend

Пересоздайте или обновите конфигурацию Nginx внутри контейнера после появления сертификатов и запустите `backend`:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T nginx /docker-entrypoint.d/25-select-mode.sh
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T nginx nginx -t
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T nginx nginx -s reload
docker compose --env-file .env.production -f docker-compose.prod.yml up -d backend
```

Внутри Docker-сети контейнер `nginx` имеет сетевые алиасы `${APP_DOMAIN}` и `${STORAGE_DOMAIN}`, поэтому внутренние вызовы backend к `S3_ENDPOINT=https://storage.example.com` проходят через HTTPS внутри моста Docker без зависимости от внешнего NAT loopback.

## 7. Настройка внешних интеграций (тестовые и рабочие ключи)

- **Google OAuth:** добавьте `https://example.com/api/auth/google/callback` в список Authorized redirect URIs в Google Cloud Console.
- **Яндекс OAuth:** добавьте `https://example.com/api/auth/yandex/callback` в настройках приложения Яндекс OAuth.
- **Stripe (тестовый режим):** создайте endpoint вебхука в Stripe Dashboard (Test mode) на адрес `https://example.com/api/payments/webhook` и выберите события:
  - `checkout.session.completed`
  - `checkout.session.async_payment_succeeded`
  - `checkout.session.expired`
  - `refund.created`
  - `refund.updated`
  - `refund.failed`
  Запишите полученный `whsec_...` в `STRIPE_WEBHOOK_SECRET` в `.env.production` и перезапустите `backend`.
- **SMTP:** проверьте лимиты почтового провайдера и SPF/DKIM для домена отправителя `MAIL_FROM`. Убедитесь, что изображения писем доступны по `https://example.com/email/swiftdrop-logo-mark.png`.

## 8. Проверка работоспособности после запуска

Проверьте статус контейнеров, health/readiness, SPA, API и WebSocket:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml ps
curl -fsS https://example.com/api/health
curl -fsS https://example.com/api/ready
curl -I https://example.com/email/swiftdrop-logo-mark.png
curl -I http://example.com/
```

Ожидаемые результаты:

- `/api/health` возвращает HTTP `200` и JSON `{"status":"ok"}`.
- `/api/ready` возвращает HTTP `200` и JSON `{"status":"ok","checks":{"database":"up","storage":"up"}}`.
- HTTP-запрос на `http://example.com/` возвращает `301` на `https://example.com/`.
- Запрос несуществующего API-пути `https://example.com/api/unknown` возвращает JSON `404` от NestJS, а не HTML SPA.
- Запрос несуществующего файла `https://example.com/assets/missing.js` возвращает `404`.
- Подключение WebSocket по `wss://example.com/api/socket.io` в инструментах разработчика браузера устанавливается со статусом `101 Switching Protocols` после входа в аккаунт.

## 9. Автоматическое обновление TLS-сертификатов

Контейнер `certbot` не монтирует Docker socket. На хосте Ubuntu настройте периодический cron или systemd timer (например, дважды в сутки) от имени пользователя с правами Docker:

```cron
15 3,15 * * * cd /opt/swiftdrop && docker compose --env-file .env.production -f docker-compose.prod.yml --profile ops run --rm certbot renew --webroot -w /var/www/certbot --quiet && docker compose --env-file .env.production -f docker-compose.prod.yml exec -T nginx nginx -s reload
```

> Не активируйте расписание на локальной машине разработки; настраивайте его только на целевом VPS.

## 10. Резервное копирование и восстановление

### Согласованный локальный бэкап и окно обслуживания

Скрипт `scripts/backup.sh` защищён эксклюзивной блокировкой от параллельного запуска и выполняет следующие шаги:

1. Запоминает исходное состояние `backend`: если контейнер работал, временно останавливает его на несколько секунд (окно согласованного снимка, чтобы в БД и хранилище не шли параллельные записи и фоновые задания); если `backend` уже был остановлен, повторный запуск после бэкапа не выполняется.
2. Выполняет логический дамп PostgreSQL (`pg_dump -Fc --no-owner --no-privileges`).
3. Проверяет читаемость архива через `pg_restore --list`.
4. Синхронизирует объекты приватного бакета RustFS из `http://storage:9000` через одноразовый контейнер `storage-cli` (`rclone`) и формирует `storage.manifest`.
5. Вычисляет `SHA256SUMS` поверх дампа, оглавления, манифеста и объектов, атомарно публикует каталог `./backups/<UTC_TIMESTAMP>`, возвращает `backend` в исходное состояние и очищает снимки старше `BACKUP_RETENTION_DAYS` (сохраняя как минимум один самый свежий валидный снимок).

> Ограничение доступности: во время выполнения шагов 2–4 API кратковременно недоступен (пока идёт дамп и синхронизация объектов). Обработчик выхода в `scripts/backup.sh` автоматически возобновляет `backend` при ошибке или прерывании.

Запуск вручную на VPS:

```bash
./scripts/backup.sh
```

Пример расписания cron на VPS (ежедневно в 02:30 UTC):

```cron
30 2 * * * cd /opt/swiftdrop && ./scripts/backup.sh >> /var/log/swiftdrop-backup.log 2>&1
```

### Копирование бэкапов во внешнее хранилище

Хранение резервных копий только на диске того же VPS не является полноценным аварийным восстановлением (disaster recovery): при выходе диска или сервера из строя локальные бэкапы будут утрачены вместе с данными. Регулярно переносите каталог `./backups/<TIMESTAMP>` на отдельный сервер, в объектное хранилище или зашифрованное удалённое расположение:

```bash
rsync -avz ./backups/ backup-user@offsite.example.net:/srv/backups/swiftdrop/
```

### Восстановление из резервной копии и безопасность

Скрипт `scripts/restore.sh` защищён от случайного повреждения данных:

1. Проверяет наличие `postgres.dump`, `postgres.toc`, `storage.manifest`, каталога `storage/` и `SHA256SUMS`, сверяет все контрольные суммы и соответствие фактических файлов манифесту `storage.manifest` (допускает легитимный снимок с `OBJECT_COUNT=0`, но отклоняет случайно очищенный каталог), а также проверяет `pg_restore --list`.
2. Запрашивает явный ввод `RESTORE` (если не передан `--yes`).
3. Останавливает `backend`, создаёт контрольный снимок безопасности `pre-restore-<TIMESTAMP>` текущего состояния БД и RustFS (если не передан `--skip-pre-backup`), затем восстанавливает PostgreSQL с `--clean --if-exists --exit-on-error --no-owner --no-privileges`, проверяет приватный бакет и синхронизирует объекты RustFS.
4. Если любой этап восстановления завершается ошибкой, `backend` **остаётся остановленным**, а путь к снимку `pre-restore-<TIMESTAMP>` выводится в stderr: выполните откат с помощью `./scripts/restore.sh ./backups/pre-restore-<TIMESTAMP> --skip-pre-backup`.

```bash
./scripts/restore.sh ./backups/20261215T023000Z
```

> Перед применением новых миграций обязательно выполните внеочередной бэкап (`./scripts/backup.sh`).

### Изолированная проверка инфраструктуры (Smoke Test)

Для сквозной проверки сборки образов, HTTP bootstrap, локального TLS, миграций, seed, инициализации RustFS, WebSocket, загрузки/скачивания файлов, подписанных URL и цикла `backup.sh`/`restore.sh` предусмотрен изолированный скрипт `scripts/verify-infra.sh`. Он использует отдельное имя проекта Docker Compose, временные тома и порты только на `127.0.0.1` (`18080` и `18443`), временный самоподписанный ЦС и автоматическую очистку ресурсов по завершении.

Требования для запуска:

- Ubuntu 24.04 LTS или Windows с Docker Desktop и включённой интеграцией WSL2 (`curl`, `openssl`, `docker`, Docker Compose v2).
- Разработческий `.env` и базы данных разработки не используются и не затрагиваются.

Запуск из корня репозитория (Ubuntu / WSL):

```bash
./scripts/verify-infra.sh
```

Запуск из Windows PowerShell через WSL:

```powershell
wsl bash ./scripts/verify-infra.sh
```

Ожидаемый результат: последовательный вывод `[PASS] 1.` .. `[PASS] 29.` (24 контрольные точки, покрывающие все 29 проверок) и итоговая строка `Summary: 24 passed, 0 failed` с кодом возврата `0`.

## 11. Обновление приложения и откат

### Штатное обновление (включая ручные миграции)

1. Создайте резервную копию перед обновлением:
   ```bash
   ./scripts/backup.sh
   ```
2. Получите новый код и пересоберите образы (`backend`, `migrator`, `nginx`):
   ```bash
   git pull --ff-only
   docker compose --env-file .env.production -f docker-compose.prod.yml build backend nginx
   docker compose --env-file .env.production -f docker-compose.prod.yml --profile ops build migrator
   ```
3. При наличии новых миграций остановите `backend` и примените миграции вручную:
   ```bash
   docker compose --env-file .env.production -f docker-compose.prod.yml stop backend
   docker compose --env-file .env.production -f docker-compose.prod.yml --profile ops run --rm migrator npm run db:migrate
   ```
4. Перезапустите сервисы и проверьте readiness:
   ```bash
   docker compose --env-file .env.production -f docker-compose.prod.yml up -d backend nginx
   curl -fsS https://example.com/api/ready
   ```

### Откат после неудачного обновления

1. Если обновление несовместимо с новой схемой БД, сначала восстановите согласованный снимок БД и RustFS с помощью `./scripts/restore.sh ./backups/<ПРЕД_СНИМОК>`.
2. Переключите код на предыдущий релизный коммит/тег (`git checkout <ТЕГ_РЕЛИЗА>`), пересоберите `backend` и `nginx` и запустите стек командой `docker compose --env-file .env.production -f docker-compose.prod.yml up -d`.

## 12. Логи и диагностика

Просмотр логов сервисов (ограничены ротацией `20m` x `5` файлов):

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml logs --tail=100 -f backend
docker compose --env-file .env.production -f docker-compose.prod.yml logs --tail=100 -f nginx
docker compose --env-file .env.production -f docker-compose.prod.yml logs --tail=100 -f postgres storage
```

Формат журнала `swiftdrop_safe` в Nginx маскирует токены в путях (`/set-password/[redacted]`, `/api/auth/password-links/[redacted]`) и не записывает query-параметры (`$args`), поэтому токены сброса пароля, параметры OAuth и подписи временных URL хранилища не попадают в access-логи.

Типичные проблемы:

- **`backend` не стартует с ошибкой проверки переменных:** проверьте, что в `.env.production` все `APP_URL`, `GOOGLE_CALLBACK_URL`, `YANDEX_CALLBACK_URL` и `S3_ENDPOINT` используют `https://`, заданы все `MAIL_*`, секреты >= 32 символов и ключи S3 отличаются от dev-значений.
- **`backend` падает с `storage_bucket_init_failed`:** бакет ещё не создан вручную. Выполните шаг инициализации бакета (`init-bucket.js` с `S3_INIT_ENDPOINT=http://storage:9000`).
- **Ошибка WebSocket `origin_not_allowed`:** `APP_URL` в `.env.production` не совпадает с фактическим доменом браузера (`https://...`), либо `nginx` перезаписал заголовок `Origin`.
- **Ошибка Stripe webhook `400`:** проверьте `STRIPE_WEBHOOK_SECRET` и убедитесь, что прокси не изменяет тело запроса `POST /api/payments/webhook`.
- **Поэтапный переход с `Content-Security-Policy-Report-Only`:** в HTTPS-конфигурации Nginx настроена отчётная политика в `nginx/snippets/security-headers-csp.conf.template`. После проверки всех сценариев (карта Mapbox, загрузка фото, оплата Stripe, OAuth и WebSocket) без предупреждений в консоли браузера её можно переключить на принудительный заголовок `Content-Security-Policy`.
- **Ошибка `bad interpreter` или прав в WSL при запуске `.sh`:** убедитесь, что файлы сохранены с окончаниями строк LF (`* text=auto eol=lf` в `.gitattributes`) и правами на выполнение (`chmod +x scripts/*.sh`), а в Docker Desktop включена интеграция WSL2.

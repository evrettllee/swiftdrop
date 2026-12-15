#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

SMOKE_HTTP_PORT="${SMOKE_HTTP_PORT:-18080}"
SMOKE_HTTPS_PORT="${SMOKE_HTTPS_PORT:-18443}"
APP_DOMAIN="${SMOKE_APP_DOMAIN:-app.swiftdrop.test}"
STORAGE_DOMAIN="${SMOKE_STORAGE_DOMAIN:-storage.swiftdrop.test}"
PROJECT_NAME="swiftdrop_smoke_$$"
WORK_DIR="$(mktemp -d)"
CERTS_DIR="${WORK_DIR}/certs"
BACKUPS_DIR="${WORK_DIR}/backups"
ENV_FILE="${WORK_DIR}/.env.smoke"
OVERRIDE_FILE="${WORK_DIR}/docker-compose.smoke.override.yml"
COMPOSE_FILE="${REPO_ROOT}/docker-compose.prod.yml"

PASS_COUNT=0
FAIL_COUNT=0

pass() {
  PASS_COUNT=$((PASS_COUNT + 1))
  printf '[PASS] %s\n' "$1"
}

fail() {
  FAIL_COUNT=$((FAIL_COUNT + 1))
  printf '[FAIL] %s\n' "$1" >&2
  exit 1
}

require_cmd() {
  command -v "$1" >/dev/null 2>&1 || fail "Missing required command: $1"
}

require_cmd docker
require_cmd curl
require_cmd openssl

docker compose version >/dev/null 2>&1 || fail "Docker Compose v2 plugin is required"
docker info >/dev/null 2>&1 || fail "Docker daemon is not reachable"

mkdir -p "${CERTS_DIR}" "${BACKUPS_DIR}"
chmod 755 "${WORK_DIR}" "${CERTS_DIR}"

export ENV_FILE
export COMPOSE_PROJECT_NAME="${PROJECT_NAME}"

compose() {
  docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" -f "${OVERRIDE_FILE}" "$@"
}

cleanup() {
  set +e
  if [ -f "${ENV_FILE}" ] && [ -f "${OVERRIDE_FILE}" ]; then
    compose --profile ops down -v --remove-orphans >/dev/null 2>&1 || true
  fi
  rm -rf "${WORK_DIR}" >/dev/null 2>&1 || true
  printf '\nSummary: %s passed, %s failed\n' "${PASS_COUNT}" "${FAIL_COUNT}"
}
trap cleanup EXIT

wait_healthy() {
  local service="$1"
  local max_attempts="${2:-60}"
  local attempt=1
  while [ "${attempt}" -le "${max_attempts}" ]; do
    local cid
    cid="$(compose ps -q "${service}" 2>/dev/null || true)"
    if [ -n "${cid}" ]; then
      local status
      status="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "${cid}" 2>/dev/null || true)"
      if [ "${status}" = "healthy" ]; then
        return 0
      fi
    fi
    sleep 1
    attempt=$((attempt + 1))
  done
  compose logs --tail=50 "${service}" >&2 || true
  fail "Service ${service} did not become healthy within ${max_attempts}s"
}

curl_http() {
  curl -sS --connect-to "${APP_DOMAIN}:80:127.0.0.1:${SMOKE_HTTP_PORT}" "$@"
}

curl_https() {
  curl -sS --cacert "${CERTS_DIR}/ca.crt" --connect-to "${APP_DOMAIN}:443:127.0.0.1:${SMOKE_HTTPS_PORT}" "$@"
}

curl_storage() {
  curl -sS --cacert "${CERTS_DIR}/ca.crt" --connect-to "${STORAGE_DOMAIN}:443:127.0.0.1:${SMOKE_HTTPS_PORT}" "$@"
}

get_header_values() {
  local header_file="$1"
  local target_name="$2"
  tr -d '\r' < "${header_file}" | awk -v target="${target_name}" '
    BEGIN { target = tolower(target) }
    {
      colon = index($0, ":")
      if (colon == 0) next
      name = tolower(substr($0, 1, colon - 1))
      gsub(/^[ \t]+|[ \t]+$/, "", name)
      if (name == target) {
        val = substr($0, colon + 1)
        gsub(/^[ \t]+|[ \t]+$/, "", val)
        print val
      }
    }
  '
}

assert_status() {
  local checkpoint="$1"
  local method="$2"
  local path="$3"
  local actual="$4"
  local expected="$5"
  if [ "${actual}" != "${expected}" ]; then
    fail "[${checkpoint}] ${method} ${path}: expected status ${expected}, got ${actual}"
  fi
}

format_header_values_list() {
  local values="$1"
  local joined
  joined="$(printf '%s' "${values}" | paste -sd ';' - | sed 's/;/, /g')"
  printf '[%s]' "${joined}"
}

assert_header_equals() {
  local checkpoint="$1"
  local method="$2"
  local path="$3"
  local status="$4"
  local header_file="$5"
  local header_name="$6"
  local expected="$7"
  local values count formatted
  values="$(get_header_values "${header_file}" "${header_name}")"
  if [ -z "${values}" ]; then
    fail "[${checkpoint}] ${method} ${path} (status ${status}): missing header '${header_name}' (expected '${expected}')"
  fi
  count="$(printf '%s\n' "${values}" | wc -l | tr -d ' ')"
  if [ "${count}" -ne 1 ]; then
    formatted="$(format_header_values_list "${values}")"
    fail "[${checkpoint}] ${method} ${path} (status ${status}): expected single '${header_name}' policy '${expected}', found ${count}; received values: ${formatted}"
  fi
  if [ "${values}" != "${expected}" ]; then
    fail "[${checkpoint}] ${method} ${path} (status ${status}): header '${header_name}' expected '${expected}', got '${values}'"
  fi
}

assert_header_contains() {
  local checkpoint="$1"
  local method="$2"
  local path="$3"
  local status="$4"
  local header_file="$5"
  local header_name="$6"
  local expected_substring="$7"
  local values count formatted
  values="$(get_header_values "${header_file}" "${header_name}")"
  if [ -z "${values}" ]; then
    fail "[${checkpoint}] ${method} ${path} (status ${status}): missing header '${header_name}' (expected substring '${expected_substring}')"
  fi
  count="$(printf '%s\n' "${values}" | wc -l | tr -d ' ')"
  if [ "${count}" -ne 1 ]; then
    formatted="$(format_header_values_list "${values}")"
    fail "[${checkpoint}] ${method} ${path} (status ${status}): expected single header '${header_name}', found ${count}; received values: ${formatted}"
  fi
  if ! printf '%s' "${values}" | grep -Fq "${expected_substring}"; then
    fail "[${checkpoint}] ${method} ${path} (status ${status}): header '${header_name}' expected to contain '${expected_substring}', got '${values}'"
  fi
}

assert_header_absent() {
  local checkpoint="$1"
  local method="$2"
  local path="$3"
  local status="$4"
  local header_file="$5"
  local header_name="$6"
  local values
  values="$(get_header_values "${header_file}" "${header_name}")"
  if [ -n "${values}" ]; then
    fail "[${checkpoint}] ${method} ${path} (status ${status}): unexpected header '${header_name}' present ('${values}')"
  fi
}

assert_common_security_headers() {
  local checkpoint="$1"
  local method="$2"
  local path="$3"
  local status="$4"
  local header_file="$5"
  assert_header_equals "${checkpoint}" "${method}" "${path}" "${status}" "${header_file}" "Strict-Transport-Security" "max-age=31536000"
  assert_header_equals "${checkpoint}" "${method}" "${path}" "${status}" "${header_file}" "X-Content-Type-Options" "nosniff"
  assert_header_equals "${checkpoint}" "${method}" "${path}" "${status}" "${header_file}" "X-Frame-Options" "DENY"
  assert_header_equals "${checkpoint}" "${method}" "${path}" "${status}" "${header_file}" "Referrer-Policy" "no-referrer"
}

for script in \
  "${REPO_ROOT}/nginx/docker-entrypoint.d/25-select-mode.sh" \
  "${REPO_ROOT}/scripts/backup.sh" \
  "${REPO_ROOT}/scripts/restore.sh" \
  "${REPO_ROOT}/scripts/verify-infra.sh"; do
  bash -n "${script}" || fail "Shell syntax check failed: ${script}"
done
pass "1. Shell syntax checks passed"

cat > "${ENV_FILE}" <<EOF
APP_DOMAIN=${APP_DOMAIN}
STORAGE_DOMAIN=${STORAGE_DOMAIN}
CERTBOT_EMAIL=smoke@swiftdrop.test
NODE_ENV=production
PORT=8080
APP_URL=https://${APP_DOMAIN}
POSTGRES_USER=smokepg
POSTGRES_PASSWORD=smokepgpass123456
POSTGRES_DB=swiftdrop_smoke
DATABASE_URL=postgresql://smokepg:smokepgpass123456@postgres:5432/swiftdrop_smoke
JWT_ACCESS_SECRET=smoke_jwt_secret_value_at_least_32_characters_long
OTP_HMAC_SECRET=smoke_otp_hmac_secret_value_at_least_32_characters
GOOGLE_CLIENT_ID=smoke-google-id
GOOGLE_CLIENT_SECRET=smoke-google-secret
GOOGLE_CALLBACK_URL=https://${APP_DOMAIN}/api/auth/google/callback
YANDEX_CLIENT_ID=smoke-yandex-id
YANDEX_CLIENT_SECRET=smoke-yandex-secret
YANDEX_CALLBACK_URL=https://${APP_DOMAIN}/api/auth/yandex/callback
STRIPE_SECRET_KEY=sk_test_smoke_placeholder_not_real
STRIPE_WEBHOOK_SECRET=whsec_smoke_placeholder_not_real
MAIL_HOST=localhost
MAIL_PORT=465
MAIL_SECURE=true
MAIL_USER=smoke-mail
MAIL_PASSWORD=smoke-mail-pass
MAIL_FROM=SwiftDrop <no-reply@swiftdrop.test>
VITE_MAPBOX_TOKEN=
OSRM_URL=https://routing.openstreetmap.de
S3_ENDPOINT=https://${STORAGE_DOMAIN}
S3_REGION=us-east-1
S3_BUCKET=swiftdrop-smoke
S3_ACCESS_KEY=smokeaccesskey123
S3_SECRET_KEY=smokesecretkey123
S3_FORCE_PATH_STYLE=true
S3_TIMEOUT_MS=10000
S3_SIGNED_URL_TTL_SECONDS=60
BACKUP_DIR=${BACKUPS_DIR}
BACKUP_RETENTION_DAYS=7
SEED_ADMIN_EMAIL=smoke-admin@swiftdrop.test
SEED_ADMIN_PASSWORD=SmokeAdminPass123!
SEED_MANAGER_EMAIL=
SEED_MANAGER_PASSWORD=
SEED_COURIER_EMAIL=
SEED_COURIER_PASSWORD=
EOF

openssl req -x509 -newkey rsa:2048 -nodes -days 2 \
  -keyout "${CERTS_DIR}/ca.key" -out "${CERTS_DIR}/ca.crt" \
  -subj "/CN=SwiftDrop Smoke CA" >/dev/null 2>&1
chmod 644 "${CERTS_DIR}/ca.crt"

cat > "${OVERRIDE_FILE}" <<EOF
services:
  postgres:
    restart: "no"
  storage:
    restart: "no"
  backend:
    restart: "no"
    environment:
      NODE_EXTRA_CA_CERTS: /smoke-certs/ca.crt
    volumes:
      - ${CERTS_DIR}/ca.crt:/smoke-certs/ca.crt:ro
  migrator:
    environment:
      NODE_EXTRA_CA_CERTS: /smoke-certs/ca.crt
    volumes:
      - ${CERTS_DIR}/ca.crt:/smoke-certs/ca.crt:ro
  nginx:
    restart: "no"
    ports: !override
      - "127.0.0.1:${SMOKE_HTTP_PORT}:80"
      - "127.0.0.1:${SMOKE_HTTPS_PORT}:443"
EOF

compose --profile ops config -q || fail "[2] Docker Compose config validation failed"
pass "2. Docker Compose configuration validated"

compose build backend && pass "3. Backend image built"
compose build nginx && pass "4. Frontend and Nginx image built"
compose --profile ops build migrator && pass "5. Migrator image built"

compose up -d postgres storage
wait_healthy postgres 60 && pass "6. PostgreSQL healthy"
wait_healthy storage 60 && pass "7. RustFS healthy"

compose up -d nginx
wait_healthy nginx 30
HEALTHZ_STATUS="$(curl_http -o /dev/null -w '%{http_code}' "http://${APP_DOMAIN}/healthz")"
assert_status "8" "GET" "/healthz" "${HEALTHZ_STATUS}" "200"

BOOTSTRAP_CODE="$(curl_http -D "${WORK_DIR}/boot.headers" -o /dev/null -w '%{http_code}' "http://${APP_DOMAIN}/")"
assert_status "8" "GET" "/" "${BOOTSTRAP_CODE}" "503"
assert_header_absent "8" "GET" "/" "${BOOTSTRAP_CODE}" "${WORK_DIR}/boot.headers" "Strict-Transport-Security"

compose --profile ops run --rm -T --entrypoint sh certbot -c "mkdir -p /var/www/certbot/.well-known/acme-challenge && printf 'acme-ok' > /var/www/certbot/.well-known/acme-challenge/smoke-token"
ACME_BODY="$(curl_http "http://${APP_DOMAIN}/.well-known/acme-challenge/smoke-token")"
[ "${ACME_BODY}" = "acme-ok" ] || fail "[8] ACME challenge response expected 'acme-ok', got '${ACME_BODY}'"
compose exec -T nginx nginx -t >/dev/null 2>&1 || fail "[9] Nginx bootstrap configuration syntax test failed"
pass "8-9. HTTP bootstrap, ACME webroot and nginx -t verified"

cat > "${CERTS_DIR}/leaf.ext" <<EOF
subjectAltName=DNS:${APP_DOMAIN},DNS:${STORAGE_DOMAIN}
extendedKeyUsage=serverAuth
EOF
openssl req -newkey rsa:2048 -nodes \
  -keyout "${CERTS_DIR}/privkey.pem" -out "${CERTS_DIR}/leaf.csr" \
  -subj "/CN=${APP_DOMAIN}" >/dev/null 2>&1
openssl x509 -req -in "${CERTS_DIR}/leaf.csr" \
  -CA "${CERTS_DIR}/ca.crt" -CAkey "${CERTS_DIR}/ca.key" -CAcreateserial \
  -out "${CERTS_DIR}/fullchain.pem" -days 2 -extfile "${CERTS_DIR}/leaf.ext" >/dev/null 2>&1

compose --profile ops run --rm -T --entrypoint sh certbot -c "mkdir -p /etc/letsencrypt/live/${APP_DOMAIN} && cat > /etc/letsencrypt/live/${APP_DOMAIN}/fullchain.pem" < "${CERTS_DIR}/fullchain.pem"
compose --profile ops run --rm -T --entrypoint sh certbot -c "mkdir -p /etc/letsencrypt/live/${APP_DOMAIN} && cat > /etc/letsencrypt/live/${APP_DOMAIN}/privkey.pem" < "${CERTS_DIR}/privkey.pem"

compose exec -T nginx /docker-entrypoint.d/25-select-mode.sh
compose exec -T nginx nginx -t >/dev/null 2>&1 || fail "[10] Nginx HTTPS configuration syntax test failed"
compose exec -T nginx nginx -s reload
pass "10. Local TLS certificates loaded and nginx switched to HTTPS"

compose --profile ops run --rm migrator npm run db:migrate && pass "11. Database migrations applied"
compose --profile ops run --rm migrator node dist/database/seed.js && pass "12. Database seeded"
compose --profile ops run --rm -e S3_INIT_ENDPOINT=http://storage:9000 migrator \
  node dist/integrations/storage/scripts/init-bucket.js && pass "13. Private RustFS bucket initialized"

compose up -d backend
wait_healthy backend 45 && pass "14. NestJS production backend healthy"

HEALTH_CODE="$(curl_https -D "${WORK_DIR}/health.headers" -o "${WORK_DIR}/health.json" -w '%{http_code}' "https://${APP_DOMAIN}/api/health")"
assert_status "15" "GET" "/api/health" "${HEALTH_CODE}" "200"
grep -q '"status":"ok"' "${WORK_DIR}/health.json" || fail "[15] GET /api/health unexpected payload"
assert_common_security_headers "15" "GET" "/api/health" "${HEALTH_CODE}" "${WORK_DIR}/health.headers"
pass "15. /api/health verified"

READY_CODE="$(curl_https -D "${WORK_DIR}/ready.headers" -o "${WORK_DIR}/ready.json" -w '%{http_code}' "https://${APP_DOMAIN}/api/ready")"
assert_status "16" "GET" "/api/ready" "${READY_CODE}" "200"
grep -q '"database":"up"' "${WORK_DIR}/ready.json" || fail "[16] GET /api/ready expected database=up"
grep -q '"storage":"up"' "${WORK_DIR}/ready.json" || fail "[16] GET /api/ready expected storage=up"
assert_common_security_headers "16" "GET" "/api/ready" "${READY_CODE}" "${WORK_DIR}/ready.headers"
pass "16. /api/ready verified"

REDIR_CODE="$(curl_http -D "${WORK_DIR}/redir.headers" -o /dev/null -w '%{http_code}' "http://${APP_DOMAIN}/terms")"
assert_status "17" "GET" "http://${APP_DOMAIN}/terms" "${REDIR_CODE}" "301"
assert_header_equals "17" "GET" "http://${APP_DOMAIN}/terms" "${REDIR_CODE}" "${WORK_DIR}/redir.headers" "Location" "https://${APP_DOMAIN}/terms"
assert_header_absent "17" "GET" "http://${APP_DOMAIN}/terms" "${REDIR_CODE}" "${WORK_DIR}/redir.headers" "Strict-Transport-Security"

for route in "/" "/auth" "/terms" "/privacy" "/forgot-password" "/set-password/smoke-secret-token-xyz"; do
  safe_route="${route/smoke-secret-token-xyz/[redacted]}"
  code="$(curl_https -D "${WORK_DIR}/spa.headers" -o "${WORK_DIR}/spa.html" -w '%{http_code}' "https://${APP_DOMAIN}${route}")"
  assert_status "18" "GET" "${safe_route}" "${code}" "200"
  grep -qi '<!doctype html>' "${WORK_DIR}/spa.html" || fail "[18] GET ${safe_route}: missing <!doctype html>"
  assert_header_contains "18" "GET" "${safe_route}" "${code}" "${WORK_DIR}/spa.headers" "Content-Type" "text/html"
  assert_header_equals "18" "GET" "${safe_route}" "${code}" "${WORK_DIR}/spa.headers" "Cache-Control" "no-cache, no-store, must-revalidate"
  assert_common_security_headers "18" "GET" "${safe_route}" "${code}" "${WORK_DIR}/spa.headers"
  assert_header_contains "18" "GET" "${safe_route}" "${code}" "${WORK_DIR}/spa.headers" "Content-Security-Policy-Report-Only" "default-src 'self'"
done
pass "17-18. HTTP->HTTPS redirect, SPA routing and security headers verified"

EMAIL_CODE="$(curl_https -D "${WORK_DIR}/email.headers" -o /dev/null -w '%{http_code}' "https://${APP_DOMAIN}/email/swiftdrop-logo-mark.png")"
assert_status "19" "GET" "/email/swiftdrop-logo-mark.png" "${EMAIL_CODE}" "200"
assert_header_contains "19" "GET" "/email/swiftdrop-logo-mark.png" "${EMAIL_CODE}" "${WORK_DIR}/email.headers" "Content-Type" "image/png"
assert_header_equals "19" "GET" "/email/swiftdrop-logo-mark.png" "${EMAIL_CODE}" "${WORK_DIR}/email.headers" "Cache-Control" "public, max-age=86400"
assert_common_security_headers "19" "GET" "/email/swiftdrop-logo-mark.png" "${EMAIL_CODE}" "${WORK_DIR}/email.headers"

ASSET_PATH="$(grep -oE '/assets/[^"'\'' ]+\.js' "${WORK_DIR}/spa.html" | head -n 1 || true)"
[ -n "${ASSET_PATH}" ] || fail "[19] Failed to locate fingerprinted JS asset reference in index.html"
ASSET_CODE="$(curl_https -D "${WORK_DIR}/asset.headers" -o /dev/null -w '%{http_code}' "https://${APP_DOMAIN}${ASSET_PATH}")"
assert_status "19" "GET" "${ASSET_PATH}" "${ASSET_CODE}" "200"
assert_header_equals "19" "GET" "${ASSET_PATH}" "${ASSET_CODE}" "${WORK_DIR}/asset.headers" "Cache-Control" "public, max-age=31536000, immutable"
assert_common_security_headers "19" "GET" "${ASSET_PATH}" "${ASSET_CODE}" "${WORK_DIR}/asset.headers"

MISSING_ASSET_CODE="$(curl_https -D "${WORK_DIR}/missing.headers" -o /dev/null -w '%{http_code}' "https://${APP_DOMAIN}/assets/nonexistent-smoke.js")"
assert_status "19" "GET" "/assets/nonexistent-smoke.js" "${MISSING_ASSET_CODE}" "404"
assert_header_absent "19" "GET" "/assets/nonexistent-smoke.js" "${MISSING_ASSET_CODE}" "${WORK_DIR}/missing.headers" "Cache-Control"
assert_common_security_headers "19" "GET" "/assets/nonexistent-smoke.js" "${MISSING_ASSET_CODE}" "${WORK_DIR}/missing.headers"
pass "19. Static & email assets and missing-asset 404 verified"

API_404_CODE="$(curl_https -D "${WORK_DIR}/api.headers" -o "${WORK_DIR}/api-404.body" -w '%{http_code}' "https://${APP_DOMAIN}/api/unknown-smoke")"
assert_status "20" "GET" "/api/unknown-smoke" "${API_404_CODE}" "404"
! grep -qi '<!doctype html>' "${WORK_DIR}/api-404.body" || fail "[20] GET /api/unknown-smoke fell back to SPA HTML"
assert_common_security_headers "20" "GET" "/api/unknown-smoke" "${API_404_CODE}" "${WORK_DIR}/api.headers"

PW_API_CODE="$(curl_https -o /dev/null -w '%{http_code}' "https://${APP_DOMAIN}/api/auth/password-links/smoke-api-secret-xyz?secretQuery=shouldNotLog")"
assert_status "20" "GET" "/api/auth/password-links/[redacted]" "${PW_API_CODE}" "404"

LOG_ATTEMPT=1
NGINX_LOGS=""
while [ "${LOG_ATTEMPT}" -le 5 ]; do
  NGINX_LOGS="$(compose logs --no-color nginx)"
  if printf '%s' "${NGINX_LOGS}" | grep -q '/set-password/\[redacted\]' && \
     printf '%s' "${NGINX_LOGS}" | grep -q '/api/auth/password-links/\[redacted\]'; then
    break
  fi
  sleep 1
  LOG_ATTEMPT=$((LOG_ATTEMPT + 1))
done
if printf '%s' "${NGINX_LOGS}" | grep -Eq 'smoke-secret-token-xyz|smoke-api-secret-xyz|shouldNotLog'; then
  fail "[20] Sensitive token or query parameter leaked into Nginx logs"
fi
printf '%s' "${NGINX_LOGS}" | grep -q '/set-password/\[redacted\]' || fail "[20] Expected '/set-password/[redacted]' in Nginx logs"
printf '%s' "${NGINX_LOGS}" | grep -q '/api/auth/password-links/\[redacted\]' || fail "[20] Expected '/api/auth/password-links/[redacted]' in Nginx logs"
pass "20. API proxy and sensitive Nginx access log redaction verified"

LOGIN_CODE="$(curl_https -c "${WORK_DIR}/cookies.txt" -H 'Content-Type: application/json' -H 'x-requested-with: swiftdrop' \
  -d '{"email":"smoke-admin@swiftdrop.test","password":"SmokeAdminPass123!"}' \
  -o /dev/null -w '%{http_code}' "https://${APP_DOMAIN}/api/auth/login")"
assert_status "21" "POST" "/api/auth/login" "${LOGIN_CODE}" "200"

ACCESS_COOKIE="$(awk '$6 == "access_token" {print $7}' "${WORK_DIR}/cookies.txt" | tr -d '\r' | head -n 1)"
[ -n "${ACCESS_COOKIE}" ] || fail "[21] POST /api/auth/login succeeded but access_token cookie was not captured"
WS_ERR_FILE="${WORK_DIR}/ws.err"
if ! compose --profile ops run --rm -T --entrypoint node migrator -e "
const { io } = require('socket.io-client');
const s = io('https://${APP_DOMAIN}/couriers', {
  path: '/api/socket.io',
  transports: ['websocket'],
  extraHeaders: { origin: 'https://${APP_DOMAIN}', cookie: 'access_token=${ACCESS_COOKIE}' },
});
s.on('connect', () => { s.disconnect(); process.exit(0); });
s.on('connect_error', (err) => { console.error(err.message); process.exit(1); });
setTimeout(() => { console.error('timeout'); process.exit(1); }, 8000);
" 2>"${WS_ERR_FILE}"; then
  WS_REASON="$(cat "${WS_ERR_FILE}" 2>/dev/null || true)"
  fail "[21] WebSocket WSS /api/socket.io handshake failed: ${WS_REASON}"
fi
pass "21. Authenticated WebSocket connection verified"

printf 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' | base64 -d > "${WORK_DIR}/tiny.png"
AVATAR_UP_CODE="$(curl_https -b "${WORK_DIR}/cookies.txt" -H 'x-requested-with: swiftdrop' \
  -F "file=@${WORK_DIR}/tiny.png;type=image/png" \
  -o "${WORK_DIR}/avatar-up.json" -w '%{http_code}' "https://${APP_DOMAIN}/api/profile/avatar")"
assert_status "22" "POST" "/api/profile/avatar" "${AVATAR_UP_CODE}" "200"

AVATAR_GET_CODE="$(curl_https -D "${WORK_DIR}/avatar.headers" -b "${WORK_DIR}/cookies.txt" -o /dev/null -w '%{http_code}' "https://${APP_DOMAIN}/api/profile/avatar")"
assert_status "22" "GET" "/api/profile/avatar" "${AVATAR_GET_CODE}" "200"
assert_header_contains "22" "GET" "/api/profile/avatar" "${AVATAR_GET_CODE}" "${WORK_DIR}/avatar.headers" "Cache-Control" "no-store"

SIGNED_URL="$(compose --profile ops run --rm -T --entrypoint node migrator -e "
const { Client } = require('pg');
const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
(async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const res = await db.query(
    'SELECT ua.object_key FROM user_avatars ua INNER JOIN users u ON u.user_id = ua.user_id WHERE u.email = \$1',
    ['smoke-admin@swiftdrop.test'],
  );
  await db.end();
  const key = res.rows[0]?.object_key;
  if (!key) process.exit(2);
  const s3 = new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION,
    forcePathStyle: true,
    credentials: { accessKeyId: process.env.S3_ACCESS_KEY, secretAccessKey: process.env.S3_SECRET_KEY },
  });
  const url = await getSignedUrl(s3, new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: key }), { expiresIn: 60 });
  console.log(url);
})();
" | tr -d '\r')"
[ -n "${SIGNED_URL}" ] || fail "[23] Failed to generate signed S3 URL for uploaded avatar"

SIGNED_CODE="$(curl_storage -D "${WORK_DIR}/signed.headers" -o /dev/null -w '%{http_code}' "${SIGNED_URL}")"
assert_status "23" "GET" "https://${STORAGE_DOMAIN}/[signed-object]" "${SIGNED_CODE}" "200"
assert_common_security_headers "23" "GET" "https://${STORAGE_DOMAIN}/[signed-object]" "${SIGNED_CODE}" "${WORK_DIR}/signed.headers"

ANON_LIST_CODE="$(curl_storage -o /dev/null -w '%{http_code}' "https://${STORAGE_DOMAIN}/swiftdrop-smoke/")"
assert_status "24" "GET" "https://${STORAGE_DOMAIN}/swiftdrop-smoke/" "${ANON_LIST_CODE}" "403"
UNSIGNED_OBJ_CODE="$(curl_storage -o /dev/null -w '%{http_code}' "${SIGNED_URL%%\?*}")"
assert_status "24" "GET" "https://${STORAGE_DOMAIN}/[unsigned-object]" "${UNSIGNED_OBJ_CODE}" "403"
pass "22-24. Storage upload, retrieval, signed URL and private bucket enforcement verified"

compose up -d --force-recreate backend
wait_healthy backend 45
RECREATE_ATTEMPT=1
AFTER_RECREATE_CODE="000"
while [ "${RECREATE_ATTEMPT}" -le 15 ]; do
  AFTER_RECREATE_CODE="$(curl_https -b "${WORK_DIR}/cookies.txt" -o /dev/null -w '%{http_code}' "https://${APP_DOMAIN}/api/profile/avatar" || true)"
  if [ "${AFTER_RECREATE_CODE}" = "200" ]; then
    break
  fi
  sleep 1
  RECREATE_ATTEMPT=$((RECREATE_ATTEMPT + 1))
done
assert_status "25" "GET" "/api/profile/avatar (after backend recreate)" "${AFTER_RECREATE_CODE}" "200"

compose restart postgres storage
wait_healthy postgres 60
wait_healthy storage 60
wait_healthy backend 45
AFTER_DB_RESTART_CODE="$(curl_https -b "${WORK_DIR}/cookies.txt" -o /dev/null -w '%{http_code}' "https://${APP_DOMAIN}/api/profile/avatar")"
assert_status "25" "GET" "/api/profile/avatar (after db/storage restart)" "${AFTER_DB_RESTART_CODE}" "200"
pass "25. Data persisted and Nginx re-resolved recreated backend"

ENV_FILE="${ENV_FILE}" COMPOSE_FILE="${COMPOSE_FILE}" COMPOSE_OVERRIDE_FILE="${OVERRIDE_FILE}" "${REPO_ROOT}/scripts/backup.sh" \
  || fail "[26] scripts/backup.sh failed"
LATEST_SNAP="$(find "${BACKUPS_DIR}" -mindepth 1 -maxdepth 1 -type d -name '[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z' | sort -r | head -n 1 || true)"
[ -n "${LATEST_SNAP}" ] && [ -f "${LATEST_SNAP}/SHA256SUMS" ] || fail "[26] Coordinated backup snapshot incomplete in ${BACKUPS_DIR}"
wait_healthy backend 45
pass "26. Coordinated backup completed and backend resumed"

DEL_CODE="$(curl_https -b "${WORK_DIR}/cookies.txt" -H 'x-requested-with: swiftdrop' -X DELETE \
  -o /dev/null -w '%{http_code}' "https://${APP_DOMAIN}/api/profile/avatar")"
assert_status "27" "DELETE" "/api/profile/avatar" "${DEL_CODE}" "200"
GONE_CODE="$(curl_https -b "${WORK_DIR}/cookies.txt" -o /dev/null -w '%{http_code}' "https://${APP_DOMAIN}/api/profile/avatar")"
assert_status "27" "GET" "/api/profile/avatar (after delete)" "${GONE_CODE}" "404"

ENV_FILE="${ENV_FILE}" COMPOSE_FILE="${COMPOSE_FILE}" COMPOSE_OVERRIDE_FILE="${OVERRIDE_FILE}" \
  "${REPO_ROOT}/scripts/restore.sh" "${LATEST_SNAP}" --yes \
  || fail "[28] scripts/restore.sh failed"
wait_healthy backend 45
RESTORED_CODE="$(curl_https -b "${WORK_DIR}/cookies.txt" -o /dev/null -w '%{http_code}' "https://${APP_DOMAIN}/api/profile/avatar")"
assert_status "28" "GET" "/api/profile/avatar (after restore)" "${RESTORED_CODE}" "200"
pass "27-28. Backup restoration verified (database + RustFS object restored)"

pass "29. Disposable smoke test complete; cleanup runs on exit"

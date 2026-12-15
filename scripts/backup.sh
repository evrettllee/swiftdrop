#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
ENV_FILE="${ENV_FILE:-${REPO_ROOT}/.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-${REPO_ROOT}/docker-compose.prod.yml}"
COMPOSE_OVERRIDE_FILE="${COMPOSE_OVERRIDE_FILE:-}"

if [ ! -f "${ENV_FILE}" ]; then
  echo "Error: environment file not found: ${ENV_FILE}" >&2
  exit 1
fi
export ENV_FILE

read_env_var() {
  local key="$1"
  local line
  line="$(grep -E "^${key}=" "${ENV_FILE}" | tail -n 1 || true)"
  line="${line#*=}"
  line="${line%$'\r'}"
  line="${line#\"}"
  line="${line%\"}"
  line="${line#\'}"
  line="${line%\'}"
  printf '%s' "${line}"
}

POSTGRES_USER="$(read_env_var POSTGRES_USER)"
POSTGRES_DB="$(read_env_var POSTGRES_DB)"
S3_BUCKET="$(read_env_var S3_BUCKET)"
BACKUP_DIR="$(read_env_var BACKUP_DIR)"
BACKUP_RETENTION_DAYS="$(read_env_var BACKUP_RETENTION_DAYS)"

: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${S3_BUCKET:?S3_BUCKET is required}"

RAW_BACKUP_ROOT="${BACKUP_DIR:-${REPO_ROOT}/backups}"
case "${RAW_BACKUP_ROOT}" in
  /*) BACKUP_ROOT="${RAW_BACKUP_ROOT}" ;;
  *) BACKUP_ROOT="${REPO_ROOT}/${RAW_BACKUP_ROOT#./}" ;;
esac

case "${BACKUP_ROOT}" in
  ""|"/"|"/root"|"/home"|"/etc"|"/var"|"/usr"|"${REPO_ROOT}")
    echo "Error: unsafe BACKUP_DIR value: ${BACKUP_ROOT}" >&2
    exit 1
    ;;
esac

RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
if ! printf '%s' "${RETENTION_DAYS}" | grep -Eq '^[0-9]+$' || [ "${RETENTION_DAYS}" -lt 1 ]; then
  echo "Error: BACKUP_RETENTION_DAYS must be a positive integer" >&2
  exit 1
fi

mkdir -p "${BACKUP_ROOT}"
chmod 700 "${BACKUP_ROOT}"

LOCK_DIR="${BACKUP_ROOT}/.backup.lockdir"
if ! mkdir "${LOCK_DIR}" 2>/dev/null; then
  echo "Error: another backup or restore operation is already in progress (${LOCK_DIR})" >&2
  exit 1
fi

compose() {
  if [ -n "${COMPOSE_OVERRIDE_FILE}" ]; then
    docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" -f "${COMPOSE_OVERRIDE_FILE}" "$@"
  else
    docker compose --env-file "${ENV_FILE}" -f "${COMPOSE_FILE}" "$@"
  fi
}

TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FINAL_DIR="${BACKUP_ROOT}/${TIMESTAMP}"
WORK_DIR="${BACKUP_ROOT}/.tmp-${TIMESTAMP}"
WAS_BACKEND_RUNNING="false"
BACKEND_STOPPED_BY_SCRIPT="false"

if [ -n "$(compose ps --status running -q backend 2>/dev/null || true)" ]; then
  WAS_BACKEND_RUNNING="true"
fi

cleanup() {
  local exit_code="$?"
  if [ "${BACKEND_STOPPED_BY_SCRIPT}" = "true" ] && [ "${WAS_BACKEND_RUNNING}" = "true" ]; then
    echo "Resuming backend service..."
    compose start backend >/dev/null 2>&1 || echo "Warning: failed to resume backend automatically" >&2
  fi
  if [ -d "${WORK_DIR}" ]; then
    rm -rf "${WORK_DIR}"
  fi
  rmdir "${LOCK_DIR}" >/dev/null 2>&1 || true
  exit "${exit_code}"
}
trap cleanup EXIT

mkdir -p "${WORK_DIR}/storage"
chmod 700 "${WORK_DIR}"

if [ "${WAS_BACKEND_RUNNING}" = "true" ]; then
  echo "[1/5] Stopping backend for coordinated maintenance window..."
  compose stop backend
  BACKEND_STOPPED_BY_SCRIPT="true"
else
  echo "[1/5] Backend is already stopped; keeping stopped state."
fi

echo "[2/5] Creating PostgreSQL logical dump (${POSTGRES_DB})..."
compose exec -T postgres pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -Fc --no-owner --no-privileges \
  > "${WORK_DIR}/postgres.dump"

echo "[3/5] Verifying PostgreSQL archive readability..."
compose exec -T postgres pg_restore --list < "${WORK_DIR}/postgres.dump" > "${WORK_DIR}/postgres.toc"
if [ ! -s "${WORK_DIR}/postgres.toc" ]; then
  echo "Error: pg_restore archive table of contents is empty" >&2
  exit 1
fi

echo "[4/5] Syncing RustFS bucket (${S3_BUCKET})..."
compose --profile ops run --rm -T storage-cli sync "rustfs:${S3_BUCKET}" "/backups/.tmp-${TIMESTAMP}/storage"

OBJECT_FILES="$(cd "${WORK_DIR}/storage" && find . -type f | sed 's|^\./||' | sort)"
if [ -z "${OBJECT_FILES}" ]; then
  OBJECT_COUNT=0
else
  OBJECT_COUNT="$(printf '%s\n' "${OBJECT_FILES}" | wc -l | tr -d ' ')"
fi

{
  printf 'OBJECT_COUNT=%s\n' "${OBJECT_COUNT}"
  if [ -n "${OBJECT_FILES}" ]; then
    printf '%s\n' "${OBJECT_FILES}"
  fi
} > "${WORK_DIR}/storage.manifest"

echo "[5/5] Generating integrity checksums..."
(
  cd "${WORK_DIR}"
  find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS
)

mv "${WORK_DIR}" "${FINAL_DIR}"

if [ "${BACKEND_STOPPED_BY_SCRIPT}" = "true" ] && [ "${WAS_BACKEND_RUNNING}" = "true" ]; then
  echo "Resuming backend service..."
  compose start backend
  BACKEND_STOPPED_BY_SCRIPT="false"
fi

echo "Applying retention policy (keep >= 1 newest snapshot and last ${RETENTION_DAYS} days)..."
SNAP_PATTERN='[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z'
LATEST_SNAPSHOT="$(find "${BACKUP_ROOT}" -mindepth 1 -maxdepth 1 -type d -name "${SNAP_PATTERN}" | sort -r | head -n 1 || true)"
while IFS= read -r old_dir; do
  [ -z "${old_dir}" ] && continue
  if [ "${old_dir}" = "${FINAL_DIR}" ] || [ "${old_dir}" = "${LATEST_SNAPSHOT}" ]; then
    continue
  fi
  rm -rf "${old_dir}"
done < <(find "${BACKUP_ROOT}" -mindepth 1 -maxdepth 1 -type d -name "${SNAP_PATTERN}" -mtime "+${RETENTION_DAYS}")

echo "Backup completed: ${FINAL_DIR} (objects: ${OBJECT_COUNT})"

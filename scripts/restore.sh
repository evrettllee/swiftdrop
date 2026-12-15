#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
ENV_FILE="${ENV_FILE:-${REPO_ROOT}/.env.production}"
COMPOSE_FILE="${COMPOSE_FILE:-${REPO_ROOT}/docker-compose.prod.yml}"
COMPOSE_OVERRIDE_FILE="${COMPOSE_OVERRIDE_FILE:-}"

usage() {
  echo "Usage: $0 <backup-directory> [--yes] [--skip-pre-backup]" >&2
  exit 1
}

if [ "$#" -lt 1 ]; then
  usage
fi

TARGET_DIR="$1"
shift
AUTO_CONFIRM="false"
SKIP_PRE_BACKUP="false"

while [ "$#" -gt 0 ]; do
  case "$1" in
    --yes) AUTO_CONFIRM="true" ;;
    --skip-pre-backup) SKIP_PRE_BACKUP="true" ;;
    *) usage ;;
  esac
  shift
done

if [ ! -d "${TARGET_DIR}" ]; then
  echo "Error: backup directory does not exist: ${TARGET_DIR}" >&2
  exit 1
fi

for required in postgres.dump postgres.toc storage.manifest SHA256SUMS; do
  if [ ! -f "${TARGET_DIR}/${required}" ]; then
    echo "Error: missing required backup artifact ${required} in ${TARGET_DIR}" >&2
    exit 1
  fi
done

if [ ! -d "${TARGET_DIR}/storage" ]; then
  echo "Error: missing storage directory in ${TARGET_DIR}" >&2
  exit 1
fi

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

: "${POSTGRES_USER:?POSTGRES_USER is required}"
: "${POSTGRES_DB:?POSTGRES_DB is required}"
: "${S3_BUCKET:?S3_BUCKET is required}"

ABS_TARGET="$(cd "${TARGET_DIR}" && pwd)"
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

mkdir -p "${BACKUP_ROOT}"
ABS_BACKUP_ROOT="$(cd "${BACKUP_ROOT}" && pwd)"

case "${ABS_TARGET}" in
  "${ABS_BACKUP_ROOT}/"*) REL_TARGET="${ABS_TARGET#"${ABS_BACKUP_ROOT}"/}" ;;
  *)
    echo "Error: backup directory must reside under ${ABS_BACKUP_ROOT}" >&2
    exit 1
    ;;
esac

LOCK_DIR="${ABS_BACKUP_ROOT}/.backup.lockdir"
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

PRE_BACKUP_DIR=""
RESTORE_FAILED="true"

cleanup() {
  local exit_code="$?"
  if [ "${RESTORE_FAILED}" = "true" ] && [ "${exit_code}" -ne 0 ]; then
    echo "ERROR: restore did not complete. Backend remains stopped to prevent inconsistent state." >&2
    if [ -n "${PRE_BACKUP_DIR}" ] && [ -d "${PRE_BACKUP_DIR}" ]; then
      echo "Pre-restore safety snapshot preserved at: ${PRE_BACKUP_DIR}" >&2
    fi
  fi
  rmdir "${LOCK_DIR}" >/dev/null 2>&1 || true
  exit "${exit_code}"
}
trap cleanup EXIT

echo "[1/6] Verifying backup SHA256 checksums..."
(cd "${ABS_TARGET}" && sha256sum -c SHA256SUMS)

echo "[2/6] Verifying object manifest..."
DECLARED_COUNT="$(grep -E '^OBJECT_COUNT=[0-9]+$' "${ABS_TARGET}/storage.manifest" | head -n 1 | cut -d '=' -f 2 || true)"
if [ -z "${DECLARED_COUNT}" ]; then
  echo "Error: invalid storage.manifest (missing OBJECT_COUNT)" >&2
  exit 1
fi
ACTUAL_FILES="$(cd "${ABS_TARGET}/storage" && find . -type f | sed 's|^\./||' | sort)"
EXPECTED_FILES="$(tail -n +2 "${ABS_TARGET}/storage.manifest")"
if [ "${ACTUAL_FILES}" != "${EXPECTED_FILES}" ]; then
  echo "Error: storage/ contents do not match storage.manifest (aborting to avoid empty/partial sync)" >&2
  exit 1
fi

echo "[3/6] Verifying PostgreSQL dump archive..."
compose exec -T postgres pg_restore --list < "${ABS_TARGET}/postgres.dump" > /dev/null

if [ "${AUTO_CONFIRM}" != "true" ]; then
  printf 'WARNING: This overwrites database "%s" and bucket "%s" from "%s". Type RESTORE to continue: ' \
    "${POSTGRES_DB}" "${S3_BUCKET}" "${ABS_TARGET}"
  read -r ANSWER
  if [ "${ANSWER}" != "RESTORE" ]; then
    echo "Restore aborted."
    RESTORE_FAILED="false"
    exit 1
  fi
fi

WAS_BACKEND_RUNNING="false"
if [ -n "$(compose ps --status running -q backend 2>/dev/null || true)" ]; then
  WAS_BACKEND_RUNNING="true"
  echo "[4/6] Stopping backend service..."
  compose stop backend
else
  echo "[4/6] Backend is already stopped."
fi

if [ "${SKIP_PRE_BACKUP}" != "true" ]; then
  PRE_TS="$(date -u +%Y%m%dT%H%M%SZ)"
  PRE_BACKUP_DIR="${ABS_BACKUP_ROOT}/pre-restore-${PRE_TS}"
  echo "Creating pre-restore safety snapshot at ${PRE_BACKUP_DIR}..."
  mkdir -p "${PRE_BACKUP_DIR}/storage"
  compose exec -T postgres pg_dump -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" -Fc --no-owner --no-privileges \
    > "${PRE_BACKUP_DIR}/postgres.dump"
  compose exec -T postgres pg_restore --list < "${PRE_BACKUP_DIR}/postgres.dump" > "${PRE_BACKUP_DIR}/postgres.toc"
  compose --profile ops run --rm -T storage-cli sync "rustfs:${S3_BUCKET}" "/backups/pre-restore-${PRE_TS}/storage"
  PRE_OBJ_FILES="$(cd "${PRE_BACKUP_DIR}/storage" && find . -type f | sed 's|^\./||' | sort)"
  PRE_OBJ_COUNT=0
  if [ -n "${PRE_OBJ_FILES}" ]; then
    PRE_OBJ_COUNT="$(printf '%s\n' "${PRE_OBJ_FILES}" | wc -l | tr -d ' ')"
  fi
  {
    printf 'OBJECT_COUNT=%s\n' "${PRE_OBJ_COUNT}"
    if [ -n "${PRE_OBJ_FILES}" ]; then
      printf '%s\n' "${PRE_OBJ_FILES}"
    fi
  } > "${PRE_BACKUP_DIR}/storage.manifest"
  (
    cd "${PRE_BACKUP_DIR}"
    find . -type f ! -name SHA256SUMS -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS
  )
fi

echo "[5/6] Restoring PostgreSQL database..."
compose exec -T postgres pg_restore -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" \
  --clean --if-exists --exit-on-error --no-owner --no-privileges < "${ABS_TARGET}/postgres.dump"

echo "[6/6] Restoring RustFS bucket objects (manifest count: ${DECLARED_COUNT})..."
compose --profile ops run --rm -T -e S3_INIT_ENDPOINT=http://storage:9000 migrator \
  node dist/integrations/storage/scripts/init-bucket.js
compose --profile ops run --rm -T storage-cli sync "/backups/${REL_TARGET}/storage" "rustfs:${S3_BUCKET}"

RESTORE_FAILED="false"
if [ "${WAS_BACKEND_RUNNING}" = "true" ]; then
  echo "Starting backend service..."
  compose start backend
fi

echo "Restore completed successfully from ${ABS_TARGET}"

#!/bin/sh
set -eu

: "${APP_DOMAIN:?APP_DOMAIN is required}"
: "${STORAGE_DOMAIN:?STORAGE_DOMAIN is required}"

CERT_DIR="/etc/letsencrypt/live/${APP_DOMAIN}"
TEMPLATE_DIR="/etc/nginx/site-templates"
TARGET_CONF="/etc/nginx/conf.d/default.conf"
CSP_TEMPLATE="/etc/nginx/snippets/security-headers-csp.conf.template"
CSP_CONF="/etc/nginx/snippets/security-headers-csp.conf"

envsubst '${APP_DOMAIN} ${STORAGE_DOMAIN}' < "${CSP_TEMPLATE}" > "${CSP_CONF}"

if [ -f "${CERT_DIR}/fullchain.pem" ] && [ -f "${CERT_DIR}/privkey.pem" ]; then
  TEMPLATE="${TEMPLATE_DIR}/https.conf.template"
else
  TEMPLATE="${TEMPLATE_DIR}/bootstrap.conf.template"
fi

envsubst '${APP_DOMAIN} ${STORAGE_DOMAIN}' < "${TEMPLATE}" > "${TARGET_CONF}"

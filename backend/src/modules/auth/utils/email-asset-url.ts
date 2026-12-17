import { EMAIL_ASSETS_PUBLIC_PATH } from '../constants/mail.constants';

const HTTPS_PROTOCOL = 'https:';
const LOOPBACK_IPV4_PREFIX = '127.';
const LOCAL_DOMAIN_SUFFIX = '.local';
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '0.0.0.0', '::1', '[::1]']);

function isLocalHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase();

  return (
    LOCAL_HOSTNAMES.has(normalized) ||
    normalized.startsWith(LOOPBACK_IPV4_PREFIX) ||
    normalized.endsWith(LOCAL_DOMAIN_SUFFIX)
  );
}

export function resolvePublicEmailAssetBaseUrl(appUrl?: string): string | undefined {
  if (!appUrl || !URL.canParse(appUrl)) {
    return undefined;
  }

  const parsed = new URL(appUrl);

  if (parsed.protocol !== HTTPS_PROTOCOL || isLocalHostname(parsed.hostname)) {
    return undefined;
  }

  return `${parsed.origin}${EMAIL_ASSETS_PUBLIC_PATH}`;
}

export function buildEmailAssetUrl(
  assetBaseUrl: string | undefined,
  fileName: string,
): string | undefined {
  if (!assetBaseUrl) {
    return undefined;
  }

  return `${assetBaseUrl}/${fileName}`;
}

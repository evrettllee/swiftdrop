const POSITIVE_ROUTE_ID_PATTERN = /^[1-9]\d{0,9}$/;
const MAX_POSTGRES_INT_ID = 2_147_483_647;

export function parsePositiveRouteId(raw: string | undefined): number | null {
  if (raw === undefined || !POSITIVE_ROUTE_ID_PATTERN.test(raw)) {
    return null;
  }

  const parsed = Number(raw);

  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= MAX_POSTGRES_INT_ID
    ? parsed
    : null;
}

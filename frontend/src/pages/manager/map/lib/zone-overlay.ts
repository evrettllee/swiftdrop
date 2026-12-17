export const ZONE_OVERLAY_STATUS = {
  IDLE: 'idle',
  LOADING: 'loading',
  READY: 'ready',
  EMPTY: 'empty',
  PARTIAL: 'partial',
  FAILED: 'failed',
} as const;

export type ZoneOverlayStatusValue = (typeof ZONE_OVERLAY_STATUS)[keyof typeof ZONE_OVERLAY_STATUS];

export function resolveOverlayStatus(
  isEnabled: boolean,
  isListLoading: boolean,
  isListFailed: boolean,
  hasZonesList: boolean,
  activeCount: number,
  renderedCount: number,
  isPolygonsSettled: boolean,
  hasPolygonFailure: boolean,
): ZoneOverlayStatusValue {
  if (!isEnabled) {
    return ZONE_OVERLAY_STATUS.IDLE;
  }

  if (isListLoading) {
    return ZONE_OVERLAY_STATUS.LOADING;
  }

  if (isListFailed && activeCount === 0) {
    return ZONE_OVERLAY_STATUS.FAILED;
  }

  if (hasZonesList && activeCount === 0) {
    return ZONE_OVERLAY_STATUS.EMPTY;
  }

  if (!isPolygonsSettled) {
    return ZONE_OVERLAY_STATUS.LOADING;
  }

  if (hasPolygonFailure) {
    return renderedCount > 0 ? ZONE_OVERLAY_STATUS.PARTIAL : ZONE_OVERLAY_STATUS.FAILED;
  }

  return ZONE_OVERLAY_STATUS.READY;
}

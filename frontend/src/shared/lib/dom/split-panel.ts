export type SplitPanelBounds = {
  readonly defaultWidth: number;
  readonly minWidth: number;
  readonly maxWidth: number;
  readonly minSecondaryWidth: number;
  readonly handleReserve: number;
  readonly step: number;
  readonly fastStep: number;
};

export type ComputedSplitBounds = {
  readonly minWidth: number;
  readonly maxWidth: number;
};

export function computeSplitPanelBounds(
  containerWidth: number | null,
  bounds: SplitPanelBounds,
): ComputedSplitBounds {
  const effectiveMin =
    containerWidth !== null && containerWidth > 0
      ? Math.min(bounds.minWidth, Math.max(0, containerWidth - bounds.handleReserve))
      : bounds.minWidth;
  const maxByContainer =
    containerWidth === null || containerWidth <= 0
      ? bounds.maxWidth
      : Math.max(effectiveMin, containerWidth - bounds.minSecondaryWidth - bounds.handleReserve);
  const maxWidth = Math.min(bounds.maxWidth, maxByContainer);

  return { minWidth: effectiveMin, maxWidth };
}

export function clampSplitPanelWidth(
  width: number,
  containerWidth: number | null,
  bounds: SplitPanelBounds,
): number {
  const safeWidth = Number.isFinite(width) ? Math.round(width) : bounds.defaultWidth;
  const resolved = computeSplitPanelBounds(containerWidth, bounds);

  return Math.min(Math.max(safeWidth, resolved.minWidth), resolved.maxWidth);
}

import { MS_PER_SECOND } from '@/shared/config';

export const MAP_FILTER = {
  FREE: 'free',
  ON_ORDER: 'on_order',
  NO_SIGNAL: 'no_signal',
} as const;

export type MapFilter = (typeof MAP_FILTER)[keyof typeof MAP_FILTER];

export const MAP_FILTER_ORDER: readonly MapFilter[] = [
  MAP_FILTER.FREE,
  MAP_FILTER.ON_ORDER,
  MAP_FILTER.NO_SIGNAL,
];

export const NO_SIGNAL_TICK_MS = 10 * MS_PER_SECOND;

export const COURIER_PARAM = 'courier';

import type { SplitPanelBounds } from '@/shared/lib/dom';

export const DESKTOP_WORKSPACE_MODE = {
  SPLIT: 'split',
  MAP: 'map',
  TABLE: 'table',
} as const;

export type DesktopWorkspaceMode =
  (typeof DESKTOP_WORKSPACE_MODE)[keyof typeof DESKTOP_WORKSPACE_MODE];

export const MOBILE_WORKSPACE_MODE = {
  MAP: 'map',
  LIST: 'list',
} as const;

export type MobileWorkspaceMode =
  (typeof MOBILE_WORKSPACE_MODE)[keyof typeof MOBILE_WORKSPACE_MODE];

export const SPLIT_PANEL_WIDTH = {
  DEFAULT: 380,
  MIN: 320,
  MAX: 560,
  STEP: 16,
  FAST_STEP: 48,
  MIN_MAP: 420,
  HANDLE_RESERVE: 16,
} as const;

export const MAP_SPLIT_BOUNDS: SplitPanelBounds = {
  defaultWidth: SPLIT_PANEL_WIDTH.DEFAULT,
  minWidth: SPLIT_PANEL_WIDTH.MIN,
  maxWidth: SPLIT_PANEL_WIDTH.MAX,
  minSecondaryWidth: SPLIT_PANEL_WIDTH.MIN_MAP,
  handleReserve: SPLIT_PANEL_WIDTH.HANDLE_RESERVE,
  step: SPLIT_PANEL_WIDTH.STEP,
  fastStep: SPLIT_PANEL_WIDTH.FAST_STEP,
};

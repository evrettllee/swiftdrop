import { z } from 'zod';
import type { MapCamera } from '@/shared/ui/route-map';
import {
  DESKTOP_WORKSPACE_MODE,
  type DesktopWorkspaceMode,
  MOBILE_WORKSPACE_MODE,
  type MobileWorkspaceMode,
  SPLIT_PANEL_WIDTH,
} from '../config/map';

const STORAGE_PREFIX = 'swiftdrop:manager-couriers-workspace:v1:';
const MIN_LATITUDE = -90;
const MAX_LATITUDE = 90;
const MIN_LONGITUDE = -180;
const MAX_LONGITUDE = 180;
const MIN_ZOOM = 1;
const MAX_ZOOM = 22;

const cameraSchema = z.object({
  center: z.object({
    latitude: z.number().finite().min(MIN_LATITUDE).max(MAX_LATITUDE),
    longitude: z.number().finite().min(MIN_LONGITUDE).max(MAX_LONGITUDE),
  }),
  zoom: z.number().finite().min(MIN_ZOOM).max(MAX_ZOOM),
});

const preferencesSchema = z.object({
  desktopMode: z.enum(DESKTOP_WORKSPACE_MODE).optional(),
  mobileMode: z.enum(MOBILE_WORKSPACE_MODE).optional(),
  panelWidth: z.number().finite().optional(),
  camera: cameraSchema.nullable().optional(),
});

export type WorkspacePreferences = {
  desktopMode: DesktopWorkspaceMode;
  mobileMode: MobileWorkspaceMode;
  panelWidth: number;
  camera: MapCamera | null;
};

export const DEFAULT_WORKSPACE_PREFERENCES: WorkspacePreferences = {
  desktopMode: DESKTOP_WORKSPACE_MODE.SPLIT,
  mobileMode: MOBILE_WORKSPACE_MODE.MAP,
  panelWidth: SPLIT_PANEL_WIDTH.DEFAULT,
  camera: null,
};

export function workspacePreferencesKey(userId: number): string {
  return `${STORAGE_PREFIX}${userId}`;
}

export function clampSplitPanelWidth(width: number, containerWidth: number | null = null): number {
  const safeWidth = Number.isFinite(width) ? Math.round(width) : SPLIT_PANEL_WIDTH.DEFAULT;
  const maxByContainer =
    containerWidth === null || containerWidth <= 0
      ? SPLIT_PANEL_WIDTH.MAX
      : Math.max(
          SPLIT_PANEL_WIDTH.MIN,
          containerWidth - SPLIT_PANEL_WIDTH.MIN_MAP - SPLIT_PANEL_WIDTH.HANDLE_RESERVE,
        );
  const maxAllowed = Math.min(SPLIT_PANEL_WIDTH.MAX, maxByContainer);

  return Math.min(Math.max(safeWidth, SPLIT_PANEL_WIDTH.MIN), maxAllowed);
}

export function parseWorkspacePreferences(raw: string | null): WorkspacePreferences {
  if (raw === null || raw.trim() === '') {
    return DEFAULT_WORKSPACE_PREFERENCES;
  }

  try {
    const parsed = preferencesSchema.safeParse(JSON.parse(raw));

    if (!parsed.success) {
      return DEFAULT_WORKSPACE_PREFERENCES;
    }

    return {
      desktopMode: parsed.data.desktopMode ?? DEFAULT_WORKSPACE_PREFERENCES.desktopMode,
      mobileMode: parsed.data.mobileMode ?? DEFAULT_WORKSPACE_PREFERENCES.mobileMode,
      panelWidth: clampSplitPanelWidth(
        parsed.data.panelWidth ?? DEFAULT_WORKSPACE_PREFERENCES.panelWidth,
      ),
      camera: parsed.data.camera ?? null,
    };
  } catch {
    return DEFAULT_WORKSPACE_PREFERENCES;
  }
}

export function readWorkspacePreferences(userId: number | null): WorkspacePreferences {
  if (userId === null || typeof window === 'undefined') {
    return DEFAULT_WORKSPACE_PREFERENCES;
  }

  try {
    return parseWorkspacePreferences(window.localStorage.getItem(workspacePreferencesKey(userId)));
  } catch {
    return DEFAULT_WORKSPACE_PREFERENCES;
  }
}

export function writeWorkspacePreferences(
  userId: number | null,
  preferences: WorkspacePreferences,
): void {
  if (userId === null || typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(workspacePreferencesKey(userId), JSON.stringify(preferences));
  } catch {
    return;
  }
}

export function resolveMobileModeOnEnter(desktopMode: DesktopWorkspaceMode): MobileWorkspaceMode {
  return desktopMode === DESKTOP_WORKSPACE_MODE.TABLE
    ? MOBILE_WORKSPACE_MODE.LIST
    : MOBILE_WORKSPACE_MODE.MAP;
}

export function resolveDesktopModeOnEnter(
  mobileMode: MobileWorkspaceMode,
  savedDesktopMode: DesktopWorkspaceMode,
): DesktopWorkspaceMode {
  if (mobileMode === MOBILE_WORKSPACE_MODE.LIST) {
    return DESKTOP_WORKSPACE_MODE.TABLE;
  }

  return savedDesktopMode === DESKTOP_WORKSPACE_MODE.TABLE
    ? DESKTOP_WORKSPACE_MODE.SPLIT
    : savedDesktopMode;
}

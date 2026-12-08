import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuthStore } from '@/shared/session';
import type { MapCamera } from '@/shared/ui/route-map';
import type { DesktopWorkspaceMode, MobileWorkspaceMode } from '../config/map';
import {
  clampSplitPanelWidth,
  DEFAULT_WORKSPACE_PREFERENCES,
  readWorkspacePreferences,
  resolveDesktopModeOnEnter,
  resolveMobileModeOnEnter,
  type WorkspacePreferences,
  writeWorkspacePreferences,
} from '../lib/workspace-preferences';

function syncModeForBreakpoint(
  current: WorkspacePreferences,
  isDesktop: boolean,
): WorkspacePreferences {
  return isDesktop
    ? {
        ...current,
        desktopMode: resolveDesktopModeOnEnter(current.mobileMode, current.desktopMode),
      }
    : { ...current, mobileMode: resolveMobileModeOnEnter(current.desktopMode) };
}

export function useWorkspacePreferences(isDesktop: boolean) {
  const userId = useAuthStore((state) => state.user?.userId ?? null);
  const [ownerId, setOwnerId] = useState<number | null>(userId);
  const [prefs, setPrefs] = useState<WorkspacePreferences>(() => readWorkspacePreferences(userId));
  const prevDesktopRef = useRef(isDesktop);

  if (ownerId !== userId) {
    setOwnerId(userId);
    setPrefs(readWorkspacePreferences(userId));
  }

  const updatePrefs = useCallback(
    (updater: (current: WorkspacePreferences) => WorkspacePreferences) => {
      setPrefs((current) => {
        const next = updater(current);
        writeWorkspacePreferences(userId, next);

        return next;
      });
    },
    [userId],
  );

  useEffect(() => {
    if (prevDesktopRef.current === isDesktop) {
      return;
    }

    prevDesktopRef.current = isDesktop;
    updatePrefs((current) => syncModeForBreakpoint(current, isDesktop));
  }, [isDesktop, updatePrefs]);

  const setters = useMemo(
    () => ({
      setDesktopMode: (desktopMode: DesktopWorkspaceMode) =>
        updatePrefs((current) => ({ ...current, desktopMode })),
      setMobileMode: (mobileMode: MobileWorkspaceMode) =>
        updatePrefs((current) => ({ ...current, mobileMode })),
      setPanelWidth: (panelWidth: number, containerWidth: number | null = null) =>
        updatePrefs((current) => ({
          ...current,
          panelWidth: clampSplitPanelWidth(panelWidth, containerWidth),
        })),
      setCamera: (camera: MapCamera) => updatePrefs((current) => ({ ...current, camera })),
    }),
    [updatePrefs],
  );

  return {
    prefs: userId === null ? DEFAULT_WORKSPACE_PREFERENCES : prefs,
    ...setters,
  };
}

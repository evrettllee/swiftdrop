import { useCallback, useState } from 'react';
import { z } from 'zod';
import { clampSplitPanelWidth } from '@/shared/lib/dom';
import { useAuthStore } from '@/shared/session';
import { SUPPORT_SPLIT_BOUNDS, SUPPORT_SPLIT_PANEL_WIDTH } from '../config/workspace';

const STORAGE_PREFIX = 'swiftdrop:manager-support-workspace:v1:';

const preferencesSchema = z.object({
  panelWidth: z.number().finite().optional(),
});

export type SupportWorkspacePreferences = {
  panelWidth: number;
};

export const DEFAULT_SUPPORT_WORKSPACE_PREFERENCES: SupportWorkspacePreferences = {
  panelWidth: SUPPORT_SPLIT_PANEL_WIDTH.DEFAULT,
};

export function supportWorkspacePreferencesKey(userId: number): string {
  return `${STORAGE_PREFIX}${userId}`;
}

export function clampSupportSplitWidth(
  width: number,
  containerWidth: number | null = null,
): number {
  return clampSplitPanelWidth(width, containerWidth, SUPPORT_SPLIT_BOUNDS);
}

export function parseSupportWorkspacePreferences(raw: string | null): SupportWorkspacePreferences {
  if (raw === null || raw.trim() === '') {
    return DEFAULT_SUPPORT_WORKSPACE_PREFERENCES;
  }

  try {
    const parsed = preferencesSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      return DEFAULT_SUPPORT_WORKSPACE_PREFERENCES;
    }

    return {
      panelWidth: clampSupportSplitWidth(
        parsed.data.panelWidth ?? DEFAULT_SUPPORT_WORKSPACE_PREFERENCES.panelWidth,
      ),
    };
  } catch {
    return DEFAULT_SUPPORT_WORKSPACE_PREFERENCES;
  }
}

export function readSupportWorkspacePreferences(
  userId: number | null,
): SupportWorkspacePreferences {
  if (userId === null || typeof window === 'undefined') {
    return DEFAULT_SUPPORT_WORKSPACE_PREFERENCES;
  }

  try {
    return parseSupportWorkspacePreferences(
      window.localStorage.getItem(supportWorkspacePreferencesKey(userId)),
    );
  } catch {
    return DEFAULT_SUPPORT_WORKSPACE_PREFERENCES;
  }
}

export function writeSupportWorkspacePreferences(
  userId: number | null,
  preferences: SupportWorkspacePreferences,
): void {
  if (userId === null || typeof window === 'undefined') {
    return;
  }

  try {
    window.localStorage.setItem(
      supportWorkspacePreferencesKey(userId),
      JSON.stringify(preferences),
    );
  } catch {
    return;
  }
}

export function useSupportWorkspacePreferences() {
  const userId = useAuthStore((state) => state.user?.userId ?? null);
  const [ownerId, setOwnerId] = useState<number | null>(userId);
  const [prefs, setPrefs] = useState<SupportWorkspacePreferences>(() =>
    readSupportWorkspacePreferences(userId),
  );

  if (ownerId !== userId) {
    setOwnerId(userId);
    setPrefs(readSupportWorkspacePreferences(userId));
  }

  const setPanelWidth = useCallback(
    (panelWidth: number, containerWidth: number | null = null) => {
      setPrefs(() => {
        const next: SupportWorkspacePreferences = {
          panelWidth: clampSupportSplitWidth(panelWidth, containerWidth),
        };
        writeSupportWorkspacePreferences(userId, next);
        return next;
      });
    },
    [userId],
  );

  return {
    panelWidth:
      userId === null ? DEFAULT_SUPPORT_WORKSPACE_PREFERENCES.panelWidth : prefs.panelWidth,
    setPanelWidth,
  };
}

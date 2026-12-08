import { expect, test } from '@playwright/test';
import { DESKTOP_WORKSPACE_MODE, MOBILE_WORKSPACE_MODE, SPLIT_PANEL_WIDTH } from '../config/map';
import {
  clampSplitPanelWidth,
  DEFAULT_WORKSPACE_PREFERENCES,
  parseWorkspacePreferences,
  resolveDesktopModeOnEnter,
  resolveMobileModeOnEnter,
  workspacePreferencesKey,
} from './workspace-preferences';

test('should return defaults when stored workspace preferences are missing or malformed', () => {
  expect(parseWorkspacePreferences(null)).toEqual(DEFAULT_WORKSPACE_PREFERENCES);
  expect(parseWorkspacePreferences('')).toEqual(DEFAULT_WORKSPACE_PREFERENCES);
  expect(parseWorkspacePreferences('{invalid')).toEqual(DEFAULT_WORKSPACE_PREFERENCES);
  expect(
    parseWorkspacePreferences(
      JSON.stringify({
        desktopMode: 'invalid',
        mobileMode: 'other',
        panelWidth: -20,
        camera: { zoom: 99 },
      }),
    ),
  ).toEqual(DEFAULT_WORKSPACE_PREFERENCES);
});

test('should restore valid workspace modes, clamped width, and validated camera', () => {
  const camera = { center: { latitude: 53.9, longitude: 27.55 }, zoom: 14 };
  const raw = JSON.stringify({
    desktopMode: DESKTOP_WORKSPACE_MODE.TABLE,
    mobileMode: MOBILE_WORKSPACE_MODE.LIST,
    panelWidth: 900,
    camera,
  });

  expect(parseWorkspacePreferences(raw)).toEqual({
    desktopMode: DESKTOP_WORKSPACE_MODE.TABLE,
    mobileMode: MOBILE_WORKSPACE_MODE.LIST,
    panelWidth: SPLIT_PANEL_WIDTH.MAX,
    camera,
  });
});

test('should clamp split panel width to available container width', () => {
  expect(clampSplitPanelWidth(200, 1200)).toBe(SPLIT_PANEL_WIDTH.MIN);
  expect(clampSplitPanelWidth(600, 900)).toBe(
    Math.max(
      SPLIT_PANEL_WIDTH.MIN,
      900 - SPLIT_PANEL_WIDTH.MIN_MAP - SPLIT_PANEL_WIDTH.HANDLE_RESERVE,
    ),
  );
  expect(clampSplitPanelWidth(Number.NaN, 1200)).toBe(SPLIT_PANEL_WIDTH.DEFAULT);
});

test('should map modes consistently between desktop and mobile breakpoints without overwriting saved split or map mode', () => {
  expect(resolveMobileModeOnEnter(DESKTOP_WORKSPACE_MODE.SPLIT)).toBe(MOBILE_WORKSPACE_MODE.MAP);
  expect(resolveMobileModeOnEnter(DESKTOP_WORKSPACE_MODE.MAP)).toBe(MOBILE_WORKSPACE_MODE.MAP);
  expect(resolveMobileModeOnEnter(DESKTOP_WORKSPACE_MODE.TABLE)).toBe(MOBILE_WORKSPACE_MODE.LIST);

  expect(resolveDesktopModeOnEnter(MOBILE_WORKSPACE_MODE.LIST, DESKTOP_WORKSPACE_MODE.SPLIT)).toBe(
    DESKTOP_WORKSPACE_MODE.TABLE,
  );
  expect(resolveDesktopModeOnEnter(MOBILE_WORKSPACE_MODE.MAP, DESKTOP_WORKSPACE_MODE.MAP)).toBe(
    DESKTOP_WORKSPACE_MODE.MAP,
  );
  expect(resolveDesktopModeOnEnter(MOBILE_WORKSPACE_MODE.MAP, DESKTOP_WORKSPACE_MODE.TABLE)).toBe(
    DESKTOP_WORKSPACE_MODE.SPLIT,
  );
});

test('should scope preference storage keys per user id', () => {
  expect(workspacePreferencesKey(10)).not.toBe(workspacePreferencesKey(25));
});

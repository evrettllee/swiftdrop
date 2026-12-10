import { expect, test } from '@playwright/test';
import { SUPPORT_SPLIT_PANEL_WIDTH } from '../config/workspace';
import {
  clampSupportSplitWidth,
  DEFAULT_SUPPORT_WORKSPACE_PREFERENCES,
  parseSupportWorkspacePreferences,
  supportWorkspacePreferencesKey,
} from './support-workspace-preferences';

test('should return default support workspace preferences when storage is missing or malformed', () => {
  expect(parseSupportWorkspacePreferences(null)).toEqual(DEFAULT_SUPPORT_WORKSPACE_PREFERENCES);
  expect(parseSupportWorkspacePreferences('')).toEqual(DEFAULT_SUPPORT_WORKSPACE_PREFERENCES);
  expect(parseSupportWorkspacePreferences('{bad')).toEqual(DEFAULT_SUPPORT_WORKSPACE_PREFERENCES);
  expect(parseSupportWorkspacePreferences(JSON.stringify({ panelWidth: 'wide' }))).toEqual(
    DEFAULT_SUPPORT_WORKSPACE_PREFERENCES,
  );
});

test('should restore and clamp support queue panel width without corrupting defaults', () => {
  expect(parseSupportWorkspacePreferences(JSON.stringify({ panelWidth: 480 }))).toEqual({
    panelWidth: 480,
  });
  expect(parseSupportWorkspacePreferences(JSON.stringify({ panelWidth: 999 }))).toEqual({
    panelWidth: SUPPORT_SPLIT_PANEL_WIDTH.MAX,
  });
  expect(parseSupportWorkspacePreferences(JSON.stringify({ panelWidth: 100 }))).toEqual({
    panelWidth: SUPPORT_SPLIT_PANEL_WIDTH.MIN,
  });
  expect(clampSupportSplitWidth(540, 860)).toBe(432);
});

test('should isolate support workspace storage keys per user id', () => {
  expect(supportWorkspacePreferencesKey(10)).not.toBe(supportWorkspacePreferencesKey(25));
  expect(supportWorkspacePreferencesKey(10)).toContain('manager-support-workspace');
});

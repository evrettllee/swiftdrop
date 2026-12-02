import { expect, test } from '@playwright/test';
import { MAP_CLASS, MAP_PLACED_CLASS, POSITION_MARKER_SIZE } from './map';

test('should isolate map frame stacking context so map overlays stay inside the map', () => {
  expect(MAP_PLACED_CLASS.split(' ')).toContain('isolate');
});

test('should define expected position marker classes and dimensions', () => {
  expect(MAP_CLASS.POSITION).toBe('position-marker');
  expect(MAP_CLASS.POSITION_DOT).toBe('position-marker__dot');
  expect(MAP_CLASS.POSITION_PULSE).toBe('position-marker__pulse');
  expect(MAP_CLASS.POSITION_PULSE_LATE).toBe('position-marker__pulse--late');
  expect(POSITION_MARKER_SIZE).toBe(16);
});

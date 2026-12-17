import { expect, test } from '@playwright/test';
import { computeMarkerFitPadding, resolveMarkerTagDirections } from './route-bounds';

test('should keep generous marker fit padding on narrow mobile map containers', () => {
  expect(computeMarkerFitPadding({ x: 256, y: 260 })).toEqual({
    side: 76,
    top: 72,
    bottom: 41,
  });

  expect(computeMarkerFitPadding({ x: 256, y: 200 })).toEqual({
    side: 76,
    top: 60,
    bottom: 32,
  });
});

test('should clamp minimum horizontal and vertical marker padding on tiny containers', () => {
  expect(computeMarkerFitPadding({ x: 160, y: 140 })).toEqual({
    side: 48,
    top: 48,
    bottom: 24,
  });
});

test('should cap marker padding cleanly on desktop maps', () => {
  expect(computeMarkerFitPadding({ x: 640, y: 560 })).toEqual({
    side: 76,
    top: 72,
    bottom: 44,
  });
});

test('should flip lower marker tag below when pickup and delivery callouts would overlap', () => {
  expect(resolveMarkerTagDirections({ x: 155, y: 122 }, { x: 100, y: 100 }, 260)).toEqual({
    pickup: 'bottom',
    delivery: 'top',
  });
  expect(resolveMarkerTagDirections({ x: 80, y: 100 }, { x: 320, y: 110 }, 560)).toEqual({
    pickup: 'top',
    delivery: 'top',
  });
});

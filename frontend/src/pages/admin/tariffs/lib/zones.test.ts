import { expect, test } from '@playwright/test';
import { activeZoneNames, zonesText } from './zones';

const zone = (name: string, isActive: boolean, zoneId = 1) => ({ zoneId, name, isActive });

test('should list active, mixed, and inactive zones with disabled markers', () => {
  expect(zonesText([zone('Минск', true, 1), zone('Центр', true, 2)], false)).toBe('Минск, Центр');
  expect(zonesText([zone('Минск', true, 1), zone('Центр', false, 2)], false)).toBe(
    'Минск, Центр (выкл.)',
  );
  expect(zonesText([zone('Минск', false, 1), zone('Центр', false, 2)], false)).toBe(
    'Минск (выкл.), Центр (выкл.)',
  );
});

test('should format empty and mobile zone strings without dropping inactive zones', () => {
  expect(zonesText([], false)).toBe('Нет зон');
  expect(zonesText([], true)).toBe('Зоны: нет');
  expect(zonesText([zone('Минск', true, 1)], true)).toBe('Зоны: Минск');
  expect(zonesText([zone('Заславль', false, 1)], true)).toBe('Зоны: Заславль (выкл.)');
  expect(zonesText([zone('Минск', true, 1), zone('Заславль', false, 2)], true)).toBe(
    'Зоны: Минск, Заславль (выкл.)',
  );
});

test('should return only active zone names for deactivation warnings', () => {
  expect(activeZoneNames([zone('Минск', false, 1), zone('Центр', true, 2)])).toBe('«Центр»');
  expect(activeZoneNames([zone('Минск', false, 1)])).toBe('');
});

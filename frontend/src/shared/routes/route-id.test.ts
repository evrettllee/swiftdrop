import { expect, test } from '@playwright/test';
import { parsePositiveRouteId } from './route-id';

test('should accept positive PostgreSQL integer identifiers', () => {
  expect(parsePositiveRouteId('1')).toBe(1);
  expect(parsePositiveRouteId('42')).toBe(42);
  expect(parsePositiveRouteId('2147483647')).toBe(2_147_483_647);
});

test('should reject malformed, non-positive, fractional and unsafe identifiers', () => {
  const invalidValues = [
    undefined,
    '',
    ' ',
    'new',
    'abc',
    '1abc',
    '0',
    '01',
    '-1',
    '+1',
    '1.5',
    '1.',
    '1e2',
    ' 42 ',
    '2147483648',
    '9007199254740992',
    '9007199254740993',
    '9999999999',
  ];

  for (const value of invalidValues) {
    expect(parsePositiveRouteId(value)).toBeNull();
  }
});

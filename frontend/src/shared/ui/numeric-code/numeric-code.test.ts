import { expect, test } from '@playwright/test';
import { pasteIntoNumericCode, toNumericCode } from './numeric-code';

test('should keep only digits up to the requested code length', () => {
  expect(toNumericCode('12a3-4b567', 6)).toBe('123456');
  expect(toNumericCode('98x765', 4)).toBe('9876');
});

test('should insert pasted digits at the selected range before truncating', () => {
  expect(pasteIntoNumericCode('12', '34a56', 2, 2, 6)).toBe('123456');
  expect(pasteIntoNumericCode('1994', '23', 1, 3, 4)).toBe('1234');
  expect(pasteIntoNumericCode('', ' 12-34 56 ', 0, 0, 6)).toBe('123456');
});

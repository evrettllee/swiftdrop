import { maskEmail } from './mask-email';

describe('maskEmail', () => {
  it('should keep first and last character of local part when length is at least 4', () => {
    expect(maskEmail('maria@gmail.com')).toBe('m***a@gmail.com');
    expect(maskEmail('ivan.petrov@yandex.ru')).toBe('i***v@yandex.ru');
  });

  it('should reveal only first character for 2 or 3 character local parts', () => {
    expect(maskEmail('ab@example.com')).toBe('a***@example.com');
    expect(maskEmail('abc@example.com')).toBe('a***@example.com');
  });

  it('should fully mask single-character local parts', () => {
    expect(maskEmail('a@example.com')).toBe('***@example.com');
  });

  it('should trim whitespace and fall back to mask for malformed input', () => {
    expect(maskEmail('  maria@gmail.com  ')).toBe('m***a@gmail.com');
    expect(maskEmail('not-an-email')).toBe('***');
    expect(maskEmail('@example.com')).toBe('***');
    expect(maskEmail('user@')).toBe('***');
  });
});

import { expect, test } from '@playwright/test';
import { SCROLL_LOCK_OVERFLOW } from '@/shared/config';
import { createBodyScrollLockManager, type ScrollLockTarget } from './body-scroll-lock';

function createTarget(initialOverflow = ''): ScrollLockTarget {
  return { style: { overflow: initialOverflow } };
}

test('should preserve body scroll lock until all nested locks release', () => {
  const manager = createBodyScrollLockManager();
  const target = createTarget('auto');

  const releaseOuter = manager.acquire(target);
  expect(target.style.overflow).toBe(SCROLL_LOCK_OVERFLOW);

  const releaseInner = manager.acquire(target);
  expect(target.style.overflow).toBe(SCROLL_LOCK_OVERFLOW);

  releaseInner();
  expect(target.style.overflow).toBe(SCROLL_LOCK_OVERFLOW);

  releaseOuter();
  expect(target.style.overflow).toBe('auto');
});

test('should keep scroll locked if outer lock releases before inner and ignore duplicate releases', () => {
  const manager = createBodyScrollLockManager();
  const target = createTarget('');

  const releaseOuter = manager.acquire(target);
  const releaseInner = manager.acquire(target);

  releaseOuter();
  releaseOuter();
  expect(target.style.overflow).toBe(SCROLL_LOCK_OVERFLOW);

  releaseInner();
  expect(target.style.overflow).toBe('');
});

import { expect, test } from '@playwright/test';
import { claimQuickViewSlot, releaseQuickViewSlot } from './quick-view-singleton';

test('should close the previously active quick view when another claims the slot', () => {
  let firstClosed = 0;
  let secondClosed = 0;
  const closeFirst = () => {
    firstClosed += 1;
  };
  const closeSecond = () => {
    secondClosed += 1;
  };

  claimQuickViewSlot(closeFirst);
  expect(firstClosed).toBe(0);

  claimQuickViewSlot(closeSecond);
  expect(firstClosed).toBe(1);
  expect(secondClosed).toBe(0);

  releaseQuickViewSlot(closeFirst);
  claimQuickViewSlot(closeSecond);
  expect(secondClosed).toBe(0);

  releaseQuickViewSlot(closeSecond);
});

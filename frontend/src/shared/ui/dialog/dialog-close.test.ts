import { expect, test } from '@playwright/test';
import { shouldHandleNativeDialogClose } from './useModalDialog';

test('should ignore stale native close event when dialog is open again', () => {
  expect(shouldHandleNativeDialogClose(true, true, true)).toBe(false);
});

test('should ignore redundant native close event when dialog is already closed in state', () => {
  expect(shouldHandleNativeDialogClose(true, false, false)).toBe(false);
});

test('should ignore native close event from nested target', () => {
  expect(shouldHandleNativeDialogClose(false, true, false)).toBe(false);
});

test('should handle native close event when browser closed an open dialog', () => {
  expect(shouldHandleNativeDialogClose(true, true, false)).toBe(true);
});

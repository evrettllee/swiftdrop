export const TOOLTIP_OPEN_DELAY_MS = 350;
export const TOOLTIP_CLOSE_DELAY_MS = 120;
export const TEXT_TOOLTIP_PANEL_CLASS =
  'fixed z-50 max-w-[min(26rem,calc(100vw-1rem))] rounded-md border border-border-elevated bg-surface-elevated px-3 py-2 text-start text-small leading-snug font-normal whitespace-normal break-words text-fg shadow-lg [overflow-wrap:anywhere] transition-opacity duration-150 ease-in-out motion-reduce:transition-none';

const TOUCH_POINTER_TYPE = 'touch';
const OVERFLOW_TOLERANCE_PX = 1;

export function isNonTouchPointer(pointerType: string): boolean {
  return pointerType !== TOUCH_POINTER_TYPE;
}

export function isTextOverflowing(element: Element, isMultiline: boolean): boolean {
  const horizontal = element.scrollWidth > element.clientWidth + OVERFLOW_TOLERANCE_PX;

  if (!isMultiline) {
    return horizontal;
  }

  return horizontal || element.scrollHeight > element.clientHeight + OVERFLOW_TOLERANCE_PX;
}

export function isSelectLabelOverflowing(select: HTMLSelectElement, text: string): boolean {
  if (typeof document === 'undefined' || text === '') {
    return false;
  }

  const styles = window.getComputedStyle(select);
  const paddingLeft = Number.parseFloat(styles.paddingLeft) || 0;
  const paddingRight = Number.parseFloat(styles.paddingRight) || 0;
  const availableWidth = select.clientWidth - paddingLeft - paddingRight;

  if (availableWidth <= 0) {
    return false;
  }

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');

  if (context === null) {
    return false;
  }

  context.font = `${styles.fontWeight} ${styles.fontSize} ${styles.fontFamily}`;

  return context.measureText(text).width > availableWidth + OVERFLOW_TOLERANCE_PX;
}

export function isFocusVisibleElement(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }

  try {
    return target.matches(':focus-visible');
  } catch {
    return true;
  }
}

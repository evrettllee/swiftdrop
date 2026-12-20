import { type RefObject, useEffect } from 'react';
import { DOM_EVENT, ESCAPE_KEY } from '@/shared/config';
import { isFocusVisibleElement } from './overflow';

const INTERACTIVE_SELECTOR = 'a, button, select, summary, [tabindex]:not([tabindex="-1"])';
const ACTION_KEYS = new Set(['Enter', ' ']);
const TAB_KEY = 'Tab';

let navSubscribers = 0;
let isTabNavigation = false;

function handleNavKeyDown(event: KeyboardEvent): void {
  if (event.key === TAB_KEY) {
    isTabNavigation = true;
  } else if (ACTION_KEYS.has(event.key) || event.key === ESCAPE_KEY) {
    isTabNavigation = false;
  }
}

function handleNavPointerDown(): void {
  isTabNavigation = false;
}

function retainTabTracker(): () => void {
  if (navSubscribers === 0 && typeof document !== 'undefined') {
    document.addEventListener(DOM_EVENT.KEY_DOWN, handleNavKeyDown, true);
    document.addEventListener('pointerdown', handleNavPointerDown, true);
  }
  navSubscribers += 1;

  return () => {
    navSubscribers -= 1;
    if (navSubscribers === 0 && typeof document !== 'undefined') {
      document.removeEventListener(DOM_EVENT.KEY_DOWN, handleNavKeyDown, true);
      document.removeEventListener('pointerdown', handleNavPointerDown, true);
      isTabNavigation = false;
    }
  };
}

export function useTooltipEscape(isOpen: boolean, closeNow: () => void): void {
  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    function handleEscape(event: KeyboardEvent): void {
      if (event.key === ESCAPE_KEY) {
        event.preventDefault();
        event.stopPropagation();
        closeNow();
      }
    }

    document.addEventListener(DOM_EVENT.KEY_DOWN, handleEscape, true);

    return () => document.removeEventListener(DOM_EVENT.KEY_DOWN, handleEscape, true);
  }, [closeNow, isOpen]);
}

export function useInteractiveAncestor<T extends HTMLElement>(
  triggerRef: RefObject<T | null>,
  openIfOverflowing: () => void,
  closeNow: () => void,
): void {
  useEffect(() => {
    const ancestor = triggerRef.current?.closest(INTERACTIVE_SELECTOR);

    if (!(ancestor instanceof HTMLElement)) {
      return undefined;
    }

    const releaseTracker = retainTabTracker();
    const handleFocusIn = (event: FocusEvent): void => {
      if (isTabNavigation && isFocusVisibleElement(event.target)) {
        openIfOverflowing();
      }
    };
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (ACTION_KEYS.has(event.key)) {
        isTabNavigation = false;
        closeNow();
      }
    };

    ancestor.addEventListener('focusin', handleFocusIn);
    ancestor.addEventListener('focusout', closeNow);
    ancestor.addEventListener('pointerdown', closeNow);
    ancestor.addEventListener(DOM_EVENT.KEY_DOWN, handleKeyDown);

    return () => {
      releaseTracker();
      ancestor.removeEventListener('focusin', handleFocusIn);
      ancestor.removeEventListener('focusout', closeNow);
      ancestor.removeEventListener('pointerdown', closeNow);
      ancestor.removeEventListener(DOM_EVENT.KEY_DOWN, handleKeyDown);
    };
  }, [closeNow, openIfOverflowing, triggerRef]);
}

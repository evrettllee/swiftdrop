import { create } from 'zustand';
import { getApiErrorMessage } from '@/shared/api';
import { AUTH_STATUS, useAuthStore } from '@/shared/session';
import { LOGOUT_CONFIRM_TEXTS } from '../config/texts';

type LogoutConfirmState = {
  isOpen: boolean;
  isPending: boolean;
  error: string | null;
  triggerElement: HTMLElement | null;
  open: (trigger?: HTMLElement | null) => void;
  close: () => void;
  confirm: () => Promise<void>;
  reset: () => void;
};

const INITIAL_STATE = {
  isOpen: false,
  isPending: false,
  error: null,
  triggerElement: null,
} as const;

function restoreFocus(element: HTMLElement | null): void {
  if (element !== null && element.isConnected && typeof requestAnimationFrame !== 'undefined') {
    requestAnimationFrame(() => {
      if (element.isConnected) {
        element.focus();
      }
    });
  }
}

export const useLogoutConfirmStore = create<LogoutConfirmState>()((set, get) => ({
  ...INITIAL_STATE,

  open: (trigger = null) => {
    const { isOpen, isPending } = get();
    if (isOpen || isPending) {
      return;
    }

    const activeTrigger =
      trigger ??
      (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null);

    set({
      isOpen: true,
      isPending: false,
      error: null,
      triggerElement: activeTrigger,
    });
  },

  close: () => {
    const { isOpen, isPending, triggerElement } = get();
    if (!isOpen || isPending) {
      return;
    }

    set(INITIAL_STATE);
    restoreFocus(triggerElement);
  },

  confirm: async () => {
    if (get().isPending) {
      return;
    }

    set({ isPending: true, error: null });

    try {
      await useAuthStore.getState().signOut();
      set(INITIAL_STATE);
    } catch (error) {
      set({
        isPending: false,
        error: getApiErrorMessage(error, LOGOUT_CONFIRM_TEXTS.ERROR_FALLBACK),
      });
    }
  },

  reset: () => set(INITIAL_STATE),
}));

useAuthStore.subscribe((state, previous) => {
  if (
    state.sessionEpoch !== previous.sessionEpoch ||
    state.status === AUTH_STATUS.GUEST ||
    (previous.user !== null && state.user !== null && previous.user.userId !== state.user.userId)
  ) {
    useLogoutConfirmStore.getState().reset();
  }
});

export function openLogoutConfirm(trigger?: HTMLElement | null): void {
  useLogoutConfirmStore.getState().open(trigger);
}

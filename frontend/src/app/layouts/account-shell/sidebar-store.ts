import { create } from 'zustand';

export const SIDEBAR_STORAGE_KEY = 'swiftdrop-sidebar-collapsed';

export const SIDEBAR_TEXTS = {
  COLLAPSE_MENU: 'Свернуть меню',
  EXPAND_MENU: 'Развернуть меню',
  SIGN_OUT: 'Выйти',
} as const;

const COLLAPSED_VALUE = 'true';
const EXPANDED_VALUE = 'false';

export type SidebarState = {
  isCollapsed: boolean;
  toggleCollapsed: () => void;
  setCollapsed: (collapsed: boolean) => void;
};

export function readStoredSidebarCollapsed(): boolean {
  let collapsed = false;

  try {
    if (typeof localStorage !== 'undefined') {
      collapsed = localStorage.getItem(SIDEBAR_STORAGE_KEY) === COLLAPSED_VALUE;
    }
  } catch {
    collapsed = false;
  }

  return collapsed;
}

export function writeStoredSidebarCollapsed(collapsed: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? COLLAPSED_VALUE : EXPANDED_VALUE);
    }
  } catch {
    return;
  }
}

export const useSidebarStore = create<SidebarState>((set, get) => ({
  isCollapsed: readStoredSidebarCollapsed(),

  toggleCollapsed: () => {
    const next = !get().isCollapsed;

    writeStoredSidebarCollapsed(next);
    set({ isCollapsed: next });
  },

  setCollapsed: (collapsed: boolean) => {
    writeStoredSidebarCollapsed(collapsed);
    set({ isCollapsed: collapsed });
  },
}));

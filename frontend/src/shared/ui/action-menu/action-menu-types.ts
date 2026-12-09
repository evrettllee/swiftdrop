import type { Icon } from '@phosphor-icons/react';

export const ACTION_MENU_TONE = {
  DEFAULT: 'default',
  DANGER: 'danger',
} as const;

export type ActionMenuTone = (typeof ACTION_MENU_TONE)[keyof typeof ACTION_MENU_TONE];

export type ActionMenuItem = {
  id: string;
  label: string;
  icon?: Icon;
  tone?: ActionMenuTone;
  disabled?: boolean;
  to?: string;
  onSelect?: () => void;
};

export type ActionMenuGroup = readonly ActionMenuItem[];

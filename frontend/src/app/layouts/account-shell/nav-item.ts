import type { Icon } from '@phosphor-icons/react';
import { COLOR_TRANSITION_CLASS } from '@/shared/config';

export const NAV_VARIANT = {
  SIDEBAR: 'sidebar',
  SIDEBAR_COLLAPSED: 'sidebar-collapsed',
  BOTTOM: 'bottom',
} as const;

export type NavVariant = (typeof NAV_VARIANT)[keyof typeof NAV_VARIANT];

export const NAV_BADGE_VARIANT = {
  COUNT: 'count',
  DOT: 'dot',
} as const;

export type NavBadgeVariant = (typeof NAV_BADGE_VARIANT)[keyof typeof NAV_BADGE_VARIANT];

export type NavBadge = {
  count: number;
  label: string;
};

export type NavItem = {
  to: string;
  label: string;
  icon: Icon;
  isExact: boolean;
  alsoActiveOn?: readonly string[];
  badge?: NavBadge;
  badgeVariant?: NavBadgeVariant;
};

const VARIANT_CLASSES: Record<NavVariant, string> = {
  sidebar: 'h-11 flex-row justify-start gap-3 rounded-md px-3 text-body',
  'sidebar-collapsed': 'size-11 justify-center rounded-md',
  bottom: 'h-16 flex-col justify-center text-caption',
};

const ACTIVE_CLASS = 'bg-selected text-accent';

const IDLE_CLASSES: Record<NavVariant, string> = {
  sidebar: 'text-fg hover:bg-surface-muted',
  'sidebar-collapsed': 'text-fg hover:bg-surface-muted',
  bottom: 'text-fg-secondary',
};

export function getNavItemClass(variant: NavVariant, isCurrent: boolean): string {
  return `flex items-center ${COLOR_TRANSITION_CLASS} ${VARIANT_CLASSES[variant]} ${isCurrent ? ACTIVE_CLASS : IDLE_CLASSES[variant]}`;
}

import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { COLOR_TRANSITION_CLASS } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';

export type NavTabItem = {
  id: string;
  label: string;
  to: string;
  isActive: boolean;
};

type NavTabsProps = {
  tabs: readonly NavTabItem[];
  label: string;
  className?: string;
};

export function NavTabs({ tabs, label, className = '' }: NavTabsProps): ReactNode {
  return (
    <nav aria-label={label} className={joinClassNames('flex border-b border-border', className)}>
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          to={tab.to}
          aria-current={tab.isActive ? 'page' : undefined}
          className={joinClassNames(
            '-mb-px inline-flex h-11 flex-1 items-center justify-center border-b-2 px-2 text-body whitespace-nowrap',
            COLOR_TRANSITION_CLASS,
            tab.isActive
              ? 'border-accent font-semibold text-accent'
              : 'border-transparent text-fg-secondary hover:text-fg',
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

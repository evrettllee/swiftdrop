import type { ReactNode } from 'react';
import { panelDomId, tabDomId } from './tabs-navigation';

type TabPanelProps<TId extends string> = {
  idPrefix: string;
  id: TId;
  activeId: TId;
  className?: string;
  children: ReactNode;
};

export function TabPanel<TId extends string>({
  idPrefix,
  id,
  activeId,
  className,
  children,
}: TabPanelProps<TId>) {
  const isActive = id === activeId;

  return (
    <div
      role="tabpanel"
      id={panelDomId(idPrefix, id)}
      aria-labelledby={tabDomId(idPrefix, id)}
      hidden={!isActive}
      className={
        className === undefined ? 'flex flex-col gap-6' : `flex flex-col gap-6 ${className}`
      }
    >
      {isActive ? children : null}
    </div>
  );
}

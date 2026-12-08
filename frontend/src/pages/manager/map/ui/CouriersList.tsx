import { MagnifyingGlassIcon, UsersIcon } from '@phosphor-icons/react';
import type { ReactNode, Ref } from 'react';
import { EmptyState } from '@/shared/ui/empty-state';
import { MANAGER_MAP_TEXTS as TEXTS } from '../config/texts';
import type { LiveCourier } from '../lib/courier-state';
import { courierEmptyText } from '../lib/courier-view';
import { CourierRow } from './CourierRow';

type CouriersListProps = {
  couriers: readonly LiveCourier[];
  now: number;
  selectedId: number | null;
  search: string | null;
  hasStateFilter: boolean;
  hasVehicleFilter: boolean;
  isLoading: boolean;
  isScrollSplit?: boolean;
  scrollRef?: Ref<HTMLDivElement>;
  onScroll?: (scrollTop: number) => void;
  footer?: ReactNode;
  onSelect: (courierId: number) => void;
  onShowOnMap?: (courierId: number) => void;
};

export function CouriersList({
  couriers,
  now,
  selectedId,
  search,
  hasStateFilter,
  hasVehicleFilter,
  isLoading,
  isScrollSplit = false,
  scrollRef,
  onScroll,
  footer,
  onSelect,
  onShowOnMap,
}: CouriersListProps) {
  if (couriers.length === 0) {
    const text = courierEmptyText(search, hasStateFilter, hasVehicleFilter);
    const empty =
      text === null ? (
        <EmptyState icon={UsersIcon} title={TEXTS.NOBODY_TITLE} text={TEXTS.NOBODY_TEXT} />
      ) : (
        <EmptyState icon={MagnifyingGlassIcon} title={TEXTS.EMPTY_TITLE} text={text} />
      );

    return (
      <div className={isScrollSplit ? 'flex min-h-0 flex-1 flex-col' : 'flex flex-col gap-4'}>
        <div className={isScrollSplit ? 'flex-1 overflow-y-auto p-4' : ''}>{empty}</div>
        {footer === undefined ? null : (
          <div className={isScrollSplit ? 'border-t border-border p-3' : ''}>{footer}</div>
        )}
      </div>
    );
  }

  const list = (
    <ul aria-busy={isLoading} className="flex flex-col gap-1">
      {couriers.map((courier) => (
        <CourierRow
          key={courier.courierId}
          courier={courier}
          now={now}
          isSelected={courier.courierId === selectedId}
          onSelect={onSelect}
          onShowOnMap={onShowOnMap}
        />
      ))}
    </ul>
  );

  if (!isScrollSplit) {
    return (
      <div className="flex flex-col gap-4">
        {list}
        {footer}
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onScroll={(event) => onScroll?.(event.currentTarget.scrollTop)}
        className="min-h-0 flex-1 overflow-y-auto p-2 [scrollbar-width:thin]"
      >
        {list}
      </div>
      {footer === undefined ? null : (
        <div className="shrink-0 border-t border-border px-3 py-2.5">{footer}</div>
      )}
    </div>
  );
}

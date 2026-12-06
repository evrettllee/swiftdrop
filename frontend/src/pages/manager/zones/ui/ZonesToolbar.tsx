import { SearchField } from '@/shared/ui/search-field';
import { Select, SELECT_LABEL } from '@/shared/ui/select';
import { Switch } from '@/shared/ui/switch';
import { MANAGER_ZONES_TEXTS as TEXTS } from '../config/texts';
import { ZONE_LIST_SORTS, type ZoneListSort } from '../lib/zone-list';

const SEARCH_MAX_LENGTH = 80;

const SORT_OPTIONS = [
  { value: ZONE_LIST_SORTS[0], label: TEXTS.SORT_NAME_ASC },
  { value: ZONE_LIST_SORTS[1], label: TEXTS.SORT_NAME_DESC },
  { value: ZONE_LIST_SORTS[2], label: TEXTS.SORT_PRIORITY_DESC },
  { value: ZONE_LIST_SORTS[3], label: TEXTS.SORT_AREA_DESC },
  { value: ZONE_LIST_SORTS[4], label: TEXTS.SORT_STATUS_DESC },
  { value: ZONE_LIST_SORTS[5], label: TEXTS.SORT_UPDATED_DESC },
] as const;

type ZonesToolbarProps = {
  search: string;
  isDisabledShown: boolean;
  isDesktop: boolean;
  sort: ZoneListSort;
  onSearchChange: (search: string) => void;
  onDisabledShownChange: (isShown: boolean) => void;
  onSortChange: (sort: ZoneListSort) => void;
};

export function ZonesToolbar({
  search,
  isDisabledShown,
  isDesktop,
  sort,
  onSearchChange,
  onDisabledShownChange,
  onSortChange,
}: ZonesToolbarProps) {
  return (
    <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
      <div role="search" className="lg:w-110">
        <SearchField
          value={search}
          label={TEXTS.SEARCH_LABEL}
          placeholder={TEXTS.SEARCH_PLACEHOLDER}
          clearLabel={TEXTS.SEARCH_CLEAR}
          maxLength={SEARCH_MAX_LENGTH}
          onChange={onSearchChange}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 lg:contents">
        <Switch
          isOn={isDisabledShown}
          onChange={onDisabledShownChange}
          className="self-start lg:self-auto"
        >
          {TEXTS.SHOW_DISABLED}
        </Switch>
        {isDesktop ? null : (
          <Select<ZoneListSort>
            label={TEXTS.SORT}
            labelMode={SELECT_LABEL.HIDDEN}
            options={SORT_OPTIONS}
            value={sort}
            onChange={onSortChange}
            className="min-w-0 grow"
          />
        )}
      </div>
    </div>
  );
}

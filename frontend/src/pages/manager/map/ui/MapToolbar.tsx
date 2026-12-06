import { ArrowsDownUpIcon } from '@phosphor-icons/react';
import type { VehicleType } from '@/shared/api';
import {
  isSearchTooShort,
  MANAGER_SEARCH_MAX_LENGTH,
  type ManagerCourierSort,
} from '@/shared/staff-api';
import { AppliedFilters } from '@/shared/ui/chip';
import { SearchField } from '@/shared/ui/search-field';
import { Select, SELECT_LABEL } from '@/shared/ui/select';
import type { MapFilter } from '../config/map';
import { MANAGER_MAP_TEXTS as TEXTS } from '../config/texts';
import { WORKSPACE_TEXTS } from '../config/workspace-texts';
import type { FilterChip } from '../lib/courier-state';
import { COURIER_SORT_OPTIONS } from '../lib/sort-options';
import { removeVehicleType, vehicleAppliedFilters } from '../lib/vehicle';
import { FilterChips } from './FilterChips';
import { VehicleFilterControl } from './VehicleFilterControl';

type MapToolbarProps = {
  isDesktop: boolean;
  showSort: boolean;
  searchText: string;
  searchQuery: string | null;
  chips: readonly FilterChip[] | null;
  filter: MapFilter | null;
  vehicleTypes: readonly VehicleType[];
  sort: ManagerCourierSort;
  committedCount: number | null;
  onSearchChange: (text: string) => void;
  onFilterChange: (filter: MapFilter | null) => void;
  onVehicleTypesChange: (vehicleTypes: VehicleType[]) => void;
  onSortChange: (sort: ManagerCourierSort) => void;
};

export function MapToolbar({
  isDesktop,
  showSort,
  searchText,
  searchQuery,
  chips,
  filter,
  vehicleTypes,
  sort,
  committedCount,
  onSearchChange,
  onFilterChange,
  onVehicleTypesChange,
  onSortChange,
}: MapToolbarProps) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <div role="search" className="w-full lg:max-w-110">
          <SearchField
            value={searchText}
            label={TEXTS.SEARCH_LABEL}
            placeholder={TEXTS.SEARCH_PLACEHOLDER}
            clearLabel={TEXTS.SEARCH_CLEAR}
            maxLength={MANAGER_SEARCH_MAX_LENGTH}
            hint={isSearchTooShort(searchText) ? TEXTS.SEARCH_TOO_SHORT : null}
            onChange={onSearchChange}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <VehicleFilterControl
            isDesktop={isDesktop}
            selected={vehicleTypes}
            state={filter}
            search={searchQuery}
            committedCount={committedCount}
            onApply={onVehicleTypesChange}
          />
          {showSort ? (
            <Select
              label={WORKSPACE_TEXTS.SORT_LABEL}
              labelMode={SELECT_LABEL.HIDDEN}
              icon={ArrowsDownUpIcon}
              options={COURIER_SORT_OPTIONS}
              value={sort}
              onChange={onSortChange}
            />
          ) : null}
        </div>
      </div>
      {chips === null ? null : (
        <FilterChips chips={chips} filter={filter} onChange={onFilterChange} />
      )}
      <AppliedFilters
        label={TEXTS.APPLIED_FILTERS}
        resetAllLabel={TEXTS.RESET_ALL}
        removeLabel={TEXTS.removeFilter}
        filters={vehicleAppliedFilters(vehicleTypes)}
        onRemove={(vehicleType) =>
          onVehicleTypesChange(removeVehicleType(vehicleTypes, vehicleType))
        }
        onResetAll={() => onVehicleTypesChange([])}
      />
    </div>
  );
}

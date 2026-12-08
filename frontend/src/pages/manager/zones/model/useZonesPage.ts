import { useCallback, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { LIST_COLLECTION, type ListPageSize } from '@/shared/config';
import { normalizePageNumber, totalPagesOf, usePageSizePreference } from '@/shared/lib/list-params';
import { APP_ROUTES, ZONE_ID_PARAM } from '@/shared/routes';
import { useZonePolygons, useZones } from '@/entities/zone';
import { DEFAULT_ZONE_LIST_SORT, visibleZones, type ZoneListSort } from '../lib/zone-list';
import { useZoneToggle } from './useZoneToggle';

const ZONE_ID_PATTERN = /^[1-9]\d{0,9}$/;

function stateZoneId(state: unknown): number | null {
  if (typeof state !== 'object' || state === null || !('selectedZoneId' in state)) {
    return null;
  }

  return typeof state.selectedZoneId === 'number' ? state.selectedZoneId : null;
}

function parseZoneId(raw: string | undefined): number | null {
  return raw !== undefined && ZONE_ID_PATTERN.test(raw) ? Number(raw) : null;
}

function useZonesViewState(zones: ReturnType<typeof useZones>['zones']) {
  const [search, setSearchState] = useState('');
  const [isDisabledShown, setIsDisabledShownState] = useState(true);
  const [sort, setSortState] = useState<ZoneListSort>(DEFAULT_ZONE_LIST_SORT);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = usePageSizePreference(LIST_COLLECTION.MANAGER_ZONES);
  const shown = useMemo(
    () => visibleZones(zones ?? [], search, isDisabledShown, sort),
    [zones, search, isDisabledShown, sort],
  );
  const currentPage = normalizePageNumber(page, shown.length, pageSize);
  const paged = useMemo(
    () => shown.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    [shown, currentPage, pageSize],
  );

  return {
    search,
    setSearch: (next: string) => {
      setSearchState(next);
      setPage(1);
    },
    isDisabledShown,
    setIsDisabledShown: (next: boolean) => {
      setIsDisabledShownState(next);
      setPage(1);
    },
    sort,
    setSort: (next: ZoneListSort) => {
      setSortState(next);
      setPage(1);
    },
    page: currentPage,
    totalPages: totalPagesOf(shown.length, pageSize),
    pageSize,
    setPage,
    setPageSize: (next: ListPageSize) => {
      setPageSizeState(next);
      setPage(1);
    },
    shown,
    paged,
  };
}

export function useZonesPage() {
  const navigate = useNavigate();
  const editedId = parseZoneId(useParams()[ZONE_ID_PARAM]);
  const shownId = stateZoneId(useLocation().state);
  const list = useZones();
  const polygons = useZonePolygons(list.zones);
  const toggle = useZoneToggle(list.reload);
  const view = useZonesViewState(list.zones);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const closeEditor = useCallback(() => void navigate(APP_ROUTES.MANAGER_ZONES), [navigate]);
  const { reload } = list;
  const onSaved = useCallback(() => {
    closeEditor();
    reload();
  }, [closeEditor, reload]);

  return {
    list,
    polygons,
    toggle,
    ...view,
    selectedId: selectedId ?? editedId ?? shownId,
    select: setSelectedId,
    editedId,
    closeEditor,
    onSaved,
  };
}

import { useCallback, useMemo } from 'react';
import { type AdminUserListItem, type AdminUsersPage, getAdminUsers } from '../api/admin-users';
import { type ManagedRole } from '@/entities/admin-user';
import { getApiErrorMessage } from '@/shared/api';
import { LIST_COLLECTION, LIST_STATUS } from '@/shared/config';
import { usePagedList } from '@/shared/lib/list-feed';
import {
  listParamsKey,
  useCollectionListParams,
  usePageBoundsClamp,
} from '@/shared/lib/list-params';
import { USERS_PARAMS_CONFIG, type UsersParams } from '../config/list-params';
import { ADMIN_USERS_TEXTS as TEXTS } from '../config/texts';
import { appliedFilters, tabPatch, toUsersQuery } from './users-view';
import { useUserCounts } from './useUserCounts';

function useRoleNavigation(
  activeRole: ManagedRole,
  resetUntil: () => void,
  retry: () => void,
  reloadCounts: () => void,
  update: (patch: Partial<UsersParams>) => void,
) {
  return useCallback(
    (role: ManagedRole) => {
      resetUntil();
      reloadCounts();
      if (role === activeRole) {
        retry();
        return;
      }
      update(tabPatch(role));
    },
    [activeRole, resetUntil, retry, reloadCounts, update],
  );
}

export function useAdminUsers() {
  const params = useCollectionListParams(USERS_PARAMS_CONFIG, LIST_COLLECTION.ADMIN_USERS);
  const { values, update, until, setUntil, resetUntil, setLimit, replacePage } = params;
  const filters = useMemo(() => appliedFilters(values), [values]);
  const list = usePagedList<AdminUserListItem, AdminUsersPage>({
    key: listParamsKey(values, USERS_PARAMS_CONFIG),
    page: values.page,
    pageSize: values.limit,
    until,
    onUntil: setUntil,
    isEnabled: true,
    load: (page, pageUntil, signal) => getAdminUsers(toUsersQuery(values, page, pageUntil), signal),
    messageOf: (error) => getApiErrorMessage(error, TEXTS.LIST_FAILED),
  });
  usePageBoundsClamp(
    list.status === LIST_STATUS.READY,
    values.page,
    list.total,
    values.limit,
    replacePage,
  );
  const counts = useUserCounts(values.status, values.q);
  const change = useCallback((patch: Partial<UsersParams>) => update(patch), [update]);
  const showRole = useRoleNavigation(values.role, resetUntil, list.retry, counts.reload, update);

  return {
    params,
    values,
    filters,
    isFiltered: filters.length > 0,
    list,
    isLoading: list.status === LIST_STATUS.LOADING,
    counts: counts.counts,
    change,
    setLimit,
    showRole,
  };
}

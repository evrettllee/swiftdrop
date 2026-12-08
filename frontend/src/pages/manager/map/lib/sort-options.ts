import { MANAGER_COURIER_SORT_VALUES, type ManagerCourierSort } from '@/shared/staff-api';
import type { SelectOption } from '@/shared/ui/select';
import { COURIER_SORT_LABELS } from '../config/workspace-texts';

export const COURIER_SORT_OPTIONS: readonly SelectOption<ManagerCourierSort>[] =
  MANAGER_COURIER_SORT_VALUES.map((value) => ({
    value,
    label: COURIER_SORT_LABELS[value],
  }));

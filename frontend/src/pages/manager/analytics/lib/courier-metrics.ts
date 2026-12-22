import {
  CheckCircleIcon,
  ClockIcon,
  PackageIcon,
  TimerIcon,
  XCircleIcon,
} from '@phosphor-icons/react';
import type { QuickViewDetail } from '@/shared/ui/user-quick-view';
import { COURIER_TEXTS as TEXTS } from '../config/texts';
import type { CourierRow } from './courier-row';

export function buildAnalyticsCourierDetails(row: CourierRow): QuickViewDetail[] {
  return [
    { id: 'delivered', icon: PackageIcon, label: TEXTS.DELIVERED, value: row.delivered },
    { id: 'on-time', icon: CheckCircleIcon, label: TEXTS.ON_TIME, value: row.onTime },
    { id: 'avg-time', icon: ClockIcon, label: TEXTS.AVG_TIME, value: row.avgTime },
    { id: 'declined', icon: XCircleIcon, label: TEXTS.DECLINED, value: row.declined },
    { id: 'hours', icon: TimerIcon, label: TEXTS.HOURS, value: row.hoursShort },
  ];
}

import { formatDistanceKm } from '@/entities/price';
import type { CourierTodayStats } from '@/shared/api';
import { APP_LOCALE } from '@/shared/config';
import { TODAY_TEXTS } from '../config/texts';

const countFormat = new Intl.NumberFormat(APP_LOCALE);

export type TodayStatItem = {
  label: string;
  value: string | null;
};

export function buildTodayStatItems(stats: CourierTodayStats | null): TodayStatItem[] {
  return [
    {
      label: TODAY_TEXTS.DELIVERED,
      value: stats === null ? null : countFormat.format(stats.delivered),
    },
    {
      label: TODAY_TEXTS.DISTANCE,
      value: stats === null ? null : formatDistanceKm(stats.distanceKm),
    },
    {
      label: TODAY_TEXTS.OFFERS,
      value:
        stats === null
          ? null
          : TODAY_TEXTS.offers(
              countFormat.format(stats.offersAccepted),
              countFormat.format(stats.offersReceived),
            ),
    },
  ];
}

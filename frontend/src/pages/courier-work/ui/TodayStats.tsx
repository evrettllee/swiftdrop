import { Link } from 'react-router';
import { CourierRatingBadge, hasCourierRating, useCourierProfile } from '@/entities/courier';
import { COLOR_TRANSITION_CLASS, LIST_STATUS } from '@/shared/config';
import { APP_ROUTES } from '@/shared/routes';
import { Button } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Section } from '@/shared/ui/section';
import { Skeleton } from '@/shared/ui/skeleton';
import { TODAY_TEXTS } from '../config/texts';
import { buildTodayStatItems } from '../lib/today-stats';
import type { TodayStatsState } from '../model/useTodayStats';

type TodayStatsProps = {
  state: TodayStatsState;
  onRetry: () => void;
};

const EMPTY_RATING_TEXT = 'Пока нет отзывов';

export function TodayStats({ state, onRetry }: TodayStatsProps) {
  const courierProfile = useCourierProfile();
  const ratingAverage = courierProfile?.ratingAverage ?? state.stats?.rating ?? null;
  const ratingCount = courierProfile?.ratingCount ?? state.stats?.ratingCount ?? 0;

  return (
    <Section title={TODAY_TEXTS.TITLE}>
      {state.status === LIST_STATUS.ERROR ? (
        <div className="flex flex-col items-start gap-4">
          <InlineAlert variant="error">{TODAY_TEXTS.LOAD_ERROR}</InlineAlert>
          <Button variant="secondary" onClick={onRetry}>
            {TODAY_TEXTS.RETRY}
          </Button>
        </div>
      ) : (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4 lg:gap-6">
          {buildTodayStatItems(state.stats).map((item) => (
            <div key={item.label} className="flex min-w-0 flex-col">
              <dt className="text-small text-fg-secondary">{item.label}</dt>
              <dd className="text-heading-md font-bold tabular-nums lg:text-heading-lg">
                {item.value ?? <Skeleton className="h-8 w-16 rounded-sm lg:h-10" />}
              </dd>
            </div>
          ))}
          <div className="flex min-w-0 flex-col gap-1">
            <dt className="text-small text-fg-secondary">{TODAY_TEXTS.RATING}</dt>
            <dd className="flex min-h-8 items-center lg:min-h-10">
              {state.stats === null && courierProfile === null ? (
                <Skeleton className="h-8 w-24 rounded-sm lg:h-10" />
              ) : (
                <Link
                  to={APP_ROUTES.COURIER_REVIEWS}
                  className={`rounded-sm hover:underline ${COLOR_TRANSITION_CLASS}`}
                >
                  {hasCourierRating(ratingAverage, ratingCount) ? (
                    <CourierRatingBadge ratingAverage={ratingAverage} ratingCount={ratingCount} />
                  ) : (
                    <span className="text-small font-medium text-fg-secondary">
                      {EMPTY_RATING_TEXT}
                    </span>
                  )}
                </Link>
              )}
            </dd>
          </div>
        </dl>
      )}
    </Section>
  );
}

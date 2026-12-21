import { useEffect, useId } from 'react';
import {
  COURIER_PROFILE_STATUS,
  CourierRatingBadge,
  formatVehicleDetails,
  getCourierVehicleBlockMessage,
  getCourierVehicleEligibility,
  hasCourierRating,
  refreshCourierProfile,
  useCourierProfile,
  useCourierProfileStatus,
  useCourierShiftTransitionPending,
  VEHICLE_TYPE_META,
} from '@/entities/courier';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { APP_ROUTES } from '@/shared/routes';
import { Button, LinkButton } from '@/shared/ui/button';
import { Divider } from '@/shared/ui/divider';
import { Panel } from '@/shared/ui/panel';
import { Skeleton } from '@/shared/ui/skeleton';
import { TruncatedText } from '@/shared/ui/truncated-text';
import { PROFILE_TEXTS } from '../config/texts';

function CourierRatingRow({
  ratingAverage,
  ratingCount,
}: {
  ratingAverage: number | null;
  ratingCount: number;
}) {
  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-col gap-1">
        <span className="text-small text-fg-secondary">{PROFILE_TEXTS.COURIER_RATING_LABEL}</span>
        {hasCourierRating(ratingAverage, ratingCount) ? (
          <CourierRatingBadge ratingAverage={ratingAverage} ratingCount={ratingCount} />
        ) : (
          <span className="text-small text-fg-secondary">{PROFILE_TEXTS.COURIER_RATING_EMPTY}</span>
        )}
      </div>
      <LinkButton variant="secondary" to={APP_ROUTES.COURIER_REVIEWS}>
        {PROFILE_TEXTS.COURIER_REVIEWS_ACTION}
      </LinkButton>
    </div>
  );
}

export function CourierSummaryCard() {
  const reasonId = useId();
  const status = useCourierProfileStatus();
  const courierProfile = useCourierProfile();
  const isShiftTransitionPending = useCourierShiftTransitionPending();
  const vehicle = courierProfile?.vehicle ?? null;
  const meta = vehicle === null ? null : VEHICLE_TYPE_META[vehicle.type];
  const details = vehicle === null ? null : formatVehicleDetails(vehicle);
  const VehicleIcon = meta?.icon;
  const eligibility = getCourierVehicleEligibility(
    status,
    courierProfile,
    isShiftTransitionPending,
  );

  useEffect(() => {
    if (status === COURIER_PROFILE_STATUS.READY) {
      void refreshCourierProfile();
    }
  }, [status]);

  return (
    <Panel title={PROFILE_TEXTS.COURIER_SECTION_TITLE}>
      {status === COURIER_PROFILE_STATUS.LOADING ? (
        <Skeleton className="h-10 w-full rounded-md" />
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            {vehicle === null || meta === null || VehicleIcon === undefined ? (
              <span className="text-small text-fg-secondary">
                {PROFILE_TEXTS.COURIER_NO_VEHICLE}
              </span>
            ) : (
              <div className="flex min-w-0 items-center gap-3">
                <VehicleIcon
                  size={ICON_SIZE.LARGE}
                  weight={ICON_WEIGHT}
                  aria-hidden="true"
                  className="shrink-0 text-fg-secondary"
                />
                <div className="flex min-w-0 flex-col">
                  <span className="font-semibold">{meta.label}</span>
                  {details === null ? null : (
                    <TruncatedText
                      text={details}
                      className="text-small text-fg-secondary tabular-nums"
                    />
                  )}
                </div>
              </div>
            )}
            {eligibility.canChange ? (
              <LinkButton
                variant="secondary"
                to={APP_ROUTES.COURIER_VEHICLE}
                state={{ returnTo: APP_ROUTES.COURIER_PROFILE }}
              >
                {PROFILE_TEXTS.COURIER_VEHICLE_CHANGE}
              </LinkButton>
            ) : (
              <Button variant="secondary" disabled aria-describedby={reasonId}>
                {PROFILE_TEXTS.COURIER_VEHICLE_CHANGE}
              </Button>
            )}
          </div>
          {eligibility.canChange ? null : (
            <p id={reasonId} className="text-small text-fg-secondary">
              {getCourierVehicleBlockMessage(eligibility.reason)}
            </p>
          )}
          <Divider />
          <CourierRatingRow
            ratingAverage={courierProfile?.ratingAverage ?? null}
            ratingCount={courierProfile?.ratingCount ?? 0}
          />
        </div>
      )}
    </Panel>
  );
}

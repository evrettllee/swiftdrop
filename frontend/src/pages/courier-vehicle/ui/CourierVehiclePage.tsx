import { useEffect } from 'react';
import { useLocation } from 'react-router';
import {
  COURIER_PROFILE_STATUS,
  CourierProfileError,
  formatCourierVehicle,
  getCourierVehicleBlockMessage,
  getCourierVehicleEligibility,
  refreshCourierProfile,
  useCourierProfile,
  useCourierProfileStatus,
  useCourierShiftTransitionPending,
} from '@/entities/courier';
import { APP_ROUTES } from '@/shared/routes';
import { LinkButton } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { ContentLoader } from '@/shared/ui/page-loader';
import { PageTitle } from '@/shared/ui/page-title';
import { Panel } from '@/shared/ui/panel';
import { COURIER_VEHICLE_TEXTS } from '../config/texts';
import { resolveVehicleReturnPath } from '../model/useVehicleForm';
import { VehicleForm } from './VehicleForm';

export function CourierVehiclePage() {
  const location = useLocation();
  const status = useCourierProfileStatus();
  const profile = useCourierProfile();
  const isShiftTransitionPending = useCourierShiftTransitionPending();
  const returnTo = resolveVehicleReturnPath(location.state);
  const hasExplicitProfileOrigin =
    typeof location.state === 'object' &&
    location.state !== null &&
    (location.state as { returnTo?: unknown }).returnTo === APP_ROUTES.COURIER_PROFILE;
  const saveTo = hasExplicitProfileOrigin ? APP_ROUTES.COURIER_PROFILE : APP_ROUTES.COURIER_WORK;
  const eligibility = getCourierVehicleEligibility(status, profile, isShiftTransitionPending);

  useEffect(() => {
    if (status === COURIER_PROFILE_STATUS.READY) {
      void refreshCourierProfile();
    }
    const handleFocus = () => void refreshCourierProfile();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshCourierProfile();
      }
    };
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [status]);

  if (status === COURIER_PROFILE_STATUS.LOADING) {
    return <ContentLoader />;
  }

  const returnLabel =
    returnTo === APP_ROUTES.COURIER_WORK
      ? COURIER_VEHICLE_TEXTS.BACK_TO_WORK
      : COURIER_VEHICLE_TEXTS.BACK_TO_PROFILE;

  return (
    <div className="flex max-w-160 flex-col gap-6 lg:gap-8">
      <PageTitle>{COURIER_VEHICLE_TEXTS.PAGE_TITLE}</PageTitle>
      {profile === null ? (
        <CourierProfileError />
      ) : !eligibility.canChange ? (
        <div className="flex flex-col gap-4">
          <InlineAlert variant="warning" title={COURIER_VEHICLE_TEXTS.EDIT_LOCKED_TITLE}>
            {getCourierVehicleBlockMessage(eligibility.reason)}
          </InlineAlert>
          {profile.vehicle === null ? null : (
            <Panel title={COURIER_VEHICLE_TEXTS.CURRENT_VEHICLE_LABEL}>
              <p className="text-body font-semibold">{formatCourierVehicle(profile.vehicle)}</p>
            </Panel>
          )}
          <div className="flex flex-col lg:items-start">
            <LinkButton variant="secondary" to={returnTo}>
              {returnLabel}
            </LinkButton>
          </div>
        </div>
      ) : (
        <>
          {profile.vehicle === null ? (
            <InlineAlert variant="info" title={COURIER_VEHICLE_TEXTS.NO_VEHICLE} />
          ) : null}
          <VehicleForm
            key={profile.vehicle === null ? 'none' : JSON.stringify(profile.vehicle)}
            vehicle={profile.vehicle}
            returnTo={returnTo}
            saveTo={saveTo}
          />
        </>
      )}
    </div>
  );
}

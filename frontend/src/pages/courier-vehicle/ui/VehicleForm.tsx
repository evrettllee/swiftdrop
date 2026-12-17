import { useNavigate } from 'react-router';
import type { CourierVehicle } from '@/shared/api';
import { APP_ROUTES } from '@/shared/routes';
import { Button } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { COURIER_VEHICLE_TEXTS, REGISTRATION_TITLES } from '../config/texts';
import { VEHICLE_FIELD } from '../config/vehicle-form';
import { useVehicleForm } from '../model/useVehicleForm';
import { VehicleRegistrationFields } from './VehicleRegistrationFields';
import { VehicleTypeFieldset } from './VehicleTypeFieldset';

type VehicleFormProps = {
  vehicle: CourierVehicle | null;
  returnTo: string;
  saveTo: string;
};

function getRegistrationTitle(type: string): string | null {
  const entry = Object.entries(REGISTRATION_TITLES).find(([vehicleType]) => vehicleType === type);

  return entry === undefined ? null : entry[1];
}

export function VehicleForm({ vehicle, returnTo, saveTo }: VehicleFormProps) {
  const navigate = useNavigate();
  const isOnboarding = vehicle === null;
  const saveDestination = isOnboarding ? APP_ROUTES.COURIER_WORK : saveTo;
  const { formRef, values, field, formError, isSubmitting, handleSubmit } = useVehicleForm(
    vehicle,
    saveDestination,
  );
  const registrationTitle = getRegistrationTitle(values[VEHICLE_FIELD.TYPE] ?? '');

  return (
    <form ref={formRef} noValidate onSubmit={handleSubmit} className="flex flex-col gap-6 lg:gap-8">
      <VehicleTypeFieldset {...field(VEHICLE_FIELD.TYPE)} />
      {registrationTitle === null ? null : (
        <VehicleRegistrationFields title={registrationTitle} field={field} />
      )}
      <div className="flex flex-col gap-4">
        {formError === null ? null : <InlineAlert variant="error">{formError}</InlineAlert>}
        <div className="flex flex-col gap-2 *:w-full lg:flex-row-reverse lg:justify-start lg:gap-3 lg:*:w-auto">
          <Button type="submit" loading={isSubmitting}>
            {COURIER_VEHICLE_TEXTS.SUBMIT}
          </Button>
          {isOnboarding ? null : (
            <Button
              type="button"
              variant="secondary"
              disabled={isSubmitting}
              onClick={() => void navigate(returnTo)}
            >
              {COURIER_VEHICLE_TEXTS.CANCEL}
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}

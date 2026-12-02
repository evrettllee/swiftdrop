import { type FormEvent, useRef } from 'react';
import { useNavigate } from 'react-router';
import { refreshCourierProfile, setCourierVehicle } from '@/entities/courier';
import { ApiError, type CourierVehicle, HTTP_STATUS } from '@/shared/api';
import { useForm } from '@/shared/lib/forms';
import { APP_ROUTES } from '@/shared/routes';
import { useAuthStore } from '@/shared/session';
import { updateVehicle } from '../api/update-vehicle';
import { VEHICLE_FIELD } from '../config/vehicle-form';
import { type VehicleInput, vehicleFormSchema } from './vehicle-form';

function buildInitialValues(vehicle: CourierVehicle | null) {
  return {
    [VEHICLE_FIELD.TYPE]: vehicle?.type ?? '',
    [VEHICLE_FIELD.BRAND]: vehicle?.brand ?? '',
    [VEHICLE_FIELD.MODEL]: vehicle?.model ?? '',
    [VEHICLE_FIELD.LICENSE_PLATE]: vehicle?.licensePlate ?? '',
  };
}

export function resolveVehicleReturnPath(state: unknown): string {
  if (typeof state === 'object' && state !== null && 'returnTo' in state) {
    const returnTo = (state as { returnTo?: unknown }).returnTo;
    if (returnTo === APP_ROUTES.COURIER_WORK || returnTo === APP_ROUTES.COURIER_PROFILE) {
      return returnTo;
    }
  }
  return APP_ROUTES.COURIER_PROFILE;
}

export function useVehicleForm(
  vehicle: CourierVehicle | null,
  saveRedirectTo: string = APP_ROUTES.COURIER_WORK,
) {
  const navigate = useNavigate();
  const isSaving = useRef(false);

  async function save(input: VehicleInput): Promise<void> {
    const requestEpoch = useAuthStore.getState().sessionEpoch;
    isSaving.current = true;

    try {
      const saved = await updateVehicle(input);
      if (useAuthStore.getState().sessionEpoch !== requestEpoch) {
        isSaving.current = false;
        return;
      }
      setCourierVehicle(saved);
    } catch (error) {
      isSaving.current = false;
      if (
        error instanceof ApiError &&
        error.status === HTTP_STATUS.CONFLICT &&
        useAuthStore.getState().sessionEpoch === requestEpoch
      ) {
        void refreshCourierProfile();
      }
      throw error;
    }

    void navigate(saveRedirectTo, { replace: vehicle === null });
  }

  const form = useForm({
    initialValues: buildInitialValues(vehicle),
    schema: vehicleFormSchema,
    onSubmit: save,
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    if (isSaving.current) {
      event.preventDefault();
      return;
    }

    form.handleSubmit(event);
  }

  return { ...form, handleSubmit };
}

import type { ReactNode } from 'react';
import { useCourierProfile } from '@/entities/courier';
import { CONNECTION_STATUS, useConnectionStatus } from '@/shared/realtime';
import { useAuthStore } from '@/shared/session';
import { LocationContext } from '../model/location-context';
import { useLocationSharing } from '../model/useLocationSharing';

type CourierLocationProviderProps = {
  children: ReactNode;
};

export function CourierLocationProvider({ children }: CourierLocationProviderProps) {
  const profile = useCourierProfile();
  const ownerId = useAuthStore((state) => state.user?.userId ?? null);
  const isConnected = useConnectionStatus() === CONNECTION_STATUS.CONNECTED;
  const isSharingEnabled =
    profile !== null && (profile.isAvailable || profile.activeOrderId !== null);
  const location = useLocationSharing(isSharingEnabled, isConnected, ownerId);

  return <LocationContext value={location}>{children}</LocationContext>;
}

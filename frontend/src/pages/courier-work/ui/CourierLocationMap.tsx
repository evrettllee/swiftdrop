import { lazy, Suspense, useEffect } from 'react';
import { MAP_FRAME_CLASS } from '@/shared/config';
import type { GeoPoint } from '@/shared/lib/geo';
import { Skeleton } from '@/shared/ui/skeleton';

const loadPositionMap = () =>
  import('@/shared/ui/route-map').then((module) => ({ default: module.PositionMap }));

const PositionMap = lazy(loadPositionMap);

type CourierLocationMapProps = {
  point: GeoPoint | null;
  isSearching: boolean;
};

export function CourierLocationMap({ point, isSearching }: CourierLocationMapProps) {
  useEffect(() => {
    void loadPositionMap();
  }, []);

  const placeholder = <Skeleton className={`${MAP_FRAME_CLASS} rounded-lg`} />;

  return point === null ? (
    placeholder
  ) : (
    <Suspense fallback={placeholder}>
      <PositionMap point={point} isPulsing={isSearching} className={MAP_FRAME_CLASS} />
    </Suspense>
  );
}

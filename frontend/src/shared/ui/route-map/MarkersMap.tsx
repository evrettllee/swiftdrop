import type { ReactNode } from 'react';
import { CITY_CENTER } from '@/shared/config';
import type { GeoPoint } from '@/shared/lib/geo';
import { MAP_ZOOM } from './map';
import { MovableMapFrame } from './MovableMapFrame';
import { type FitPadding, MARKERS_FIT_PADDING, useFitOnce } from './useFitOnce';
import { type MapCamera, type MapFocusTarget, useMapCamera } from './useMapCamera';
import { useMovableMap } from './useMovableMap';

const [CENTER_LATITUDE, CENTER_LONGITUDE] = CITY_CENTER;
const CITY_POINT: GeoPoint = { latitude: CENTER_LATITUDE, longitude: CENTER_LONGITUDE };

type MarkersMapProps = {
  label: string;
  fitPoints: readonly GeoPoint[];
  fitPadding?: FitPadding;
  initialCamera?: MapCamera | null;
  focusTarget?: MapFocusTarget | null;
  onCameraChange?: (camera: MapCamera) => void;
  extraControls?: ReactNode;
  overlay?: ReactNode;
  className: string;
  children: ReactNode;
};

export function MarkersMap({
  label,
  fitPoints,
  fitPadding = MARKERS_FIT_PADDING,
  initialCamera = null,
  focusTarget = null,
  onCameraChange,
  extraControls,
  overlay,
  className,
  children,
}: MarkersMapProps) {
  const frame = useMovableMap();
  useFitOnce(frame.map, fitPoints, fitPadding, initialCamera !== null);
  useMapCamera(frame.map, focusTarget, onCameraChange);

  return (
    <MovableMapFrame
      frame={frame}
      label={label}
      center={initialCamera?.center ?? CITY_POINT}
      zoom={initialCamera?.zoom ?? MAP_ZOOM.DEFAULT}
      extraControls={extraControls}
      overlay={overlay}
      className={className}
    >
      {children}
    </MovableMapFrame>
  );
}

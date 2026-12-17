import { type CSSProperties, useMemo } from 'react';
import { Pane } from 'react-leaflet';
import type { GeoPoint } from '@/shared/lib/geo';
import {
  MAP_PANE,
  SERVICE_ZONE_PANE_Z_INDEX,
  useResolvedZoneLabels,
  type ZoneLabelEntry,
  ZonePolygon,
} from '@/shared/ui/route-map';
import type { RenderedServiceZone } from '../model/useServiceZoneOverlay';

const PANE_STYLE: CSSProperties = {
  zIndex: SERVICE_ZONE_PANE_Z_INDEX,
  pointerEvents: 'none',
};

type ServiceZonesLayerProps = {
  zones: readonly RenderedServiceZone[];
  courierPoints: readonly GeoPoint[];
};

export function ServiceZonesLayer({ zones, courierPoints }: ServiceZonesLayerProps) {
  const entries = useMemo<readonly ZoneLabelEntry[]>(
    () =>
      zones.map(({ zone, ring, anchors }) => ({
        id: zone.id,
        ring,
        anchors,
        label: zone.name,
        priority: zone.priority,
        areaKm2: zone.areaKm2,
      })),
    [zones],
  );
  const labels = useResolvedZoneLabels(entries, true, courierPoints);

  return (
    <Pane name={MAP_PANE.SERVICE_ZONES} style={PANE_STYLE}>
      {zones.map(({ zone, ring }) => (
        <ZonePolygon
          key={zone.id}
          ring={ring}
          label={zone.name}
          isActive
          isSelected={false}
          isPassive
          labelPoint={labels.get(zone.id) ?? null}
          pane={MAP_PANE.SERVICE_ZONES}
          labelPane={MAP_PANE.SERVICE_ZONES}
        />
      ))}
    </Pane>
  );
}

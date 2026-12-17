import { useMemo } from 'react';
import type { GeoPoint } from '@/shared/lib/geo';
import type { ManagerZone } from '@/shared/staff-api';
import {
  AREAS_FIT_PADDING,
  findZoneLabelAnchors,
  MarkersMap,
  useResolvedZoneLabels,
  type ZoneLabelEntry,
  ZonePolygon,
} from '@/shared/ui/route-map';
import { type PolygonCache, ringOf } from '@/entities/zone';
import { MANAGER_ZONES_TEXTS as TEXTS } from '../config/texts';

const NO_POINTS: readonly GeoPoint[] = [];

type ZoneWithRing = {
  zone: ManagerZone;
  ring: readonly GeoPoint[];
  entry: ZoneLabelEntry;
};

type ZonesMapProps = {
  zones: readonly ManagerZone[];
  cache: PolygonCache;
  isSettled: boolean;
  selectedId: number | null;
  onSelect: (zoneId: number) => void;
};

function ZonesLayer({
  zones,
  selectedId,
  onSelect,
}: {
  zones: readonly ZoneWithRing[];
  selectedId: number | null;
  onSelect: (zoneId: number) => void;
}) {
  const entries = useMemo(() => zones.map((item) => item.entry), [zones]);
  const labels = useResolvedZoneLabels(entries, false);

  return zones.map(({ zone, ring }) => (
    <ZonePolygon
      key={zone.id}
      ring={ring}
      label={zone.name}
      isActive={zone.isActive}
      isSelected={zone.id === selectedId}
      labelPoint={labels.get(zone.id) ?? null}
      onSelect={() => onSelect(zone.id)}
    />
  ));
}

export function ZonesMap({ zones, cache, isSettled, selectedId, onSelect }: ZonesMapProps) {
  const withRings = useMemo<ZoneWithRing[]>(
    () =>
      zones.flatMap((zone) => {
        const ring = ringOf(zone, cache);

        if (ring === null) {
          return [];
        }

        return [
          {
            zone,
            ring,
            entry: {
              id: zone.id,
              ring,
              anchors: findZoneLabelAnchors(ring),
              label: zone.name,
              priority: zone.priority,
              areaKm2: zone.areaKm2,
              isPrioritized: zone.id === selectedId,
            },
          },
        ];
      }),
    [zones, cache, selectedId],
  );
  const fitPoints = useMemo(
    () => (isSettled ? withRings.flatMap(({ ring }) => ring) : NO_POINTS),
    [withRings, isSettled],
  );

  return (
    <MarkersMap
      label={TEXTS.MAP_LABEL}
      fitPoints={fitPoints}
      fitPadding={AREAS_FIT_PADDING}
      className="h-55 lg:h-90"
    >
      <ZonesLayer zones={withRings} selectedId={selectedId} onSelect={onSelect} />
    </MarkersMap>
  );
}

import type { LatLngTuple, Tooltip as LeafletTooltip } from 'leaflet';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Polygon, Tooltip } from 'react-leaflet';
import { joinClassNames } from '@/shared/lib/class-names';
import type { GeoPoint } from '@/shared/lib/geo';
import { toLatLng } from './lat-lng';
import { MAP_CLASS } from './map';
import { findZoneLabelAnchors } from './zone-label-anchors';

const ZONE_LABEL_OFFSET: [number, number] = [0, 0];

type ZonePolygonProps = {
  ring: readonly GeoPoint[];
  label: string;
  isActive: boolean;
  isSelected: boolean;
  isGhost?: boolean;
  isPassive?: boolean;
  labelPoint?: GeoPoint | null;
  pane?: string;
  labelPane?: string;
  onSelect?: () => void;
};

function ZoneLabel({
  position,
  label,
  className,
  pane,
}: {
  position: LatLngTuple;
  label: string;
  className: string;
  pane?: string;
}) {
  const tooltipRef = useRef<LeafletTooltip | null>(null);
  const [initialPosition] = useState<LatLngTuple>(position);
  const paneProps = pane === undefined ? {} : { pane };

  useEffect(() => {
    tooltipRef.current?.setLatLng(position);
  }, [position]);

  return (
    <Tooltip
      ref={tooltipRef}
      position={initialPosition}
      permanent
      direction="center"
      offset={ZONE_LABEL_OFFSET}
      {...paneProps}
      className={className}
    >
      {label}
    </Tooltip>
  );
}

export function ZonePolygon({
  ring,
  label,
  isActive,
  isSelected,
  isGhost = false,
  isPassive = false,
  labelPoint,
  pane,
  labelPane,
  onSelect,
}: ZonePolygonProps) {
  const positions = useMemo<LatLngTuple[]>(() => ring.map(toLatLng), [ring]);
  const defaultAnchor = useMemo(
    () => (labelPoint === undefined ? (findZoneLabelAnchors(ring)[0] ?? null) : labelPoint),
    [ring, labelPoint],
  );
  const labelLatLng = useMemo<LatLngTuple | null>(
    () => (defaultAnchor === null ? null : [defaultAnchor.latitude, defaultAnchor.longitude]),
    [defaultAnchor],
  );
  const className = joinClassNames(
    MAP_CLASS.ZONE,
    isSelected ? MAP_CLASS.ZONE_SELECTED : '',
    isActive ? '' : MAP_CLASS.ZONE_OFF,
    isGhost ? MAP_CLASS.ZONE_GHOST : '',
    isPassive ? MAP_CLASS.ZONE_PASSIVE : '',
  );
  const eventHandlers = useMemo(
    () => (onSelect === undefined || isPassive ? {} : { click: onSelect }),
    [onSelect, isPassive],
  );

  const polygonPaneProps = pane === undefined ? {} : { pane };
  const labelClassName = joinClassNames(
    MAP_CLASS.ZONE_LABEL,
    isActive ? '' : MAP_CLASS.ZONE_OFF,
    isPassive ? MAP_CLASS.ZONE_LABEL_PASSIVE : '',
  );

  return (
    <Polygon
      key={className}
      positions={positions}
      {...polygonPaneProps}
      pathOptions={{ className }}
      interactive={!isPassive && onSelect !== undefined}
      eventHandlers={eventHandlers}
    >
      {labelLatLng === null ? null : (
        <ZoneLabel
          position={labelLatLng}
          label={label}
          className={labelClassName}
          pane={labelPane}
        />
      )}
    </Polygon>
  );
}

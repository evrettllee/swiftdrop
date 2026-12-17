import { DomEvent, type Map as LeafletMap } from 'leaflet';
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMap } from 'react-leaflet';
import type { GeoPoint } from '@/shared/lib/geo';
import { toLatLng } from './lat-lng';
import { MAP_CLASS } from './map';
import { isMapAttached } from './map-lifecycle';
import { MAP_ANCHORED_PANEL } from './map-pin';
import { type PanelPlace, type PanelRect, resolveAnchoredPanelPlace } from './panel-placement';

const MAP_VIEW_EVENTS = 'move zoom resize';
const ATTRIBUTION_SELECTOR = '.leaflet-control-attribution';

function readAttributionRect(container: HTMLElement): PanelRect | null {
  const attribution = container.querySelector(ATTRIBUTION_SELECTOR);

  if (attribution === null) {
    return null;
  }

  const hostBox = container.getBoundingClientRect();
  const attrBox = attribution.getBoundingClientRect();

  if (attrBox.width === 0 || attrBox.height === 0) {
    return null;
  }

  return {
    left: attrBox.left - hostBox.left,
    top: attrBox.top - hostBox.top,
    right: attrBox.right - hostBox.left,
    bottom: attrBox.bottom - hostBox.top,
  };
}

function placeNear(map: LeafletMap, point: GeoPoint, panel: HTMLElement): PanelPlace {
  const { OFFSET, MARGIN } = MAP_ANCHORED_PANEL;
  const size = map.getSize();
  const anchor = map.latLngToContainerPoint(toLatLng(point));

  return resolveAnchoredPanelPlace(
    { width: size.x, height: size.y },
    anchor,
    { width: panel.offsetWidth, height: panel.offsetHeight },
    OFFSET,
    MARGIN,
    readAttributionRect(map.getContainer()),
  );
}

type MapAnchoredPanelProps = {
  point: GeoPoint;
  label: string;
  className: string;
  children: ReactNode;
};

export function MapAnchoredPanel({ point, label, className, children }: MapAnchoredPanelProps) {
  const map = useMap();
  const panelRef = useRef<HTMLElement>(null);
  const [place, setPlace] = useState<PanelPlace | null>(null);

  const update = useCallback(() => {
    if (panelRef.current !== null && isMapAttached(map)) {
      setPlace(placeNear(map, point, panelRef.current));
    }
  }, [map, point]);

  useLayoutEffect(update, [update]);

  useEffect(() => {
    const observer = new ResizeObserver(update);
    map.on(MAP_VIEW_EVENTS, update);

    if (panelRef.current !== null) {
      observer.observe(panelRef.current);
    }

    observer.observe(map.getContainer());

    return () => {
      observer.disconnect();
      map.off(MAP_VIEW_EVENTS, update);
    };
  }, [map, update]);

  const setPanel = useCallback((element: HTMLElement | null) => {
    panelRef.current = element;

    if (element !== null) {
      DomEvent.disableClickPropagation(element);
      DomEvent.disableScrollPropagation(element);
    }
  }, []);

  return createPortal(
    <section
      ref={setPanel}
      aria-label={label}
      style={place === null ? { visibility: 'hidden' } : place}
      className={`${MAP_CLASS.PANEL} absolute z-1000 text-body ${className}`}
    >
      {children}
    </section>,
    map.getContainer(),
  );
}

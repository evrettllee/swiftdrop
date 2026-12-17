import type { Map as LeafletMap } from 'leaflet';
import { type RefObject, useEffect } from 'react';
import { isMapAttached } from './map-lifecycle';

export function useMapResize(
  containerRef: RefObject<HTMLDivElement | null>,
  map: LeafletMap | null,
): void {
  useEffect(() => {
    const container = containerRef.current;

    if (map === null || container === null || typeof ResizeObserver === 'undefined') {
      return undefined;
    }

    let frameId: number | null = null;
    const observer = new ResizeObserver(() => {
      if (frameId !== null) {
        cancelAnimationFrame(frameId);
      }

      frameId = requestAnimationFrame(() => {
        frameId = null;
        if (isMapAttached(map)) {
          map.invalidateSize({ animate: false });
        }
      });
    });

    observer.observe(container);

    return () => {
      observer.disconnect();
      if (frameId !== null) {
        cancelAnimationFrame(frameId);
      }
    };
  }, [containerRef, map]);
}

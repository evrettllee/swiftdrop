import type { Map as LeafletMap } from 'leaflet';

const MAP_PANE_NAME = 'mapPane';
const PROXY_SELECTOR = '.leaflet-proxy';
const TRANSITION_END_EVENT = 'transitionend';
const TRANSFORM_PROPERTY = 'transform';

export function isMapAttached(map: LeafletMap | null): map is LeafletMap {
  return (
    map !== null &&
    map.getPane(MAP_PANE_NAME) !== undefined &&
    Boolean(map.getContainer().isConnected)
  );
}

export function settleMapAnimations(map: LeafletMap): void {
  if (!isMapAttached(map)) {
    return;
  }

  map.stop();
  const proxy = map.getPane(MAP_PANE_NAME)?.querySelector(PROXY_SELECTOR);

  if (proxy === null || proxy === undefined) {
    return;
  }

  const event =
    typeof TransitionEvent === 'function'
      ? new TransitionEvent(TRANSITION_END_EVENT, { propertyName: TRANSFORM_PROPERTY })
      : Object.assign(new Event(TRANSITION_END_EVENT), { propertyName: TRANSFORM_PROPERTY });

  proxy.dispatchEvent(event);
}

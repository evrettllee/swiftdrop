import { useCallback, useEffect, useRef, useState } from 'react';
import type { MapFocusTarget } from '@/shared/ui/route-map';
import { DESKTOP_WORKSPACE_MODE, MOBILE_WORKSPACE_MODE } from '../config/map';
import { pointOf, type LiveCourier } from '../lib/courier-state';
import { useManagerMap } from './useManagerMap';
import { useResizablePanel } from './useResizablePanel';
import { useSplitScroll } from './useSplitScroll';
import { useWorkspacePreferences } from './useWorkspacePreferences';

function findCourierPoint(
  couriers: { listShown: readonly LiveCourier[]; shown: readonly LiveCourier[] },
  courierId: number,
) {
  const target =
    couriers.listShown.find((item) => item.courierId === courierId) ??
    couriers.shown.find((item) => item.courierId === courierId) ??
    null;

  return pointOf(target);
}

export function useCourierMapWorkspace(isDesktop: boolean) {
  const { prefs, setDesktopMode, setMobileMode, setPanelWidth, setCamera } =
    useWorkspacePreferences(isDesktop);
  const resizable = useResizablePanel(prefs.panelWidth, setPanelWidth);
  const page = useManagerMap();
  const [focusTarget, setFocusTarget] = useState<MapFocusTarget | null>(null);
  const focusSeqRef = useRef(0);
  const couriersRef = useRef({ listShown: page.listShown, shown: page.shown });
  const selectCourier = page.select;

  useEffect(() => {
    couriersRef.current = { listShown: page.listShown, shown: page.shown };
  }, [page.listShown, page.shown]);

  const isSplit = isDesktop && prefs.desktopMode === DESKTOP_WORKSPACE_MODE.SPLIT;
  const splitScroll = useSplitScroll(isSplit, [
    page.params.values.state,
    page.params.values.vehicleType,
    page.params.values.q,
    page.params.values.sort,
    page.params.values.page,
    page.params.values.limit,
  ]);
  const handleShowOnMap = useCallback(
    (courierId: number) => {
      const point = findCourierPoint(couriersRef.current, courierId);

      if (point === null) {
        return;
      }

      selectCourier(courierId);
      focusSeqRef.current += 1;
      setFocusTarget({ point, seq: focusSeqRef.current });

      if (!isDesktop) {
        setMobileMode(MOBILE_WORKSPACE_MODE.MAP);
      } else if (prefs.desktopMode === DESKTOP_WORKSPACE_MODE.TABLE) {
        setDesktopMode(DESKTOP_WORKSPACE_MODE.SPLIT);
      }
    },
    [selectCourier, isDesktop, prefs.desktopMode, setMobileMode, setDesktopMode],
  );

  return {
    prefs,
    setDesktopMode,
    setMobileMode,
    setCamera,
    resizable,
    page,
    focusTarget,
    splitScroll,
    handleShowOnMap,
  };
}

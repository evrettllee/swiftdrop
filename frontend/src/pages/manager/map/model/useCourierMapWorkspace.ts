import { useCallback, useRef, useState } from 'react';
import type { MapFocusTarget } from '@/shared/ui/route-map';
import { DESKTOP_WORKSPACE_MODE, MOBILE_WORKSPACE_MODE } from '../config/map';
import { pointOf } from '../lib/courier-state';
import { useManagerMap } from './useManagerMap';
import { useResizablePanel } from './useResizablePanel';
import { useSplitScroll } from './useSplitScroll';
import { useWorkspacePreferences } from './useWorkspacePreferences';

export function useCourierMapWorkspace(isDesktop: boolean) {
  const { prefs, setDesktopMode, setMobileMode, setPanelWidth, setCamera } =
    useWorkspacePreferences(isDesktop);
  const resizable = useResizablePanel(prefs.panelWidth, setPanelWidth);
  const page = useManagerMap();
  const [focusTarget, setFocusTarget] = useState<MapFocusTarget | null>(null);
  const focusSeqRef = useRef(0);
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
      const target =
        page.listShown.find((item) => item.courierId === courierId) ??
        page.shown.find((item) => item.courierId === courierId) ??
        null;
      const point = pointOf(target);

      if (point === null) {
        return;
      }

      page.select(courierId);
      focusSeqRef.current += 1;
      setFocusTarget({ point, seq: focusSeqRef.current });

      if (!isDesktop) {
        setMobileMode(MOBILE_WORKSPACE_MODE.MAP);
      } else if (prefs.desktopMode === DESKTOP_WORKSPACE_MODE.TABLE) {
        setDesktopMode(DESKTOP_WORKSPACE_MODE.SPLIT);
      }
    },
    [page, isDesktop, prefs.desktopMode, setMobileMode, setDesktopMode],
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

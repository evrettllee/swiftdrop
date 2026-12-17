import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { useMediaQuery } from '@/shared/lib/dom';
import { PageTitle } from '@/shared/ui/page-title';
import { RouteOverlay } from '@/shared/ui/route-map';
import { DESKTOP_WORKSPACE_MODE, MOBILE_WORKSPACE_MODE } from '../config/map';
import { CARD_TEXTS, MANAGER_MAP_TEXTS as TEXTS } from '../config/texts';
import { WORKSPACE_TEXTS } from '../config/workspace-texts';
import { useCourierMapWorkspace } from '../model/useCourierMapWorkspace';
import { useSelectedOrder } from '../model/useSelectedOrder';
import { useServiceZoneOverlay } from '../model/useServiceZoneOverlay';
import { CourierCard } from './CourierCard';
import { CouriersMapView } from './CouriersMapView';
import { ManagerCollectionView } from './ManagerCollectionView';
import { MapLoadFailed } from './MapLoadFailed';
import { MapPageLayout } from './MapPageLayout';
import { MapToolbar } from './MapToolbar';
import { WorkspaceModeSwitch } from './WorkspaceModeSwitch';

function renderToolbar(
  isDesktop: boolean,
  showSort: boolean,
  page: ReturnType<typeof useCourierMapWorkspace>['page'],
) {
  const { params } = page;

  return (
    <MapToolbar
      isDesktop={isDesktop}
      showSort={showSort}
      searchText={params.searchText}
      searchQuery={page.query.search}
      chips={page.chips}
      filter={params.values.state}
      vehicleTypes={params.values.vehicleType}
      sort={params.values.sort}
      committedCount={page.committedCount}
      onSearchChange={params.setSearchText}
      onFilterChange={(state) => params.update({ state })}
      onVehicleTypesChange={(vehicleType) => params.update({ vehicleType })}
      onSortChange={(sort) => params.update({ sort })}
    />
  );
}

export function ManagerMapPage() {
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const ws = useCourierMapWorkspace(isDesktop);
  const zonesOverlay = useServiceZoneOverlay();
  const { page, prefs, resizable } = ws;
  const { selected, select } = page;
  const order = useSelectedOrder(selected?.activeOrder?.orderId ?? null, page.selectedPoint);
  const showSort = isDesktop
    ? prefs.desktopMode !== DESKTOP_WORKSPACE_MODE.MAP
    : prefs.mobileMode === MOBILE_WORKSPACE_MODE.LIST;
  const card =
    selected === null ? null : (
      <CourierCard
        courier={selected}
        now={page.now}
        eta={order?.estimatedDeliveryAt ?? null}
        onClose={() => select(null)}
      />
    );

  return (
    <div className="flex flex-col gap-4 lg:gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageTitle>{TEXTS.TITLE}</PageTitle>
        <WorkspaceModeSwitch
          isDesktop={isDesktop}
          desktopMode={prefs.desktopMode}
          mobileMode={prefs.mobileMode}
          onDesktopChange={ws.setDesktopMode}
          onMobileChange={ws.setMobileMode}
        />
      </div>
      <MapPageLayout
        isDesktop={isDesktop}
        desktopMode={prefs.desktopMode}
        mobileMode={prefs.mobileMode}
        toolbar={renderToolbar(isDesktop, showSort, page)}
        mapFailure={page.isFailed ? <MapLoadFailed onRetry={page.reloadMap} /> : null}
        listFailure={
          page.isListFailed ? (
            <MapLoadFailed
              title={WORKSPACE_TEXTS.LIST_LOAD_FAILED_TITLE}
              onRetry={page.reloadList}
            />
          ) : null
        }
        map={
          <CouriersMapView
            couriers={page.shown}
            fitPoints={page.fitPoints}
            selected={selected}
            card={isDesktop ? card : null}
            zonesOverlay={zonesOverlay}
            initialCamera={prefs.camera}
            focusTarget={ws.focusTarget}
            onCameraChange={ws.setCamera}
            routeLayer={
              order === null ? null : (
                <RouteOverlay pickup={order.pickup} delivery={order.delivery} route={order.route} />
              )
            }
            className="h-90 lg:h-full"
            onSelect={select}
          />
        }
        card={
          selected === null || isDesktop
            ? null
            : { label: CARD_TEXTS.courierLabel(selected.name), content: card }
        }
        list={<ManagerCollectionView mode="list" isDesktop={isDesktop} ws={ws} />}
        table={<ManagerCollectionView mode="table" isDesktop={isDesktop} ws={ws} />}
        splitContainerRef={resizable.containerRef}
        splitWidth={resizable.width}
        minSplitWidth={resizable.minWidth}
        maxSplitWidth={resizable.maxWidth}
        separatorProps={resizable.separatorProps}
      />
    </div>
  );
}

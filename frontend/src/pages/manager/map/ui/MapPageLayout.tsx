import type { KeyboardEvent, PointerEvent, ReactNode, Ref } from 'react';
import {
  DESKTOP_WORKSPACE_MODE,
  type DesktopWorkspaceMode,
  MOBILE_WORKSPACE_MODE,
  type MobileWorkspaceMode,
} from '../config/map';
import { MANAGER_MAP_TEXTS as TEXTS } from '../config/texts';
import { WORKSPACE_TEXTS } from '../config/workspace-texts';

const PANEL_CLASS = 'rounded-lg bg-surface shadow-md dark:border dark:border-border';

type SeparatorProps = {
  onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
  onDoubleClick?: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
};

type MapPageLayoutProps = {
  isDesktop: boolean;
  desktopMode: DesktopWorkspaceMode;
  mobileMode: MobileWorkspaceMode;
  toolbar: ReactNode;
  mapFailure: ReactNode;
  listFailure: ReactNode;
  map: ReactNode;
  card: { label: string; content: ReactNode } | null;
  list: ReactNode;
  table: ReactNode;
  splitContainerRef: Ref<HTMLDivElement>;
  splitWidth: number;
  minSplitWidth: number;
  maxSplitWidth: number;
  separatorProps: SeparatorProps;
};

function MobileWorkspace({
  mobileMode,
  mapFailure,
  listFailure,
  map,
  card,
  list,
}: Pick<
  MapPageLayoutProps,
  'mobileMode' | 'mapFailure' | 'listFailure' | 'map' | 'card' | 'list'
>) {
  if (mobileMode === MOBILE_WORKSPACE_MODE.LIST) {
    return (
      <>
        {listFailure}
        {list === null ? null : (
          <section aria-label={TEXTS.PANEL_LABEL} className={`p-4 ${PANEL_CLASS}`}>
            {list}
          </section>
        )}
      </>
    );
  }

  return (
    <>
      {mapFailure}
      {map}
      {card === null ? null : (
        <section aria-label={card.label} className={`p-4 ${PANEL_CLASS}`}>
          {card.content}
        </section>
      )}
    </>
  );
}

function DesktopSplitWorkspace({
  desktopMode,
  mapFailure,
  listFailure,
  map,
  list,
  splitContainerRef,
  splitWidth,
  minSplitWidth,
  maxSplitWidth,
  separatorProps,
}: Omit<MapPageLayoutProps, 'isDesktop' | 'mobileMode' | 'toolbar' | 'card' | 'table'>) {
  return (
    <div ref={splitContainerRef} className="flex h-[calc(100dvh-18rem)] min-h-104 items-stretch">
      {desktopMode === DESKTOP_WORKSPACE_MODE.SPLIT ? (
        <>
          <section
            aria-label={TEXTS.PANEL_LABEL}
            style={{ width: splitWidth }}
            className={`flex min-h-0 shrink-0 flex-col overflow-hidden ${PANEL_CLASS}`}
          >
            {listFailure === null ? null : (
              <div className="border-b border-border p-4">{listFailure}</div>
            )}
            {list}
          </section>
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label={WORKSPACE_TEXTS.RESIZER_LABEL}
            aria-valuemin={minSplitWidth}
            aria-valuemax={maxSplitWidth}
            aria-valuenow={splitWidth}
            tabIndex={0}
            {...separatorProps}
            className="group flex w-4 shrink-0 cursor-col-resize touch-none items-center justify-center select-none focus-visible:outline-none"
          >
            <span
              aria-hidden="true"
              className="h-10 w-1 rounded-full bg-border group-hover:bg-accent group-focus-visible:bg-accent"
            />
          </div>
        </>
      ) : null}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {mapFailure}
        {map}
      </div>
    </div>
  );
}

export function MapPageLayout(props: MapPageLayoutProps) {
  return (
    <>
      {props.toolbar}
      {!props.isDesktop ? (
        <MobileWorkspace {...props} />
      ) : props.desktopMode === DESKTOP_WORKSPACE_MODE.TABLE ? (
        <>
          {props.listFailure}
          {props.table}
        </>
      ) : (
        <DesktopSplitWorkspace {...props} />
      )}
    </>
  );
}

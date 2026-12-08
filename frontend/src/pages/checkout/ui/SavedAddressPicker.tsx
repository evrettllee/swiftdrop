import { useState } from 'react';
import { BookmarkSimpleIcon, CaretDownIcon } from '@phosphor-icons/react';
import { Link } from 'react-router';
import type { SavedAddress } from '@/entities/saved-address';
import type { AddressParts } from '@/shared/api';
import { DESKTOP_MEDIA_QUERY, ICON_SIZE, ICON_WEIGHT, type RoutePointKind } from '@/shared/config';
import { useMediaQuery } from '@/shared/lib/dom';
import type { GeoPoint } from '@/shared/lib/geo';
import { APP_ROUTES } from '@/shared/routes';
import { ROLE, useAuthStore } from '@/shared/session';
import { Button, LinkButton } from '@/shared/ui/button';
import { Dialog } from '@/shared/ui/dialog';
import { POPOVER_ALIGN, POPOVER_KIND, Popover } from '@/shared/ui/popover';
import { CHECKOUT_SAVED_ADDRESS_TEXTS } from '../config/texts';
import { SavedAddressPickerList } from './SavedAddressPickerList';

type SavedAddressPickerProps = {
  kind: RoutePointKind;
  selectedPoint: GeoPoint | null;
  selectedParts: AddressParts | null;
  apartmentValue: string;
  onSelect: (address: SavedAddress) => void;
};

function TriggerContent() {
  return (
    <>
      <BookmarkSimpleIcon size={ICON_SIZE.SMALL} weight={ICON_WEIGHT} aria-hidden="true" />
      <span>{CHECKOUT_SAVED_ADDRESS_TEXTS.TRIGGER}</span>
      <CaretDownIcon size={ICON_SIZE.SMALL} weight={ICON_WEIGHT} aria-hidden="true" />
    </>
  );
}

export function SavedAddressPicker({
  kind,
  selectedPoint,
  selectedParts,
  apartmentValue,
  onSelect,
}: SavedAddressPickerProps) {
  const role = useAuthStore((state) => state.user?.role ?? null);
  const isDesktop = useMediaQuery(DESKTOP_MEDIA_QUERY);
  const [isOpen, setIsOpen] = useState(false);

  if (role !== ROLE.CLIENT) {
    return null;
  }

  function handleSelect(address: SavedAddress): void {
    onSelect(address);
    setIsOpen(false);
  }

  const listNode = (
    <SavedAddressPickerList
      selectedPoint={selectedPoint}
      selectedParts={selectedParts}
      apartmentValue={apartmentValue}
      onPick={handleSelect}
    />
  );

  if (isDesktop) {
    return (
      <Popover
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        align={POPOVER_ALIGN.END}
        kind={POPOVER_KIND.DIALOG}
        label={CHECKOUT_SAVED_ADDRESS_TEXTS.POPOVER_LABEL}
        panelClassName="w-80 max-h-96 p-0"
        trigger={(triggerProps) => (
          <Button variant="text" {...triggerProps}>
            <TriggerContent />
          </Button>
        )}
      >
        {listNode}
        <div className="border-t border-border px-4 py-2.5 text-center">
          <Link
            to={APP_ROUTES.ADDRESSES}
            onClick={() => setIsOpen(false)}
            className="text-small font-semibold text-accent hover:underline"
          >
            {CHECKOUT_SAVED_ADDRESS_TEXTS.MANAGE_LINK_DESKTOP}
          </Link>
        </div>
      </Popover>
    );
  }

  return (
    <>
      <Button variant="text" aria-expanded={isOpen} onClick={() => setIsOpen(true)}>
        <TriggerContent />
      </Button>
      <Dialog
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        title={CHECKOUT_SAVED_ADDRESS_TEXTS.sheetTitle(kind)}
        isBodyScrolling
        actions={
          <LinkButton variant="secondary" fullWidth to={APP_ROUTES.ADDRESSES}>
            {CHECKOUT_SAVED_ADDRESS_TEXTS.MANAGE_ADDRESSES}
          </LinkButton>
        }
      >
        <div className="-mx-4 border-t border-border">{listNode}</div>
      </Dialog>
    </>
  );
}

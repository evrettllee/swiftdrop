import { BriefcaseIcon, GraduationCapIcon, HouseIcon, MapPinIcon } from '@phosphor-icons/react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { resolveInitialLabelMode } from '../model/address-label';

type AddressTypeIconProps = {
  label: string | null;
};

function renderTypeGlyph(label: string | null) {
  const mode = resolveInitialLabelMode(label);

  switch (mode) {
    case 'Дом':
      return <HouseIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />;
    case 'Работа':
      return <BriefcaseIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />;
    case 'Учёба':
      return <GraduationCapIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />;
    case 'other':
    case 'none':
      return <MapPinIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />;
  }
}

export function AddressTypeIcon({ label }: AddressTypeIconProps) {
  return (
    <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-muted text-fg-secondary">
      {renderTypeGlyph(label)}
    </span>
  );
}

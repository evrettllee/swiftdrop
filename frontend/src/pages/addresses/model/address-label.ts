import { SAVED_ADDRESS_LABEL_PRESETS } from '../config/texts';

export type AddressLabelPreset = (typeof SAVED_ADDRESS_LABEL_PRESETS)[number];
export type AddressLabelMode = AddressLabelPreset | 'other' | 'none';

export function isAddressLabelPreset(label: string): label is AddressLabelPreset {
  return SAVED_ADDRESS_LABEL_PRESETS.some((preset) => preset === label);
}

export function resolveInitialLabelMode(label: string | null): AddressLabelMode {
  const trimmed = label?.trim() ?? '';
  if (trimmed === '') {
    return 'none';
  }
  return isAddressLabelPreset(trimmed) ? trimmed : 'other';
}

export function resolveNextLabelState(
  currentMode: AddressLabelMode,
  clickedMode: AddressLabelMode,
  currentValue: string,
): { mode: AddressLabelMode; value: string } {
  if (clickedMode === 'none' || currentMode === clickedMode) {
    return { mode: 'none', value: '' };
  }
  if (clickedMode === 'other') {
    const preserved = isAddressLabelPreset(currentValue) ? '' : currentValue;
    return { mode: 'other', value: preserved };
  }
  return { mode: clickedMode, value: clickedMode };
}

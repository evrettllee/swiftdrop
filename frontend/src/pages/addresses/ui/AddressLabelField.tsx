import { useId } from 'react';
import { SAVED_ADDRESS_FIELD_LENGTH } from '@/entities/saved-address';
import { ToggleChip } from '@/shared/ui/chip';
import { Input } from '@/shared/ui/input';
import { ADDRESSES_TEXTS, SAVED_ADDRESS_LABEL_PRESETS } from '../config/texts';
import { type AddressLabelMode, resolveNextLabelState } from '../model/address-label';

type AddressLabelFieldProps = {
  mode: AddressLabelMode;
  value: string;
  error?: string;
  disabled: boolean;
  onModeValueChange: (mode: AddressLabelMode, value: string) => void;
};

export function AddressLabelField({
  mode,
  value,
  error,
  disabled,
  onModeValueChange,
}: AddressLabelFieldProps) {
  const groupId = useId();

  function handleChipClick(target: AddressLabelMode): void {
    const next = resolveNextLabelState(mode, target, value);
    onModeValueChange(next.mode, next.value);
  }

  return (
    <div role="group" aria-labelledby={groupId} className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <span id={groupId} className="text-small font-semibold text-fg">
          {ADDRESSES_TEXTS.FIELD_LABEL}
        </span>
        <div className="flex flex-wrap gap-2">
          {SAVED_ADDRESS_LABEL_PRESETS.map((preset) => (
            <ToggleChip
              key={preset}
              label={preset}
              isPressed={mode === preset}
              hasCheck
              disabled={disabled}
              onClick={() => handleChipClick(preset)}
            />
          ))}
          <ToggleChip
            label={ADDRESSES_TEXTS.OTHER_LABEL}
            isPressed={mode === 'other'}
            hasCheck
            disabled={disabled}
            onClick={() => handleChipClick('other')}
          />
        </div>
      </div>
      {mode === 'other' ? (
        <Input
          label={ADDRESSES_TEXTS.FIELD_CUSTOM_LABEL}
          placeholder={ADDRESSES_TEXTS.FIELD_CUSTOM_LABEL_PLACEHOLDER}
          value={value}
          maxLength={SAVED_ADDRESS_FIELD_LENGTH.LABEL}
          error={error}
          disabled={disabled}
          onChange={(event) => onModeValueChange('other', event.target.value)}
        />
      ) : null}
    </div>
  );
}

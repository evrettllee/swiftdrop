import { type ChangeEvent, type ReactNode, useRef } from 'react';
import type { AddressSuggestion } from '@/shared/api';
import { ADDRESS_TEXT_MAX_LENGTH } from '@/shared/config';
import { Input } from '@/shared/ui/input';
import { NO_ACTIVE_INDEX } from './address-field';
import { AddressSuggestions } from './AddressSuggestions';
import { SEARCH_STATUS } from './search-status';
import { useAddressCombobox } from './useAddressCombobox';
import { useOutsidePointerClose } from './useSuggestionsPosition';

type AddressFieldProps = {
  label: string;
  labelAdornment?: ReactNode;
  value: string;
  placeholder?: string;
  onChange: (value: string) => void;
  onSelect: (suggestion: AddressSuggestion) => void;
  onFocus?: () => void;
  isLookingUp?: boolean;
  error?: string;
};

export function AddressField({
  label,
  labelAdornment,
  value,
  placeholder,
  onChange,
  onSelect,
  onFocus,
  isLookingUp = false,
  error,
}: AddressFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const combobox = useAddressCombobox(value, onSelect);
  const { status, activeIndex, isOpen, isListShown, isEmptyShown, close } = combobox;
  const isPopupVisible = isListShown || isEmptyShown;

  useOutsidePointerClose(isPopupVisible, inputRef, panelRef, close);

  function handleChange(event: ChangeEvent<HTMLInputElement>): void {
    onChange(event.target.value);
    combobox.open();
  }

  return (
    <Input
      ref={inputRef}
      label={label}
      labelAdornment={labelAdornment}
      value={value}
      placeholder={placeholder}
      maxLength={ADDRESS_TEXT_MAX_LENGTH}
      autoComplete="off"
      role="combobox"
      aria-expanded={isListShown}
      aria-controls={isListShown ? combobox.listboxId : undefined}
      aria-autocomplete="list"
      aria-activedescendant={
        isListShown && activeIndex !== NO_ACTIVE_INDEX
          ? combobox.getOptionId(activeIndex)
          : undefined
      }
      error={error}
      hint={status === SEARCH_STATUS.ERROR ? (combobox.message ?? undefined) : undefined}
      onChange={handleChange}
      onKeyDown={combobox.handleKeyDown}
      onFocus={onFocus}
      onBlur={close}
      loading={isLookingUp || (isOpen && status === SEARCH_STATUS.LOADING)}
      popup={
        isPopupVisible ? (
          <AddressSuggestions
            listboxId={combobox.listboxId}
            label={label}
            currentValue={value}
            suggestions={combobox.suggestions}
            activeIndex={activeIndex}
            activationMode={combobox.activationMode}
            isListShown={isListShown}
            anchorRef={inputRef}
            panelRef={panelRef}
            getOptionId={combobox.getOptionId}
            onSelect={combobox.select}
            onActivate={combobox.hoverIndex}
          />
        ) : null
      }
    />
  );
}

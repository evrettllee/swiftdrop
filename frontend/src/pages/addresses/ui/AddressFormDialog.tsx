import { type FormEvent, useState } from 'react';
import { type SavedAddress, SAVED_ADDRESS_FIELD_LENGTH } from '@/entities/saved-address';
import { ADDRESS_PLACEHOLDER } from '@/shared/config';
import { AddressField } from '@/shared/ui/address-field';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { Dialog } from '@/shared/ui/dialog';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Input } from '@/shared/ui/input';
import { ADDRESSES_TEXTS } from '../config/texts';
import {
  type AddressFormErrors,
  type AddressFormValues,
  applySuggestionToAddressForm,
  buildInitialAddressForm,
  validateAddressForm,
} from '../model/address-form';
import { type AddressLabelMode, resolveInitialLabelMode } from '../model/address-label';
import type { AddressDialogState } from '../model/useAddressesPage';
import { AddressLabelField } from './AddressLabelField';

const ADDRESS_FORM_ID = 'saved-address-form';

type AddressFormDialogProps = {
  dialog: AddressDialogState;
  isSaving: boolean;
  submitError: string | null;
  onClose: () => void;
  onSubmit: (values: AddressFormValues) => Promise<void>;
};

type FormBodyProps = {
  initialAddress: SavedAddress | null;
  isSaving: boolean;
  submitError: string | null;
  onSubmit: (values: AddressFormValues) => Promise<void>;
};

function AddressFormFields({ initialAddress, isSaving, submitError, onSubmit }: FormBodyProps) {
  const [values, setValues] = useState<AddressFormValues>(() =>
    buildInitialAddressForm(initialAddress),
  );
  const [labelMode, setLabelMode] = useState<AddressLabelMode>(() =>
    resolveInitialLabelMode(initialAddress?.label ?? null),
  );
  const [errors, setErrors] = useState<AddressFormErrors>({});

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const validationErrors = validateAddressForm(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length === 0 && !isSaving) {
      void onSubmit(values);
    }
  }

  return (
    <form id={ADDRESS_FORM_ID} noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
      {submitError === null ? null : <InlineAlert variant="error">{submitError}</InlineAlert>}
      <AddressLabelField
        mode={labelMode}
        value={values.label}
        error={errors.label}
        disabled={isSaving}
        onModeValueChange={(nextMode, nextLabel) => {
          setLabelMode(nextMode);
          setValues((current) => ({ ...current, label: nextLabel }));
          setErrors((current) => ({ ...current, label: undefined }));
        }}
      />
      <AddressField
        label={ADDRESSES_TEXTS.FIELD_ADDRESS}
        placeholder={ADDRESS_PLACEHOLDER}
        value={values.addressText}
        error={errors.addressText}
        onChange={(addressText) => {
          setValues((current) => ({ ...current, addressText, point: null, parts: null }));
          setErrors((current) => ({ ...current, addressText: undefined }));
        }}
        onSelect={(suggestion) => {
          setValues((current) => applySuggestionToAddressForm(current, suggestion));
          setErrors((current) => ({ ...current, addressText: undefined }));
        }}
      />
      <p className="-mt-2 text-small text-fg-secondary">{ADDRESSES_TEXTS.FIELD_ADDRESS_HINT}</p>
      <Input
        label={ADDRESSES_TEXTS.FIELD_APARTMENT}
        placeholder={ADDRESSES_TEXTS.FIELD_APARTMENT_PLACEHOLDER}
        value={values.apartment}
        maxLength={SAVED_ADDRESS_FIELD_LENGTH.APARTMENT}
        error={errors.apartment}
        disabled={isSaving}
        onChange={(event) => {
          const apartment = event.target.value;
          setValues((current) => ({ ...current, apartment }));
          setErrors((current) => ({ ...current, apartment: undefined }));
        }}
      />
      <Checkbox
        label={ADDRESSES_TEXTS.FIELD_IS_DEFAULT}
        checked={values.isDefault}
        disabled={isSaving}
        onChange={(event) => {
          const checked = event.target.checked;
          setValues((current) => ({ ...current, isDefault: checked }));
        }}
      />
    </form>
  );
}

export function AddressFormDialog({
  dialog,
  isSaving,
  submitError,
  onClose,
  onSubmit,
}: AddressFormDialogProps) {
  const isOpen = dialog.kind !== 'closed';
  const editingAddress = dialog.kind === 'edit' ? dialog.address : null;
  const title =
    dialog.kind === 'edit'
      ? ADDRESSES_TEXTS.EDIT_DIALOG_TITLE
      : ADDRESSES_TEXTS.CREATE_DIALOG_TITLE;
  const formKey =
    dialog.kind === 'edit' ? `edit-${dialog.address.addressId}` : `create-${dialog.kind}`;

  return (
    <Dialog
      width="wide"
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      actions={
        <>
          <Button type="submit" form={ADDRESS_FORM_ID} loading={isSaving}>
            {isSaving ? ADDRESSES_TEXTS.SAVING : ADDRESSES_TEXTS.SAVE}
          </Button>
          <Button variant="secondary" disabled={isSaving} onClick={onClose}>
            {ADDRESSES_TEXTS.CANCEL}
          </Button>
        </>
      }
    >
      {isOpen ? (
        <AddressFormFields
          key={formKey}
          initialAddress={editingAddress}
          isSaving={isSaving}
          submitError={submitError}
          onSubmit={onSubmit}
        />
      ) : null}
    </Dialog>
  );
}

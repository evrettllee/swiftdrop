import type { Ref } from 'react';
import { DELIVERY_CODE_LENGTH } from '@/shared/config';
import { NumericCodeField } from '@/shared/ui/numeric-code';
import { DELIVERY_CODE_TEXTS } from '../config/texts';

type DeliveryCodeFieldProps = {
  code: string;
  error: string | null;
  isWrong: boolean;
  isPending: boolean;
  hintId: string;
  inputRef: Ref<HTMLInputElement>;
  onChange: (code: string) => void;
};

export function DeliveryCodeField(props: DeliveryCodeFieldProps) {
  return (
    <NumericCodeField
      length={DELIVERY_CODE_LENGTH}
      label={DELIVERY_CODE_TEXTS.LABEL}
      size="tall"
      {...props}
    />
  );
}

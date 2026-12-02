import { DELIVERY_CODE_LENGTH } from '@/shared/config';
import { pasteIntoNumericCode, toNumericCode } from '@/shared/ui/numeric-code';

export function toDeliveryCode(text: string): string {
  return toNumericCode(text, DELIVERY_CODE_LENGTH);
}

export function pasteIntoDeliveryCode(
  value: string,
  pasted: string,
  start: number,
  end: number,
): string {
  return pasteIntoNumericCode(value, pasted, start, end, DELIVERY_CODE_LENGTH);
}

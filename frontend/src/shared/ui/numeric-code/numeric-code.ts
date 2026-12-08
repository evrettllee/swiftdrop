const NON_DIGITS = /\D/g;

export function toNumericCode(text: string, length: number): string {
  return text.replace(NON_DIGITS, '').slice(0, length);
}

export function pasteIntoNumericCode(
  value: string,
  pasted: string,
  start: number,
  end: number,
  length: number,
): string {
  return toNumericCode(`${value.slice(0, start)}${pasted}${value.slice(end)}`, length);
}

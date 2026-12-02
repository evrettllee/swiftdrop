import { type ClipboardEvent, type Ref, useId } from 'react';
import { COLOR_TRANSITION_CLASS, ID_PART } from '@/shared/config';
import { joinClassNames } from '@/shared/lib/class-names';
import { FieldError } from '@/shared/ui/field-error';
import { pasteIntoNumericCode, toNumericCode } from './numeric-code';

const CELL_BASE_CLASS = `grid place-items-center rounded-sm border bg-surface text-heading-md font-semibold tabular-nums shadow-sm ${COLOR_TRANSITION_CLASS}`;

const CELL_HEIGHT_CLASSES = {
  compact: 'h-13',
  tall: 'h-14',
} as const;

type NumericCodeFieldProps = {
  length: number;
  label: string;
  code: string;
  error: string | null;
  isWrong: boolean;
  isPending: boolean;
  hintId: string;
  inputRef: Ref<HTMLInputElement>;
  onChange: (code: string) => void;
  size?: keyof typeof CELL_HEIGHT_CLASSES;
};

function getCellBorder(index: number, code: string, length: number, isWrong: boolean): string {
  if (isWrong) {
    return 'border-danger';
  }

  const isActive = index === Math.min(code.length, length - 1);

  return isActive ? 'border-border peer-focus:border-accent' : 'border-border';
}

export function NumericCodeField({
  length,
  label,
  code,
  error,
  isWrong,
  isPending,
  hintId,
  inputRef,
  onChange,
  size = 'tall',
}: NumericCodeFieldProps) {
  const id = useId();
  const errorId = `${id}-${ID_PART.ERROR}`;
  const cells = Array.from({ length }, (_, index) => index);

  function handlePaste(event: ClipboardEvent<HTMLInputElement>): void {
    const field = event.currentTarget;
    event.preventDefault();
    onChange(
      pasteIntoNumericCode(
        field.value,
        event.clipboardData.getData('text'),
        field.selectionStart ?? field.value.length,
        field.selectionEnd ?? field.value.length,
        length,
      ),
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-small font-semibold text-fg">
        {label}
      </label>
      <div className="relative grid auto-cols-fr grid-flow-col gap-2">
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={length}
          value={code}
          readOnly={isPending}
          aria-invalid={isWrong}
          aria-describedby={error === null ? hintId : errorId}
          className="peer absolute inset-0 size-full text-body opacity-0"
          onChange={(event) => onChange(toNumericCode(event.target.value, length))}
          onPaste={handlePaste}
        />
        {cells.map((index) => (
          <span
            key={index}
            aria-hidden="true"
            className={joinClassNames(
              CELL_BASE_CLASS,
              CELL_HEIGHT_CLASSES[size],
              getCellBorder(index, code, length, isWrong),
            )}
          >
            {code[index]}
          </span>
        ))}
      </div>
      {error === null ? null : (
        <div role="alert">
          <FieldError id={errorId}>{error}</FieldError>
        </div>
      )}
    </div>
  );
}

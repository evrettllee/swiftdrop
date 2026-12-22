import type { ReactNode } from 'react';
import { TruncatedText } from '@/shared/ui/truncated-text';

type FactProps = {
  label: string;
  className?: string;
  valueClassName?: string;
  children: ReactNode;
};

export function Fact({ label, className = '', valueClassName = '', children }: FactProps) {
  return (
    <div className={`flex min-w-0 flex-col ${className}`}>
      <dt className="text-small text-fg-secondary">{label}</dt>
      {typeof children === 'string' ? (
        <TruncatedText
          as="dd"
          text={children}
          className={`tabular-nums ${valueClassName}`.trim()}
        />
      ) : (
        <dd className={`truncate tabular-nums ${valueClassName}`.trim()}>{children}</dd>
      )}
    </div>
  );
}

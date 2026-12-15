import type { ReactNode } from 'react';
import { PUBLIC_CONTAINER_CLASS, PUBLIC_SCROLL_OFFSET_CLASS } from '@/shared/config';

type LandingSectionProps = {
  id: string;
  tone?: 'page' | 'surface' | 'surface-top';
  children: ReactNode;
};

const TONE_CLASS = {
  page: '',
  surface: 'border-y border-border bg-surface',
  'surface-top': 'border-t border-border bg-surface',
} as const;

export function LandingSection({ id, tone = 'page', children }: LandingSectionProps) {
  return (
    <section id={id} className={`${PUBLIC_SCROLL_OFFSET_CLASS} ${TONE_CLASS[tone]}`}>
      <div className={`${PUBLIC_CONTAINER_CLASS} w-full py-24`}>{children}</div>
    </section>
  );
}

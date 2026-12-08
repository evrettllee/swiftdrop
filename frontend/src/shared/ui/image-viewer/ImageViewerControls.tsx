import { CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { IconButton } from '@/shared/ui/icon-button';
import { Tooltip } from '@/shared/ui/tooltip';

type ImageViewerControlsProps = {
  currentIndex: number;
  total: number;
  prevLabel: string;
  nextLabel: string;
  counterText: string;
  onPrev: () => void;
  onNext: () => void;
};

const NAV_BUTTON_SURFACE =
  'border border-border-elevated bg-surface-elevated text-fg shadow-md hover:bg-surface-muted disabled:pointer-events-none disabled:opacity-40';

export function ImageViewerControls({
  currentIndex,
  total,
  prevLabel,
  nextLabel,
  counterText,
  onPrev,
  onNext,
}: ImageViewerControlsProps): ReactNode {
  const canPrev = currentIndex > 0;
  const canNext = currentIndex < total - 1;

  return (
    <>
      <div
        onClick={(event) => event.stopPropagation()}
        className="fixed top-[max(0.75rem,env(safe-area-inset-top))] left-1/2 z-10 flex h-11 -translate-x-1/2 items-center rounded-full border border-border-elevated bg-surface-elevated px-3.5 text-small font-medium text-fg shadow-md select-none"
      >
        {counterText}
      </div>
      <div
        onClick={(event) => event.stopPropagation()}
        className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[calc(50%+0.5rem)] z-10 lg:top-1/2 lg:right-auto lg:bottom-auto lg:left-[max(1rem,env(safe-area-inset-left))] lg:-translate-y-1/2"
      >
        <Tooltip content={prevLabel} enabled={canPrev}>
          <IconButton
            aria-label={prevLabel}
            disabled={!canPrev}
            onClick={onPrev}
            className={NAV_BUTTON_SURFACE}
          >
            <CaretLeftIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
          </IconButton>
        </Tooltip>
      </div>
      <div
        onClick={(event) => event.stopPropagation()}
        className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-[calc(50%+0.5rem)] z-10 lg:top-1/2 lg:right-[max(1rem,env(safe-area-inset-right))] lg:bottom-auto lg:left-auto lg:-translate-y-1/2"
      >
        <Tooltip content={nextLabel} enabled={canNext}>
          <IconButton
            aria-label={nextLabel}
            disabled={!canNext}
            onClick={onNext}
            className={NAV_BUTTON_SURFACE}
          >
            <CaretRightIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />
          </IconButton>
        </Tooltip>
      </div>
    </>
  );
}

import { type ReactNode, useEffect } from 'react';
import { UI_TEXTS } from '@/shared/config';
import { useChatScroll } from './useChatScroll';

type ChatScrollLogProps = {
  label: string;
  firstKey: number | null;
  lastKey: number | null;
  isLastOwn: boolean;
  isLoaded: boolean;
  hasOlder: boolean;
  isLoadingOlder: boolean;
  loadOlder: () => Promise<void>;
  children: ReactNode;
};

export function ChatScrollLog({
  label,
  firstKey,
  lastKey,
  isLastOwn,
  isLoaded,
  hasOlder,
  isLoadingOlder,
  loadOlder,
  children,
}: ChatScrollLogProps) {
  const { scroller, handleScroll, requestOlder } = useChatScroll({
    firstKey,
    lastKey,
    isLastOwn,
    isLoaded,
    hasOlder,
    isLoadingOlder,
    loadOlder,
  });

  useEffect(() => {
    const element = scroller.current;

    if (isLoaded && element !== null && element.scrollHeight <= element.clientHeight) {
      requestOlder();
    }
  });

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {isLoaded && isLoadingOlder ? (
        <div
          role="status"
          aria-label={UI_TEXTS.LOADING}
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-0.5 overflow-hidden bg-border"
        >
          <div className="h-full w-full animate-pulse bg-accent motion-reduce:animate-none" />
        </div>
      ) : null}
      <div
        ref={scroller}
        role="log"
        tabIndex={0}
        aria-live="off"
        aria-label={label}
        aria-busy={!isLoaded || isLoadingOlder}
        onScroll={handleScroll}
        className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain p-4"
      >
        {children}
      </div>
    </div>
  );
}

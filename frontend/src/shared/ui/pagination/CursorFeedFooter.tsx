import { type ListPageSize, PAGINATION_TEXTS } from '@/shared/config';
import { formatCount } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { PageSizeSelect } from './PageSizeSelect';

type CursorFeedFooterProps = {
  shown: number;
  total: number | null;
  pageSize: ListPageSize;
  hasMore: boolean;
  isLoading: boolean;
  showMoreLabel?: string;
  shownText?: string;
  errorMessage?: string | null;
  retryLabel?: string;
  onPageSizeChange: (size: ListPageSize) => void;
  onShowMore: () => void;
  onRetry?: () => void;
};

export function CursorFeedFooter({
  shown,
  total,
  pageSize,
  hasMore,
  isLoading,
  showMoreLabel = PAGINATION_TEXTS.SHOW_MORE,
  shownText,
  errorMessage = null,
  retryLabel,
  onPageSizeChange,
  onShowMore,
  onRetry,
}: CursorFeedFooterProps) {
  if (shown <= 0) {
    if (errorMessage === null) {
      return null;
    }

    return (
      <InlineAlert variant="error" title={errorMessage}>
        {onRetry !== undefined && retryLabel !== undefined ? (
          <Button variant="text" onClick={onRetry}>
            {retryLabel}
          </Button>
        ) : null}
      </InlineAlert>
    );
  }

  const countLabel =
    shownText ??
    (total === null
      ? null
      : `Показано ${formatCount(shown)} из ${formatCount(Math.max(shown, total))}`);

  return (
    <div className="flex flex-col gap-3">
      {errorMessage === null ? null : (
        <InlineAlert variant="error" title={errorMessage}>
          {onRetry !== undefined && retryLabel !== undefined ? (
            <Button variant="text" onClick={onRetry}>
              {retryLabel}
            </Button>
          ) : null}
        </InlineAlert>
      )}
      {hasMore ? (
        <Button variant="secondary" fullWidth loading={isLoading} onClick={onShowMore}>
          {showMoreLabel}
        </Button>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PageSizeSelect value={pageSize} onChange={onPageSizeChange} />
        {countLabel === null ? null : (
          <span className="text-caption text-fg-secondary tabular-nums">{countLabel}</span>
        )}
      </div>
    </div>
  );
}

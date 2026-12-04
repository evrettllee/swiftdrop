import { StarIcon } from '@phosphor-icons/react';
import { hasCourierRating } from '@/entities/courier';
import { LIST_STATUS } from '@/shared/config';
import { APP_ROUTES } from '@/shared/routes';
import { Breadcrumbs } from '@/shared/ui/breadcrumbs';
import { Button, LinkButton } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { PageTitle } from '@/shared/ui/page-title';
import { Skeleton } from '@/shared/ui/skeleton';
import { COURIER_REVIEWS_TEXTS } from '../config/texts';
import { useCourierReviews } from '../model/useCourierReviews';
import { CourierReviewCard } from './CourierReviewCard';
import { CourierReviewsSummary } from './CourierReviewsSummary';
import { CourierReviewsToolbar } from './CourierReviewsToolbar';

function CourierReviewsReadyContent({ model }: { model: ReturnType<typeof useCourierReviews> }) {
  return (
    <>
      <CourierReviewsSummary
        summary={model.summary}
        distribution={model.distribution}
        selectedRating={model.ratingFilter}
        onSelectRating={model.setRatingFilter}
      />
      <CourierReviewsToolbar
        ratingFilter={model.ratingFilter}
        sort={model.sort}
        onRatingFilterChange={model.setRatingFilter}
        onSortChange={model.setSort}
      />
      {model.items.length === 0 ? (
        <EmptyState
          icon={StarIcon}
          title={COURIER_REVIEWS_TEXTS.FILTERED_EMPTY_TITLE}
          text={COURIER_REVIEWS_TEXTS.FILTERED_EMPTY_TEXT}
        >
          <Button variant="secondary" onClick={model.resetFilters}>
            {COURIER_REVIEWS_TEXTS.RESET_FILTER}
          </Button>
        </EmptyState>
      ) : (
        <ul aria-label={COURIER_REVIEWS_TEXTS.PAGE_TITLE} className="flex flex-col gap-3">
          {model.items.map((item) => (
            <li key={item.reviewId}>
              <CourierReviewCard item={item} />
            </li>
          ))}
        </ul>
      )}
      {model.loadMoreError === null ? null : (
        <InlineAlert variant="error">{model.loadMoreError}</InlineAlert>
      )}
      {model.nextCursor === null ? null : (
        <div>
          <Button
            variant="secondary"
            loading={model.isLoadingMore}
            disabled={model.isLoadingMore}
            onClick={() => {
              void model.loadMore();
            }}
          >
            {COURIER_REVIEWS_TEXTS.SHOW_MORE}
          </Button>
        </div>
      )}
    </>
  );
}

export function CourierReviewsPage() {
  const model = useCourierReviews();
  const hasAnyReviews = hasCourierRating(model.summary.ratingAverage, model.summary.ratingCount);

  return (
    <div className="flex flex-col gap-6 lg:gap-8">
      <div className="flex flex-col gap-3">
        <Breadcrumbs
          label={COURIER_REVIEWS_TEXTS.BREADCRUMB_LABEL}
          parent={{
            label: COURIER_REVIEWS_TEXTS.BREADCRUMB_PARENT,
            to: APP_ROUTES.COURIER_PROFILE,
          }}
          current={COURIER_REVIEWS_TEXTS.BREADCRUMB_CURRENT}
        />
        <PageTitle>{COURIER_REVIEWS_TEXTS.PAGE_TITLE}</PageTitle>
      </div>
      {model.status === LIST_STATUS.LOADING ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-lg" />
          <Skeleton className="h-28 w-full rounded-lg" />
        </div>
      ) : null}
      {model.status === LIST_STATUS.ERROR ? (
        <InlineAlert variant="error" title={COURIER_REVIEWS_TEXTS.LOAD_ERROR_TITLE}>
          <div className="flex flex-col gap-3">
            <p>{model.errorMessage ?? COURIER_REVIEWS_TEXTS.LOAD_ERROR_FALLBACK}</p>
            <div>
              <Button variant="secondary" onClick={model.reload}>
                {COURIER_REVIEWS_TEXTS.RETRY}
              </Button>
            </div>
          </div>
        </InlineAlert>
      ) : null}
      {model.status === LIST_STATUS.READY && !hasAnyReviews ? (
        <EmptyState
          icon={StarIcon}
          title={COURIER_REVIEWS_TEXTS.EMPTY_TITLE}
          text={COURIER_REVIEWS_TEXTS.EMPTY_TEXT}
        >
          <LinkButton variant="secondary" to={APP_ROUTES.COURIER_PROFILE}>
            {COURIER_REVIEWS_TEXTS.BACK_TO_PROFILE}
          </LinkButton>
        </EmptyState>
      ) : null}
      {model.status === LIST_STATUS.READY && hasAnyReviews ? (
        <CourierReviewsReadyContent model={model} />
      ) : null}
    </div>
  );
}

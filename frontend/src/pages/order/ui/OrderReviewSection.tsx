import { useId } from 'react';
import {
  ORDER_STATUS,
  type OrderDetails,
  type OrderReviewSummary,
  REVIEW_COMMENT_MAX_LENGTH,
} from '@/shared/api';
import { countCharacters, formatShortDate, formatTime } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { FieldError } from '@/shared/ui/field-error';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { Panel } from '@/shared/ui/panel';
import { RATING_STAR_SIZE, StarRatingDisplay, StarRatingInput } from '@/shared/ui/rating';
import { TextArea } from '@/shared/ui/textarea';
import { showToast } from '@/shared/ui/toast';
import { ORDER_REVIEW_TEXTS } from '../config/review';
import { useOrderReview } from '../model/useOrderReview';

const REVIEW_TOAST_KEY = 'order-review-submitted';
const REVIEW_DATE_SEPARATOR = ', ';

type OrderReviewSectionProps = {
  order: OrderDetails;
  onReviewSubmitted: () => void;
};

type ReviewFormPanelProps = {
  model: ReturnType<typeof useOrderReview>;
  ratingErrorId: string;
};

function SubmittedReviewCard({ review }: { review: OrderReviewSummary }) {
  const formattedDate = `${formatShortDate(review.createdAt)}${REVIEW_DATE_SEPARATOR}${formatTime(review.createdAt)}`;

  return (
    <Panel
      title={ORDER_REVIEW_TEXTS.READONLY_TITLE}
      aside={<span className="text-small text-fg-secondary tabular-nums">{formattedDate}</span>}
    >
      <div className="flex flex-wrap items-center gap-2">
        <StarRatingDisplay
          value={review.rating}
          size={RATING_STAR_SIZE.MEDIUM}
          label={ORDER_REVIEW_TEXTS.readonlyRatingLabel(review.rating)}
        />
        <span className="font-semibold tabular-nums">
          {ORDER_REVIEW_TEXTS.ratingValue(review.rating)}
        </span>
      </div>
      {review.comment === null ? (
        <p className="text-small text-fg-secondary">{ORDER_REVIEW_TEXTS.NO_COMMENT}</p>
      ) : (
        <p className="whitespace-pre-wrap text-pretty break-words">{review.comment}</p>
      )}
    </Panel>
  );
}

function ReviewFormPanel({ model, ratingErrorId }: ReviewFormPanelProps) {
  return (
    <Panel title={ORDER_REVIEW_TEXTS.FORM_TITLE} description={ORDER_REVIEW_TEXTS.FORM_SUBTITLE}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void model.submit();
        }}
        className="flex flex-col gap-4"
      >
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-3">
            <StarRatingInput
              value={model.rating}
              label={ORDER_REVIEW_TEXTS.RATING_GROUP_LABEL}
              optionLabel={ORDER_REVIEW_TEXTS.ratingOption}
              describedBy={model.ratingError === null ? undefined : ratingErrorId}
              disabled={model.isSubmitting}
              onChange={model.selectRating}
            />
            {model.rating === null ? null : (
              <span className="text-small font-semibold text-fg-secondary tabular-nums">
                {ORDER_REVIEW_TEXTS.ratingSelected(model.rating)}
              </span>
            )}
          </div>
          {model.ratingError === null ? null : (
            <FieldError id={ratingErrorId}>{model.ratingError}</FieldError>
          )}
        </div>
        <TextArea
          label={ORDER_REVIEW_TEXTS.COMMENT_LABEL}
          placeholder={ORDER_REVIEW_TEXTS.COMMENT_PLACEHOLDER}
          value={model.comment}
          maxLength={REVIEW_COMMENT_MAX_LENGTH}
          characterCount={countCharacters(model.comment)}
          enforceNativeMaxLength={false}
          error={model.commentError ?? undefined}
          disabled={model.isSubmitting}
          counterLabel={ORDER_REVIEW_TEXTS.counter}
          onChange={(event) => model.changeComment(event.target.value)}
        />
        {model.submitError === null ? null : (
          <InlineAlert variant="error">{model.submitError}</InlineAlert>
        )}
        <div>
          <Button type="submit" loading={model.isSubmitting} disabled={model.isSubmitting}>
            {ORDER_REVIEW_TEXTS.SUBMIT}
          </Button>
        </div>
      </form>
    </Panel>
  );
}

export function OrderReviewSection({ order, onReviewSubmitted }: OrderReviewSectionProps) {
  const ratingErrorId = useId();
  const model = useOrderReview({
    orderId: order.orderId,
    status: order.status,
    initialReview: order.review,
    onSubmitted: () => {
      showToast({
        key: REVIEW_TOAST_KEY,
        variant: 'success',
        title: ORDER_REVIEW_TEXTS.SUBMIT_SUCCESS,
        text: ORDER_REVIEW_TEXTS.FORM_SUBTITLE,
      });
      onReviewSubmitted();
    },
    onRefresh: onReviewSubmitted,
  });

  if (order.status !== ORDER_STATUS.DELIVERED) {
    return null;
  }

  if (model.review !== null) {
    return (
      <>
        <SubmittedReviewCard review={model.review} />
        <p role="status" className="sr-only">
          {model.isJustSubmitted ? ORDER_REVIEW_TEXTS.SUBMIT_SUCCESS : ''}
        </p>
      </>
    );
  }

  return <ReviewFormPanel model={model} ratingErrorId={ratingErrorId} />;
}

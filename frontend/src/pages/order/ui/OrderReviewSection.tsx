import { PencilSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { DeleteReviewDialog, ORDER_REVIEW_TEXTS, ReviewForm } from '@/features/order-review';
import { ORDER_STATUS, type OrderDetails, type OrderReviewSummary } from '@/shared/api';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { formatShortDate, formatTime } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { Panel } from '@/shared/ui/panel';
import { RATING_STAR_SIZE, StarRatingDisplay } from '@/shared/ui/rating';
import { useOrderReview } from '../model/useOrderReview';

const REVIEW_DATE_SEPARATOR = ', ';

type OrderReviewSectionProps = {
  order: OrderDetails;
  onReviewSubmitted: () => void;
};

type SubmittedReviewCardProps = {
  review: OrderReviewSummary;
  canManage: boolean;
  onEdit: () => void;
  onDelete: () => void;
};

function SubmittedReviewCard({ review, canManage, onEdit, onDelete }: SubmittedReviewCardProps) {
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
      {canManage ? (
        <div className="flex flex-col gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              icon={
                <PencilSimpleIcon size={ICON_SIZE.SMALL} weight={ICON_WEIGHT} aria-hidden="true" />
              }
              onClick={onEdit}
            >
              {ORDER_REVIEW_TEXTS.EDIT_ACTION}
            </Button>
            <Button
              variant="text"
              icon={<TrashIcon size={ICON_SIZE.SMALL} weight={ICON_WEIGHT} aria-hidden="true" />}
              onClick={onDelete}
            >
              {ORDER_REVIEW_TEXTS.DELETE_ACTION}
            </Button>
          </div>
          <p className="text-caption text-fg-secondary">{ORDER_REVIEW_TEXTS.EDIT_WINDOW_HINT}</p>
        </div>
      ) : null}
    </Panel>
  );
}

export function OrderReviewSection({ order, onReviewSubmitted }: OrderReviewSectionProps) {
  const model = useOrderReview({
    orderId: order.orderId,
    status: order.status,
    initialReview: order.review,
    onChanged: onReviewSubmitted,
  });

  if (order.status !== ORDER_STATUS.DELIVERED) {
    return null;
  }

  return (
    <>
      {model.review !== null && !model.isEditing ? (
        <SubmittedReviewCard
          review={model.review}
          canManage={model.canManage}
          onEdit={model.startEdit}
          onDelete={model.openDelete}
        />
      ) : (
        <Panel
          title={
            model.isEditing ? ORDER_REVIEW_TEXTS.EDIT_FORM_TITLE : ORDER_REVIEW_TEXTS.FORM_TITLE
          }
          description={ORDER_REVIEW_TEXTS.FORM_SUBTITLE}
        >
          <ReviewForm
            model={model.form}
            onCancel={model.isEditing ? model.cancelEdit : undefined}
          />
        </Panel>
      )}
      <DeleteReviewDialog
        orderId={order.orderId}
        isOpen={model.isDeleteOpen}
        onClose={model.closeDelete}
        onDeleted={model.handleDeleted}
        onConflict={model.handleDeleteConflict}
      />
      <p role="status" className="sr-only">
        {model.statusMessage ?? ''}
      </p>
    </>
  );
}

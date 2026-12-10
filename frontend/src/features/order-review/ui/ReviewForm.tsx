import { useEffect, useId } from 'react';
import { REVIEW_COMMENT_MAX_LENGTH } from '@/shared/api';
import { countCharacters } from '@/shared/lib/format';
import { Button } from '@/shared/ui/button';
import { FieldError } from '@/shared/ui/field-error';
import { InlineAlert } from '@/shared/ui/inline-alert';
import { StarRatingInput } from '@/shared/ui/rating';
import { TextArea } from '@/shared/ui/textarea';
import { ORDER_REVIEW_TEXTS } from '../config/texts';
import { registerVisibleReviewSurface } from '../model/post-delivery-prompt';
import type { useReviewForm } from '../model/useReviewForm';

type ReviewFormProps = {
  formId?: string;
  model: ReturnType<typeof useReviewForm>;
  onCancel?: () => void;
  hideActions?: boolean;
};

export function ReviewForm({ formId, model, onCancel, hideActions = false }: ReviewFormProps) {
  const ratingErrorId = useId();
  const submitLabel = model.isEdit ? ORDER_REVIEW_TEXTS.SAVE_CHANGES : ORDER_REVIEW_TEXTS.SUBMIT;

  useEffect(() => registerVisibleReviewSurface(), []);

  return (
    <form
      id={formId}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void model.submit();
      }}
      className="flex flex-col gap-4"
    >
      <div className="flex flex-col gap-2">
        <StarRatingInput
          value={model.rating}
          label={ORDER_REVIEW_TEXTS.RATING_GROUP_LABEL}
          optionLabel={ORDER_REVIEW_TEXTS.ratingOption}
          describedBy={model.ratingError === null ? undefined : ratingErrorId}
          disabled={model.isSubmitting}
          onChange={model.selectRating}
        />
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
      {hideActions ? null : (
        <div className="flex flex-col gap-2 *:w-full lg:flex-row-reverse lg:justify-start lg:gap-3 lg:*:w-auto">
          <Button type="submit" loading={model.isSubmitting} disabled={model.isSubmitting}>
            {submitLabel}
          </Button>
          {onCancel === undefined ? null : (
            <Button
              type="button"
              variant="secondary"
              disabled={model.isSubmitting}
              onClick={onCancel}
            >
              {ORDER_REVIEW_TEXTS.CANCEL}
            </Button>
          )}
        </div>
      )}
    </form>
  );
}

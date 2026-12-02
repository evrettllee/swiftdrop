import { CheckCircleIcon } from '@phosphor-icons/react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { LinkButton } from '@/shared/ui/button';
import { SET_PASSWORD_TEXTS } from '../config/texts';

type RecoverySuccessProps = {
  targetRoute: string;
};

export function RecoverySuccess({ targetRoute }: RecoverySuccessProps) {
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <CheckCircleIcon
        size={ICON_SIZE.XLARGE}
        weight={ICON_WEIGHT}
        aria-hidden="true"
        className="text-success"
      />
      <div className="flex flex-col gap-3">
        <h1 className="text-heading-md font-semibold text-balance">
          {SET_PASSWORD_TEXTS.RECOVERY_SUCCESS_TITLE}
        </h1>
        <p className="text-body text-pretty text-fg-secondary">
          {SET_PASSWORD_TEXTS.RECOVERY_SUCCESS_TEXT}
        </p>
      </div>
      <div className="w-full pt-2">
        <LinkButton to={targetRoute} fullWidth>
          {SET_PASSWORD_TEXTS.RECOVERY_SUCCESS_ACTION}
        </LinkButton>
      </div>
    </div>
  );
}

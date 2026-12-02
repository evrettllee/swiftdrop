import { ClockIcon } from '@phosphor-icons/react';
import { ICON_SIZE, ICON_WEIGHT } from '@/shared/config';
import { APP_ROUTES } from '@/shared/routes';
import { LinkButton } from '@/shared/ui/button';
import { TextLink } from '@/shared/ui/text-link';
import { SET_PASSWORD_TEXTS } from '../config/texts';

type InvalidLinkProps = {
  isRecovery?: boolean;
};

export function InvalidLink({ isRecovery = false }: InvalidLinkProps) {
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <ClockIcon
        size={ICON_SIZE.XLARGE}
        weight={ICON_WEIGHT}
        aria-hidden="true"
        className="text-fg-secondary"
      />
      <div className="flex flex-col gap-4.5">
        <h1 className="text-heading-md font-semibold text-balance">
          {SET_PASSWORD_TEXTS.INVALID_TITLE}
        </h1>
        <p className="lg:max-w-75 self-center text-body text-pretty text-fg-secondary">
          {isRecovery ? SET_PASSWORD_TEXTS.INVALID_RECOVERY_TEXT : SET_PASSWORD_TEXTS.INVALID_TEXT}
        </p>
      </div>
      <div className="flex w-full flex-col items-center gap-3 pt-2">
        <LinkButton to={APP_ROUTES.AUTH} fullWidth>
          {SET_PASSWORD_TEXTS.INVALID_ACTION}
        </LinkButton>
        <TextLink to={APP_ROUTES.FORGOT_PASSWORD} variant="standalone">
          {SET_PASSWORD_TEXTS.REQUEST_NEW_LINK}
        </TextLink>
      </div>
    </div>
  );
}

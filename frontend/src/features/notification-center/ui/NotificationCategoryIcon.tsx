import {
  ChatCircleIcon,
  CreditCardIcon,
  LifebuoyIcon,
  PackageIcon,
  ShieldCheckIcon,
  StarIcon,
  WarningCircleIcon,
} from '@phosphor-icons/react';
import type { ReactNode } from 'react';
import {
  ICON_SIZE,
  ICON_WEIGHT,
  NOTIFICATION_CATEGORY,
  type NotificationCategory,
} from '@/shared/config';

type NotificationCategoryIconProps = {
  category: NotificationCategory;
};

export function NotificationCategoryIcon({ category }: NotificationCategoryIconProps): ReactNode {
  switch (category) {
    case NOTIFICATION_CATEGORY.ORDERS:
      return <PackageIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />;
    case NOTIFICATION_CATEGORY.PAYMENTS:
      return <CreditCardIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />;
    case NOTIFICATION_CATEGORY.CHAT:
      return <ChatCircleIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />;
    case NOTIFICATION_CATEGORY.SUPPORT:
      return <LifebuoyIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />;
    case NOTIFICATION_CATEGORY.REVIEWS:
      return <StarIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />;
    case NOTIFICATION_CATEGORY.OPERATIONS:
      return <WarningCircleIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />;
    case NOTIFICATION_CATEGORY.SECURITY:
      return <ShieldCheckIcon size={ICON_SIZE.MEDIUM} weight={ICON_WEIGHT} aria-hidden="true" />;
  }
}

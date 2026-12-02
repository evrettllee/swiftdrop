import { expect, test } from '@playwright/test';
import { SUPPORT_TICKET_STATUS } from '@/shared/staff-api';
import { PRIMARY_ACTION_PLACE, primaryActionPlace } from '@/shared/ui/empty-state';
import { SUPPORT_TEXTS } from '../config/texts';
import { getSupportEmptyStateProps } from './empty-state';

test('should keep identical empty-state composition and action placement across open and closed tabs', () => {
  const openProps = getSupportEmptyStateProps(SUPPORT_TICKET_STATUS.OPEN);
  const closedProps = getSupportEmptyStateProps(SUPPORT_TICKET_STATUS.CLOSED);

  expect(openProps).toEqual({
    title: 'Обращений пока нет',
    text: 'Если что-то пошло не так, напишите в поддержку',
    actionLabel: SUPPORT_TEXTS.NEW,
  });
  expect(closedProps).toEqual({
    title: 'Обращений пока нет',
    text: 'Здесь появятся решённые обращения',
    actionLabel: SUPPORT_TEXTS.NEW,
  });

  expect(primaryActionPlace({ isLoading: false, isEmpty: true })).toBe(PRIMARY_ACTION_PLACE.EMPTY);
  expect(primaryActionPlace({ isLoading: false, isEmpty: false })).toBe(
    PRIMARY_ACTION_PLACE.HEADER,
  );
});

import type { ConflictException } from '@nestjs/common';
import {
  AUTO_SEARCH_TIMEOUT_MS,
  MANUAL_ASSIGNMENT_DEADLINE_MS,
} from '@/common/constants/orders.constants';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import type { OrderDispatchService } from '@/modules/assignment/services/order-dispatch.service';
import type { OrderEventsService } from '@/modules/tracking/services/order-events.service';
import { fakeAssignment, fakeOrderRow, setCalls } from '@test/support/manager-assignment-fakes';
import { ManagerAssignmentRestartService } from './manager-assignment-restart.service';

const NOW = new Date('2026-10-30T10:30:00Z');
const REQUEST = {
  managerUserId: 7,
  orderId: 42,
  expectedCourierId: 5,
  reason: 'Курьер не отвечает',
  now: NOW,
};

const rejection = async (promise: Promise<unknown>) =>
  (await promise.catch((caught: unknown) => caught)) as ConflictException;

describe('ManagerAssignmentRestartService deadline rules', () => {
  it.each([AUTO_SEARCH_TIMEOUT_MS, MANUAL_ASSIGNMENT_DEADLINE_MS])(
    'should refuse restart after %i ms without unassigning the active courier',
    async (elapsedMs) => {
      const paidAt = new Date(NOW.getTime() - elapsedMs);
      const fakes = fakeAssignment([[fakeOrderRow(ORDER_STATUS.COURIER_ASSIGNED, 5, 1, paidAt)]]);
      const dispatch = jest.fn();
      const service = new ManagerAssignmentRestartService(
        fakes.locks,
        fakes.notifierService,
        { publishOrderCourier: jest.fn() } as unknown as OrderEventsService,
        { dispatch } as unknown as OrderDispatchService,
      );

      const error = await rejection(service.restart(REQUEST));

      expect(error.getResponse()).toMatchObject({ statusCode: 409, code: 'ORDER_NOT_RESTARTABLE' });
      expect(setCalls(fakes.fake)).toEqual([]);
      expect(dispatch).not.toHaveBeenCalled();
      expect(fakes.notifier.unassigned).not.toHaveBeenCalled();
    },
  );
});

import {
  BadRequestException,
  ConflictException,
  type ExecutionContext,
  NotFoundException,
} from '@nestjs/common';
import type { Database } from '@/database/database.module';
import { queueDatabase } from '@test/support/queue-database';
import { SupportTicketWritableGuard } from './support-ticket-writable.guard';

function createContext(
  params: Record<string, string | undefined>,
  user?: { userId: number; role: string },
): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => ({ params, user }),
    }),
  } as unknown as ExecutionContext;
}

describe('SupportTicketWritableGuard', () => {
  it('should reject an invalid ticketId with 400 before hitting the database', async () => {
    const fake = queueDatabase([]);
    const guard = new SupportTicketWritableGuard(fake.db as unknown as Database);

    await expect(
      guard.canActivate(createContext({ ticketId: 'abc' }, { userId: 7, role: 'client' })),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(fake.calls).toEqual([]);
  });

  it('should reject an admin user with 404 without querying tickets', async () => {
    const fake = queueDatabase([]);
    const guard = new SupportTicketWritableGuard(fake.db as unknown as Database);

    await expect(
      guard.canActivate(createContext({ ticketId: '3' }, { userId: 1, role: 'admin' })),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(fake.calls).toEqual([]);
  });

  it('should reject a missing or foreign ticket with 404', async () => {
    const fake = queueDatabase([[]]);
    const guard = new SupportTicketWritableGuard(fake.db as unknown as Database);

    await expect(
      guard.canActivate(createContext({ ticketId: '3' }, { userId: 7, role: 'client' })),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('should reject a closed ticket with 409 TICKET_CLOSED', async () => {
    const fake = queueDatabase([[{ ticketId: 3, userId: 7, status: 'closed' }]]);
    const guard = new SupportTicketWritableGuard(fake.db as unknown as Database);

    const err = await guard
      .canActivate(createContext({ ticketId: '3' }, { userId: 7, role: 'client' }))
      .catch((caught: unknown) => caught);

    expect(err).toBeInstanceOf(ConflictException);
    expect((err as ConflictException).getResponse()).toMatchObject({ code: 'TICKET_CLOSED' });
  });

  it('should allow an open ticket for its author', async () => {
    const fake = queueDatabase([[{ ticketId: 3, userId: 7, status: 'open' }]]);
    const guard = new SupportTicketWritableGuard(fake.db as unknown as Database);

    await expect(
      guard.canActivate(createContext({ ticketId: '3' }, { userId: 7, role: 'client' })),
    ).resolves.toBe(true);
  });
});

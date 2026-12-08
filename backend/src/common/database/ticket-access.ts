import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { and, eq, isNull, sql } from 'drizzle-orm';
import {
  ROW_LOCK_NO_KEY_UPDATE,
  ROW_LOCK_SHARE,
  SINGLE_ROW_LIMIT,
} from '@/common/constants/database.constants';
import { ROLE, type RoleName } from '@/common/enums/role.enum';
import type { SupportTicketStatus } from '@/common/enums/support-ticket.enum';
import type { Database, Transaction } from '@/database/database.module';
import { roles, supportTickets, users } from '@/database/schema';
import { AUTH_ERROR_MESSAGES } from '@/modules/auth/constants/access.constants';

export type TicketActor = { userId: number; role: RoleName };

export type AccessibleTicket = { ticketId: number; userId: number; status: SupportTicketStatus };

export type TicketRoomAccess = { ticket: AccessibleTicket | null; actorBlocked: boolean };

const TICKET_STAFF_ROLES = new Set<RoleName>([ROLE.MANAGER]);
const TICKET_AUTHOR_ROLES = new Set<RoleName>([ROLE.CLIENT, ROLE.COURIER]);

export function isTicketStaff(role: RoleName): boolean {
  return TICKET_STAFF_ROLES.has(role);
}

export async function findAccessibleTicket(
  executor: Database | Transaction,
  ticketId: number,
  actor: TicketActor,
  options: { lock?: boolean } = {},
): Promise<AccessibleTicket | null> {
  const isStaff = isTicketStaff(actor.role);

  if (!isStaff && !TICKET_AUTHOR_ROLES.has(actor.role)) {
    return null;
  }

  const query = executor
    .select({
      ticketId: supportTickets.ticketId,
      userId: supportTickets.userId,
      status: supportTickets.status,
    })
    .from(supportTickets)
    .where(
      and(
        eq(supportTickets.ticketId, ticketId),
        isStaff ? undefined : eq(supportTickets.userId, actor.userId),
      ),
    )
    .limit(SINGLE_ROW_LIMIT);
  const [ticket] = await (options.lock ? query.for(ROW_LOCK_NO_KEY_UPDATE) : query);

  return ticket ?? null;
}

export async function ticketRoomAccess(
  db: Database,
  ticketId: number,
  actor: TicketActor,
): Promise<TicketRoomAccess> {
  const isStaff = isTicketStaff(actor.role);
  const visible = isStaff || TICKET_AUTHOR_ROLES.has(actor.role);
  const [row] = await db
    .select({
      actorBlocked: users.isBlocked,
      ticketId: supportTickets.ticketId,
      userId: supportTickets.userId,
      status: supportTickets.status,
    })
    .from(users)
    .leftJoin(
      supportTickets,
      and(
        eq(supportTickets.ticketId, ticketId),
        visible ? undefined : sql`false`,
        isStaff ? undefined : eq(supportTickets.userId, users.userId),
      ),
    )
    .where(and(eq(users.userId, actor.userId), isNull(users.deletedAt)))
    .limit(SINGLE_ROW_LIMIT);
  const ticket =
    row?.ticketId && row.userId !== null && row.status !== null
      ? { ticketId: row.ticketId, userId: row.userId, status: row.status }
      : null;

  return { ticket, actorBlocked: row?.actorBlocked ?? true };
}

export async function lockActiveTicketActor(tx: Transaction, actor: TicketActor): Promise<void> {
  const [row] = await tx
    .select({
      isBlocked: users.isBlocked,
      deletedAt: users.deletedAt,
      roleName: roles.name,
    })
    .from(users)
    .innerJoin(roles, eq(roles.roleId, users.roleId))
    .where(eq(users.userId, actor.userId))
    .limit(SINGLE_ROW_LIMIT)
    .for(ROW_LOCK_SHARE, { of: users });

  if (!row || row.isBlocked || row.deletedAt !== null) {
    throw new UnauthorizedException(AUTH_ERROR_MESSAGES.INVALID_SESSION);
  }

  if (row.roleName !== actor.role) {
    throw new ForbiddenException();
  }
}

import {
  buildAdminAvatarUrl,
  buildClientOrderCourierAvatarUrl,
  buildCourierOrderSenderAvatarUrl,
  buildManagerCourierAvatarUrl,
  buildManagerOrderClientAvatarUrl,
  buildManagerSupportAuthorAvatarUrl,
  buildOwnAvatarUrl,
  eligibleAvatarUpdatedAt,
} from './avatar-url';

const USER_ID = 42;
const COURIER_ID = 9;
const ORDER_ID = 101;
const TICKET_ID = 17;
const VERSION_DATE = new Date('2026-11-30T12:00:00.000Z');
const VERSION_MS = VERSION_DATE.getTime();

describe('avatar-url', () => {
  it('should return null when timestamp is missing', () => {
    expect(buildOwnAvatarUrl(null)).toBeNull();
    expect(buildOwnAvatarUrl(undefined)).toBeNull();
    expect(buildAdminAvatarUrl(USER_ID, null)).toBeNull();
    expect(buildManagerCourierAvatarUrl(COURIER_ID, null)).toBeNull();
    expect(buildClientOrderCourierAvatarUrl(ORDER_ID, null)).toBeNull();
    expect(buildCourierOrderSenderAvatarUrl(ORDER_ID, null)).toBeNull();
    expect(buildManagerOrderClientAvatarUrl(ORDER_ID, null)).toBeNull();
    expect(buildManagerSupportAuthorAvatarUrl(TICKET_ID, null)).toBeNull();
  });

  it('should return versioned context-specific avatar URLs when timestamp is present', () => {
    expect(buildOwnAvatarUrl(VERSION_DATE)).toBe(`/api/profile/avatar?v=${VERSION_MS}`);
    expect(buildAdminAvatarUrl(USER_ID, VERSION_DATE)).toBe(
      `/api/admin/users/${USER_ID}/avatar?v=${VERSION_MS}`,
    );
    expect(buildManagerCourierAvatarUrl(COURIER_ID, VERSION_DATE)).toBe(
      `/api/manager/couriers/${COURIER_ID}/avatar?v=${VERSION_MS}`,
    );
    expect(buildClientOrderCourierAvatarUrl(ORDER_ID, VERSION_DATE)).toBe(
      `/api/orders/${ORDER_ID}/courier/avatar?v=${VERSION_MS}`,
    );
    expect(buildCourierOrderSenderAvatarUrl(ORDER_ID, VERSION_DATE)).toBe(
      `/api/couriers/me/orders/${ORDER_ID}/sender/avatar?v=${VERSION_MS}`,
    );
    expect(buildManagerOrderClientAvatarUrl(ORDER_ID, VERSION_DATE)).toBe(
      `/api/manager/orders/${ORDER_ID}/client/avatar?v=${VERSION_MS}`,
    );
    expect(buildManagerSupportAuthorAvatarUrl(TICKET_ID, VERSION_DATE)).toBe(
      `/api/manager/support/tickets/${TICKET_ID}/author/avatar?v=${VERSION_MS}`,
    );
  });

  it('should return timestamp only for eligible active non-blocked users', () => {
    expect(eligibleAvatarUpdatedAt(VERSION_DATE, false, null, true)).toBe(VERSION_DATE);
    expect(eligibleAvatarUpdatedAt(null, false, null, true)).toBeNull();
    expect(eligibleAvatarUpdatedAt(VERSION_DATE, true, null, true)).toBeNull();
    expect(eligibleAvatarUpdatedAt(VERSION_DATE, false, VERSION_DATE, true)).toBeNull();
    expect(eligibleAvatarUpdatedAt(VERSION_DATE, false, null, false)).toBeNull();
  });
});

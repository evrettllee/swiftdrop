import { listNotificationsSchema, notificationIdParamSchema } from './notifications.dto';

describe('Notifications DTO schemas', () => {
  it('should accept valid cursor pagination query and reject invalid parameters', () => {
    const empty = listNotificationsSchema.parse({});
    expect(empty.pagination).toEqual({ mode: 'cursor', limit: 20, position: null });

    const custom = listNotificationsSchema.parse({ limit: '50' });
    expect(custom.pagination).toEqual({ mode: 'cursor', limit: 50, position: null });

    expect(listNotificationsSchema.safeParse({ limit: '51' }).success).toBe(false);
    expect(listNotificationsSchema.safeParse({ limit: '0' }).success).toBe(false);
    expect(listNotificationsSchema.safeParse({ page: '1' }).success).toBe(false);
    expect(listNotificationsSchema.safeParse({ sort: 'createdAt:asc' }).success).toBe(false);
    expect(listNotificationsSchema.safeParse({ userId: '2' }).success).toBe(false);
  });

  it('should validate positive integer notificationId params strictly', () => {
    expect(notificationIdParamSchema.parse({ notificationId: '42' })).toEqual({
      notificationId: 42,
    });
    expect(notificationIdParamSchema.safeParse({ notificationId: '0' }).success).toBe(false);
    expect(notificationIdParamSchema.safeParse({ notificationId: 'abc' }).success).toBe(false);
  });
});

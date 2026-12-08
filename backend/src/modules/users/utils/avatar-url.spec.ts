import { buildAdminAvatarUrl, buildOwnAvatarUrl } from './avatar-url';

const USER_ID = 42;
const VERSION_DATE = new Date('2026-11-30T12:00:00.000Z');
const VERSION_MS = VERSION_DATE.getTime();

describe('avatar-url', () => {
  it('should return null for own avatar URL when timestamp is missing', () => {
    expect(buildOwnAvatarUrl(null)).toBeNull();
    expect(buildOwnAvatarUrl(undefined)).toBeNull();
  });

  it('should return versioned own avatar endpoint URL when timestamp is present', () => {
    expect(buildOwnAvatarUrl(VERSION_DATE)).toBe(`/api/profile/avatar?v=${VERSION_MS}`);
  });

  it('should return null for admin avatar URL when timestamp is missing', () => {
    expect(buildAdminAvatarUrl(USER_ID, null)).toBeNull();
    expect(buildAdminAvatarUrl(USER_ID, undefined)).toBeNull();
  });

  it('should return versioned admin avatar endpoint URL when timestamp is present', () => {
    expect(buildAdminAvatarUrl(USER_ID, VERSION_DATE)).toBe(
      `/api/admin/users/${USER_ID}/avatar?v=${VERSION_MS}`,
    );
  });
});

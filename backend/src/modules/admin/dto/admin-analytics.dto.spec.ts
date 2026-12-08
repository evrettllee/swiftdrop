import { serviceFailuresSchema } from './admin-analytics.dto';

describe('serviceFailuresSchema', () => {
  it('should accept defaults and supported sorts and limits', () => {
    expect(serviceFailuresSchema.parse({})).toEqual({
      from: undefined,
      to: undefined,
      sort: { key: 'lastAt', direction: 'desc' },
      page: 1,
      limit: 20,
    });

    expect(
      serviceFailuresSchema.parse({
        from: '2026-10-01',
        to: '2026-10-07',
        sort: 'repeats:asc',
        page: '2',
        limit: '50',
      }),
    ).toEqual({
      from: '2026-10-01',
      to: '2026-10-07',
      sort: { key: 'repeats', direction: 'asc' },
      page: 2,
      limit: 50,
    });

    expect(serviceFailuresSchema.safeParse({ limit: '100' }).success).toBe(true);
  });

  it('should reject invalid limits, deep offsets, unsupported sort fields, and unknown keys', () => {
    expect(serviceFailuresSchema.safeParse({ limit: '0' }).success).toBe(false);
    expect(serviceFailuresSchema.safeParse({ limit: '101' }).success).toBe(false);
    expect(serviceFailuresSchema.safeParse({ sort: 'message:asc' }).success).toBe(false);
    expect(serviceFailuresSchema.safeParse({ sort: 'lastAt:up' }).success).toBe(false);
    expect(serviceFailuresSchema.safeParse({ page: '102', limit: '100' }).success).toBe(false);
    expect(serviceFailuresSchema.safeParse({ extra: '1' }).success).toBe(false);
    expect(serviceFailuresSchema.safeParse({ from: '2026-10-10', to: '2026-10-01' }).success).toBe(
      false,
    );
  });
});

import { TOKEN_KIND } from '@/common/enums/token-kind.enum';
import type { NotificationsService } from '@/modules/notifications/services/notifications.service';
import type { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import { queueDatabase } from '@test/support/queue-database';
import { PASSWORD_LINK_TTL_MS } from '../constants/password-links.constants';
import { hashOpaqueToken } from '../utils/opaque-token';
import { PasswordLinksService, isWellFormedLinkToken } from './password-links.service';
import type { TokensService } from './tokens.service';

const NOW_MS = Date.UTC(2026, 10, 13, 9, 0);
const INPUT = { userId: 7, kind: TOKEN_KIND.INVITE, createdBy: 1 };

describe('PasswordLinksService.issue', () => {
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW_MS });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function issueWith() {
    const fake = queueDatabase([[], []]);
    const service = new PasswordLinksService(
      fake.db,
      {} as TokensService,
      { disconnectUser: jest.fn() } as unknown as RealtimeEventsService,
      {
        createInTx: jest.fn().mockResolvedValue([]),
        publish: jest.fn(),
      } as unknown as NotificationsService,
    );

    return { fake, service, issue: () => service.issue(fake.tx, INPUT) };
  }

  it('should mark the active links used before it inserts the new one', async () => {
    const { fake, issue } = issueWith();

    await issue();

    const methods = fake.calls.map((call) => call.method);

    expect(methods.indexOf('update')).toBeLessThan(methods.indexOf('insert'));
    expect(fake.calls.find((call) => call.method === 'set')?.args[0]).toHaveProperty('usedAt');
  });

  it('should keep only the hash of the token and give the token with its expiry', async () => {
    const { fake, issue } = issueWith();

    const { token, expiresAt } = await issue();
    const inserted = fake.calls.find((call) => call.method === 'values')?.args[0];

    expect(isWellFormedLinkToken(token)).toBe(true);
    expect(expiresAt.getTime()).toBe(NOW_MS + PASSWORD_LINK_TTL_MS[TOKEN_KIND.INVITE]);
    expect(inserted).toEqual({
      userId: INPUT.userId,
      kind: INPUT.kind,
      createdBy: INPUT.createdBy,
      tokenHash: hashOpaqueToken(token),
      expiresAt,
    });
    expect(JSON.stringify(inserted)).not.toContain(token);
  });

  it('should store targetEmail and use 30-minute expiry for recovery links', async () => {
    const { fake, service } = issueWith();

    const { token, expiresAt } = await service.issue(fake.tx, {
      userId: 9,
      kind: TOKEN_KIND.RECOVERY,
      createdBy: null,
      targetEmail: 'client@example.com',
    });
    const inserted = fake.calls.find((call) => call.method === 'values')?.args[0];

    expect(isWellFormedLinkToken(token)).toBe(true);
    expect(expiresAt.getTime()).toBe(NOW_MS + PASSWORD_LINK_TTL_MS[TOKEN_KIND.RECOVERY]);
    expect(inserted).toEqual({
      userId: 9,
      kind: TOKEN_KIND.RECOVERY,
      createdBy: null,
      targetEmail: 'client@example.com',
      tokenHash: hashOpaqueToken(token),
      expiresAt,
    });
  });

  it('should reject issuing a recovery link without targetEmail', async () => {
    const { fake, service } = issueWith();

    await expect(
      service.issue(fake.tx, {
        userId: 9,
        kind: TOKEN_KIND.RECOVERY,
        createdBy: null,
        targetEmail: '',
      }),
    ).rejects.toThrow();
  });

  it('should give 72 hours for admin links and 30 minutes for recovery links', () => {
    expect(PASSWORD_LINK_TTL_MS[TOKEN_KIND.INVITE]).toBe(72 * 60 * 60 * 1000);
    expect(PASSWORD_LINK_TTL_MS[TOKEN_KIND.RESET]).toBe(72 * 60 * 60 * 1000);
    expect(PASSWORD_LINK_TTL_MS[TOKEN_KIND.RECOVERY]).toBe(30 * 60 * 1000);
  });
});

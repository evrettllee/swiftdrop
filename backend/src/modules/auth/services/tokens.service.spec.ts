import { JwtService } from '@nestjs/jwt';
import { ROLE } from '@/common/enums/role.enum';
import type { Database } from '@/database/database.module';
import {
  ACCESS_TOKEN_TTL_SECONDS,
  JWT_ALGORITHM,
  JWT_ALGORITHMS,
} from '../constants/tokens.constants';
import { TokensService } from './tokens.service';

describe('TokensService.signAccessToken', () => {
  const signAsync = jest.fn<Promise<string>, [Record<string, unknown>, Record<string, unknown>?]>();
  const service = new TokensService({ signAsync } as unknown as JwtService, {} as Database);

  beforeEach(() => {
    signAsync.mockReset().mockResolvedValue('signed-jwt');
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should omit custom iat when sessionsValidAfter is null', async () => {
    await service.signAccessToken({ sub: '1', role: ROLE.CLIENT }, null);

    expect(signAsync).toHaveBeenCalledWith({ sub: '1', role: ROLE.CLIENT });
  });

  it('should omit custom iat when sessionsValidAfter is not in the future', async () => {
    const fixedNow = new Date('2026-11-29T12:00:10.200Z').getTime();
    jest.spyOn(Date, 'now').mockReturnValue(fixedNow);
    const pastCutoff = new Date('2026-11-29T12:00:08.000Z');

    await service.signAccessToken({ sub: '1', role: ROLE.CLIENT }, pastCutoff);

    expect(signAsync).toHaveBeenCalledWith({ sub: '1', role: ROLE.CLIENT });
  });

  it('should set iat to cutoff and shorten expiresIn so exp does not drift on future cutoffs', async () => {
    const fixedNow = new Date('2026-11-29T12:00:05.200Z').getTime();
    jest.spyOn(Date, 'now').mockReturnValue(fixedNow);
    const nowSeconds = Math.floor(fixedNow / 1000);
    const sessionsValidAfter = new Date('2026-11-29T12:00:08.000Z');
    const cutoffSeconds = Math.floor(sessionsValidAfter.getTime() / 1000);

    await service.signAccessToken({ sub: '1', role: ROLE.CLIENT }, sessionsValidAfter);

    expect(signAsync).toHaveBeenCalledWith(
      {
        sub: '1',
        role: ROLE.CLIENT,
        iat: cutoffSeconds,
      },
      { expiresIn: nowSeconds + ACCESS_TOKEN_TTL_SECONDS - cutoffSeconds },
    );
  });

  it('should produce a JWT whose exp stays anchored after repeated cutoff advancements', async () => {
    const fixedNow = new Date('2026-11-29T12:00:05.200Z').getTime();
    jest.spyOn(Date, 'now').mockReturnValue(fixedNow);
    const nowSeconds = Math.floor(fixedNow / 1000);
    const realJwt = new JwtService({
      secret: 'unit-test-jwt-secret-long-enough-32',
      signOptions: { expiresIn: ACCESS_TOKEN_TTL_SECONDS },
    });
    const realService = new TokensService(realJwt, {} as Database);
    const repeatedCutoff = new Date('2026-11-29T12:00:10.000Z');

    const token = await realService.signAccessToken(
      { sub: '1', role: ROLE.CLIENT },
      repeatedCutoff,
    );
    const decoded = realJwt.decode<{ iat: number; exp: number }>(token);

    expect(decoded.iat).toBe(Math.floor(repeatedCutoff.getTime() / 1000));
    expect(decoded.exp).toBe(nowSeconds + ACCESS_TOKEN_TTL_SECONDS);
  });

  it('should accept HS256 tokens and reject HS384 or unsigned tokens', async () => {
    const secret = 'unit-test-jwt-secret-long-enough-32';
    const realJwt = new JwtService({
      secret,
      signOptions: { expiresIn: ACCESS_TOKEN_TTL_SECONDS, algorithm: JWT_ALGORITHM },
      verifyOptions: { algorithms: [...JWT_ALGORITHMS] },
    });
    const realService = new TokensService(realJwt, {} as Database);
    const validToken = await realService.signAccessToken({
      sub: '1',
      role: ROLE.CLIENT,
      sid: 'sid-1',
    });
    const wrongAlgToken = await realJwt.signAsync(
      { sub: '1', role: ROLE.CLIENT, sid: 'sid-1' },
      { algorithm: 'HS384' },
    );

    const verified = await realService.verifyAccessToken(validToken);
    expect(verified?.sub).toBe('1');
    await expect(realService.verifyAccessToken(wrongAlgToken)).resolves.toBeNull();
    const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString(
      'base64url',
    );
    const nonePayload = Buffer.from(
      JSON.stringify({ sub: '1', role: ROLE.CLIENT, sid: 'sid-1' }),
    ).toString('base64url');
    await expect(
      realService.verifyAccessToken(`${noneHeader}.${nonePayload}.`),
    ).resolves.toBeNull();
  });
});

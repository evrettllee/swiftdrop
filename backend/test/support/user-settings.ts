import type { NestExpressApplication } from '@nestjs/platform-express';
import { USER_SETTINGS_ROUTES } from '@/modules/users/constants/user-settings.constants';
import { COOKIE_HEADER } from './auth';
import { getApi, patchApi } from './http';

export function getMySettings(app: NestExpressApplication, cookies?: string) {
  const req = getApi(app, USER_SETTINGS_ROUTES.BASE);

  return cookies ? req.set(COOKIE_HEADER, cookies) : req;
}

export function patchMySettings(app: NestExpressApplication, cookies?: string) {
  const req = patchApi(app, USER_SETTINGS_ROUTES.BASE);

  return cookies ? req.set(COOKIE_HEADER, cookies) : req;
}

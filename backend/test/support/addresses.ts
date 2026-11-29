import type { NestExpressApplication } from '@nestjs/platform-express';
import { ADDRESSES_ROUTES } from '@/modules/addresses/constants/addresses.constants';
import { COOKIE_HEADER } from './auth';
import { MINSK_PICKUP } from './fixtures';
import { deleteApi, getApi, patchApi, postApi } from './http';

export const VALID_SAVED_ADDRESS = {
  label: 'Дом',
  city: 'Минск',
  street: 'ул. Свердлова',
  house: '13а',
  apartment: '12',
  ...MINSK_PICKUP,
};

export function getAddresses(app: NestExpressApplication, cookies?: string) {
  const req = getApi(app, ADDRESSES_ROUTES.BASE);

  return cookies ? req.set(COOKIE_HEADER, cookies) : req;
}

export function postAddress(
  app: NestExpressApplication,
  cookies: string | undefined,
  body: Record<string, unknown>,
) {
  const req = postApi(app, ADDRESSES_ROUTES.BASE).send(body);

  return cookies ? req.set(COOKIE_HEADER, cookies) : req;
}

export function patchAddress(
  app: NestExpressApplication,
  cookies: string | undefined,
  addressId: number | string,
  body: Record<string, unknown>,
) {
  const req = patchApi(app, `${ADDRESSES_ROUTES.BASE}/${addressId}`).send(body);

  return cookies ? req.set(COOKIE_HEADER, cookies) : req;
}

export function deleteAddress(
  app: NestExpressApplication,
  cookies: string | undefined,
  addressId: number | string,
) {
  const req = deleteApi(app, `${ADDRESSES_ROUTES.BASE}/${addressId}`);

  return cookies ? req.set(COOKIE_HEADER, cookies) : req;
}

import { ConflictException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { DatabaseError } from 'pg';
import {
  ADDRESSES_ONE_DEFAULT_PER_USER_INDEX,
  PG_UNIQUE_VIOLATION_CODE,
} from '@/common/constants/database.constants';
import { ROLE } from '@/common/enums/role.enum';
import type { Database, Transaction } from '@/database/database.module';
import { queueDatabase } from '@test/support/queue-database';
import { SAVED_ADDRESSES_MAX_COUNT } from '../constants/addresses.constants';
import { AddressesService } from './addresses.service';

const NOW = new Date('2026-11-29T12:00:00.000Z');
const SAMPLE_ROW = {
  addressId: 11,
  userId: 4,
  label: 'Дом',
  city: 'Минск',
  street: 'ул. Ленина',
  house: '1',
  apartment: '5',
  latitude: 53.9,
  longitude: 27.56,
  isDefault: false,
  createdAt: NOW,
  updatedAt: NOW,
};

function makeService(rows: unknown[][]) {
  const fake = queueDatabase(rows);
  const db = {
    transaction: <T>(cb: (tx: Transaction) => Promise<T>) => cb(fake.tx),
    select: (...args: Parameters<Transaction['select']>) => fake.tx.select(...args),
  } as unknown as Database;

  return { fake, service: new AddressesService(db) };
}

describe('AddressesService', () => {
  it('should enforce active client, max 20 limit, and map default unique violations cleanly', async () => {
    const { service } = makeService([
      [{ isBlocked: false, deletedAt: null, roleName: ROLE.CLIENT }],
      [{ total: SAVED_ADDRESSES_MAX_COUNT }],
    ]);

    await expect(
      service.create(4, {
        city: 'Минск',
        street: 'ул. Ленина',
        house: '1',
        latitude: 53.9,
        longitude: 27.56,
      }),
    ).rejects.toThrow(ConflictException);

    const inactive = makeService([
      [{ isBlocked: true, deletedAt: null, roleName: ROLE.CLIENT }],
    ]).service;
    await expect(inactive.remove(4, 11)).rejects.toThrow(UnauthorizedException);

    const uniqueError = new DatabaseError('dup', 1, 'error');
    uniqueError.code = PG_UNIQUE_VIOLATION_CODE;
    uniqueError.constraint = ADDRESSES_ONE_DEFAULT_PER_USER_INDEX;
    const fakeConflict = queueDatabase([
      [{ isBlocked: false, deletedAt: null, roleName: ROLE.CLIENT }],
      [{ total: 0 }],
      [],
    ]);
    const conflictTxProxy = new Proxy(fakeConflict.tx, {
      get(target, prop, receiver) {
        if (prop === 'insert') {
          return () => ({
            values: () => ({
              returning: () => Promise.reject(uniqueError),
            }),
          });
        }

        return Reflect.get(target, prop, receiver) as unknown;
      },
    });
    const conflictTx = {
      transaction: <T>(cb: (tx: Transaction) => Promise<T>) => cb(conflictTxProxy),
    } as unknown as Database;

    await expect(
      new AddressesService(conflictTx).create(4, {
        city: 'Минск',
        street: 'ул. Ленина',
        house: '1',
        latitude: 53.9,
        longitude: 27.56,
        isDefault: true,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('should throw NotFoundException when updating or deleting non-owned address and return mapped rows on list', async () => {
    const listed = await makeService([[SAMPLE_ROW]]).service.list(4);
    expect(listed).toHaveLength(1);
    expect(listed[0]).toMatchObject({ addressId: 11, city: 'Минск', isDefault: false });

    const missingUpdate = makeService([
      [{ isBlocked: false, deletedAt: null, roleName: ROLE.CLIENT }],
      [],
    ]).service;
    await expect(missingUpdate.update(4, 99, { city: 'Брест' })).rejects.toThrow(NotFoundException);

    const missingDelete = makeService([
      [{ isBlocked: false, deletedAt: null, roleName: ROLE.CLIENT }],
      [],
    ]).service;
    await expect(missingDelete.remove(4, 99)).rejects.toThrow(NotFoundException);
  });
});

import { ConflictException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { withLockConflict } from '@/common/database/lock-conflict';
import { DRIZZLE } from '@/database/database.constants';
import type { Database, Transaction } from '@/database/database.module';
import { addresses } from '@/database/schema';
import {
  ADDRESSES_MESSAGES,
  ADDRESSES_LOG_MESSAGES as LOG,
  SAVED_ADDRESSES_MAX_COUNT,
} from '../constants/addresses.constants';
import {
  savedAddressStateSchema,
  type CreateSavedAddressDto,
  type UpdateSavedAddressDto,
} from '../dto/saved-address.dto';
import { toSavedAddress } from '../mappers/addresses.mapper';
import type { SavedAddress } from '../types/addresses.types';
import {
  clearDefaultSavedAddress,
  countClientSavedAddresses,
  insertSavedAddressRow,
  listClientSavedAddresses,
  lockActiveClientForAddresses,
  lockClientSavedAddress,
  updateSavedAddressRow,
} from '../utils/addresses-queries';

@Injectable()
export class AddressesService {
  private readonly logger = new Logger(AddressesService.name);

  constructor(@Inject(DRIZZLE) private readonly db: Database) {}

  async list(clientId: number): Promise<SavedAddress[]> {
    const rows = await listClientSavedAddresses(this.db, clientId);

    return rows.map(toSavedAddress);
  }

  async create(clientId: number, dto: CreateSavedAddressDto): Promise<SavedAddress> {
    const created = await this.inLockedTx(clientId, async (tx) => {
      await lockActiveClientForAddresses(tx, clientId);

      if ((await countClientSavedAddresses(tx, clientId)) >= SAVED_ADDRESSES_MAX_COUNT) {
        throw new ConflictException(ADDRESSES_MESSAGES.LIMIT_REACHED);
      }

      const isDefault = dto.isDefault ?? false;
      if (isDefault) {
        await clearDefaultSavedAddress(tx, clientId);
      }

      const inserted = await insertSavedAddressRow(tx, clientId, {
        label: dto.label ?? null,
        city: dto.city,
        street: dto.street,
        house: dto.house,
        apartment: dto.apartment ?? null,
        latitude: dto.latitude,
        longitude: dto.longitude,
        isDefault,
      });

      return toSavedAddress(inserted);
    });

    this.logger.log(`${LOG.CREATED}: user ${clientId}, address ${created.addressId}`);

    return created;
  }

  async update(
    clientId: number,
    addressId: number,
    dto: UpdateSavedAddressDto,
  ): Promise<SavedAddress> {
    const updated = await this.inLockedTx(clientId, async (tx) => {
      await lockActiveClientForAddresses(tx, clientId);
      const current = await lockClientSavedAddress(tx, clientId, addressId);

      if (!current) {
        throw new NotFoundException(ADDRESSES_MESSAGES.NOT_FOUND);
      }

      const nextState = savedAddressStateSchema.parse({
        label: dto.label !== undefined ? dto.label : current.label,
        city: dto.city ?? current.city,
        street: dto.street ?? current.street,
        house: dto.house ?? current.house,
        apartment: dto.apartment !== undefined ? dto.apartment : current.apartment,
        latitude: dto.latitude ?? current.latitude,
        longitude: dto.longitude ?? current.longitude,
        isDefault: dto.isDefault ?? current.isDefault,
      });

      if (nextState.isDefault && !current.isDefault) {
        await clearDefaultSavedAddress(tx, clientId, addressId);
      }

      return toSavedAddress(await updateSavedAddressRow(tx, clientId, addressId, nextState));
    });

    this.logger.log(`${LOG.UPDATED}: user ${clientId}, address ${addressId}`);

    return updated;
  }

  async remove(clientId: number, addressId: number): Promise<void> {
    await this.inLockedTx(clientId, async (tx) => {
      await lockActiveClientForAddresses(tx, clientId);
      const [deleted] = await tx
        .delete(addresses)
        .where(and(eq(addresses.addressId, addressId), eq(addresses.userId, clientId)))
        .returning({ addressId: addresses.addressId });

      if (!deleted) {
        throw new NotFoundException(ADDRESSES_MESSAGES.NOT_FOUND);
      }
    });

    this.logger.log(`${LOG.DELETED}: user ${clientId}, address ${addressId}`);
  }

  private inLockedTx<T>(clientId: number, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return withLockConflict(
      () => this.db.transaction(work),
      ADDRESSES_MESSAGES.BUSY,
      () => this.logger.warn(`${LOG.USER_BUSY}: user ${clientId}`),
    );
  }
}

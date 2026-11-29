import { STORAGE_ERROR_CODE } from '../constants/storage.constants';
import type { StorageGateway } from '../contracts/storage.gateway';
import { StorageOperationError } from '../errors/storage.error';
import { StorageService } from './storage.service';

describe('StorageService', () => {
  it('should return true on safe orphan cleanup success and false when cleanup fails', async () => {
    const deleteObject = jest
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new StorageOperationError(STORAGE_ERROR_CODE.DELETE_FAILED, 'err'));
    const gateway = { deleteObject } as unknown as StorageGateway;
    const service = new StorageService(gateway);

    await expect(service.deleteObjectSafely('chat/a.jpg', 'db_rollback')).resolves.toBe(true);
    await expect(service.deleteObjectSafely('chat/b.jpg', 'db_rollback')).resolves.toBe(false);
    expect(deleteObject).toHaveBeenCalledTimes(2);
  });
});

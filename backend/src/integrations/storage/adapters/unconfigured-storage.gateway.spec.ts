import { STORAGE_ERROR_CODE } from '../constants/storage.constants';
import { StorageUnavailableError } from '../errors/storage.error';
import { UnconfiguredStorageGateway } from './unconfigured-storage.gateway';

describe('UnconfiguredStorageGateway', () => {
  it('should report unconfigured and reject all operations explicitly', async () => {
    const gateway = new UnconfiguredStorageGateway();

    expect(gateway.isConfigured()).toBe(false);
    await expect(gateway.ensureBucket()).rejects.toMatchObject({
      code: STORAGE_ERROR_CODE.UNCONFIGURED,
    });
    await expect(gateway.headObject('chat/a.jpg')).rejects.toBeInstanceOf(StorageUnavailableError);
    await expect(gateway.getObjectStream('chat/a.jpg')).rejects.toBeInstanceOf(
      StorageUnavailableError,
    );
    await expect(gateway.getSignedDownloadUrl('chat/a.jpg')).rejects.toBeInstanceOf(
      StorageUnavailableError,
    );
    await expect(gateway.deleteObject('chat/a.jpg')).rejects.toBeInstanceOf(
      StorageUnavailableError,
    );
  });
});

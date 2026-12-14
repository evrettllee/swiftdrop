import { queueDatabase } from '@test/support/queue-database';
import { ManagerZonesService } from './manager-zones.service';

describe('ManagerZonesService', () => {
  it('should map numeric tariff rates for active manager options', async () => {
    const fake = queueDatabase([
      [
        {
          id: 2,
          name: 'Стандарт',
          pricePerKm: '1.25',
          pricePerKg: '0.40',
          minPrice: '6.50',
          fragileFee: '2.15',
        },
        {
          id: 5,
          name: 'Без доплаты',
          pricePerKm: '0.90',
          pricePerKg: '0.00',
          minPrice: '4.00',
          fragileFee: '0.00',
        },
      ],
    ]);
    const service = new ManagerZonesService(fake.db);

    const result = await service.tariffs();

    expect(result).toEqual([
      {
        id: 2,
        name: 'Стандарт',
        pricePerKm: 1.25,
        pricePerKg: 0.4,
        minPrice: 6.5,
        fragileFee: 2.15,
      },
      {
        id: 5,
        name: 'Без доплаты',
        pricePerKm: 0.9,
        pricePerKg: 0,
        minPrice: 4,
        fragileFee: 0,
      },
    ]);
  });

  it('should return an empty list when no active tariffs exist', async () => {
    const fake = queueDatabase([[]]);
    const service = new ManagerZonesService(fake.db);

    const result = await service.tariffs();

    expect(result).toEqual([]);
  });
});

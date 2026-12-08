import { Logger } from '@nestjs/common';
import { ORDER_STATUS } from '@/common/enums/order-status.enum';
import type { OsrmTripService } from '@/integrations/osrm/services/osrm-trip.service';
import type { CourierLocationEventsService } from '@/modules/couriers/services/courier-location-events.service';
import type { RealtimeEventsService } from '@/modules/realtime/services/realtime-events.service';
import type { OrderEtaDataService } from './order-eta-data.service';
import { OrderEtaStore } from './order-eta-store.service';
import { OrderEtaService } from './order-eta.service';

const ORDER_ID = 7;
const CHANGE = {
  orderId: ORDER_ID,
  status: ORDER_STATUS.COURIER_ASSIGNED,
  estimatedDeliveryAt: null,
  statusChangedAt: new Date(),
  courierId: 9,
};
const OLD_LEG = {
  geometry: 'old',
  toPoint: 'pickup' as const,
  basedOnUpdatedAt: new Date(),
  pickupEtaAt: null,
};

describe('OrderEtaService on a new courier', () => {
  const load = jest.fn();

  beforeAll(() => {
    jest.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  it('should drop the line of the old courier and estimate again at once', async () => {
    const store = new OrderEtaStore();
    const service = new OrderEtaService(
      store,
      { load } as unknown as OrderEtaDataService,
      { isAvailable: () => true } as unknown as OsrmTripService,
      { toOrder: jest.fn() } as unknown as RealtimeEventsService,
      { subscribe: jest.fn() } as unknown as CourierLocationEventsService,
    );
    const entry = store.ensure(ORDER_ID);
    entry.computedAtMs = Date.now();
    entry.courierLeg = OLD_LEG;
    load.mockResolvedValue(null);

    service.onCourierChanges([CHANGE]);
    await new Promise(setImmediate);

    expect(load).toHaveBeenCalledWith(ORDER_ID);
    expect(store.get(ORDER_ID)?.courierLeg ?? null).toBeNull();
  });

  it('should discard an in-flight estimate for the previous courier when reassigned', async () => {
    const store = new OrderEtaStore();
    const save = jest.fn().mockResolvedValue(new Date());
    const getTrip = jest.fn();
    const toOrder = jest.fn();
    let resolveFirstTrip: (value: unknown) => void = () => undefined;
    getTrip.mockReturnValueOnce(new Promise((resolve) => (resolveFirstTrip = resolve)));
    getTrip.mockResolvedValueOnce({
      durationS: 300,
      firstLegDurationS: 100,
      firstLegGeometry: 'new-leg',
    });

    const service = new OrderEtaService(
      store,
      {
        load: jest.fn().mockResolvedValue({
          status: ORDER_STATUS.COURIER_ASSIGNED,
          pickup: { latitude: 53.9, longitude: 27.55 },
          delivery: { latitude: 53.91, longitude: 27.45 },
          vehicleType: 'car',
          position: { latitude: 53.92, longitude: 27.6 },
          locationUpdatedAt: new Date(),
          positionAgeMs: 1_000,
        }),
        save,
      } as unknown as OrderEtaDataService,
      { isAvailable: () => true, getTrip } as unknown as OsrmTripService,
      { toOrder } as unknown as RealtimeEventsService,
      { subscribe: jest.fn() } as unknown as CourierLocationEventsService,
    );

    const first = service.refresh(ORDER_ID, true);
    await new Promise(setImmediate);
    service.onCourierChanges([CHANGE]);

    resolveFirstTrip({ durationS: 900, firstLegDurationS: 400, firstLegGeometry: 'old-leg' });
    await first;

    expect(getTrip).toHaveBeenCalledTimes(2);
    expect(save).toHaveBeenCalledTimes(1);
    expect(toOrder).toHaveBeenCalledTimes(1);
    expect(toOrder).toHaveBeenCalledWith(
      ORDER_ID,
      expect.any(String),
      expect.objectContaining({ courierLeg: { geometry: 'new-leg', toPoint: 'pickup' } }),
    );
  });
});

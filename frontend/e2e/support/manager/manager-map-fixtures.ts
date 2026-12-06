import { fromFixedNow } from '../clock';
import { MANAGER_ORDER_ID } from './manager-order-fixtures';

export const OFFER_ORDER_ID = 48240;

export type MapState = 'free' | 'on_order' | 'offer' | 'no_signal';

export type RawMapCourier = {
  courierId: number;
  name: string;
  avatarUrl: string | null;
  phone: string | null;
  vehicleType: 'foot' | 'bicycle' | 'scooter' | 'car' | 'truck' | null;
  lat: number | null;
  lng: number | null;
  positionAt: string | null;
  positionAgeSec: number | null;
  state: MapState;
  activeOrder: { orderId: number; status: string } | null;
  openOfferOrderId: number | null;
  ratingAverage: number | null;
  ratingCount: number;
};

const STATE_RANK: Record<MapState, number> = { on_order: 0, offer: 1, no_signal: 2, free: 3 };
const VEHICLE_RANK: Record<string, number> = { foot: 0, bicycle: 1, scooter: 2, car: 3, truck: 4 };

export function makeCourierFixture(
  courierId: number,
  name: string,
  point: [number, number] | null,
  patch: Partial<RawMapCourier> = {},
): RawMapCourier {
  const ageSec = patch.positionAgeSec ?? 5;

  return {
    courierId,
    name,
    avatarUrl: null,
    phone: '+375293771290',
    vehicleType: 'car',
    lat: point?.[0] ?? null,
    lng: point?.[1] ?? null,
    positionAt: point === null ? null : fromFixedNow(-ageSec * 1000).toISOString(),
    positionAgeSec: point === null ? null : ageSec,
    state: 'free',
    activeOrder: null,
    openOfferOrderId: null,
    ratingAverage: null,
    ratingCount: 0,
    ...patch,
  };
}

export function mapCouriers(): RawMapCourier[] {
  return [
    makeCourierFixture(1, 'Алина Гордей', [53.91, 27.55], {
      vehicleType: 'scooter',
      ratingAverage: 4.9,
      ratingCount: 12,
    }),
    makeCourierFixture(2, 'Андрей Король', [53.9, 27.58], {
      state: 'on_order',
      activeOrder: { orderId: MANAGER_ORDER_ID, status: 'in_transit' },
      ratingAverage: 4.7,
      ratingCount: 8,
    }),
    makeCourierFixture(3, 'Егор Тарасевич', [53.89, 27.53], {
      vehicleType: 'bicycle',
      state: 'offer',
      openOfferOrderId: OFFER_ORDER_ID,
      ratingAverage: 4.5,
      ratingCount: 3,
    }),
    makeCourierFixture(4, 'Никита Волчек', [53.88, 27.6], {
      state: 'no_signal',
      positionAgeSec: 240,
    }),
    makeCourierFixture(5, 'Игорь Рыбак', [53.92, 27.57], { vehicleType: 'foot', phone: null }),
  ];
}

export function filterAndCountCouriers(items: readonly RawMapCourier[], url: URL) {
  const states = url.searchParams.get('state')?.split(',') ?? null;
  const vehicleTypes = url.searchParams.get('vehicleType')?.split(',') ?? null;
  const search = url.searchParams.get('q')?.trim().toLowerCase() ?? null;
  const scoped = items.filter(
    (item) =>
      (vehicleTypes === null ||
        (item.vehicleType !== null && vehicleTypes.includes(item.vehicleType))) &&
      (search === null ||
        search === '' ||
        item.name.toLowerCase().includes(search) ||
        (item.phone?.toLowerCase().includes(search) ?? false)),
  );
  const counts: Record<MapState, number> = { free: 0, on_order: 0, offer: 0, no_signal: 0 };

  for (const item of scoped) {
    counts[item.state] += 1;
  }

  return {
    counts,
    filtered: scoped.filter((item) => states === null || states.includes(item.state)),
  };
}

export function sortCourierFixtures(items: RawMapCourier[], sortParam: string | null): RawMapCourier[] {
  const [key, dir] = (sortParam ?? 'status:asc').split(':');
  const mul = dir === 'desc' ? -1 : 1;

  return [...items].sort((a, b) => {
    if (key === 'name') {
      return mul * a.name.localeCompare(b.name, 'ru') || mul * (a.courierId - b.courierId);
    }
    if (key === 'vehicle') {
      if (a.vehicleType === null || b.vehicleType === null) {
        return a.vehicleType === b.vehicleType ? a.courierId - b.courierId : a.vehicleType === null ? 1 : -1;
      }
      return mul * (VEHICLE_RANK[a.vehicleType] - VEHICLE_RANK[b.vehicleType]) || a.courierId - b.courierId;
    }
    if (key === 'rating') {
      if (a.ratingAverage === null || b.ratingAverage === null) {
        return a.ratingAverage === b.ratingAverage ? a.courierId - b.courierId : a.ratingAverage === null ? 1 : -1;
      }
      return mul * (a.ratingAverage - b.ratingAverage) || mul * (a.ratingCount - b.ratingCount);
    }
    if (key === 'activity') {
      if (a.positionAt === null || b.positionAt === null) {
        return a.positionAt === b.positionAt ? a.courierId - b.courierId : a.positionAt === null ? 1 : -1;
      }
      return mul * (Date.parse(a.positionAt) - Date.parse(b.positionAt));
    }
    return mul * (STATE_RANK[a.state] - STATE_RANK[b.state]) || a.name.localeCompare(b.name, 'ru');
  });
}

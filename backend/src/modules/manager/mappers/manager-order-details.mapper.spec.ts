import { managerOrderDetailsSchema } from '../dto/manager-order-details.dto';
import {
  DETAILS_AT as AT,
  DETAILS_LATER as LATER,
  MANAGER_ORDER_DETAILS_ROWS as ROWS,
} from './manager-order-details.fixture';
import { toManagerOrderDetails } from './manager-order-details.mapper';

describe('toManagerOrderDetails', () => {
  it('should give every field of the page and nothing more', () => {
    const details = toManagerOrderDetails(ROWS);

    expect(managerOrderDetailsSchema.parse(details)).toEqual(details);
    expect(details).toMatchObject({
      client: {
        id: 7,
        name: 'Иван Петров',
        avatarUrl: `/api/manager/orders/241/client/avatar?v=${AT.getTime()}`,
        phone: '+375291234567',
        email: 'ivan@example.com',
      },
      courier: {
        id: 3,
        name: 'Дмитрий Соколов',
        avatarUrl: `/api/manager/couriers/3/avatar?v=${LATER.getTime()}`,
        ratingAverage: 4.8,
        ratingCount: 5,
      },
      review: { reviewId: 12, rating: 5, comment: 'Всё отлично', createdAt: LATER },
      route: { from: { apartment: '5', latitude: 53.89 }, to: { apartment: null } },
      pricing: { price: 9.23, coefficient: 1.2, tariffName: 'Стандарт' },
      offers: [{ round: 1, courier: { id: 4, name: 'Олег Иванов', vehicleType: null } }],
    });
  });

  it('should map status history actors without exposing ids or client surnames', () => {
    const { history } = toManagerOrderDetails(ROWS);

    expect(history.map((entry) => entry.actor)).toEqual(['client', 'system', 'courier', 'staff']);
    expect(history.map((entry) => entry.actorName)).toEqual([null, null, null, 'Ольга М.']);
    expect(JSON.stringify(history)).not.toContain('changedBy');
    expect(JSON.stringify(history)).not.toContain('Петров');
  });

  it('should give no courier while the order has none', () => {
    const emptyCourier = {
      firstName: null,
      lastName: null,
      phone: null,
      role: null,
      isBlocked: null,
      deletedAt: null,
      avatarUpdatedAt: null,
    };
    const order = { ...ROWS.order, courierId: null, courier: emptyCourier, vehicle: null };
    expect(toManagerOrderDetails({ ...ROWS, order }).courier).toBeNull();
  });

  it('should give tickets and delivery estimate', () => {
    const mapped = toManagerOrderDetails(ROWS);
    expect(mapped.estimatedDeliveryAt).toEqual(LATER);
    expect(mapped.tickets.map((t) => [t.id, t.author])).toEqual([
      [5, 'courier'],
      [6, 'client'],
    ]);
    expect(mapped.tickets[0]).not.toHaveProperty('userId');
  });
});

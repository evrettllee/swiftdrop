export type AnalyticsZoneFixture = {
  zoneId: number | null;
  name: string;
  orders: number;
  onTime: number;
  onTimeTotal: number;
  averageDeliveryMinutes: number | null;
  manualAssigned: number;
  revenue: number;
};

export const DEFAULT_MANAGER_ZONES: readonly AnalyticsZoneFixture[] = [
  {
    zoneId: null,
    name: 'Без зоны',
    orders: 4,
    onTime: 0,
    onTimeTotal: 0,
    averageDeliveryMinutes: null,
    manualAssigned: 1,
    revenue: 56,
  },
  {
    zoneId: 2,
    name: 'Минск, центр',
    orders: 61,
    onTime: 53,
    onTimeTotal: 61,
    averageDeliveryMinutes: 38,
    manualAssigned: 3,
    revenue: 1151,
  },
  {
    zoneId: 1,
    name: 'Минск',
    orders: 214,
    onTime: 197,
    onTimeTotal: 214,
    averageDeliveryMinutes: 33,
    manualAssigned: 5,
    revenue: 3402,
  },
  {
    zoneId: 3,
    name: 'Боровляны',
    orders: 14,
    onTime: 13,
    onTimeTotal: 14,
    averageDeliveryMinutes: 41,
    manualAssigned: 1,
    revenue: 259,
  },
];

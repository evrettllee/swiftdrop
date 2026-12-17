export const ORDER_OUTCOME_TEXTS = {
  deliveredAt: (time: string) => `Доставлен в ${time}`,
  cancelledByStaff: (time: string, name: string) => `Отменён сотрудником в ${time}, ${name}`,
  cancelledByClient: (time: string) => `Отменён клиентом в ${time}`,
  cancelledBySystem: (time: string) => `Отменён автоматически в ${time}`,
  cancelledAt: (time: string) => `Отменён в ${time}`,
  rejectedByStaff: (time: string, name: string) => `Отклонён сотрудником в ${time}, ${name}`,
  rejectedByClient: (time: string) => `Отклонён в ${time}`,
  rejectedBySystem: (time: string) => `Отклонён системой в ${time}`,
  rejectedAt: (time: string) => `Отклонён в ${time}`,
} as const;

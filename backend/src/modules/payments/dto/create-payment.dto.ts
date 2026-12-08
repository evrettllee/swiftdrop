import { z } from 'zod';
import { DB_INTEGER_MAX } from '@/common/constants/database.constants';
import { ORDER_ID_INVALID_MESSAGE } from '@/common/constants/orders.constants';
import { unknownParameterError } from '@/common/schemas/list-query.schema';

export const createPaymentSchema = z.strictObject(
  {
    orderId: z
      .number({ error: ORDER_ID_INVALID_MESSAGE })
      .int(ORDER_ID_INVALID_MESSAGE)
      .positive(ORDER_ID_INVALID_MESSAGE)
      .max(DB_INTEGER_MAX, ORDER_ID_INVALID_MESSAGE),
  },
  { error: unknownParameterError },
);

export type CreatePaymentDto = z.infer<typeof createPaymentSchema>;

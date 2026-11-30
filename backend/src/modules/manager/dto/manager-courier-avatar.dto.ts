import { z } from 'zod';
import { DB_INTEGER_MAX } from '@/common/constants/database.constants';
import { MANAGER_COURIER_VALIDATION_MESSAGES } from '../constants/manager-couriers-map.constants';

export const courierIdParamSchema = z.strictObject({
  courierId: z.coerce
    .number({ error: MANAGER_COURIER_VALIDATION_MESSAGES.COURIER_ID_INVALID })
    .int(MANAGER_COURIER_VALIDATION_MESSAGES.COURIER_ID_INVALID)
    .positive(MANAGER_COURIER_VALIDATION_MESSAGES.COURIER_ID_INVALID)
    .max(DB_INTEGER_MAX, MANAGER_COURIER_VALIDATION_MESSAGES.COURIER_ID_INVALID),
});

export type CourierIdParamDto = z.infer<typeof courierIdParamSchema>;

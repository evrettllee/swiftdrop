import { z } from 'zod';
import { coreAddressShape } from '@/common/schemas/address-fields.schema';
import { packageSpecSchema } from '@/common/schemas/package-spec.schema';
import { buildNameSchema, phoneSchema } from '@/common/schemas/person-fields.schema';
import { ADDRESS_FIELD_LENGTH } from '@/common/constants/field-lengths.constants';
import { ORDERS_VALIDATION_MESSAGES } from '../constants/orders.constants';

// The apartment is optional: an empty text is the same as no apartment.
const apartmentSchema = z
  .string()
  .trim()
  .max(ADDRESS_FIELD_LENGTH.APARTMENT, ORDERS_VALIDATION_MESSAGES.APARTMENT_TOO_LONG)
  .transform((value) => value || undefined)
  .optional();

const orderAddressSchema = z.object({
  ...coreAddressShape,
  apartment: apartmentSchema,
});

// The price is not part of the request: the server calculates it from the route and the package.
export const createOrderSchema = z.object({
  pickup: orderAddressSchema,
  delivery: orderAddressSchema,
  recipient: z.object({
    name: buildNameSchema(
      ORDERS_VALIDATION_MESSAGES.RECIPIENT_NAME_TOO_SHORT,
      ORDERS_VALIDATION_MESSAGES.RECIPIENT_NAME_TOO_LONG,
      ORDERS_VALIDATION_MESSAGES.RECIPIENT_NAME_INVALID,
    ),
    phone: phoneSchema,
  }),
  package: packageSpecSchema,
});

export type CreateOrderDto = z.infer<typeof createOrderSchema>;

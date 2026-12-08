import { z } from 'zod';
import { phoneSchema } from '@/common/schemas/person-fields.schema';
import { firstNameSchema, lastNameSchema } from '@/modules/auth/schemas/auth-fields.schema';
import { PROFILE_MESSAGES } from '../constants/profile.constants';

export const updateProfileSchema = z
  .strictObject({
    firstName: firstNameSchema.optional(),
    lastName: lastNameSchema.optional(),
    phone: phoneSchema.optional(),
  })
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: PROFILE_MESSAGES.NOTHING_TO_UPDATE,
  });

export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;

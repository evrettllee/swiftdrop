import { z } from 'zod';
import { emailSchema } from '../schemas/auth-fields.schema';

export const forgotPasswordSchema = z.strictObject({ email: emailSchema });

export type ForgotPasswordDto = z.infer<typeof forgotPasswordSchema>;

export type ForgotPasswordResponse = { message: string };

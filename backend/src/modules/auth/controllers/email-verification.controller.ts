import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { THROTTLE_ERROR_MESSAGE } from '@/common/constants/http.constants';
import { ROLE_NAMES } from '@/common/enums/role.enum';
import { UserThrottle } from '@/common/guards/user-throttle.guard';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { AUTH_THROTTLE } from '../constants/access.constants';
import {
  EMAIL_VERIFICATION_CONFIRM_USER_THROTTLE_LIMIT,
  EMAIL_VERIFICATION_CONFIRM_USER_THROTTLE_TTL_MS,
  EMAIL_VERIFICATION_RESEND_USER_THROTTLE_LIMIT,
  EMAIL_VERIFICATION_RESEND_USER_THROTTLE_TTL_MS,
} from '../constants/email-verification.constants';
import { AUTH_ROUTES } from '../constants/routes.constants';
import { CurrentUser } from '../decorators/current-user.decorator';
import { Roles } from '../decorators/roles.decorator';
import {
  confirmEmailVerificationSchema,
  type ConfirmEmailVerificationDto,
} from '../dto/confirm-email-verification.dto';
import { EmailVerificationService } from '../services/email-verification.service';
import type { AuthUser } from '../types/auth.types';
import type {
  EmailVerificationConfirmResult,
  EmailVerificationResendResult,
} from '../types/email-verification.types';

@Controller(AUTH_ROUTES.BASE)
export class EmailVerificationController {
  constructor(private readonly emailVerification: EmailVerificationService) {}

  @Post(AUTH_ROUTES.EMAIL_VERIFICATION_RESEND)
  @Roles(...ROLE_NAMES)
  @Throttle(AUTH_THROTTLE)
  @UserThrottle({
    key: 'email-verification-resend',
    limit: EMAIL_VERIFICATION_RESEND_USER_THROTTLE_LIMIT,
    ttlMs: EMAIL_VERIFICATION_RESEND_USER_THROTTLE_TTL_MS,
    message: THROTTLE_ERROR_MESSAGE,
  })
  @HttpCode(HttpStatus.OK)
  resend(@CurrentUser() user: AuthUser): Promise<EmailVerificationResendResult> {
    return this.emailVerification.resend(user.userId);
  }

  @Post(AUTH_ROUTES.EMAIL_VERIFICATION_CONFIRM)
  @Roles(...ROLE_NAMES)
  @Throttle(AUTH_THROTTLE)
  @UserThrottle({
    key: 'email-verification-confirm',
    limit: EMAIL_VERIFICATION_CONFIRM_USER_THROTTLE_LIMIT,
    ttlMs: EMAIL_VERIFICATION_CONFIRM_USER_THROTTLE_TTL_MS,
    message: THROTTLE_ERROR_MESSAGE,
  })
  @HttpCode(HttpStatus.OK)
  confirm(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(confirmEmailVerificationSchema)) dto: ConfirmEmailVerificationDto,
  ): Promise<EmailVerificationConfirmResult> {
    return this.emailVerification.confirm(user.userId, dto.code);
  }
}

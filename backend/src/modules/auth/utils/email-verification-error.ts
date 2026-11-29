import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  EMAIL_VERIFICATION_MESSAGES,
  EMAIL_VERIFICATION_OUTCOME,
} from '../constants/email-verification.constants';
import type { EmailVerificationConfirmOutcome } from '../types/email-verification.types';

export function emailVerificationError(
  outcome: EmailVerificationConfirmOutcome,
): HttpException | null {
  switch (outcome.kind) {
    case EMAIL_VERIFICATION_OUTCOME.USER_UNAVAILABLE:
      return new ForbiddenException(EMAIL_VERIFICATION_MESSAGES.USER_UNAVAILABLE);
    case EMAIL_VERIFICATION_OUTCOME.ALREADY_VERIFIED:
      return new ConflictException(EMAIL_VERIFICATION_MESSAGES.ALREADY_VERIFIED);
    case EMAIL_VERIFICATION_OUTCOME.MISSING_OR_EXPIRED:
      return new BadRequestException(EMAIL_VERIFICATION_MESSAGES.CODE_INVALID_OR_EXPIRED);
    case EMAIL_VERIFICATION_OUTCOME.EXHAUSTED:
      return new HttpException(
        EMAIL_VERIFICATION_MESSAGES.ATTEMPTS_EXHAUSTED,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    case EMAIL_VERIFICATION_OUTCOME.WRONG_CODE:
      return new UnprocessableEntityException(
        EMAIL_VERIFICATION_MESSAGES.WRONG_CODE(outcome.attemptsLeft),
      );
    case EMAIL_VERIFICATION_OUTCOME.VERIFIED:
      return null;
  }
}

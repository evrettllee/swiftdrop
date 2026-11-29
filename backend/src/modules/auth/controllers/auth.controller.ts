import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { ROLE_NAMES } from '@/common/enums/role.enum';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { AUTH_THROTTLE } from '../constants/access.constants';
import { AUTH_ROUTES } from '../constants/routes.constants';
import { CurrentUser } from '../decorators/current-user.decorator';
import { Public } from '../decorators/public.decorator';
import { Roles } from '../decorators/roles.decorator';
import {
  forgotPasswordSchema,
  type ForgotPasswordDto,
  type ForgotPasswordResponse,
} from '../dto/forgot-password.dto';
import { loginSchema, type LoginDto } from '../dto/login.dto';
import { registerSchema, type RegisterDto } from '../dto/register.dto';
import { AuthCookiesService } from '../services/auth-cookies.service';
import { AuthService } from '../services/auth.service';
import { PasswordRecoveryService } from '../services/password-recovery.service';
import type { AuthResponse, AuthResult, AuthUser } from '../types/auth.types';

@Controller(AUTH_ROUTES.BASE)
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly authCookiesService: AuthCookiesService,
    private readonly passwordRecovery: PasswordRecoveryService,
  ) {}

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post(AUTH_ROUTES.REGISTER)
  async register(
    @Body(new ZodValidationPipe(registerSchema)) dto: RegisterDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponse> {
    const result = await this.authService.register(dto);

    return this.respondWithSession(result, response);
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post(AUTH_ROUTES.LOGIN)
  @HttpCode(HttpStatus.OK)
  async login(
    @Body(new ZodValidationPipe(loginSchema)) dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponse> {
    const result = await this.authService.login(dto);

    return this.respondWithSession(result, response);
  }

  @Public()
  @Post(AUTH_ROUTES.REFRESH)
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResponse> {
    const result = await this.authService.refresh(this.authCookiesService.getRefreshToken(request));

    return this.respondWithSession(result, response);
  }

  @Public()
  @Post(AUTH_ROUTES.LOGOUT)
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    await this.authService.logout(this.authCookiesService.getRefreshToken(request));
    this.authCookiesService.clearSession(response);
  }

  @Get(AUTH_ROUTES.ME)
  @Roles(...ROLE_NAMES)
  me(@CurrentUser() user: AuthUser): AuthUser {
    return user;
  }

  @Public()
  @Throttle(AUTH_THROTTLE)
  @Post(AUTH_ROUTES.FORGOT_PASSWORD)
  @HttpCode(HttpStatus.OK)
  forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) dto: ForgotPasswordDto,
  ): Promise<ForgotPasswordResponse> {
    return this.passwordRecovery.requestRecovery(dto.email);
  }

  private respondWithSession(result: AuthResult, response: Response): AuthResponse {
    this.authCookiesService.setSession(response, result);

    return { user: result.user };
  }
}

import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ROLE } from '@/common/enums/role.enum';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';
import type { AuthUser } from '@/modules/auth/types/auth.types';
import { ADDRESSES_ROUTES } from '../constants/addresses.constants';
import {
  addressIdParamSchema,
  createSavedAddressSchema,
  updateSavedAddressSchema,
  type AddressIdParamDto,
  type CreateSavedAddressDto,
  type UpdateSavedAddressDto,
} from '../dto/saved-address.dto';
import { AddressesService } from '../services/addresses.service';
import type { SavedAddress } from '../types/addresses.types';

@Controller(ADDRESSES_ROUTES.BASE)
@Roles(ROLE.CLIENT)
export class AddressesController {
  constructor(private readonly addressesService: AddressesService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<SavedAddress[]> {
    return this.addressesService.list(user.userId);
  }

  @Post()
  create(
    @CurrentUser() user: AuthUser,
    @Body(new ZodValidationPipe(createSavedAddressSchema)) dto: CreateSavedAddressDto,
  ): Promise<SavedAddress> {
    return this.addressesService.create(user.userId, dto);
  }

  @Patch(ADDRESSES_ROUTES.BY_ID)
  update(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(addressIdParamSchema)) params: AddressIdParamDto,
    @Body(new ZodValidationPipe(updateSavedAddressSchema)) dto: UpdateSavedAddressDto,
  ): Promise<SavedAddress> {
    return this.addressesService.update(user.userId, params.addressId, dto);
  }

  @Delete(ADDRESSES_ROUTES.BY_ID)
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(addressIdParamSchema)) params: AddressIdParamDto,
  ): Promise<void> {
    return this.addressesService.remove(user.userId, params.addressId);
  }
}

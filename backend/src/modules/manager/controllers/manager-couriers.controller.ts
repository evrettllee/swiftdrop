import { Controller, Get, Param, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { ROLE } from '@/common/enums/role.enum';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { MEDIA_CACHE_CONTROL_NO_STORE } from '@/integrations/media/constants/media.constants';
import { streamPrivateImageResponse } from '@/integrations/media/utils/http-image-stream.util';
import { Roles } from '@/modules/auth/decorators/roles.decorator';
import { MANAGER_COURIERS_ROUTES } from '../constants/manager-couriers-map.constants';
import { type CourierIdParamDto, courierIdParamSchema } from '../dto/manager-courier-avatar.dto';
import { type CourierLookupDto, courierLookupSchema } from '../dto/manager-courier-lookup.dto';
import { type CouriersMapDto, couriersMapSchema } from '../dto/manager-couriers-map.dto';
import { type ManagerCouriersDto, managerCouriersSchema } from '../dto/manager-couriers.dto';
import { ManagerCourierAvatarService } from '../services/manager-courier-avatar.service';
import { ManagerCourierLookupService } from '../services/manager-courier-lookup.service';
import { ManagerCouriersListService } from '../services/manager-couriers-list.service';
import { ManagerCouriersMapService } from '../services/manager-couriers-map.service';
import type { CourierLookupItem } from '../types/manager-courier-lookup.types';
import type { CouriersMap, ManagerCouriersPage } from '../types/manager-couriers-map.types';

@Controller(MANAGER_COURIERS_ROUTES.BASE)
@Roles(ROLE.MANAGER)
export class ManagerCouriersController {
  constructor(
    private readonly list: ManagerCouriersListService,
    private readonly map: ManagerCouriersMapService,
    private readonly lookup: ManagerCourierLookupService,
    private readonly avatars: ManagerCourierAvatarService,
  ) {}

  @Get()
  findList(
    @Query(new ZodValidationPipe(managerCouriersSchema)) query: ManagerCouriersDto,
  ): Promise<ManagerCouriersPage> {
    return this.list.find(query);
  }

  @Get(MANAGER_COURIERS_ROUTES.MAP)
  findMap(
    @Query(new ZodValidationPipe(couriersMapSchema)) query: CouriersMapDto,
  ): Promise<CouriersMap> {
    return this.map.find(query);
  }

  @Get(MANAGER_COURIERS_ROUTES.LOOKUP)
  findCouriers(
    @Query(new ZodValidationPipe(courierLookupSchema)) query: CourierLookupDto,
  ): Promise<CourierLookupItem[]> {
    return this.lookup.find(query);
  }

  @Get(MANAGER_COURIERS_ROUTES.AVATAR)
  async getCourierAvatar(
    @Param(new ZodValidationPipe(courierIdParamSchema)) params: CourierIdParamDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const avatar = await this.avatars.getAvatarStream(params.courierId);

    return streamPrivateImageResponse(res, avatar, MEDIA_CACHE_CONTROL_NO_STORE);
  }
}

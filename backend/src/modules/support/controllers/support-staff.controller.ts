import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFiles,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ROLE } from '@/common/enums/role.enum';
import { UserThrottle } from '@/common/guards/user-throttle.guard';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { MEDIA_CACHE_CONTROL_NO_STORE } from '@/integrations/media/constants/media.constants';
import { streamPrivateImageResponse } from '@/integrations/media/utils/http-image-stream.util';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';
import type { AuthUser } from '@/modules/auth/types/auth.types';
import { SUPPORT_ATTACHMENT_ROUTES } from '../constants/support-attachments.constants';
import {
  SUPPORT_STAFF_MESSAGE_THROTTLE,
  SUPPORT_STAFF_ROUTES,
} from '../constants/support-staff.constants';
import {
  type SupportAttachmentParamDto,
  supportAttachmentParamSchema,
} from '../dto/support-attachment-param.dto';
import { parseSendMessageRequest } from '../dto/support-multipart.dto';
import { type StaffTicketsDto, staffTicketsSchema } from '../dto/support-staff.dto';
import {
  type TicketIdParamDto,
  ticketIdParamSchema,
  type TicketMessagesDto,
  ticketMessagesSchema,
} from '../dto/support.dto';
import { SupportAttachmentsService } from '../services/support-attachments.service';
import { SupportStaffTicketsService } from '../services/support-staff-tickets.service';
import { SupportTicketClosingService } from '../services/support-ticket-closing.service';
import { SupportTicketMessagesService } from '../services/support-ticket-messages.service';
import { SupportTicketWritableGuard } from '../guards/support-ticket-writable.guard';
import type {
  StaffTicketDetails,
  StaffTicketsPage,
  SupportCounts,
  TicketMessage,
  TicketMessagesPage,
  TicketReadResult,
} from '../types/support.types';
import { SupportMessageUpload } from '../utils/support-upload-interceptor';

const ticketParam = new ZodValidationPipe(ticketIdParamSchema);
const attachmentParam = new ZodValidationPipe(supportAttachmentParamSchema);

@Controller(SUPPORT_STAFF_ROUTES.BASE)
@Roles(ROLE.MANAGER)
export class SupportStaffController {
  constructor(
    private readonly tickets: SupportStaffTicketsService,
    private readonly ticketMessages: SupportTicketMessagesService,
    private readonly closing: SupportTicketClosingService,
    private readonly attachments: SupportAttachmentsService,
  ) {}

  @Get(SUPPORT_STAFF_ROUTES.TICKETS)
  list(
    @Query(new ZodValidationPipe(staffTicketsSchema)) query: StaffTicketsDto,
  ): Promise<StaffTicketsPage> {
    return this.tickets.list(query);
  }

  @Get(SUPPORT_STAFF_ROUTES.COUNTS)
  counts(): Promise<SupportCounts> {
    return this.tickets.counts();
  }

  @Get(SUPPORT_STAFF_ROUTES.TICKET)
  get(@Param(ticketParam) params: TicketIdParamDto): Promise<StaffTicketDetails> {
    return this.tickets.get(params.ticketId);
  }

  @Get(SUPPORT_STAFF_ROUTES.AUTHOR_AVATAR)
  async authorAvatar(
    @Param(ticketParam) params: TicketIdParamDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const avatar = await this.tickets.getAuthorAvatarStream(params.ticketId);

    return streamPrivateImageResponse(res, avatar, MEDIA_CACHE_CONTROL_NO_STORE);
  }

  @Get(SUPPORT_STAFF_ROUTES.MESSAGES)
  messages(
    @CurrentUser() user: AuthUser,
    @Param(ticketParam) params: TicketIdParamDto,
    @Query(new ZodValidationPipe(ticketMessagesSchema)) query: TicketMessagesDto,
  ): Promise<TicketMessagesPage> {
    return this.ticketMessages.list(user, params.ticketId, query);
  }

  @Post(SUPPORT_STAFF_ROUTES.MESSAGES)
  @UserThrottle(SUPPORT_STAFF_MESSAGE_THROTTLE)
  @UseGuards(SupportTicketWritableGuard)
  @SupportMessageUpload()
  async send(
    @CurrentUser() user: AuthUser,
    @Param(ticketParam) params: TicketIdParamDto,
    @Req() request: Request,
    @Body() rawBody: unknown,
    @UploadedFiles() files: Express.Multer.File[] = [],
  ): Promise<{ message: TicketMessage }> {
    const dto = parseSendMessageRequest(request.headers['content-type'], rawBody, files);

    return {
      message: await this.ticketMessages.send(user, params.ticketId, dto.text, files),
    };
  }

  @Get(SUPPORT_ATTACHMENT_ROUTES.STAFF_ATTACHMENT)
  async getAttachment(
    @CurrentUser() user: AuthUser,
    @Param(attachmentParam) params: SupportAttachmentParamDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const attachment = await this.attachments.getAttachmentStream(
      user,
      params.ticketId,
      params.messageId,
      params.attachmentId,
    );

    return streamPrivateImageResponse(res, attachment, MEDIA_CACHE_CONTROL_NO_STORE);
  }

  @Post(SUPPORT_STAFF_ROUTES.READ)
  @HttpCode(HttpStatus.OK)
  markRead(
    @CurrentUser() user: AuthUser,
    @Param(ticketParam) params: TicketIdParamDto,
  ): Promise<TicketReadResult> {
    return this.ticketMessages.markRead(user, params.ticketId);
  }

  @Post(SUPPORT_STAFF_ROUTES.CLOSE)
  @HttpCode(HttpStatus.OK)
  async close(
    @CurrentUser() user: AuthUser,
    @Param(ticketParam) params: TicketIdParamDto,
  ): Promise<StaffTicketDetails> {
    await this.closing.close(user, params.ticketId);

    return this.tickets.get(params.ticketId);
  }
}

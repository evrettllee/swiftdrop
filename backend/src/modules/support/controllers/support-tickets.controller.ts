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
  SUPPORT_MESSAGE_THROTTLE,
  SUPPORT_ROUTES,
  SUPPORT_TICKET_CREATE_THROTTLE,
} from '../constants/support.constants';
import {
  type SupportAttachmentParamDto,
  supportAttachmentParamSchema,
} from '../dto/support-attachment-param.dto';
import { parseCreateTicketRequest, parseSendMessageRequest } from '../dto/support-multipart.dto';
import {
  type ListTicketsDto,
  listTicketsSchema,
  type TicketIdParamDto,
  ticketIdParamSchema,
  type TicketMessagesDto,
  ticketMessagesSchema,
} from '../dto/support.dto';
import { SupportAttachmentsService } from '../services/support-attachments.service';
import { SupportTicketCreationService } from '../services/support-ticket-creation.service';
import { SupportTicketMessagesService } from '../services/support-ticket-messages.service';
import { SupportTicketsService } from '../services/support-tickets.service';
import { SupportTicketWritableGuard } from '../guards/support-ticket-writable.guard';
import type {
  TicketDetails,
  TicketMessage,
  TicketMessagesPage,
  TicketReadResult,
  TicketsPage,
} from '../types/support.types';
import { authorOf } from '../utils/support-message-rules';
import { SupportMessageUpload, SupportTicketUpload } from '../utils/support-upload-interceptor';

const ticketParam = new ZodValidationPipe(ticketIdParamSchema);
const attachmentParam = new ZodValidationPipe(supportAttachmentParamSchema);

@Controller(SUPPORT_ROUTES.BASE)
@Roles(ROLE.CLIENT, ROLE.COURIER)
export class SupportTicketsController {
  constructor(
    private readonly tickets: SupportTicketsService,
    private readonly creation: SupportTicketCreationService,
    private readonly ticketMessages: SupportTicketMessagesService,
    private readonly attachments: SupportAttachmentsService,
  ) {}

  @Post()
  @UserThrottle(SUPPORT_TICKET_CREATE_THROTTLE)
  @SupportTicketUpload()
  create(
    @CurrentUser() user: AuthUser,
    @Req() request: Request,
    @Body() rawBody: unknown,
    @UploadedFiles() files: Express.Multer.File[] = [],
  ): Promise<TicketDetails> {
    const dto = parseCreateTicketRequest(request.headers['content-type'], rawBody, files);

    return this.creation.create(authorOf(user), dto, files);
  }

  @Get()
  list(
    @CurrentUser() user: AuthUser,
    @Query(new ZodValidationPipe(listTicketsSchema)) query: ListTicketsDto,
  ): Promise<TicketsPage> {
    return this.tickets.list(authorOf(user), query);
  }

  @Get(SUPPORT_ROUTES.TICKET)
  get(
    @CurrentUser() user: AuthUser,
    @Param(ticketParam) params: TicketIdParamDto,
  ): Promise<TicketDetails> {
    return this.tickets.get(authorOf(user), params.ticketId);
  }

  @Get(SUPPORT_ROUTES.MESSAGES)
  messages(
    @CurrentUser() user: AuthUser,
    @Param(ticketParam) params: TicketIdParamDto,
    @Query(new ZodValidationPipe(ticketMessagesSchema)) query: TicketMessagesDto,
  ): Promise<TicketMessagesPage> {
    return this.ticketMessages.list(authorOf(user), params.ticketId, query);
  }

  @Post(SUPPORT_ROUTES.MESSAGES)
  @UserThrottle(SUPPORT_MESSAGE_THROTTLE)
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
      message: await this.ticketMessages.send(authorOf(user), params.ticketId, dto.text, files),
    };
  }

  @Get(SUPPORT_ATTACHMENT_ROUTES.AUTHOR_ATTACHMENT)
  async getAttachment(
    @CurrentUser() user: AuthUser,
    @Param(attachmentParam) params: SupportAttachmentParamDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const attachment = await this.attachments.getAttachmentStream(
      authorOf(user),
      params.ticketId,
      params.messageId,
      params.attachmentId,
    );

    return streamPrivateImageResponse(res, attachment, MEDIA_CACHE_CONTROL_NO_STORE);
  }

  @Post(SUPPORT_ROUTES.READ)
  @HttpCode(HttpStatus.OK)
  markRead(
    @CurrentUser() user: AuthUser,
    @Param(ticketParam) params: TicketIdParamDto,
  ): Promise<TicketReadResult> {
    return this.ticketMessages.markRead(authorOf(user), params.ticketId);
  }

  @Post(SUPPORT_ROUTES.CLOSE)
  @HttpCode(HttpStatus.OK)
  close(
    @CurrentUser() user: AuthUser,
    @Param(ticketParam) params: TicketIdParamDto,
  ): Promise<TicketDetails> {
    return this.tickets.close(authorOf(user), params.ticketId);
  }
}

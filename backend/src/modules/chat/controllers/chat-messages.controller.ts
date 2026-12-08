import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { ROLE } from '@/common/enums/role.enum';
import { UserThrottle } from '@/common/guards/user-throttle.guard';
import { ZodValidationPipe } from '@/common/pipes/zod-validation.pipe';
import { ImageUploadAdmissionInterceptor } from '@/integrations/media/interceptors/image-upload-admission.interceptor';
import { streamPrivateImageResponse } from '@/integrations/media/utils/http-image-stream.util';
import { STORAGE_CACHE_CONTROL_PRIVATE } from '@/integrations/storage/constants/storage.constants';
import { CurrentUser } from '@/modules/auth/decorators/current-user.decorator';
import { Roles } from '@/modules/auth/decorators/roles.decorator';
import type { AuthUser } from '@/modules/auth/types/auth.types';
import { type OrderIdParamDto, orderIdParamSchema } from '@/modules/orders/dto/order-id-param.dto';
import {
  CHAT_ATTACHMENT_FIELD_SIZE_BYTES,
  CHAT_ATTACHMENT_FILE_FIELD,
  CHAT_ATTACHMENT_MAX_FIELDS,
  CHAT_ATTACHMENT_MAX_FILES,
  CHAT_ATTACHMENT_MAX_PARTS,
  CHAT_IMAGE_MAX_BYTES,
  CHAT_ROUTES,
  CHAT_SEND_THROTTLE,
} from '../constants/chat.constants';
import { type ChatHistoryDto, chatHistorySchema } from '../dto/chat-history.dto';
import { type MarkReadDto, markReadSchema } from '../dto/mark-read.dto';
import {
  type OrderMessageAttachmentParamDto,
  orderMessageAttachmentParamSchema,
  type OrderMessageParamDto,
  orderMessageParamSchema,
} from '../dto/message-attachment-param.dto';
import { type SendAttachmentDto, sendAttachmentSchema } from '../dto/send-attachment.dto';
import { type SendMessageDto, sendMessageSchema } from '../dto/send-message.dto';
import { OrderChatWritableGuard } from '../guards/order-chat-writable.guard';
import { ChatAttachmentService } from '../services/chat-attachment.service';
import { ChatHistoryService } from '../services/chat-history.service';
import { ChatReadService } from '../services/chat-read.service';
import { ChatSendService } from '../services/chat-send.service';
import type { ChatHistory, ChatReadResult, SentChatMessage } from '../types/chat.types';

@Controller(CHAT_ROUTES.BASE)
export class ChatMessagesController {
  constructor(
    private readonly history: ChatHistoryService,
    private readonly sending: ChatSendService,
    private readonly reading: ChatReadService,
    private readonly attachments: ChatAttachmentService,
  ) {}

  @Get(CHAT_ROUTES.MESSAGES)
  @Roles(ROLE.CLIENT, ROLE.COURIER)
  list(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(orderIdParamSchema)) params: OrderIdParamDto,
    @Query(new ZodValidationPipe(chatHistorySchema)) query: ChatHistoryDto,
  ): Promise<ChatHistory> {
    return this.history.list(user, params.orderId, query);
  }

  @Post(CHAT_ROUTES.MESSAGES)
  @Roles(ROLE.CLIENT, ROLE.COURIER)
  @UserThrottle(CHAT_SEND_THROTTLE)
  send(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(orderIdParamSchema)) params: OrderIdParamDto,
    @Body(new ZodValidationPipe(sendMessageSchema)) dto: SendMessageDto,
  ): Promise<SentChatMessage> {
    return this.sending.send(user, params.orderId, dto.content);
  }

  @Post(CHAT_ROUTES.ATTACHMENTS)
  @Roles(ROLE.CLIENT, ROLE.COURIER)
  @UserThrottle(CHAT_SEND_THROTTLE)
  @UseGuards(OrderChatWritableGuard)
  @UseInterceptors(
    ImageUploadAdmissionInterceptor,
    FilesInterceptor(CHAT_ATTACHMENT_FILE_FIELD, CHAT_ATTACHMENT_MAX_FILES, {
      storage: memoryStorage(),
      limits: {
        fileSize: CHAT_IMAGE_MAX_BYTES,
        files: CHAT_ATTACHMENT_MAX_FILES,
        fields: CHAT_ATTACHMENT_MAX_FIELDS,
        parts: CHAT_ATTACHMENT_MAX_PARTS,
        fieldSize: CHAT_ATTACHMENT_FIELD_SIZE_BYTES,
      },
    }),
  )
  sendAttachment(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(orderIdParamSchema)) params: OrderIdParamDto,
    @Body(new ZodValidationPipe(sendAttachmentSchema)) dto: SendAttachmentDto,
    @UploadedFiles() files: Express.Multer.File[] = [],
  ): Promise<SentChatMessage> {
    return this.attachments.sendAttachments(user, params.orderId, files, dto.content);
  }

  @Get(CHAT_ROUTES.MESSAGE_ATTACHMENT)
  @Roles(ROLE.CLIENT, ROLE.COURIER)
  async getLegacyAttachment(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(orderMessageParamSchema)) params: OrderMessageParamDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile | undefined> {
    const attachment = await this.attachments.getLegacyAttachmentStream(
      user,
      params.orderId,
      params.messageId,
    );

    return streamPrivateImageResponse(res, attachment, STORAGE_CACHE_CONTROL_PRIVATE);
  }

  @Get(CHAT_ROUTES.MESSAGE_ATTACHMENT_ITEM)
  @Roles(ROLE.CLIENT, ROLE.COURIER)
  async getAttachmentById(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(orderMessageAttachmentParamSchema))
    params: OrderMessageAttachmentParamDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile | undefined> {
    const attachment = await this.attachments.getAttachmentStreamById(
      user,
      params.orderId,
      params.messageId,
      params.attachmentId,
    );

    return streamPrivateImageResponse(res, attachment, STORAGE_CACHE_CONTROL_PRIVATE);
  }

  @Post(CHAT_ROUTES.READ)
  @HttpCode(HttpStatus.OK)
  @Roles(ROLE.CLIENT, ROLE.COURIER)
  markRead(
    @CurrentUser() user: AuthUser,
    @Param(new ZodValidationPipe(orderIdParamSchema)) params: OrderIdParamDto,
    @Body(new ZodValidationPipe(markReadSchema)) dto: MarkReadDto,
  ): Promise<ChatReadResult> {
    return this.reading.markRead(user, params.orderId, dto.upToMessageId);
  }
}

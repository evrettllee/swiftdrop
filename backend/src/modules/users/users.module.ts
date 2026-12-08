import { Module } from '@nestjs/common';
import { StorageModule } from '@/integrations/storage/storage.module';
import { UserSettingsController } from './controllers/user-settings.controller';
import { UserAvatarsService } from './services/user-avatars.service';
import { UserSettingsService } from './services/user-settings.service';
import { UsersService } from './services/users.service';

@Module({
  imports: [StorageModule],
  controllers: [UserSettingsController],
  providers: [UsersService, UserSettingsService, UserAvatarsService],
  exports: [UsersService, UserSettingsService, UserAvatarsService],
})
export class UsersModule {}

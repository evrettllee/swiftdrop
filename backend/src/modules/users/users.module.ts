import { Module } from '@nestjs/common';
import { UserSettingsController } from './controllers/user-settings.controller';
import { UserSettingsService } from './services/user-settings.service';
import { UsersService } from './services/users.service';

@Module({
  controllers: [UserSettingsController],
  providers: [UsersService, UserSettingsService],
  exports: [UsersService, UserSettingsService],
})
export class UsersModule {}

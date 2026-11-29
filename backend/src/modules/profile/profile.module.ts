import { Module } from '@nestjs/common';
import { AuthModule } from '@/modules/auth/auth.module';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { RealtimeModule } from '@/modules/realtime/realtime.module';
import { UsersModule } from '@/modules/users/users.module';
import { ProfileReauthController } from './controllers/profile-reauth.controller';
import { ProfileController } from './controllers/profile.controller';
import { ProfileEmailChangeService } from './services/profile-email-change.service';
import { ProfileSecurityService } from './services/profile-security.service';
import { ProfileService } from './services/profile.service';

@Module({
  imports: [AuthModule, NotificationsModule, UsersModule, RealtimeModule],
  controllers: [ProfileController, ProfileReauthController],
  providers: [ProfileService, ProfileEmailChangeService, ProfileSecurityService],
})
export class ProfileModule {}

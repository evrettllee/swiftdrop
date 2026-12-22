import { Module } from '@nestjs/common';
import { StorageModule } from '@/integrations/storage/storage.module';
import { AuthModule } from '@/modules/auth/auth.module';
import { NotificationsModule } from '@/modules/notifications/notifications.module';
import { RealtimeModule } from '@/modules/realtime/realtime.module';
import { UsersModule } from '@/modules/users/users.module';
import { ProfileAvatarController } from './controllers/profile-avatar.controller';
import { ProfileOAuthController } from './controllers/profile-oauth.controller';
import { ProfileReauthController } from './controllers/profile-reauth.controller';
import { ProfileController } from './controllers/profile.controller';
import { ProfileAvatarService } from './services/profile-avatar.service';
import { ProfileEmailChangeService } from './services/profile-email-change.service';
import { ProfileOAuthService } from './services/profile-oauth.service';
import { ProfileSecurityService } from './services/profile-security.service';
import { ProfileService } from './services/profile.service';

@Module({
  imports: [AuthModule, NotificationsModule, UsersModule, RealtimeModule, StorageModule],
  controllers: [
    ProfileController,
    ProfileAvatarController,
    ProfileOAuthController,
    ProfileReauthController,
  ],
  providers: [
    ProfileService,
    ProfileAvatarService,
    ProfileEmailChangeService,
    ProfileOAuthService,
    ProfileSecurityService,
  ],
})
export class ProfileModule {}

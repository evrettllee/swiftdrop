import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ENV_FILE_PATH } from '@/config/env.constants';
import { validateEnv } from '@/config/env.validation';
import { DatabaseModule } from '@/database/database.module';
import { ServiceFailuresModule } from '@/modules/service-failures/service-failures.module';
import { PaymentsModule } from './payments.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: [ENV_FILE_PATH], validate: validateEnv }),
    DatabaseModule,
    ServiceFailuresModule,
    PaymentsModule,
  ],
})
export class PaymentsReconcileModule {}

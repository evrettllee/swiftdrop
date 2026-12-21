import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { GLOBAL_PREFIX } from '@/common/constants/http.constants';
import { ENV_KEYS, NODE_ENV_PRODUCTION } from '@/config/env.constants';

async function bootstrap() {
  // The raw body is kept for checking the signature of payment notifications.
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
  const config = app.get(ConfigService);

  const isProduction = config.get<string>(ENV_KEYS.NODE_ENV) === NODE_ENV_PRODUCTION;
  const trustProxy = isProduction || config.get<boolean>(ENV_KEYS.TRUST_PROXY) === true;

  configureApp(app, trustProxy);
  app.enableShutdownHooks();

  const port = config.getOrThrow<number>(ENV_KEYS.PORT);
  await app.listen(port);

  Logger.log(`Backend listening on http://localhost:${port}/${GLOBAL_PREFIX}`, 'Bootstrap');
}

void bootstrap();

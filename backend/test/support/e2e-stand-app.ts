import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '@/app.module';
import { configureApp } from '@/app.setup';
import { GLOBAL_PREFIX } from '@/common/constants/http.constants';
import { ENV_KEYS } from '@/config/env.constants';
import { MailGateway } from '@/integrations/mail/contracts/mail.gateway';
import { NbrbService } from '@/integrations/nbrb/services/nbrb.service';
import { OsrmGeometryService } from '@/integrations/osrm/services/osrm-geometry.service';
import { OsrmTripService } from '@/integrations/osrm/services/osrm-trip.service';
import { OsrmService } from '@/integrations/osrm/services/osrm.service';
import { StripeCheckoutApi } from '@/integrations/stripe/contracts/stripe-checkout.contract';
import { E2eMailModule } from './e2e-mail.module';
import { FakeOsrmGeometryService, FakeOsrmService, FakeOsrmTripService } from './fake-osrm';
import { FakeStripeCheckoutClient } from './fake-stripe';
import { createMailGatewayMock } from './mail';
import { USD_RATE } from './payments';

const FIXED_RATE = { getUsdRate: () => Promise.resolve(USD_RATE) };

export async function startE2eStand(): Promise<void> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule, E2eMailModule] })
    .overrideProvider(NbrbService)
    .useValue(FIXED_RATE)
    .overrideProvider(StripeCheckoutApi)
    .useValue(new FakeStripeCheckoutClient())
    .overrideProvider(MailGateway)
    .useValue(createMailGatewayMock())
    .overrideProvider(OsrmService)
    .useValue(new FakeOsrmService())
    .overrideProvider(OsrmGeometryService)
    .useValue(new FakeOsrmGeometryService())
    .overrideProvider(OsrmTripService)
    .useValue(new FakeOsrmTripService())
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ rawBody: true });

  configureApp(app);
  app.enableShutdownHooks();

  const port = app.get(ConfigService).getOrThrow<number>(ENV_KEYS.PORT);
  await app.listen(port);

  Logger.log(`E2e stand listening on http://localhost:${port}/${GLOBAL_PREFIX}`, 'Bootstrap');
}

import 'reflect-metadata';
import * as path from 'node:path';
import dotenv from 'dotenv';
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { StructuredExceptionFilter } from './common/http-exception.filter';
import { PrismaService } from './prisma/prisma.service';
import { validateProductionSecrets } from './common/security-config';

export async function createConfiguredNestApp() {
  validateProductionSecrets();
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.getHttpAdapter().getInstance().set('trust proxy', 1);

  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cookieParser());
  app.useGlobalFilters(new StructuredExceptionFilter(app.get(PrismaService)));

  const corsOrigins = [
    process.env.CORS_ORIGINS || 'http://127.0.0.1:3000,http://localhost:3000',
    process.env.APP_URL || '',
  ]
    .join(',')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Tisuka Enterprise E-Commerce API')
    .setDescription(
      'Single-Seller, 100% Prepaid-Only Global E-Commerce & A–Z Super Admin Platform REST API (/api/v1)',
    )
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  return app;
}

async function bootstrap() {
  const app = await createConfiguredNestApp();
  const port = Number(process.env.API_PORT || 4000);
  await app.listen(port, '127.0.0.1');
  console.log(`Tisuka API running on http://127.0.0.1:${port}`);
  console.log(`OpenAPI docs available at http://127.0.0.1:${port}/api/docs`);
}

if (require.main === module) {
  bootstrap().catch((err) => {
    console.error('Failed to start Tisuka API:', err);
    process.exit(1);
  });
}

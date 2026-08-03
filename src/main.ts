// src/main.ts
import { ClassSerializerInterceptor, ValidationPipe } from '@nestjs/common';
import { NestFactory, Reflector } from '@nestjs/core';
import express from 'express';
import helmet from 'helmet';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor.js';
import { ResponseTransformInterceptor } from './common/interceptors/response-transform.interceptor.js';
import { setupSwagger } from './common/swagger.setup.js';

async function bootstrap() {
  // ponytail: Vercel reserves the TZ env name; Node applies process.env.TZ at runtime
  process.env.TZ = process.env.TZ || 'Asia/Jakarta';
  const app = await NestFactory.create(AppModule);

  // [SECURITY] HTTP Security Headers
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'", 'cdn.jsdelivr.net'],
          styleSrc: ["'self'", "'unsafe-inline'", 'cdn.jsdelivr.net'],
          imgSrc: ["'self'", 'data:', 'cdn.jsdelivr.net'],
          fontSrc: ["'self'", 'cdn.jsdelivr.net'],
          upgradeInsecureRequests: null,
        },
      },
    }),
  );

  // [SECURITY] CORS – hanya izinkan origin frontend terdaftar + Swagger UI
  app.enableCors({
    origin: function (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) {
      if (!origin) return callback(null, true);
      const allowed =
        process.env.FRONTEND_URL?.split(',').map((s) => s.trim()) ?? [];
      callback(null, allowed.includes(origin));
    },
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  // [SECURITY] Request body size limit – cegah payload besar
  app.use(express.json({ limit: '10kb' }));
  app.use(express.urlencoded({ extended: true, limit: '10kb' }));

  // [SECURITY] Global Validation Pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // Global Exception Filter – sanitize stack trace di production
  app.useGlobalFilters(new HttpExceptionFilter());

  // Global Interceptors (order matters: logging → transform → serializer)
  const reflector = app.get(Reflector);
  app.useGlobalInterceptors(
    new LoggingInterceptor(),
    new ResponseTransformInterceptor(),
    new ClassSerializerInterceptor(reflector),
  );

  // API Versioning Prefix
  app.setGlobalPrefix('api/v1');

  // Swagger Docs
  setupSwagger(app);

  await app.listen(process.env.PORT ?? 3001);
}
void bootstrap();

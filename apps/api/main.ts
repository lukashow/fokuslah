import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './src/app.module';
import { envConfig } from './config/env';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api/v1');
  app.useGlobalInterceptors(new TransformInterceptor());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.enableCors();

  const config = new DocumentBuilder()
    .setTitle('Fokuslah! API')
    .setDescription('Backend API for Fokuslah! Focus & Productivity Platform by Stuck Queue Valley')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  await app.listen(envConfig.port);
  const logger = new Logger('Bootstrap');
  logger.log(`Fokuslah! API running on http://localhost:${envConfig.port}/api/v1`);
  logger.log(`Swagger docs on http://localhost:${envConfig.port}/api/docs`);
}
bootstrap();

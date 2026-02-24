import { NestFactory, Reflector } from '@nestjs/core';
import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { ActivityLoggingInterceptor } from './activity-logger/interceptors/activity-logging.interceptor';
import { ActivityLoggerService } from './activity-logger/activity-logger.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  // Security
  app.use(helmet());

  // CORS
  app.enableCors({
    origin: configService.get('FRONTEND_URL') || 'http://localhost:3000',
    credentials: true,
  });

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      exceptionFactory: (errors) => {
        const formattedErrors = {};
  
        errors.forEach(err => {
          const firstError = Object.values(err.constraints ?? {})[0];
          formattedErrors[err.property] = firstError;
        });
  
        return new BadRequestException({
          errors: formattedErrors,
        });
      },
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      stopAtFirstError: true,
    }),
  );

  // Global prefix
  app.setGlobalPrefix('api');

  // Global activity logging interceptor
  // const activityLoggerService = app.get(ActivityLoggerService);
  // const reflector = app.get(Reflector);
  // app.useGlobalInterceptors(new ActivityLoggingInterceptor(activityLoggerService, reflector));

  // Swagger documentation
  const config = new DocumentBuilder()
    .setTitle('User Management API')
    .setDescription('Complete user management system with authentication and authorization')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const port = configService.get('PORT') || 3000;
  await app.listen(port);
  console.log(`Application is running on: http://localhost:${port}`);
  console.log(`Swagger documentation: http://localhost:${port}/api/docs`);
}
bootstrap();

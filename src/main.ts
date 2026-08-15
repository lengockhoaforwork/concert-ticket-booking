import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Global prefix
  app.setGlobalPrefix('api/v1');

  // Swagger API documentation
  const config = new DocumentBuilder()
    .setTitle('Concert Ticket Booking API')
    .setDescription(
      `Backend API for the Concert Ticket Booking Platform.
      
**Customer APIs**: Browse concerts, reserve tickets, apply vouchers, track bookings.

**Operator APIs**: Manage concerts, monitor bookings, manage vouchers, view dashboard stats.

## Authentication
Use \`POST /api/v1/auth/login\` to get a JWT token, then include it as \`Bearer <token>\` in the Authorization header.

## Test Credentials
- **Admin**: admin@concert.io / Admin@123
- **Operator**: operator@concert.io / Operator@123  
- **Customer**: customer@example.com / Customer@123`,
    )
    .setVersion('1.0')
    .addBearerAuth()
    .addTag('auth', 'Authentication endpoints')
    .addTag('concerts', 'Customer concert browsing')
    .addTag('bookings', 'Customer ticket booking')
    .addTag('operation-concerts', 'Operator concert management')
    .addTag('operation-bookings', 'Operator booking management')
    .addTag('operation-vouchers', 'Operator voucher management')
    .addTag('operation-dashboard', 'Operator dashboard & stats')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document, {
    swaggerOptions: { persistAuthorization: true },
  });

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`\n🎵 Concert Ticket Booking API running on: http://localhost:${port}`);
  console.log(`📚 Swagger Docs: http://localhost:${port}/api/docs\n`);
}

bootstrap();

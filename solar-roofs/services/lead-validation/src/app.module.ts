import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { ValidationModule } from './validation/validation.module';
import { HealthModule } from './health/health.module';
import { LoggerModule } from './common/logger/logger.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    ThrottlerModule.forRoot([{
      ttl: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000'),
      limit: parseInt(process.env.RATE_LIMIT_MAX || '100'),
    }]),
    LoggerModule,
    ValidationModule,
    HealthModule,
  ],
})
export class AppModule {}

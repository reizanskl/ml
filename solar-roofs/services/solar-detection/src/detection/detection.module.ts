import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { CacheModule } from '@nestjs/cache-manager';
import { DetectionController } from './detection.controller';
import { DetectionService } from './detection.service';
import { SatelliteService } from './satellite.service';
import { ModelService } from './model.service';
import { LoggerModule } from '../logger/logger.module';

@Module({
  imports: [
    HttpModule.register({
      timeout: parseInt(process.env.API_TIMEOUT || '30000'),
      maxRedirects: 5,
    }),
    CacheModule.register({
      ttl: parseInt(process.env.CACHE_TTL || '86400') * 1000, // в миллисекундах
      max: 1000, // максимальное количество элементов в кэше
    }),
    LoggerModule,
  ],
  controllers: [DetectionController],
  providers: [DetectionService, SatelliteService, ModelService],
  exports: [DetectionService],
})
export class DetectionModule {}

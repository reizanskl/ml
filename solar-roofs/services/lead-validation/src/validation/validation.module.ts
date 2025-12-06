import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { CacheModule } from '@nestjs/cache-manager';
import { ValidationController } from './validation.controller';
import { ValidationService } from './validation.service';
import { WebScraperService } from './web-scraper.service';
import { ClassifierService } from './classifier.service';
import { ScoringService } from './scoring.service';
import { PlacesService } from './places.service';

@Module({
  imports: [
    HttpModule,
    CacheModule.register({
      ttl: parseInt(process.env.CACHE_TTL || '86400') * 1000,
      max: 1000,
    }),
  ],
  controllers: [ValidationController],
  providers: [
    ValidationService,
    WebScraperService,
    ClassifierService,
    ScoringService,
    PlacesService,
  ],
})
export class ValidationModule {}

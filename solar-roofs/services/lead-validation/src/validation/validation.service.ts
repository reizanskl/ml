import { Injectable, Inject } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { LoggerService } from '../common/logger/logger.service';
import { WebScraperService } from './web-scraper.service';
import { ClassifierService } from './classifier.service';
import { ScoringService } from './scoring.service';
import { PlacesService } from './places.service';
import {
  CompanyDataDto,
  ValidationResultDto,
  EnergyProfile,
  Priority,
} from './dto/validation.dto';

@Injectable()
export class ValidationService {
  constructor(
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    private readonly logger: LoggerService,
    private readonly webScraper: WebScraperService,
    private readonly classifier: ClassifierService,
    private readonly scorer: ScoringService,
    private readonly places: PlacesService,
  ) {}

  async validateLead(companyData: CompanyDataDto): Promise<ValidationResultDto> {
    const initialName = companyData.companyName || companyData.name || `Building ${companyData.buildingId}`;
    
    this.logger.log(
      `Начата валидация: ${initialName}`,
      'ValidationService',
    );

    try {
      // Проверяем кэш
      const cacheKey = `validation:${companyData.placeId || companyData.buildingId || initialName}`;
      const cached = await this.cacheManager.get<ValidationResultDto>(cacheKey);

      if (cached) {
        this.logger.log(
          `Найден результат в кэше для ${initialName}`,
          'ValidationService',
        );
        return cached;
      }

      // ========== ОБОГАЩЕНИЕ ДАННЫХ ЧЕРЕЗ GOOGLE PLACES API ==========
      let enrichedData = { ...companyData };
      
      if (companyData.latitude && companyData.longitude && this.places.isEnabled()) {
        this.logger.log(
          `Поиск компании через Google Places для координат (${companyData.latitude}, ${companyData.longitude})`,
          'ValidationService',
        );

        const placeDetails = await this.places.findAndEnrichPlace(
          companyData.latitude,
          companyData.longitude,
          companyData.buildingType,
        );

        if (placeDetails) {
          this.logger.log(
            `Найдена компания: "${placeDetails.name}", тел: ${placeDetails.phone}, сайт: ${placeDetails.website}`,
            'ValidationService',
          );

          // Обогащаем данные
          enrichedData = {
            ...companyData,
            companyName: placeDetails.name || companyData.companyName,
            name: placeDetails.name || companyData.name,
            phone: placeDetails.phone || companyData.phone,
            website: placeDetails.website || companyData.website,
            address: placeDetails.formattedAddress || companyData.address,
            placeId: placeDetails.placeId || companyData.placeId,
            description: companyData.description || placeDetails.types?.join(', '),
          };
        } else {
          this.logger.debug(
            `Компания не найдена в Google Places для координат (${companyData.latitude}, ${companyData.longitude})`,
            'ValidationService',
          );
        }
      }

      const companyName = enrichedData.companyName || enrichedData.name || initialName;

      // Уровень 1: Базовая валидация
      const passedBasic = this.performBasicValidation(enrichedData);

      // Собираем дополнительные данные с веб-сайта
      let websiteContent = '';
      if (enrichedData.website) {
        websiteContent = await this.webScraper.scrapeWebsite(
          enrichedData.website,
        );
      }

      // Уровень 2: Классификация энергопрофиля
      const classificationResult = await this.classifier.classifyEnergyProfile({
        companyName: companyName,
        businessType: enrichedData.businessType || enrichedData.buildingType,
        description: enrichedData.description,
        websiteContent,
      });

      // Расчет итоговой оценки
      const scoringResult = this.scorer.calculateLeadScore({
        roofArea: enrichedData.roofArea,
        energyProfile: classificationResult.energyProfile,
        confidence: classificationResult.confidence,
        hasWebsite: !!enrichedData.website,
        hasPhone: !!enrichedData.phone,
        hasEmail: !!enrichedData.email,
        hasDescription: !!enrichedData.description,
      });

      const result: ValidationResultDto = {
        passedBasicValidation: passedBasic,
        energyProfile: classificationResult.energyProfile,
        classificationConfidence: classificationResult.confidence,
        leadScore: scoringResult.totalScore,
        priority: scoringResult.priority,
        industryClassification: classificationResult.industry,
        energyIndicators: classificationResult.keywords,
        scoreBreakdown: scoringResult.breakdown,
        notes: this.generateNotes(passedBasic, classificationResult),
        validatedAt: new Date().toISOString(),
        // Добавляем обогащённые данные в результат
        companyName: enrichedData.companyName || enrichedData.name,
        phone: enrichedData.phone,
        website: enrichedData.website,
        address: enrichedData.address,
        placeId: enrichedData.placeId,
      };

      // Сохраняем в кэш
      await this.cacheManager.set(cacheKey, result);

      this.logger.log(
        `Валидация завершена для ${companyName}: ` +
          `оценка ${result.leadScore}, приоритет ${result.priority}`,
        'ValidationService',
      );

      return result;
    } catch (error) {
      this.logger.error(
        `Ошибка валидации ${initialName}: ${error.message}`,
        error.stack,
        'ValidationService',
      );
      throw error;
    }
  }

  async batchValidate(
    companies: CompanyDataDto[],
  ): Promise<ValidationResultDto[]> {
    this.logger.log(
      `Запущена пакетная валидация ${companies.length} компаний`,
      'ValidationService',
    );

    const results = await Promise.allSettled(
      companies.map((company) => this.validateLead(company)),
    );

    return results.map((result, index) => {
      if (result.status === 'fulfilled') {
        return result.value;
      } else {
        this.logger.error(
          `Ошибка в пакетной валидации для ${companies[index].companyName}`,
          result.reason?.stack,
          'ValidationService',
        );
        return this.createDefaultResult();
      }
    });
  }

  private performBasicValidation(companyData: CompanyDataDto): boolean {
    const minRoofArea = parseFloat(process.env.MIN_BUILDING_AREA || '500');

    // Проверяем базовые критерии
    const businessType = companyData.businessType || companyData.buildingType || '';
    const hasValidBusinessType = businessType && this.isIndustrialBusinessType(businessType);
    
    const hasValidArea = companyData.roofArea >= minRoofArea;
    
    const hasWorkingWebsite = companyData.website ? true : false;

    return hasValidBusinessType && hasValidArea;
  }

  private isIndustrialBusinessType(businessType: string): boolean {
    const industrialTypes = [
      'industrial',
      'manufacturing',
      'manufacture',
      'warehouse',
      'logistics',
      'factory',
      'production',
    ];

    return industrialTypes.some((type) =>
      businessType.toLowerCase().includes(type),
    );
  }

  private generateNotes(
    passedBasic: boolean,
    classificationResult: any,
  ): string | undefined {
    const notes: string[] = [];

    if (!passedBasic) {
      notes.push('Не прошла базовую валидацию');
    }

    if (classificationResult.confidence < 0.6) {
      notes.push('Низкая уверенность классификации');
    }

    return notes.length > 0 ? notes.join('; ') : undefined;
  }

  private createDefaultResult(): ValidationResultDto {
    return {
      passedBasicValidation: false,
      energyProfile: EnergyProfile.LOW,
      classificationConfidence: 0,
      leadScore: 0,
      priority: Priority.LOW,
      industryClassification: 'unknown',
      energyIndicators: [],
      scoreBreakdown: {
        areaScore: 0,
        industryScore: 0,
        dataCompletenessScore: 0,
        confidenceScore: 0,
        contactsScore: 0,
      },
      validatedAt: new Date().toISOString(),
    };
  }
}

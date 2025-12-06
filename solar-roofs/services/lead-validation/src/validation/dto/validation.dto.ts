import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNumber, IsOptional, IsUrl, Min, Max } from 'class-validator';

export class CompanyDataDto {
  @ApiProperty({ description: 'Официальное наименование компании', example: 'ACME Manufacturing Ltd' })
  @IsString()
  @IsOptional()
  companyName?: string;

  @ApiProperty({ description: 'Идентификатор здания', example: 'way/123456789' })
  @IsString()
  @IsOptional()
  buildingId?: string;

  @ApiProperty({ description: 'Идентификатор в Google Places', example: 'ChIJN1t_tDeuEmsRUsoyG83frY4' })
  @IsString()
  @IsOptional()
  placeId?: string;

  @ApiProperty({ description: 'Тип или категория бизнеса/здания', example: 'manufacturing' })
  @IsString()
  @IsOptional()
  businessType?: string;

  @ApiProperty({ description: 'Тип здания из OSM', example: 'industrial' })
  @IsString()
  @IsOptional()
  buildingType?: string;

  @ApiProperty({ description: 'Описание компании из Google Places', example: 'Industrial manufacturing company' })
  @IsString()
  @IsOptional()
  description?: string;

  @ApiProperty({ description: 'Адрес веб-сайта', example: 'https://example.com', required: false })
  @IsUrl()
  @IsOptional()
  website?: string;

  @ApiProperty({ description: 'Контактный телефон', required: false })
  @IsString()
  @IsOptional()
  phone?: string;

  @ApiProperty({ description: 'Email адрес', required: false })
  @IsString()
  @IsOptional()
  email?: string;

  @ApiProperty({ description: 'Адрес здания', required: false })
  @IsString()
  @IsOptional()
  address?: string;

  @ApiProperty({ description: 'Имя из OSM', required: false })
  @IsString()
  @IsOptional()
  name?: string;

  @ApiProperty({ description: 'Широта', required: false })
  @IsNumber()
  @IsOptional()
  latitude?: number;

  @ApiProperty({ description: 'Долгота', required: false })
  @IsNumber()
  @IsOptional()
  longitude?: number;

  @ApiProperty({ description: 'Площадь крыши здания (м²)', example: 1500 })
  @IsNumber()
  @Min(0)
  roofArea: number;
}

export enum EnergyProfile {
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

export enum Priority {
  HIGH = 'high',
  MEDIUM = 'medium',
  LOW = 'low',
}

export class ValidationResultDto {
  @ApiProperty({ description: 'Пройдена ли базовая валидация', example: true })
  passedBasicValidation: boolean;

  @ApiProperty({ description: 'Категория энергетического профиля', enum: EnergyProfile, example: EnergyProfile.HIGH })
  energyProfile: EnergyProfile;

  @ApiProperty({ description: 'Уровень уверенности классификатора (0-1)', example: 0.85, minimum: 0, maximum: 1 })
  @Min(0)
  @Max(1)
  classificationConfidence: number;

  @ApiProperty({ description: 'Итоговая оценка качества лида (0-100)', example: 75, minimum: 0, maximum: 100 })
  @Min(0)
  @Max(100)
  leadScore: number;

  @ApiProperty({ description: 'Категория приоритета', enum: Priority, example: Priority.HIGH })
  priority: Priority;

  @ApiProperty({ description: 'Классификация отрасли промышленности', example: 'Metal manufacturing' })
  @IsString()
  industryClassification: string;

  @ApiProperty({
    description: 'Ключевые слова, указывающие на энергоемкость',
    example: ['production line', 'metal processing', '24/7 operation'],
    type: [String],
  })
  energyIndicators: string[];

  @ApiProperty({ description: 'Детальная разбивка оценки по факторам' })
  scoreBreakdown: {
    areaScore: number;
    industryScore: number;
    dataCompletenessScore: number;
    confidenceScore: number;
    contactsScore: number;
  };

  @ApiProperty({ description: 'Дополнительные заметки или предупреждения', required: false })
  @IsString()
  @IsOptional()
  notes?: string;

  @ApiProperty({ description: 'Временная метка валидации' })
  validatedAt: string;

  // ========== ОБОГАЩЁННЫЕ ДАННЫЕ ИЗ GOOGLE PLACES ==========

  @ApiProperty({ description: 'Название компании из Google Places', required: false })
  @IsString()
  @IsOptional()
  companyName?: string;

  @ApiProperty({ description: 'Телефон из Google Places', required: false })
  @IsString()
  @IsOptional()
  phone?: string;

  @ApiProperty({ description: 'Веб-сайт из Google Places', required: false })
  @IsString()
  @IsOptional()
  website?: string;

  @ApiProperty({ description: 'Адрес из Google Places', required: false })
  @IsString()
  @IsOptional()
  address?: string;

  @ApiProperty({ description: 'Google Place ID', required: false })
  @IsString()
  @IsOptional()
  placeId?: string;
}

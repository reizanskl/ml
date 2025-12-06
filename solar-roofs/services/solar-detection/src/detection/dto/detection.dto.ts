import { ApiProperty } from '@nestjs/swagger';
import { IsNumber, IsString, IsObject, IsOptional, Min, Max } from 'class-validator';

export class DetectionRequestDto {
  @ApiProperty({
    description: 'Широта центральной точки здания',
    example: 38.7223,
    minimum: -90,
    maximum: 90,
  })
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude: number;

  @ApiProperty({
    description: 'Долгота центральной точки здания',
    example: -9.1393,
    minimum: -180,
    maximum: 180,
  })
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude: number;

  @ApiProperty({
    description: 'Уникальный идентификатор здания в OpenStreetMap',
    example: 'way/123456789',
  })
  @IsString()
  buildingId: string;

  @ApiProperty({
    description: 'Полигональная геометрия контура здания в формате GeoJSON',
    example: {
      type: 'Polygon',
      coordinates: [
        [
          [-9.1393, 38.7223],
          [-9.1393, 38.7225],
          [-9.1395, 38.7225],
          [-9.1395, 38.7223],
          [-9.1393, 38.7223],
        ],
      ],
    },
  })
  @IsObject()
  @IsOptional()
  geometry?: any;

  @ApiProperty({
    description: 'Площадь крыши здания в квадратных метрах',
    example: 1500,
    minimum: 0,
  })
  @IsNumber()
  @IsOptional()
  @Min(0)
  roofArea?: number;
}

export class DetectionResultDto {
  @ApiProperty({
    description: 'Наличие солнечных панелей на крыше',
    example: false,
  })
  hasSolarPanels: boolean;

  @ApiProperty({
    description: 'Процент покрытия крыши солнечными панелями (0-100)',
    example: 2.5,
    minimum: 0,
    maximum: 100,
  })
  coveragePercent: number;

  @ApiProperty({
    description: 'Уровень уверенности модели (0-1)',
    example: 0.87,
    minimum: 0,
    maximum: 1,
  })
  confidence: number;

  @ApiProperty({
    description: 'Оценка площади обнаруженных солнечных панелей в м²',
    example: 37.5,
    minimum: 0,
  })
  estimatedPanelArea: number;

  @ApiProperty({
    description: 'Временная метка выполнения анализа',
    example: '2024-01-20T10:30:00.000Z',
  })
  analyzedAt: string;

  @ApiProperty({
    description: 'Источник спутникового изображения',
    example: 'mapbox',
  })
  imageSource: string;

  @ApiProperty({
    description: 'Дата съемки спутникового снимка',
    example: '2023-08-15',
    required: false,
  })
  imageCaptureDate?: string;

  @ApiProperty({
    description: 'Метаданные изображения',
    example: { width: 512, height: 512, zoom: 18, cached: false },
    required: false,
  })
  imageMetadata?: {
    width: number;
    height: number;
    zoom: number;
    cached?: boolean;
  };

  @ApiProperty({
    description: 'Количество обнаруженных панелей (приблизительно)',
    example: 25,
    required: false,
  })
  panelCount?: number;

  @ApiProperty({
    description: 'Требуется ручная проверка (низкая уверенность или проблемы с изображением)',
    example: false,
  })
  requiresManualReview: boolean;

  @ApiProperty({
    description: 'Дополнительные заметки или предупреждения',
    example: 'Обнаружена высокая облачность на снимке',
    required: false,
  })
  notes?: string;
}

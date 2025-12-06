import { Injectable, Inject } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { LoggerService } from '../logger/logger.service';
import { SatelliteService } from './satellite.service';
import { ModelService, DetectionResult } from './model.service';
import { DetectionRequestDto, DetectionResultDto } from './dto/detection.dto';

@Injectable()
export class DetectionService {
  private readonly confidenceThreshold: number;
  private readonly coverageThreshold: number;

  constructor(
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    private readonly logger: LoggerService,
    private readonly satelliteService: SatelliteService,
    private readonly modelService: ModelService,
  ) {
    this.confidenceThreshold = parseFloat(
      process.env.MODEL_CONFIDENCE_THRESHOLD || '0.6',
    );
    this.coverageThreshold = parseFloat(
      process.env.SOLAR_PANEL_COVERAGE_THRESHOLD || '5',
    );
  }

  /**
   * Детекция солнечных панелей на здании
   */
  async detectSolarPanels(
    request: DetectionRequestDto,
  ): Promise<DetectionResultDto> {
    const { buildingId, latitude, longitude, geometry, roofArea } = request;

    this.logger.log(
      `Начат анализ здания ${buildingId} (${latitude}, ${longitude})`,
      'DetectionService',
    );

    try {
      // Проверяем кэш
      const cacheKey = `detection:${buildingId}`;
      const cached = await this.cacheManager.get<DetectionResultDto>(cacheKey);

      if (cached) {
        this.logger.log(
          `Найден результат в кэше для здания ${buildingId}`,
          'DetectionService',
        );
        return cached;
      }

      const area = roofArea || 1000;
      
      // Сканируем здание сеткой точек для лучшего покрытия
      const gridResult = await this.scanBuilding(
        latitude,
        longitude,
        area,
      );
      
      const detectionResult = gridResult.bestDetection;
      const satelliteImage = gridResult.bestImage;
      
      if (!satelliteImage) {
        return this.createManualReviewResult(
          'Не удалось получить спутниковые снимки',
        );
      }

      // Анализируем качество изображения
      const imageQuality = await this.modelService.analyzeImageQuality(
        satelliteImage.imageBuffer,
      );

      if (!imageQuality.isValid) {
        this.logger.warn(
          `Низкое качество изображения для ${buildingId}: brightness=${imageQuality.brightness}, contrast=${imageQuality.contrast}`,
          'DetectionService',
        );
        // Продолжаем детекцию даже при низком качестве, но пометим результат
      }

      // Корректируем результат с учётом качества изображения
      const adjustedResult = this.adjustForImageQuality(
        detectionResult,
        imageQuality,
      );

      // Формируем результат
      const result: DetectionResultDto = {
        hasSolarPanels:
          adjustedResult.coveragePercent > this.coverageThreshold,
        coveragePercent: adjustedResult.coveragePercent,
        confidence: adjustedResult.confidence,
        estimatedPanelArea: roofArea
          ? (roofArea * adjustedResult.coveragePercent) / 100
          : adjustedResult.estimatedArea || 0,
        panelCount: adjustedResult.panelCount,
        analyzedAt: new Date().toISOString(),
        imageSource: 'mapbox',
        imageCaptureDate: satelliteImage.captureDate,
        imageMetadata: satelliteImage.metadata,
        requiresManualReview:
          adjustedResult.confidence < this.confidenceThreshold * 100 ||
          adjustedResult.hasCloudCover ||
          imageQuality.hasCloudCover,
        notes: this.generateNotes(adjustedResult, imageQuality),
      };

      // Сохраняем в кэш на 24 часа
      await this.cacheManager.set(cacheKey, result, 86400000);

      this.logger.log(
        `Анализ завершен для ${buildingId}: панели ${result.hasSolarPanels ? 'обнаружены' : 'не обнаружены'} ` +
          `(покрытие: ${result.coveragePercent.toFixed(2)}%, уверенность: ${result.confidence.toFixed(1)}%)`,
        'DetectionService',
      );

      return result;
    } catch (error) {
      this.logger.error(
        `Ошибка при анализе здания ${buildingId}: ${error.message}`,
        error.stack,
        'DetectionService',
      );
      throw error;
    }
  }

  /**
   * Пакетная детекция для множества зданий
   */
  async batchDetect(
    requests: DetectionRequestDto[],
  ): Promise<DetectionResultDto[]> {
    this.logger.log(
      `Запущена пакетная обработка ${requests.length} зданий`,
      'DetectionService',
    );

    // Обрабатываем по 5 зданий параллельно для оптимизации
    const batchSize = 5;
    const results: DetectionResultDto[] = [];

    for (let i = 0; i < requests.length; i += batchSize) {
      const batch = requests.slice(i, i + batchSize);
      const batchResults = await Promise.allSettled(
        batch.map((request) => this.detectSolarPanels(request)),
      );

      batchResults.forEach((result, index) => {
        if (result.status === 'fulfilled') {
          results.push(result.value);
        } else {
          this.logger.error(
            `Ошибка в пакетной обработке для здания ${batch[index].buildingId}: ${result.reason}`,
            result.reason?.stack,
            'DetectionService',
          );
          results.push(
            this.createManualReviewResult(
              `Ошибка обработки: ${result.reason?.message}`,
            ),
          );
        }
      });

      // Небольшая задержка между батчами чтобы не превысить rate limit
      if (i + batchSize < requests.length) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
    }

    this.logger.log(
      `Пакетная обработка завершена. Обработано: ${results.length}/${requests.length}`,
      'DetectionService',
    );

    return results;
  }

  /**
   * Корректирует результат детекции с учётом качества изображения
   */
  private adjustForImageQuality(
    detection: DetectionResult,
    quality: { brightness: number; contrast: number; hasCloudCover: boolean },
  ): DetectionResult {
    let adjustedConfidence = detection.confidence;

    // Снижаем уверенность при низком контрасте
    if (quality.contrast < 40) {
      adjustedConfidence *= 0.9;
    }

    // Снижаем уверенность при облачности
    if (quality.hasCloudCover) {
      adjustedConfidence *= 0.8;
    }

    // Снижаем уверенность при экстремальной яркости
    if (quality.brightness < 50 || quality.brightness > 220) {
      adjustedConfidence *= 0.85;
    }

    return {
      ...detection,
      confidence: parseFloat(adjustedConfidence.toFixed(2)),
      hasCloudCover: detection.hasCloudCover || quality.hasCloudCover,
    };
  }

  /**
   * Создает результат с флагом ручной проверки
   */
  private createManualReviewResult(notes: string): DetectionResultDto {
    return {
      hasSolarPanels: false,
      coveragePercent: 0,
      confidence: 0,
      estimatedPanelArea: 0,
      panelCount: 0,
      analyzedAt: new Date().toISOString(),
      imageSource: 'mapbox',
      requiresManualReview: true,
      notes,
    };
  }

  /**
   * Генерирует заметки на основе результатов детекции
   */
  private generateNotes(
    detectionResult: DetectionResult,
    imageQuality?: { brightness: number; contrast: number; hasCloudCover: boolean },
  ): string | undefined {
    const notes: string[] = [];

    if (detectionResult.hasCloudCover || imageQuality?.hasCloudCover) {
      notes.push('Обнаружена высокая облачность на снимке');
    }

    if (detectionResult.confidence < this.confidenceThreshold * 100) {
      notes.push(
        `Низкая уверенность модели (${detectionResult.confidence.toFixed(1)}%)`,
      );
    }

    if (imageQuality) {
      if (imageQuality.brightness < 50) {
        notes.push('Тёмное изображение');
      } else if (imageQuality.brightness > 220) {
        notes.push('Пересвеченное изображение');
      }

      if (imageQuality.contrast < 30) {
        notes.push('Низкий контраст изображения');
      }
    }

    return notes.length > 0 ? notes.join('; ') : undefined;
  }

  /**
   * Сканирует здание сеткой точек для поиска солнечных панелей
   * Делаем несколько снимков чтобы покрыть всю крышу
   */
  private async scanBuilding(
    centerLat: number,
    centerLon: number,
    areaM2: number,
  ): Promise<{ bestDetection: DetectionResult; bestImage: any }> {
    // Приблизительный размер здания (квадрат)
    const sideM = Math.sqrt(areaM2);
    
    // Размер сетки: максимум 3x3 чтобы уложиться в таймаут
    // Маленькие (<2000м²) - 2x2, остальные - 3x3
    const gridSize = areaM2 < 2000 ? 2 : 3;
    
    // Для очень больших зданий (>50000м²) сканируем с большим шагом
    // чтобы покрыть больше площади теми же 9 точками
    const effectiveSide = Math.min(sideM, 400); // Максимум 400м охват
    
    // Смещение между точками в метрах
    const stepM = effectiveSide / (gridSize + 1);
    
    // Конвертируем метры в градусы (приблизительно для широты Лиссабона ~39°)
    const latStepDeg = stepM / 111000;
    const lonStepDeg = stepM / 85000;
    
    this.logger.log(
      `Сканирование здания: ${areaM2.toFixed(0)}м², сетка ${gridSize}x${gridSize}, шаг ${stepM.toFixed(0)}м`,
      'DetectionService',
    );

    // Генерируем все точки сетки
    const scanPoints: Array<{ lat: number; lon: number }> = [];
    for (let i = 0; i < gridSize; i++) {
      for (let j = 0; j < gridSize; j++) {
        const offsetLat = (i - (gridSize - 1) / 2) * latStepDeg;
        const offsetLon = (j - (gridSize - 1) / 2) * lonStepDeg;
        scanPoints.push({
          lat: centerLat + offsetLat,
          lon: centerLon + offsetLon,
        });
      }
    }

    // Параллельно загружаем все изображения
    const imagePromises = scanPoints.map(async (point) => {
      try {
        return await this.satelliteService.getSatelliteImage(
          point.lat,
          point.lon,
          undefined,
          areaM2 / (gridSize * gridSize),
        );
      } catch (error) {
        this.logger.warn(`Ошибка загрузки изображения: ${error.message}`, 'DetectionService');
        return null;
      }
    });

    const images = await Promise.all(imagePromises);
    
    // Последовательно обрабатываем детекцию (модель не может параллельно)
    let bestDetection: DetectionResult = {
      hasPanels: false,
      coverage: 0,
      coveragePercent: 0,
      confidence: 0,
      estimatedArea: 0,
      hasCloudCover: false,
      panelCount: 0,
    };
    let bestImage: any = null;
    let totalDetections = 0;
    let maxConfidence = 0;

    for (let idx = 0; idx < images.length; idx++) {
      const image = images[idx];
      if (!image) continue;

      try {
        const detection = await this.modelService.detectPanels(
          image.imageBuffer,
          areaM2 / (gridSize * gridSize),
        );

        if (detection.hasPanels) {
          totalDetections += detection.detections || 1;
        }

        if (detection.confidence > maxConfidence) {
          maxConfidence = detection.confidence;
          bestDetection = detection;
          bestImage = image;
        }

        if (detection.hasPanels && !bestImage) {
          bestImage = image;
        }
      } catch (error) {
        this.logger.warn(`Ошибка детекции: ${error.message}`, 'DetectionService');
      }
    }

    // Если нашли панели в нескольких ячейках - суммируем результаты
    if (totalDetections > 0) {
      bestDetection = {
        ...bestDetection,
        hasPanels: true,
        panelCount: totalDetections,
        detections: totalDetections,
      };
    }

    // Если не получили ни одного изображения, берём центральное
    if (!bestImage) {
      bestImage = await this.satelliteService.getSatelliteImage(
        centerLat,
        centerLon,
        undefined,
        areaM2,
      );
      if (bestImage) {
        bestDetection = await this.modelService.detectPanels(
          bestImage.imageBuffer,
          areaM2,
        );
      }
    }

    this.logger.debug(
      `Сканирование завершено: ${totalDetections} детекций, confidence=${bestDetection.confidence.toFixed(1)}%`,
      'DetectionService',
    );

    return { bestDetection, bestImage };
  }

  /**
   * Получает статистику кэша изображений
   */
  getImageCacheStats() {
    return this.satelliteService.getCacheStats();
  }

  /**
   * Очищает устаревший кэш
   */
  cleanupImageCache(maxAgeDays = 30): number {
    return this.satelliteService.cleanupCache(maxAgeDays);
  }
}

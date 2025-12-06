import { Injectable, Inject } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { firstValueFrom } from 'rxjs';
import { LoggerService } from '../logger/logger.service';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

interface SatelliteImageResult {
  imageBuffer: Buffer;
  captureDate?: string;
  metadata?: {
    width: number;
    height: number;
    zoom: number;
    cached?: boolean;
    source?: string;
  };
}

@Injectable()
export class SatelliteService {
  private readonly baseUrl = 'https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export';
  private readonly imageWidth = 512;
  private readonly imageHeight = 512;
  private readonly cacheDir = path.join(__dirname, '../../cache/satellite');

  constructor(
    private readonly httpService: HttpService,
    private readonly logger: LoggerService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {
    // Создаём директорию для кэша если не существует
    if (!fs.existsSync(this.cacheDir)) {
      fs.mkdirSync(this.cacheDir, { recursive: true });
    }
    this.logger.log('SatelliteService инициализирован (ArcGIS World Imagery)', 'SatelliteService');
  }

  /**
   * Получает спутниковый снимок здания из ArcGIS World Imagery
   */
  async getSatelliteImage(
    latitude: number,
    longitude: number,
    geometry?: any,
    roofArea?: number,
  ): Promise<SatelliteImageResult | null> {
    try {
      // Вычисляем размер bbox на основе площади крыши
      const bboxSize = this.calculateBboxSize(roofArea || 1000);
      
      // Генерируем уникальный ключ кэша
      const cacheKey = this.generateCacheKey(latitude, longitude, bboxSize);
      
      // Проверяем файловый кэш
      const cachedImage = await this.getFromFileCache(cacheKey);
      if (cachedImage) {
        this.logger.debug(
          `Изображение получено из файлового кэша: ${cacheKey}`,
          'SatelliteService',
        );
        return {
          imageBuffer: cachedImage,
          metadata: {
            width: this.imageWidth,
            height: this.imageHeight,
            zoom: 19,
            cached: true,
            source: 'arcgis',
          },
        };
      }

      // Проверяем memory кэш
      const memCached = await this.cacheManager.get<Buffer>(cacheKey);
      if (memCached) {
        this.logger.debug(
          `Изображение получено из memory кэша: ${cacheKey}`,
          'SatelliteService',
        );
        return {
          imageBuffer: memCached,
          metadata: {
            width: this.imageWidth,
            height: this.imageHeight,
            zoom: 19,
            cached: true,
            source: 'arcgis',
          },
        };
      }

      // Формируем URL для ArcGIS
      const url = this.buildArcGISUrl(latitude, longitude, bboxSize);

      this.logger.debug(
        `Запрос спутникового снимка ArcGIS: ${latitude.toFixed(5)}, ${longitude.toFixed(5)}, bbox=${bboxSize}`,
        'SatelliteService',
      );

      // Выполняем запрос с retry логикой
      const response = await this.fetchWithRetry(url);

      if (!response || !response.data) {
        this.logger.warn(
          `Не удалось получить изображение для координат ${latitude}, ${longitude}`,
          'SatelliteService',
        );
        return null;
      }

      const imageBuffer = Buffer.from(response.data);
      
      // Проверяем что это действительно изображение
      if (imageBuffer.length < 1000) {
        this.logger.warn(
          `Получен слишком маленький ответ (${imageBuffer.length} байт), возможно ошибка API`,
          'SatelliteService',
        );
        return null;
      }
      
      // Сохраняем в кэш
      await this.saveToCache(cacheKey, imageBuffer);

      return {
        imageBuffer,
        metadata: {
          width: this.imageWidth,
          height: this.imageHeight,
          zoom: 19,
          cached: false,
          source: 'arcgis',
        },
      };
    } catch (error) {
      this.logger.error(
        `Ошибка получения спутникового снимка: ${error.message}`,
        error.stack,
        'SatelliteService',
      );
      return null;
    }
  }

  /**
   * Получает изображение с оптимальным bbox на основе площади крыши
   */
  async getImageWithBounds(
    lat: number,
    lon: number,
    roofArea: number,
  ): Promise<Buffer | null> {
    const result = await this.getSatelliteImage(lat, lon, undefined, roofArea);
    return result?.imageBuffer || null;
  }

  /**
   * Вычисляет размер bbox в градусах на основе площади крыши
   * Для 512x512 пикселей нужно покрыть примерно 100-200м
   */
  private calculateBboxSize(areaM2: number): number {
    // Для детекции панелей нужно ~0.3-0.5м на пиксель
    // bbox 0.001° ≈ 111м широты, для долготы зависит от широты (~85м на 39°)
    // При 512px это даёт ~0.2м на пиксель - отлично для панелей
    
    // Для маленьких зданий (<2000м²) используем меньший bbox для лучшей детализации
    if (areaM2 < 2000) {
      return 0.0008; // ~90м
    }
    // Для средних зданий
    if (areaM2 < 10000) {
      return 0.001; // ~110м
    }
    // Для больших зданий
    return 0.0012; // ~130м
  }

  /**
   * Генерирует уникальный ключ кэша
   */
  private generateCacheKey(lat: number, lon: number, bboxSize: number): string {
    const coords = `arcgis_${lat.toFixed(6)}_${lon.toFixed(6)}_${bboxSize}`;
    return `sat_${crypto.createHash('md5').update(coords).digest('hex')}`;
  }

  /**
   * Получает изображение из файлового кэша
   */
  private async getFromFileCache(key: string): Promise<Buffer | null> {
    try {
      const filePath = path.join(this.cacheDir, `${key}.png`);
      if (fs.existsSync(filePath)) {
        // Проверяем что файл не старше 30 дней
        const stats = fs.statSync(filePath);
        const ageMs = Date.now() - stats.mtimeMs;
        const maxAgeMs = 30 * 24 * 60 * 60 * 1000; // 30 дней
        
        if (ageMs < maxAgeMs) {
          return fs.readFileSync(filePath);
        } else {
          // Удаляем устаревший файл
          fs.unlinkSync(filePath);
        }
      }
      return null;
    } catch (error) {
      return null;
    }
  }

  /**
   * Сохраняет изображение в кэш
   */
  private async saveToCache(key: string, imageBuffer: Buffer): Promise<void> {
    try {
      // Сохраняем в memory кэш на 1 час
      await this.cacheManager.set(key, imageBuffer, 3600000);
      
      // Сохраняем в файловый кэш
      const filePath = path.join(this.cacheDir, `${key}.png`);
      fs.writeFileSync(filePath, imageBuffer);
      
      this.logger.debug(`Изображение сохранено в кэш: ${key}`, 'SatelliteService');
    } catch (error) {
      this.logger.warn(`Ошибка сохранения в кэш: ${error.message}`, 'SatelliteService');
    }
  }

  /**
   * Формирует URL для ArcGIS World Imagery API
   */
  private buildArcGISUrl(latitude: number, longitude: number, bboxSize: number): string {
    // ArcGIS export API format:
    // bbox=xmin,ymin,xmax,ymax (в формате lon,lat)
    const xmin = longitude - bboxSize;
    const ymin = latitude - bboxSize;
    const xmax = longitude + bboxSize;
    const ymax = latitude + bboxSize;
    
    const params = new URLSearchParams({
      bbox: `${xmin},${ymin},${xmax},${ymax}`,
      bboxSR: '4326',
      imageSR: '4326',
      size: `${this.imageWidth},${this.imageHeight}`,
      format: 'png',
      f: 'image',
    });
    
    return `${this.baseUrl}?${params.toString()}`;
  }

  /**
   * Выполняет HTTP запрос с логикой повторных попыток
   */
  private async fetchWithRetry(url: string, maxRetries = 3): Promise<any> {
    const retryDelay = parseInt(process.env.INITIAL_RETRY_DELAY || '1000');
    const backoffMultiplier = parseFloat(
      process.env.RETRY_BACKOFF_MULTIPLIER || '2',
    );

    for (let attempt = 0; attempt < maxRetries; attempt++) {
      try {
        const response = await firstValueFrom(
          this.httpService.get(url, {
            responseType: 'arraybuffer',
            timeout: parseInt(process.env.API_TIMEOUT || '30000'),
          }),
        );

        return response;
      } catch (error) {
        const isLastAttempt = attempt === maxRetries - 1;

        if (error.response?.status === 429) {
          // Rate limit - ждем дольше
          const waitTime = retryDelay * Math.pow(backoffMultiplier, attempt) * 2;
          this.logger.warn(
            `Rate limit достигнут. Ожидание ${waitTime}ms перед повтором...`,
            'SatelliteService',
          );
          await this.sleep(waitTime);
        } else if (isLastAttempt) {
          throw error;
        } else {
          const waitTime = retryDelay * Math.pow(backoffMultiplier, attempt);
          this.logger.warn(
            `Попытка ${attempt + 1}/${maxRetries} не удалась. Повтор через ${waitTime}ms...`,
            'SatelliteService',
          );
          await this.sleep(waitTime);
        }
      }
    }

    throw new Error('Превышено максимальное количество попыток запроса');
  }

  /**
   * Утилита для задержки выполнения
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Получает статистику использования кэша
   */
  getCacheStats(): { fileCount: number; totalSizeBytes: number } {
    try {
      const files = fs.readdirSync(this.cacheDir);
      let totalSize = 0;
      
      files.forEach(file => {
        const filePath = path.join(this.cacheDir, file);
        const stats = fs.statSync(filePath);
        totalSize += stats.size;
      });
      
      return {
        fileCount: files.length,
        totalSizeBytes: totalSize,
      };
    } catch (error) {
      return { fileCount: 0, totalSizeBytes: 0 };
    }
  }

  /**
   * Очищает устаревший кэш
   */
  cleanupCache(maxAgeDays = 30): number {
    try {
      const files = fs.readdirSync(this.cacheDir);
      const maxAgeMs = maxAgeDays * 24 * 60 * 60 * 1000;
      let deletedCount = 0;
      
      files.forEach(file => {
        const filePath = path.join(this.cacheDir, file);
        const stats = fs.statSync(filePath);
        const ageMs = Date.now() - stats.mtimeMs;
        
        if (ageMs > maxAgeMs) {
          fs.unlinkSync(filePath);
          deletedCount++;
        }
      });
      
      this.logger.log(`Очищено ${deletedCount} устаревших файлов кэша`, 'SatelliteService');
      return deletedCount;
    } catch (error) {
      this.logger.error(`Ошибка очистки кэша: ${error.message}`, '', 'SatelliteService');
      return 0;
    }
  }
}

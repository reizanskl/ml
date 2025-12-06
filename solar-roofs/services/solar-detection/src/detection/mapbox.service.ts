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
  };
}

@Injectable()
export class MapboxService {
  private readonly accessToken: string;
  private readonly baseUrl = 'https://api.mapbox.com/styles/v1/mapbox/satellite-v9/static';
  private readonly imageWidth = 512;
  private readonly imageHeight = 512;
  private readonly cacheDir = path.join(__dirname, '../../cache/satellite');

  constructor(
    private readonly httpService: HttpService,
    private readonly logger: LoggerService,
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
  ) {
    this.accessToken = process.env.MAPBOX_ACCESS_TOKEN;
    if (!this.accessToken) {
      this.logger.warn(
        'MAPBOX_ACCESS_TOKEN не установлен. Спутниковые снимки не будут доступны.',
        'MapboxService',
      );
    }
    
    // Создаём директорию для кэша если не существует
    if (!fs.existsSync(this.cacheDir)) {
      fs.mkdirSync(this.cacheDir, { recursive: true });
    }
  }

  /**
   * Получает спутниковый снимок здания из Mapbox
   */
  async getSatelliteImage(
    latitude: number,
    longitude: number,
    geometry?: any,
    roofArea?: number,
  ): Promise<SatelliteImageResult | null> {
    if (!this.accessToken) {
      this.logger.warn(
        'MAPBOX_ACCESS_TOKEN не установлен',
        'MapboxService',
      );
      return null;
    }

    try {
      // Вычисляем оптимальный zoom на основе площади крыши
      const zoom = this.calculateOptimalZoom(roofArea || 1000);
      
      // Генерируем уникальный ключ кэша
      const cacheKey = this.generateCacheKey(latitude, longitude, zoom);
      
      // Проверяем файловый кэш
      const cachedImage = await this.getFromFileCache(cacheKey);
      if (cachedImage) {
        this.logger.debug(
          `Изображение получено из файлового кэша: ${cacheKey}`,
          'MapboxService',
        );
        return {
          imageBuffer: cachedImage,
          metadata: {
            width: this.imageWidth,
            height: this.imageHeight,
            zoom,
            cached: true,
          },
        };
      }

      // Проверяем memory кэш
      const memCached = await this.cacheManager.get<Buffer>(cacheKey);
      if (memCached) {
        this.logger.debug(
          `Изображение получено из memory кэша: ${cacheKey}`,
          'MapboxService',
        );
        return {
          imageBuffer: memCached,
          metadata: {
            width: this.imageWidth,
            height: this.imageHeight,
            zoom,
            cached: true,
          },
        };
      }

      // Формируем URL для Mapbox Static Images API
      const url = this.buildStaticImageUrl(latitude, longitude, zoom);

      this.logger.debug(
        `Запрос спутникового снимка: ${latitude}, ${longitude}, zoom=${zoom}`,
        'MapboxService',
      );

      // Выполняем запрос с retry логикой
      const response = await this.fetchWithRetry(url);

      if (!response || !response.data) {
        this.logger.warn(
          `Не удалось получить изображение для координат ${latitude}, ${longitude}`,
          'MapboxService',
        );
        return null;
      }

      const imageBuffer = Buffer.from(response.data);
      
      // Сохраняем в кэш
      await this.saveToCache(cacheKey, imageBuffer);

      return {
        imageBuffer,
        captureDate: this.extractCaptureDate(response.headers),
        metadata: {
          width: this.imageWidth,
          height: this.imageHeight,
          zoom,
          cached: false,
        },
      };
    } catch (error) {
      this.logger.error(
        `Ошибка получения спутникового снимка: ${error.message}`,
        error.stack,
        'MapboxService',
      );
      return null;
    }
  }

  /**
   * Получает изображение с оптимальным zoom на основе площади крыши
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
   * Вычисляет оптимальный zoom на основе площади крыши
   * Для ML детекции нужен достаточно детальный снимок (zoom 19-20)
   */
  private calculateOptimalZoom(areaM2: number): number {
    // Для ML модели важно видеть панели детально
    // Всегда используем zoom 19 - это даёт ~0.3м на пиксель
    // Панели обычно 1.7x1м, так что на zoom 19 они будут ~5x3 пикселей
    return 19;
  }

  /**
   * Генерирует уникальный ключ кэша
   */
  private generateCacheKey(lat: number, lon: number, zoom: number): string {
    const coords = `${lat.toFixed(6)}_${lon.toFixed(6)}_${zoom}`;
    return `sat_${crypto.createHash('md5').update(coords).digest('hex')}`;
  }

  /**
   * Получает изображение из файлового кэша
   */
  private async getFromFileCache(key: string): Promise<Buffer | null> {
    try {
      const filePath = path.join(this.cacheDir, `${key}.jpg`);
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
      const filePath = path.join(this.cacheDir, `${key}.jpg`);
      fs.writeFileSync(filePath, imageBuffer);
      
      this.logger.debug(`Изображение сохранено в кэш: ${key}`, 'MapboxService');
    } catch (error) {
      this.logger.warn(`Ошибка сохранения в кэш: ${error.message}`, 'MapboxService');
    }
  }

  /**
   * Формирует URL для Mapbox Static Images API
   */
  private buildStaticImageUrl(latitude: number, longitude: number, zoom: number = 18): string {
    // Mapbox Static Images API format:
    // https://api.mapbox.com/styles/v1/mapbox/satellite-v9/static/{lon},{lat},{zoom}/{width}x{height}@2x
    const url = `${this.baseUrl}/${longitude},${latitude},${zoom},0/${this.imageWidth}x${this.imageHeight}@2x?access_token=${this.accessToken}`;
    
    return url;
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
            'MapboxService',
          );
          await this.sleep(waitTime);
        } else if (error.response?.status === 401) {
          this.logger.error(
            'Неверный MAPBOX_ACCESS_TOKEN. Проверьте ключ API.',
            '',
            'MapboxService',
          );
          throw error;
        } else if (isLastAttempt) {
          throw error;
        } else {
          const waitTime = retryDelay * Math.pow(backoffMultiplier, attempt);
          this.logger.warn(
            `Попытка ${attempt + 1}/${maxRetries} не удалась. Повтор через ${waitTime}ms...`,
            'MapboxService',
          );
          await this.sleep(waitTime);
        }
      }
    }

    throw new Error('Превышено максимальное количество попыток запроса');
  }

  /**
   * Извлекает дату съемки из заголовков ответа (если доступна)
   */
  private extractCaptureDate(headers: any): string | undefined {
    // Mapbox не всегда предоставляет точную дату съемки в заголовках
    return undefined;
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
      
      this.logger.log(`Очищено ${deletedCount} устаревших файлов кэша`, 'MapboxService');
      return deletedCount;
    } catch (error) {
      this.logger.error(`Ошибка очистки кэша: ${error.message}`, '', 'MapboxService');
      return 0;
    }
  }
}

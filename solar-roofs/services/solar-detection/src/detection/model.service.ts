import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as ort from 'onnxruntime-node';
import * as path from 'path';
import * as fs from 'fs';
import * as sharp from 'sharp';

export interface DetectionResult {
  hasPanels: boolean;
  coverage: number;
  coveragePercent: number;
  confidence: number;
  estimatedArea: number;
  hasCloudCover: boolean;
  panelCount: number;
  detections?: number;
}

@Injectable()
export class ModelService implements OnModuleInit {
  private readonly logger = new Logger(ModelService.name);
  private session: ort.InferenceSession | null = null;
  private modelLoaded = false;
  private readonly modelPath = path.join(__dirname, '../../models/solar-panel-detection/onnx/model_quantized.onnx');

  async onModuleInit() {
    await this.loadModel();
  }

  async loadModel(): Promise<void> {
    try {
      if (fs.existsSync(this.modelPath)) {
        this.logger.log(`Загрузка ONNX модели из ${this.modelPath}...`);
        this.session = await ort.InferenceSession.create(this.modelPath, {
          executionProviders: ['cpu'],
          graphOptimizationLevel: 'all',
        });
        this.logger.log('ONNX модель успешно загружена');
        this.logger.log(`Входы модели: ${this.session.inputNames.join(', ')}`);
        this.logger.log(`Выходы модели: ${this.session.outputNames.join(', ')}`);
        this.modelLoaded = true;
      } else {
        this.logger.warn(`ONNX модель не найдена по пути ${this.modelPath}`);
        this.logger.warn('Используется fallback анализ изображений');
        this.modelLoaded = true;
      }
    } catch (error) {
      this.logger.error(`Ошибка загрузки ONNX модели: ${error.message}`);
      this.logger.warn('Используется fallback анализ изображений');
      this.modelLoaded = true;
    }
  }

  async detectPanels(imageBuffer: Buffer, buildingArea: number): Promise<DetectionResult> {
    if (!this.modelLoaded) {
      await this.loadModel();
    }

    // Если ONNX модель загружена - используем её
    if (this.session) {
      return this.runOnnxDetection(imageBuffer, buildingArea);
    }

    // Fallback - анализ изображения на основе характеристик пикселей
    return this.analyzeImageForPanels(imageBuffer, buildingArea);
  }

  /**
   * Запуск ONNX детекции солнечных панелей
   */
  private async runOnnxDetection(imageBuffer: Buffer, buildingArea: number): Promise<DetectionResult> {
    try {
      // Подготовка изображения: resize до 512x512 и нормализация
      const { data, info } = await sharp(imageBuffer)
        .resize(512, 512, { fit: 'fill' })
        .raw()
        .toBuffer({ resolveWithObject: true });

      // Преобразуем в Float32Array с нормализацией [0, 1]
      const inputSize = 512 * 512 * 3;
      const floatData = new Float32Array(inputSize);
      
      // RGB -> нормализованные значения (CHW format)
      for (let i = 0; i < 512 * 512; i++) {
        floatData[i] = data[i * 3] / 255.0;           // R
        floatData[512 * 512 + i] = data[i * 3 + 1] / 255.0; // G
        floatData[512 * 512 * 2 + i] = data[i * 3 + 2] / 255.0; // B
      }

      // Создаём тензор [1, 3, 512, 512] (batch, channels, height, width)
      const inputTensor = new ort.Tensor('float32', floatData, [1, 3, 512, 512]);

      // Запускаем inference
      const inputName = this.session!.inputNames[0];
      const feeds: Record<string, ort.Tensor> = { [inputName]: inputTensor };
      
      const results = await this.session!.run(feeds);

      // Парсим результаты (MaskRCNN выходы)
      let detectionCount = 0;
      let maxConfidence = 0;
      let totalArea = 0;

      // Ищем выходы модели
      for (const outputName of this.session!.outputNames) {
        const output = results[outputName];
        this.logger.debug(`Output ${outputName}: shape=${output.dims}, type=${output.type}`);
        
        // Если это scores - считаем детекции
        if (outputName.includes('score') || outputName.includes('conf')) {
          const scores = output.data as Float32Array;
          for (const score of scores) {
            if (score > 0.5) {
              detectionCount++;
              if (score > maxConfidence) {
                maxConfidence = score;
              }
            }
          }
        }
        
        // Если это boxes - оцениваем площадь
        if (outputName.includes('box')) {
          const boxes = output.data as Float32Array;
          // Каждый box: [x1, y1, x2, y2]
          for (let i = 0; i < boxes.length; i += 4) {
            const width = Math.abs(boxes[i + 2] - boxes[i]);
            const height = Math.abs(boxes[i + 3] - boxes[i + 1]);
            totalArea += width * height;
          }
        }
      }

      const hasPanels = detectionCount > 0;
      const confidence = maxConfidence * 100;
      
      // Оценка покрытия на основе обнаруженных областей
      const imageArea = 512 * 512;
      const coveragePercent = hasPanels 
        ? Math.min(80, (totalArea / imageArea) * 100 * 2) // *2 компенсация
        : 0;
      
      const estimatedArea = (coveragePercent / 100) * buildingArea;
      const panelCount = hasPanels ? Math.max(1, Math.round(estimatedArea / 2)) : 0;

      this.logger.log(
        `ONNX детекция: detections=${detectionCount}, hasPanels=${hasPanels}, ` +
        `confidence=${confidence.toFixed(1)}%, coverage=${coveragePercent.toFixed(1)}%`
      );

      return {
        hasPanels,
        coverage: parseFloat(coveragePercent.toFixed(2)),
        coveragePercent: parseFloat(coveragePercent.toFixed(2)),
        confidence: parseFloat(confidence.toFixed(2)),
        estimatedArea: parseFloat(estimatedArea.toFixed(2)),
        hasCloudCover: false,
        panelCount,
        detections: detectionCount,
      };
    } catch (error) {
      this.logger.error(`Ошибка ONNX детекции: ${error.message}`);
      // Fallback на анализ изображений
      return this.analyzeImageForPanels(imageBuffer, buildingArea);
    }
  }

  /**
   * Fallback: Анализ изображения для определения солнечных панелей
   * Использует характеристики цвета и текстуры
   */
  private async analyzeImageForPanels(imageBuffer: Buffer, buildingArea: number): Promise<DetectionResult> {
    try {
      // Получаем статистику изображения через sharp
      const { data, info } = await sharp(imageBuffer)
        .resize(256, 256)
        .raw()
        .toBuffer({ resolveWithObject: true });

      const totalPixels = info.width * info.height;
      let darkPixels = 0;
      let blueishPixels = 0;
      let totalBrightness = 0;

      // Анализируем пиксели
      for (let i = 0; i < data.length; i += 3) {
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];
        
        const brightness = (r + g + b) / 3;
        totalBrightness += brightness;

        // Тёмные пиксели (потенциальные панели)
        if (brightness < 80) {
          darkPixels++;
        }

        // Синеватые тёмные пиксели (классические панели)
        if (brightness < 100 && b > r * 0.9 && b > g * 0.85) {
          blueishPixels++;
        }
      }

      const avgBrightness = totalBrightness / totalPixels;
      const darkRatio = darkPixels / totalPixels;
      const blueishRatio = blueishPixels / totalPixels;

      // Определяем наличие панелей
      // Строгие критерии: нужно достаточно тёмных И синеватых областей
      const hasPanels = (darkRatio > 0.15 && blueishRatio > 0.08) || blueishRatio > 0.15;
      
      const confidence = hasPanels 
        ? Math.min(85, 50 + blueishRatio * 200 + darkRatio * 50)
        : Math.max(20, 60 - darkRatio * 100);

      const coveragePercent = hasPanels 
        ? Math.min(70, Math.max(10, blueishRatio * 300))
        : 0;

      const estimatedArea = (coveragePercent / 100) * buildingArea;
      const panelCount = hasPanels ? Math.max(1, Math.round(estimatedArea / 2)) : 0;

      this.logger.log(
        `Fallback анализ: brightness=${avgBrightness.toFixed(1)}, ` +
        `darkRatio=${(darkRatio * 100).toFixed(1)}%, blueishRatio=${(blueishRatio * 100).toFixed(1)}%`
      );
      
      this.logger.log(
        `Результат: hasPanels=${hasPanels}, confidence=${confidence.toFixed(1)}%, ` +
        `coverage=${coveragePercent.toFixed(1)}%`
      );

      return {
        hasPanels,
        coverage: parseFloat(coveragePercent.toFixed(2)),
        coveragePercent: parseFloat(coveragePercent.toFixed(2)),
        confidence: parseFloat(confidence.toFixed(2)),
        estimatedArea: parseFloat(estimatedArea.toFixed(2)),
        hasCloudCover: avgBrightness > 200,
        panelCount,
        detections: hasPanels ? 1 : 0,
      };
    } catch (error) {
      this.logger.error(`Ошибка анализа изображения: ${error.message}`);
      
      return {
        hasPanels: false,
        coverage: 0,
        coveragePercent: 0,
        confidence: 0,
        estimatedArea: 0,
        hasCloudCover: false,
        panelCount: 0,
        detections: 0,
      };
    }
  }

  /**
   * Анализ качества изображения
   */
  async analyzeImageQuality(imageBuffer: Buffer): Promise<{
    isValid: boolean;
    brightness: number;
    contrast: number;
    hasCloudCover: boolean;
  }> {
    try {
      const { data, info } = await sharp(imageBuffer)
        .resize(128, 128)
        .raw()
        .toBuffer({ resolveWithObject: true });

      let totalBrightness = 0;
      let totalSquaredDiff = 0;

      // Первый проход - считаем среднюю яркость
      for (let i = 0; i < data.length; i += 3) {
        const brightness = (data[i] + data[i + 1] + data[i + 2]) / 3;
        totalBrightness += brightness;
      }
      const avgBrightness = totalBrightness / (data.length / 3);

      // Второй проход - считаем контраст (std deviation)
      for (let i = 0; i < data.length; i += 3) {
        const brightness = (data[i] + data[i + 1] + data[i + 2]) / 3;
        totalSquaredDiff += Math.pow(brightness - avgBrightness, 2);
      }
      const contrast = Math.sqrt(totalSquaredDiff / (data.length / 3));

      // Определяем наличие облачности (высокая яркость + низкий контраст)
      const hasCloudCover = avgBrightness > 230 && contrast < 10;
      
      // Изображение валидное если нормальная яркость (контраст может быть низким для промзон)
      const isValid = avgBrightness > 30 && avgBrightness < 250 && contrast > 3;
      
      return {
        isValid,
        brightness: parseFloat(avgBrightness.toFixed(2)),
        contrast: parseFloat(contrast.toFixed(2)),
        hasCloudCover,
      };
    } catch (error) {
      this.logger.error(`Ошибка анализа качества изображения: ${error.message}`);
      return {
        isValid: true,
        brightness: 128,
        contrast: 50,
        hasCloudCover: false,
      };
    }
  }
}

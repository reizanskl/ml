import { Controller, Post, Get, Body, UseGuards, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { DetectionService } from './detection.service';
import { DetectionRequestDto, DetectionResultDto } from './dto/detection.dto';

@ApiTags('detection')
@Controller('detection')
@UseGuards(ThrottlerGuard)
export class DetectionController {
  constructor(private readonly detectionService: DetectionService) {}

  @Post('analyze')
  @ApiOperation({ summary: 'Анализ спутникового снимка для детекции солнечных панелей' })
  @ApiResponse({
    status: 200,
    description: 'Анализ выполнен успешно',
    type: DetectionResultDto,
  })
  @ApiResponse({ status: 400, description: 'Некорректные входные данные' })
  @ApiResponse({ status: 429, description: 'Превышен лимит запросов' })
  @ApiResponse({ status: 500, description: 'Внутренняя ошибка сервера' })
  async analyze(@Body() request: DetectionRequestDto): Promise<DetectionResultDto> {
    return await this.detectionService.detectSolarPanels(request);
  }

  @Post('batch-analyze')
  @ApiOperation({ summary: 'Пакетный анализ множества зданий' })
  @ApiResponse({
    status: 200,
    description: 'Пакетный анализ выполнен успешно',
    type: [DetectionResultDto],
  })
  async batchAnalyze(
    @Body() requests: DetectionRequestDto[],
  ): Promise<DetectionResultDto[]> {
    return await this.detectionService.batchDetect(requests);
  }

  @Get('cache-stats')
  @ApiOperation({ summary: 'Получить статистику кэша изображений' })
  @ApiResponse({
    status: 200,
    description: 'Статистика кэша',
    schema: {
      type: 'object',
      properties: {
        fileCount: { type: 'number', description: 'Количество файлов в кэше' },
        totalSizeBytes: { type: 'number', description: 'Общий размер кэша в байтах' },
        totalSizeMB: { type: 'number', description: 'Общий размер кэша в МБ' },
      },
    },
  })
  getCacheStats() {
    const stats = this.detectionService.getImageCacheStats();
    return {
      ...stats,
      totalSizeMB: parseFloat((stats.totalSizeBytes / (1024 * 1024)).toFixed(2)),
    };
  }

  @Post('cleanup-cache')
  @ApiOperation({ summary: 'Очистить устаревший кэш изображений' })
  @ApiQuery({
    name: 'maxAgeDays',
    required: false,
    type: Number,
    description: 'Максимальный возраст файлов в днях (по умолчанию 30)',
  })
  @ApiResponse({
    status: 200,
    description: 'Количество удалённых файлов',
    schema: {
      type: 'object',
      properties: {
        deletedFiles: { type: 'number', description: 'Количество удалённых файлов' },
      },
    },
  })
  cleanupCache(@Query('maxAgeDays') maxAgeDays?: number) {
    const deletedFiles = this.detectionService.cleanupImageCache(maxAgeDays || 30);
    return { deletedFiles };
  }
}

import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';

@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Проверка работоспособности сервиса' })
  @ApiResponse({ status: 200, description: 'Сервис работает нормально' })
  check() {
    return {
      status: 'ok',
      service: 'solar-detection',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    };
  }
}

import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ThrottlerGuard } from '@nestjs/throttler';
import { ValidationService } from './validation.service';
import { CompanyDataDto, ValidationResultDto } from './dto/validation.dto';

@ApiTags('validation')
@Controller('validation')
@UseGuards(ThrottlerGuard)
export class ValidationController {
  constructor(private readonly validationService: ValidationService) {}

  @Post('validate')
  @ApiOperation({ summary: 'Валидация и ранжирование потенциального клиента' })
  @ApiResponse({
    status: 200,
    description: 'Валидация выполнена успешно',
    type: ValidationResultDto,
  })
  async validate(@Body() companyData: CompanyDataDto): Promise<ValidationResultDto> {
    return await this.validationService.validateLead(companyData);
  }

  @Post('batch-validate')
  @ApiOperation({ summary: 'Пакетная валидация множества компаний' })
  async batchValidate(
    @Body() companies: CompanyDataDto[],
  ): Promise<ValidationResultDto[]> {
    return await this.validationService.batchValidate(companies);
  }
}

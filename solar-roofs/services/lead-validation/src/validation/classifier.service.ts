import { Injectable } from '@nestjs/common';
import { LoggerService } from '../common/logger/logger.service';
import OpenAI from 'openai';
import { EnergyProfile } from './dto/validation.dto';

interface ClassificationInput {
  companyName: string;
  businessType?: string;
  description?: string;
  websiteContent?: string;
}

interface ClassificationOutput {
  energyProfile: EnergyProfile;
  confidence: number;
  industry: string;
  keywords: string[];
}

@Injectable()
export class ClassifierService {
  private openai: OpenAI | null = null;
  private readonly highEnergyKeywords: string[];
  private readonly mediumEnergyKeywords: string[];

  constructor(private readonly logger: LoggerService) {
    const apiKey = process.env.OPENAI_API_KEY;
    
    if (apiKey) {
      this.openai = new OpenAI({ apiKey });
      this.logger.log('OpenAI API инициализирован', 'ClassifierService');
    } else {
      this.logger.warn(
        'OPENAI_API_KEY не установлен, используется keyword-based классификация',
        'ClassifierService',
      );
    }

    // Ключевые слова для классификации
    this.highEnergyKeywords = [
      'металлургия',
      'metallurgy',
      'сталь',
      'steel',
      'плавка',
      'smelting',
      'химическое производство',
      'chemical production',
      'нефтехимия',
      'petrochemical',
      'цементный завод',
      'cement plant',
      'производство цемента',
      'cement production',
      'печь',
      'furnace',
      'термическая обработка',
      'heat treatment',
      'непрерывное производство',
      'continuous production',
      '24/7',
      'круглосуточно',
      'электропечь',
      'electric furnace',
    ];

    this.mediumEnergyKeywords = [
      'пищевое производство',
      'food production',
      'холодильник',
      'refrigeration',
      'текстиль',
      'textile',
      'деревообработка',
      'woodworking',
      'производство',
      'manufacturing',
      'фабрика',
      'factory',
      'завод',
      'plant',
    ];
  }

  async classifyEnergyProfile(
    input: ClassificationInput,
  ): Promise<ClassificationOutput> {
    try {
      if (this.openai) {
        return await this.classifyWithOpenAI(input);
      } else {
        return this.classifyWithKeywords(input);
      }
    } catch (error) {
      this.logger.error(
        `Ошибка классификации: ${error.message}`,
        error.stack,
        'ClassifierService',
      );
      return this.classifyWithKeywords(input);
    }
  }

  private async classifyWithOpenAI(
    input: ClassificationInput,
  ): Promise<ClassificationOutput> {
    const model = process.env.CLASSIFICATION_MODEL || 'gpt-4o-mini';

    const prompt = this.buildPrompt(input);

    const completion = await this.openai.chat.completions.create({
      model,
      messages: [
        {
          role: 'system',
          content:
            'Ты эксперт по промышленным предприятиям. Твоя задача - определить уровень энергопотребления компании и отрасль промышленности на основе предоставленных данных.',
        },
        {
          role: 'user',
          content: prompt,
        },
      ],
      temperature: 0.3,
      response_format: { type: 'json_object' },
    });

    const response = JSON.parse(completion.choices[0].message.content);

    return {
      energyProfile: this.mapEnergyLevel(response.energyLevel),
      confidence: response.confidence || 0.7,
      industry: response.industry || 'unknown',
      keywords: response.keywords || [],
    };
  }

  private buildPrompt(input: ClassificationInput): string {
    const allText = [
      `Название компании: ${input.companyName}`,
      input.businessType ? `Тип бизнеса: ${input.businessType}` : '',
      input.description ? `Описание: ${input.description}` : '',
      input.websiteContent
        ? `Содержимое сайта: ${input.websiteContent.slice(0, 2000)}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    return `
Проанализируй следующую информацию о компании и определи:
1. Уровень энергопотребления (high/medium/low)
2. Отрасль промышленности
3. Ключевые слова, указывающие на энергоемкость
4. Уверенность в оценке (0-1)

Данные компании:
${allText}

Верни результат в формате JSON:
{
  "energyLevel": "high|medium|low",
  "industry": "название отрасли",
  "keywords": ["ключевое слово 1", "ключевое слово 2"],
  "confidence": 0.85
}
`;
  }

  private classifyWithKeywords(
    input: ClassificationInput,
  ): ClassificationOutput {
    const allText = [
      input.companyName,
      input.businessType,
      input.description,
      input.websiteContent,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const highKeywordMatches = this.highEnergyKeywords.filter((keyword) =>
      allText.includes(keyword.toLowerCase()),
    );

    const mediumKeywordMatches = this.mediumEnergyKeywords.filter((keyword) =>
      allText.includes(keyword.toLowerCase()),
    );

    let energyProfile: EnergyProfile;
    let confidence: number;

    if (highKeywordMatches.length >= 2) {
      energyProfile = EnergyProfile.HIGH;
      confidence = Math.min(0.7 + highKeywordMatches.length * 0.05, 0.95);
    } else if (mediumKeywordMatches.length >= 2 || highKeywordMatches.length === 1) {
      energyProfile = EnergyProfile.MEDIUM;
      confidence = Math.min(0.6 + mediumKeywordMatches.length * 0.05, 0.85);
    } else {
      energyProfile = EnergyProfile.LOW;
      confidence = 0.5;
    }

    return {
      energyProfile,
      confidence: parseFloat(confidence.toFixed(2)),
      industry: this.detectIndustry(input),
      keywords: [...highKeywordMatches, ...mediumKeywordMatches],
    };
  }

  private mapEnergyLevel(level: string): EnergyProfile {
    switch (level.toLowerCase()) {
      case 'high':
        return EnergyProfile.HIGH;
      case 'medium':
        return EnergyProfile.MEDIUM;
      default:
        return EnergyProfile.LOW;
    }
  }

  private detectIndustry(input: ClassificationInput): string {
    const industries = {
      'Metal manufacturing': ['metal', 'steel', 'metallurgy', 'metalworking'],
      'Chemical production': ['chemical', 'petrochemical', 'chemistry'],
      'Food production': ['food', 'dairy', 'meat', 'beverage'],
      'Textile manufacturing': ['textile', 'fabric', 'clothing'],
      'Construction materials': ['cement', 'concrete', 'brick'],
      'Wood processing': ['wood', 'lumber', 'furniture'],
      'Logistics': ['logistics', 'warehouse', 'storage'],
    };

    const allText = [input.companyName, input.businessType, input.description]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    for (const [industry, keywords] of Object.entries(industries)) {
      if (keywords.some((keyword) => allText.includes(keyword))) {
        return industry;
      }
    }

    return 'Industrial';
  }
}

import { Injectable } from '@nestjs/common';
import { EnergyProfile, Priority } from './dto/validation.dto';

interface ScoringInput {
  roofArea: number;
  energyProfile: EnergyProfile;
  confidence: number;
  hasWebsite: boolean;
  hasPhone: boolean;
  hasEmail: boolean;
  hasDescription: boolean;
}

interface ScoringOutput {
  totalScore: number;
  priority: Priority;
  breakdown: {
    areaScore: number;
    industryScore: number;
    dataCompletenessScore: number;
    confidenceScore: number;
    contactsScore: number;
  };
}

@Injectable()
export class ScoringService {
  private readonly weights = {
    area: parseFloat(process.env.SCORE_WEIGHT_AREA || '25'),
    industry: parseFloat(process.env.SCORE_WEIGHT_INDUSTRY || '30'),
    dataCompleteness: parseFloat(process.env.SCORE_WEIGHT_DATA_COMPLETENESS || '20'),
    confidence: parseFloat(process.env.SCORE_WEIGHT_CONFIDENCE || '15'),
    contacts: parseFloat(process.env.SCORE_WEIGHT_CONTACTS || '10'),
  };

  private readonly priorityThresholds = {
    high: parseFloat(process.env.HIGH_PRIORITY_THRESHOLD || '70'),
    medium: parseFloat(process.env.MEDIUM_PRIORITY_THRESHOLD || '50'),
  };

  calculateLeadScore(input: ScoringInput): ScoringOutput {
    // Фактор 1: Площадь крыши
    const areaScore = this.calculateAreaScore(input.roofArea);

    // Фактор 2: Тип производства (энергопрофиль)
    const industryScore = this.calculateIndustryScore(input.energyProfile);

    // Фактор 3: Полнота данных
    const dataCompletenessScore = this.calculateDataCompletenessScore({
      hasWebsite: input.hasWebsite,
      hasDescription: input.hasDescription,
    });

    // Фактор 4: Уверенность модели
    const confidenceScore = this.calculateConfidenceScore(input.confidence);

    // Фактор 5: Качество контактов
    const contactsScore = this.calculateContactsScore({
      hasEmail: input.hasEmail,
      hasPhone: input.hasPhone,
    });

    // Итоговая оценка
    const totalScore = parseFloat(
      (
        areaScore +
        industryScore +
        dataCompletenessScore +
        confidenceScore +
        contactsScore
      ).toFixed(2),
    );

    const priority = this.determinePriority(totalScore);

    return {
      totalScore,
      priority,
      breakdown: {
        areaScore,
        industryScore,
        dataCompletenessScore,
        confidenceScore,
        contactsScore,
      },
    };
  }

  private calculateAreaScore(area: number): number {
    // 500-1000 м² = 10 баллов
    // 1000-3000 м² = 20 баллов
    // >3000 м² = 25 баллов (максимум)

    if (area >= 3000) {
      return this.weights.area;
    } else if (area >= 1000) {
      return (this.weights.area / 25) * 20;
    } else if (area >= 500) {
      return (this.weights.area / 25) * 10;
    }

    return 0;
  }

  private calculateIndustryScore(energyProfile: EnergyProfile): number {
    // Высокоэнергозатратные = 30 баллов
    // Средние = 20 баллов
    // Низкие = 10 баллов

    switch (energyProfile) {
      case EnergyProfile.HIGH:
        return this.weights.industry;
      case EnergyProfile.MEDIUM:
        return (this.weights.industry / 30) * 20;
      case EnergyProfile.LOW:
        return (this.weights.industry / 30) * 10;
      default:
        return 0;
    }
  }

  private calculateDataCompletenessScore(data: {
    hasWebsite: boolean;
    hasDescription: boolean;
  }): number {
    // Полные данные = 20 баллов
    // Частичные = 10 баллов
    // Минимальные = 5 баллов

    const completenessLevel =
      (data.hasWebsite ? 1 : 0) + (data.hasDescription ? 1 : 0);

    if (completenessLevel === 2) {
      return this.weights.dataCompleteness;
    } else if (completenessLevel === 1) {
      return (this.weights.dataCompleteness / 20) * 10;
    } else {
      return (this.weights.dataCompleteness / 20) * 5;
    }
  }

  private calculateConfidenceScore(confidence: number): number {
    // >0.8 = 15 баллов
    // 0.6-0.8 = 10 баллов
    // <0.6 = 5 баллов

    if (confidence > 0.8) {
      return this.weights.confidence;
    } else if (confidence >= 0.6) {
      return (this.weights.confidence / 15) * 10;
    } else {
      return (this.weights.confidence / 15) * 5;
    }
  }

  private calculateContactsScore(contacts: {
    hasEmail: boolean;
    hasPhone: boolean;
  }): number {
    // 3 типа контактов = 10 баллов (для LinkedIn нужно отдельное поле)
    // 2 типа = 7 баллов
    // 1 тип = 3 балла

    const contactCount = (contacts.hasEmail ? 1 : 0) + (contacts.hasPhone ? 1 : 0);

    if (contactCount >= 2) {
      return (this.weights.contacts / 10) * 7;
    } else if (contactCount === 1) {
      return (this.weights.contacts / 10) * 3;
    }

    return 0;
  }

  private determinePriority(score: number): Priority {
    if (score >= this.priorityThresholds.high) {
      return Priority.HIGH;
    } else if (score >= this.priorityThresholds.medium) {
      return Priority.MEDIUM;
    }

    return Priority.LOW;
  }
}

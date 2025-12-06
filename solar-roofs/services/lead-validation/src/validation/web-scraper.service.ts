import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { LoggerService } from '../common/logger/logger.service';
import * as cheerio from 'cheerio';

@Injectable()
export class WebScraperService {
  constructor(
    private readonly httpService: HttpService,
    private readonly logger: LoggerService,
  ) {}

  async scrapeWebsite(url: string): Promise<string> {
    try {
      this.logger.debug(`Scraping website: ${url}`, 'WebScraperService');

      const response = await firstValueFrom(
        this.httpService.get(url, {
          timeout: 10000,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          },
        }),
      );

      const $ = cheerio.load(response.data);

      // Удаляем скрипты и стили
      $('script, style, noscript').remove();

      // Извлекаем текст
      const bodyText = $('body').text();
      const metaDescription = $('meta[name="description"]').attr('content') || '';
      const metaKeywords = $('meta[name="keywords"]').attr('content') || '';
      const title = $('title').text();

      // Пытаемся найти страницу "О компании"
      const aboutText = this.extractAboutSection($);

      const content = [
        title,
        metaDescription,
        metaKeywords,
        aboutText,
        bodyText.slice(0, 5000), // Ограничиваем размер
      ]
        .filter(Boolean)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim();

      this.logger.debug(
        `Extracted ${content.length} characters from ${url}`,
        'WebScraperService',
      );

      return content;
    } catch (error) {
      this.logger.warn(
        `Failed to scrape ${url}: ${error.message}`,
        'WebScraperService',
      );
      return '';
    }
  }

  private extractAboutSection($: cheerio.CheerioAPI): string {
    // Поиск секции "О компании" по различным селекторам
    const aboutSelectors = [
      '#about',
      '.about',
      '[id*="about"]',
      '[class*="about"]',
      '#company',
      '.company-info',
    ];

    for (const selector of aboutSelectors) {
      const section = $(selector);
      if (section.length > 0) {
        return section.text();
      }
    }

    return '';
  }
}

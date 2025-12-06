import { Injectable } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { LoggerService } from '../common/logger/logger.service';

export interface PlaceDetails {
  placeId: string;
  name: string;
  formattedAddress: string;
  phone: string;
  website: string;
  types: string[];
  businessStatus: string;
  rating: number;
  userRatingsTotal: number;
  priceLevel: number;
}

export interface NearbyPlace {
  placeId: string;
  name: string;
  vicinity: string;
  types: string[];
  businessStatus: string;
  rating: number;
  userRatingsTotal: number;
  distance: number;
}

@Injectable()
export class PlacesService {
  private readonly apiKey: string;
  private readonly baseUrl = 'https://maps.googleapis.com/maps/api/place';

  constructor(
    private readonly httpService: HttpService,
    private readonly logger: LoggerService,
  ) {
    this.apiKey = process.env.GOOGLE_PLACES_API_KEY || '';
    
    if (!this.apiKey) {
      this.logger.warn(
        'GOOGLE_PLACES_API_KEY не установлен. Google Places API будет отключен.',
        'PlacesService',
      );
    }
  }

  /**
   * Поиск ближайших заведений по координатам
   */
  async findNearbyPlaces(
    latitude: number,
    longitude: number,
    radius: number = 50,
    types: string[] = ['establishment'],
  ): Promise<NearbyPlace[]> {
    if (!this.apiKey) {
      this.logger.debug('Google Places API отключен - нет API ключа', 'PlacesService');
      return [];
    }

    try {
      const typesParam = types.join('|');
      const url = `${this.baseUrl}/nearbysearch/json`;
      
      this.logger.debug(
        `Поиск мест около (${latitude}, ${longitude}) в радиусе ${radius}м`,
        'PlacesService',
      );

      const response = await firstValueFrom(
        this.httpService.get(url, {
          params: {
            location: `${latitude},${longitude}`,
            radius: radius,
            type: typesParam,
            key: this.apiKey,
          },
          timeout: 10000,
        }),
      );

      const data = response.data;

      if (data.status === 'REQUEST_DENIED') {
        this.logger.warn(
          `Google Places API запрос отклонён: ${data.error_message || 'Требуется включить биллинг'}`,
          'PlacesService',
        );
        return [];
      }

      if (data.status === 'ZERO_RESULTS') {
        this.logger.debug(
          `Не найдено мест около (${latitude}, ${longitude})`,
          'PlacesService',
        );
        return [];
      }

      if (data.status !== 'OK') {
        this.logger.warn(
          `Google Places API вернул статус: ${data.status}`,
          'PlacesService',
        );
        return [];
      }

      const places: NearbyPlace[] = data.results.map((place: any) => ({
        placeId: place.place_id,
        name: place.name || '',
        vicinity: place.vicinity || '',
        types: place.types || [],
        businessStatus: place.business_status || 'UNKNOWN',
        rating: place.rating || 0,
        userRatingsTotal: place.user_ratings_total || 0,
        distance: this.calculateDistance(
          latitude,
          longitude,
          place.geometry?.location?.lat,
          place.geometry?.location?.lng,
        ),
      }));

      this.logger.debug(
        `Найдено ${places.length} мест около (${latitude}, ${longitude})`,
        'PlacesService',
      );

      return places;
    } catch (error) {
      this.logger.error(
        `Ошибка поиска мест: ${error.message}`,
        error.stack,
        'PlacesService',
      );
      return [];
    }
  }

  /**
   * Получение детальной информации о месте по place_id
   */
  async getPlaceDetails(placeId: string): Promise<PlaceDetails | null> {
    if (!this.apiKey) {
      this.logger.debug('Google Places API отключен - нет API ключа', 'PlacesService');
      return null;
    }

    try {
      const url = `${this.baseUrl}/details/json`;
      
      this.logger.debug(`Получение деталей для place_id: ${placeId}`, 'PlacesService');

      const response = await firstValueFrom(
        this.httpService.get(url, {
          params: {
            place_id: placeId,
            fields: 'place_id,name,formatted_address,formatted_phone_number,international_phone_number,website,types,business_status,rating,user_ratings_total,price_level',
            key: this.apiKey,
          },
          timeout: 10000,
        }),
      );

      const data = response.data;

      if (data.status === 'REQUEST_DENIED') {
        this.logger.warn(
          `Google Places API запрос отклонён: ${data.error_message || 'Требуется включить биллинг'}`,
          'PlacesService',
        );
        return null;
      }

      if (data.status !== 'OK') {
        this.logger.warn(
          `Google Places API вернул статус: ${data.status} для ${placeId}`,
          'PlacesService',
        );
        return null;
      }

      const result = data.result;
      const details: PlaceDetails = {
        placeId: result.place_id,
        name: result.name || '',
        formattedAddress: result.formatted_address || '',
        phone: result.international_phone_number || result.formatted_phone_number || '',
        website: result.website || '',
        types: result.types || [],
        businessStatus: result.business_status || 'UNKNOWN',
        rating: result.rating || 0,
        userRatingsTotal: result.user_ratings_total || 0,
        priceLevel: result.price_level || 0,
      };

      this.logger.debug(
        `Получены детали для "${details.name}": телефон=${details.phone}, сайт=${details.website}`,
        'PlacesService',
      );

      return details;
    } catch (error) {
      this.logger.error(
        `Ошибка получения деталей места ${placeId}: ${error.message}`,
        error.stack,
        'PlacesService',
      );
      return null;
    }
  }

  /**
   * Комплексный поиск: находит ближайшее место и получает его детали
   */
  async findAndEnrichPlace(
    latitude: number,
    longitude: number,
    buildingType?: string,
  ): Promise<PlaceDetails | null> {
    if (!this.apiKey) {
      return null;
    }

    try {
      // Определяем типы для поиска на основе типа здания
      const searchTypes = this.getSearchTypes(buildingType);
      
      // Ищем в маленьком радиусе (50м) для точного соответствия
      let places = await this.findNearbyPlaces(latitude, longitude, 50, searchTypes);
      
      // Если не нашли, расширяем радиус до 100м
      if (places.length === 0) {
        places = await this.findNearbyPlaces(latitude, longitude, 100, searchTypes);
      }

      if (places.length === 0) {
        this.logger.debug(
          `Не найдено мест для здания типа "${buildingType}" около (${latitude}, ${longitude})`,
          'PlacesService',
        );
        return null;
      }

      // Берём ближайшее место
      const nearestPlace = places.sort((a, b) => a.distance - b.distance)[0];
      
      // Получаем полную информацию
      const details = await this.getPlaceDetails(nearestPlace.placeId);
      
      return details;
    } catch (error) {
      this.logger.error(
        `Ошибка обогащения данных: ${error.message}`,
        error.stack,
        'PlacesService',
      );
      return null;
    }
  }

  /**
   * Определяет типы мест для поиска на основе типа здания
   */
  private getSearchTypes(buildingType?: string): string[] {
    if (!buildingType) {
      return ['establishment'];
    }

    const typeMap: Record<string, string[]> = {
      industrial: ['establishment', 'point_of_interest'],
      warehouse: ['storage', 'establishment'],
      commercial: ['store', 'shopping_mall', 'establishment'],
      retail: ['store', 'shopping_mall', 'supermarket'],
      office: ['establishment', 'finance', 'insurance_agency'],
      factory: ['establishment', 'point_of_interest'],
      manufacture: ['establishment', 'point_of_interest'],
      supermarket: ['supermarket', 'grocery_or_supermarket', 'store'],
      hotel: ['lodging', 'hotel'],
      hospital: ['hospital', 'health'],
      school: ['school', 'primary_school', 'secondary_school'],
      university: ['university', 'school'],
    };

    return typeMap[buildingType.toLowerCase()] || ['establishment'];
  }

  /**
   * Расчёт расстояния между двумя точками (Haversine)
   */
  private calculateDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number,
  ): number {
    if (!lat2 || !lon2) return Infinity;
    
    const R = 6371000; // Радиус Земли в метрах
    const dLat = this.toRad(lat2 - lat1);
    const dLon = this.toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) *
        Math.cos(this.toRad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  private toRad(deg: number): number {
    return deg * (Math.PI / 180);
  }

  /**
   * Проверка доступности API
   */
  isEnabled(): boolean {
    return !!this.apiKey;
  }
}

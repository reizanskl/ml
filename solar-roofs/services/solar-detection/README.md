# Solar Detection Service

Микросервис для детекции солнечных панелей на спутниковых снимках зданий.

## Возможности

- Получение спутниковых снимков через Mapbox Satellite API
- Детекция солнечных панелей с использованием ML модели
- Кэширование результатов для оптимизации
- Rate limiting для соблюдения лимитов API
- Автоматическая обработка ошибок с retry логикой
- Подробное логирование всех операций

## API Endpoints

### POST /detection/analyze

Анализ одного здания для детекции солнечных панелей.

**Request:**
```json
{
  "latitude": 38.7223,
  "longitude": -9.1393,
  "buildingId": "way/123456789",
  "geometry": { ... },
  "roofArea": 1500
}
```

**Response:**
```json
{
  "hasSolarPanels": false,
  "coveragePercent": 2.5,
  "confidence": 0.87,
  "estimatedPanelArea": 37.5,
  "analyzedAt": "2024-01-20T10:30:00.000Z",
  "imageSource": "mapbox",
  "imageCaptureDate": "2023-08-15",
  "requiresManualReview": false,
  "notes": null
}
```

### POST /detection/batch-analyze

Пакетный анализ множества зданий.

### GET /health

Проверка работоспособности сервиса.

## Разработка

```bash
# Установка зависимостей
npm install

# Запуск в режиме разработки
npm run start:dev

# Сборка
npm run build

# Запуск production
npm run start:prod

# Тесты
npm test
```

## Переменные окружения

См. `.env.example` в корне проекта.

## ML Модель

Для работы сервиса требуется предобученная модель детекции солнечных панелей.
Модель должна быть размещена в директории `/app/models/solar-detector/`.

Поддерживаемые форматы: TensorFlow SavedModel, TensorFlow.js

Если модель не найдена, сервис будет использовать заглушку для демонстрации.

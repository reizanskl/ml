# n8n Configuration

Эта директория содержит конфигурацию n8n оркестратора.

## Workflows

### solar-buildings-pipeline.json

Главный workflow для обработки промышленных зданий:

1. **Получение входных параметров** - регион, минимальная площадь и т.д.
2. **Поиск зданий через Overpass API** - запрос к OpenStreetMap
3. **Фильтрация по площади** - отбор зданий > минимального порога
4. **Детекция солнечных панелей** - вызов solar-detection микросервиса
5. **Фильтрация зданий** - исключение зданий с панелями
6. **Геокодирование** - получение адресов через Google Maps API
7. **Поиск компаний** - поиск через Google Places API
8. **Валидация лидов** - вызов lead-validation микросервиса
9. **Сохранение в Google Sheets** - запись результатов

## Импорт workflow

1. Откройте n8n (http://localhost:5678)
2. Перейдите в Workflows
3. Нажмите Import from File
4. Выберите `solar-buildings-pipeline.json`
5. Настройте credentials для Google APIs

## Credentials

Необходимо настроить следующие credentials в n8n:

- **Google Maps API** - для геокодирования и Places API
- **Google Sheets API** - для сохранения данных
- **HTTP Request** - для вызова микросервисов

## Переменные

Workflow использует следующие переменные окружения:

- `SOLAR_DETECTION_API_URL` - URL микросервиса детекции
- `LEAD_VALIDATION_API_URL` - URL микросервиса валидации
- `GOOGLE_MAPS_API_KEY` - ключ Google Maps API
- `MAPBOX_ACCESS_TOKEN` - токен Mapbox

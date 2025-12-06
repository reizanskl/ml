# Техническая документация

## Архитектура системы

### Общая схема

```
┌─────────────────────────────────────────────────────────────┐
│                         Пользователь                         │
└────────────────┬────────────────────────┬────────────────────┘
                 │                        │
                 ▼                        ▼
         ┌───────────────┐        ┌──────────────┐
         │  n8n Web UI   │        │  Dashboard   │
         │  (Port 5678)  │        │ (Port 3000)  │
         └───────┬───────┘        └──────┬───────┘
                 │                       │
                 ▼                       │
         ┌───────────────┐               │
         │ n8n Workflow  │               │
         │  Orchestrator │               │
         └───┬────┬──────┘               │
             │    │                      │
    ┌────────┘    └────────┐             │
    │                      │             │
    ▼                      ▼             │
┌────────────┐      ┌──────────────┐    │
│  Solar     │      │    Lead      │    │
│ Detection  │      │ Validation   │    │
│  Service   │      │   Service    │    │
│(Port 3001) │      │ (Port 3002)  │    │
└─────┬──────┘      └──────┬───────┘    │
      │                    │             │
      ▼                    ▼             │
┌─────────────────────────────────┐     │
│      External APIs              │     │
├─────────────────────────────────┤     │
│ • OpenStreetMap (Overpass API)  │     │
│ • Mapbox Satellite API          │     │
│ • Google Maps Geocoding API     │     │
│ • Google Places API             │     │
│ • Google Sheets API             │◄────┘
│ • OpenAI API (optional)         │
└─────────────────────────────────┘
```

### Компоненты системы

#### 1. n8n Orchestrator

- **Назначение**: Управление рабочими процессами
- **Технологии**: n8n (Node.js)
- **Функции**:
  - Визуальное построение workflow
  - Интеграция с внешними API
  - Управление выполнением задач
  - Обработка ошибок и retry логика

#### 2. Solar Detection Service

- **Назначение**: Детекция солнечных панелей
- **Технологии**: NestJS, TensorFlow.js, Sharp
- **Функции**:
  - Получение спутниковых снимков
  - Анализ изображений с ML моделью
  - Кэширование результатов
  - Rate limiting

**API Endpoints:**
- `POST /detection/analyze` - анализ одного здания
- `POST /detection/batch-analyze` - пакетный анализ
- `GET /health` - проверка здоровья

#### 3. Lead Validation Service

- **Назначение**: Валидация и ранжирование компаний
- **Технологии**: NestJS, OpenAI SDK, Cheerio
- **Функции**:
  - Парсинг веб-сайтов
  - NLP классификация
  - Расчет оценки лидов
  - Определение приоритетов

**API Endpoints:**
- `POST /validation/validate` - валидация одной компании
- `POST /validation/batch-validate` - пакетная валидация
- `GET /health` - проверка здоровья

#### 4. Dashboard

- **Назначение**: Визуализация результатов
- **Технологии**: React, Google Maps API
- **Функции**:
  - Интерактивная карта
  - Фильтрация данных
  - Статистические панели
  - Экспорт в CSV

### Потоки данных

#### Основной workflow

```
1. Пользователь задает параметры
   ↓
2. Запрос к Overpass API (OpenStreetMap)
   → Получение списка промышленных зданий
   ↓
3. Фильтрация по площади
   ↓
4. Для каждого здания:
   → Solar Detection Service
   → Получение спутникового снимка (Mapbox)
   → Детекция панелей (ML модель)
   ↓
5. Фильтрация: исключение зданий с панелями
   ↓
6. Для каждого здания без панелей:
   → Geocoding API
   → Получение адреса
   ↓
7. Для каждого адреса:
   → Google Places API
   → Поиск компаний
   ↓
8. Для каждой компании:
   → Lead Validation Service
   → Парсинг веб-сайта
   → NLP классификация
   → Расчет оценки
   ↓
9. Сохранение в Google Sheets
   ↓
10. Отображение в Dashboard
```

## Структуры данных

### Building Object

```typescript
interface Building {
  buildingId: string;           // OSM ID
  latitude: number;             // Широта
  longitude: number;            // Долгота
  roofArea: number;             // Площадь м²
  geometry: GeoJSON.Polygon;    // Контур
  hasSolarPanels: boolean;      // Наличие панелей
  coveragePercent: number;      // Покрытие %
  confidence: number;           // Уверенность модели
  address: string;              // Адрес
  companyName?: string;         // Название
  phone?: string;
  website?: string;
  email?: string;
  energyProfile: 'high' | 'medium' | 'low';
  leadScore: number;            // 0-100
  priority: 'high' | 'medium' | 'low';
  industryClassification: string;
  validatedAt: string;          // ISO timestamp
}
```

### Detection Result

```typescript
interface DetectionResult {
  hasSolarPanels: boolean;
  coveragePercent: number;
  confidence: number;
  estimatedPanelArea: number;
  analyzedAt: string;
  imageSource: string;
  imageCaptureDate?: string;
  requiresManualReview: boolean;
  notes?: string;
}
```

### Validation Result

```typescript
interface ValidationResult {
  passedBasicValidation: boolean;
  energyProfile: EnergyProfile;
  classificationConfidence: number;
  leadScore: number;
  priority: Priority;
  industryClassification: string;
  energyIndicators: string[];
  scoreBreakdown: {
    areaScore: number;
    industryScore: number;
    dataCompletenessScore: number;
    confidenceScore: number;
    contactsScore: number;
  };
  notes?: string;
  validatedAt: string;
}
```

## Алгоритмы

### Расчет оценки лида

```
TotalScore = 
  AreaScore (max 25) +
  IndustryScore (max 30) +
  DataCompletenessScore (max 20) +
  ConfidenceScore (max 15) +
  ContactsScore (max 10)

где:
  AreaScore = f(roofArea)
  IndustryScore = f(energyProfile)
  DataCompletenessScore = f(hasWebsite, hasDescription)
  ConfidenceScore = f(mlConfidence)
  ContactsScore = f(hasEmail, hasPhone, hasLinkedIn)
```

### Классификация энергопрофиля

**Метод 1: Keyword-based (без OpenAI)**
```
1. Извлечь текст из всех источников
2. Сравнить с списками ключевых слов:
   - highEnergyKeywords
   - mediumEnergyKeywords
3. Подсчитать совпадения
4. Если совпадений >= 2 из high → HIGH
   Иначе если совпадений >= 2 из medium → MEDIUM
   Иначе → LOW
```

**Метод 2: OpenAI-based**
```
1. Сформировать промпт с данными компании
2. Отправить в OpenAI API (gpt-4o-mini)
3. Получить JSON с классификацией
4. Парсить результат
```

## База данных

### Google Sheets Schema

| Колонка | Тип | Описание |
|---------|-----|----------|
| Building ID | String | Уникальный ID |
| Latitude | Number | Широта |
| Longitude | Number | Долгота |
| Roof Area | Number | Площадь м² |
| Has Solar Panels | Boolean | Наличие панелей |
| Coverage Percent | Number | % покрытия |
| Confidence | Number | Уверенность 0-1 |
| Address | String | Полный адрес |
| Company Name | String | Название |
| Phone | String | Телефон |
| Website | String | URL сайта |
| Email | String | Email |
| Energy Profile | Enum | high/medium/low |
| Lead Score | Number | 0-100 |
| Priority | Enum | high/medium/low |
| Industry | String | Отрасль |
| Validated At | DateTime | ISO timestamp |

## Производительность

### Метрики

- Обработка 1 здания: ~10 секунд
- Детекция панелей: ~3-5 секунд
- Валидация лида: ~5-7 секунд
- 1000 зданий: ~3 часа

### Оптимизация

1. **Кэширование**: Результаты детекции и валидации кэшируются
2. **Параллелизация**: До 10 зданий одновременно
3. **Rate Limiting**: Соблюдение лимитов API
4. **Retry Logic**: Exponential backoff при ошибках

### Стоимость API

На 1000 зданий:
- Geocoding: ~$5 (после free tier)
- Places API: ~$32
- Mapbox: ~$0.25 (после free tier)
- OpenAI: $2-5 (зависит от объема)
**Итого: ~$40-45**

## Безопасность

### Хранение секретов

- Все API ключи в переменных окружения
- `.env` файл в `.gitignore`
- Service Account JSON не в репозитории

### Сетевая безопасность

- Все API запросы через HTTPS
- Internal network для Docker контейнеров
- Exposed только необходимые порты

### Аутентификация

- n8n: Basic Auth
- Dashboard: Без auth (internal use)
- API Services: Rate limiting

## Масштабирование

### Горизонтальное

```yaml
# docker-compose.yml
services:
  solar-detection:
    deploy:
      replicas: 3  # Несколько экземпляров
```

### Вертикальное

```yaml
services:
  solar-detection:
    deploy:
      resources:
        limits:
          cpus: '2'
          memory: 4G
```

## Мониторинг

### Логи

```bash
# Все сервисы
docker compose logs

# Конкретный сервис
docker compose logs -f solar-detection
```

### Health Checks

Каждый сервис предоставляет `/health` endpoint:

```bash
curl http://localhost:3001/health
```

### Metrics

- Execution time
- Success rate
- API usage
- Memory/CPU usage

## API Reference

См. Swagger документацию:
- Solar Detection: http://localhost:3001/api
- Lead Validation: http://localhost:3002/api

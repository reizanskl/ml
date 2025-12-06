# 🌞 Solar Buildings Detection System

> Автоматизированная система поиска промышленных зданий для установки солнечных панелей

[![Version](https://img.shields.io/badge/version-1.0.0-blue.svg)](CHANGELOG.md)
[![License](https://img.shields.io/badge/license-Proprietary-red.svg)](LICENSE)
[![Docker](https://img.shields.io/badge/docker-ready-green.svg)](docker-compose.yml)

## 📖 Содержание

- [О проекте](#о-проекте)
- [Возможности](#возможности)
- [Архитектура](#архитектура)
- [Быстрый старт](#быстрый-старт)
- [Использование](#использование)
- [Документация](#документация)
- [Технологии](#технологии)
- [Структура проекта](#структура-проекта)
- [Разработка](#разработка)
- [Лицензия](#лицензия)

## 🎯 О проекте

**Solar Buildings Detection System** — это комплексная платформа для автоматизации процесса поиска потенциальных клиентов в сфере установки солнечных панелей на промышленных объектах.

### Что делает система:

1. 🏢 **Поиск зданий** — находит промышленные объекты через OpenStreetMap
2. 🛰️ **Анализ снимков** — определяет наличие солнечных панелей на спутниковых фото
3. 📍 **Геокодирование** — получает точные адреса объектов
4. 🏪 **Поиск компаний** — находит владельцев через Google Places API
5. ✅ **Валидация** — проверяет данные компаний и классифицирует по энергопрофилю
6. 📊 **Оценка лидов** — рассчитывает приоритет на основе 5 факторов
7. 🗺️ **Визуализация** — отображает результаты на интерактивной карте
8. 💾 **Сохранение** — экспортирует данные в Google Sheets

## ✨ Возможности

### Для менеджеров по продажам
- ✅ Готовые списки квалифицированных лидов
- ✅ Приоритизация по потенциалу (High/Medium/Low)
- ✅ Контактные данные компаний
- ✅ Оценка площади крыши и потенциала

### Для бизнес-аналитиков
- ✅ Визуализация на карте с фильтрами
- ✅ Экспорт данных в CSV/Sheets
- ✅ Статистика по регионам
- ✅ Классификация по энергопрофилю

### Для администраторов
- ✅ Полная автоматизация через n8n
- ✅ Мониторинг и логирование
- ✅ Настройка параметров через .env
- ✅ Готовые скрипты управления

## 🏗️ Архитектура

```
┌─────────────────────────────────────────────────────────────────┐
│                         Пользователь                            │
└───────────┬──────────────────────────────────┬──────────────────┘
            │                                  │
            ▼                                  ▼
    ┌───────────────┐                  ┌──────────────┐
    │  n8n (5678)   │                  │   Dashboard  │
    │  Оркестратор  │                  │  React (3000)│
    └───────┬───────┘                  └──────┬───────┘
            │                                 │
            │  ┌──────────────────────────────┘
            │  │
            ▼  ▼
    ┌────────────────────────────────────────────────┐
    │              Микросервисы (NestJS)             │
    ├────────────────────┬───────────────────────────┤
    │  Solar Detection   │   Lead Validation         │
    │     (3001)         │      (3002)               │
    │                    │                           │
    │ • Mapbox API       │ • Web Scraper             │
    │ • TensorFlow.js    │ • OpenAI Classifier       │
    │ • Image Processing │ • Scoring Engine          │
    └────────────────────┴───────────────────────────┘
                        │
                        ▼
            ┌───────────────────────┐
            │   External APIs       │
            ├───────────────────────┤
            │ • Overpass (OSM)      │
            │ • Mapbox Satellite    │
            │ • Google Maps         │
            │ • Google Places       │
            │ • Google Sheets       │
            │ • OpenAI (optional)   │
            └───────────────────────┘
```

### Компоненты

| Сервис | Порт | Описание |
|--------|------|----------|
| **n8n** | 5678 | Визуальный оркестратор workflow |
| **Solar Detection** | 3001 | ML-анализ спутниковых снимков |
| **Lead Validation** | 3002 | Валидация и скоринг компаний |
| **Dashboard** | 3000 | React-приложение с картой |

## 🚀 Быстрый старт

### Предварительные требования

- Docker 20.10+ и Docker Compose 2.0+
- 4 GB RAM (рекомендуется 8 GB)
- 10 GB свободного места
- Активное интернет-соединение

### Установка за 5 минут

```bash
# 1. Перейдите в директорию проекта
cd /path/to/solar-buildings

# 2. Скопируйте и настройте переменные окружения
cp .env.example .env
nano .env  # Добавьте API ключи

# 3. Запустите систему
./scripts.sh install
./scripts.sh start

# 4. Проверьте статус
./scripts.sh status
```

### Получение API ключей

**Google Cloud Platform** (обязательно):
1. Создайте проект в [Google Cloud Console](https://console.cloud.google.com)
2. Включите API: Maps, Places, Geocoding, Sheets
3. Создайте API ключ и Service Account

**Mapbox** (обязательно):
1. Зарегистрируйтесь на [Mapbox](https://mapbox.com)
2. Получите Access Token

**OpenAI** (опционально):
1. Создайте ключ на [OpenAI Platform](https://platform.openai.com)

Подробнее: [docs/installation.md](docs/installation.md)

## 💻 Использование

### Через n8n (рекомендуется)

1. Откройте http://localhost:5678
2. Импортируйте workflow из `n8n/workflows/solar-buildings-pipeline.json`
3. Настройте credentials для Google APIs
4. Установите параметры (регион, минимальная площадь)
5. Запустите workflow

### Через API напрямую

**Определение солнечных панелей:**
```bash
curl -X POST http://localhost:3001/api/detection/analyze \
  -H "Content-Type: application/json" \
  -d '{
    "latitude": 38.7223,
    "longitude": -9.1393,
    "buildingArea": 1000
  }'
```

**Валидация компании:**
```bash
curl -X POST http://localhost:3002/api/validation/validate \
  -H "Content-Type: application/json" \
  -d '{
    "companyName": "Example Corp",
    "address": "Lisboa, Portugal",
    "roofArea": 1500
  }'
```

### Через Dashboard

1. Откройте http://localhost:3000
2. Используйте фильтры:
   - Приоритет (High/Medium/Low)
   - Энергопрофиль
   - Площадь крыши
3. Кликайте на маркеры для деталей
4. Экспортируйте в CSV

Подробнее: [docs/user-guide.md](docs/user-guide.md)

## 📚 Документация

| Документ | Описание |
|----------|----------|
| [QUICKSTART.md](QUICKSTART.md) | Быстрая установка за 7 шагов |
| [installation.md](docs/installation.md) | Детальная инструкция по установке |
| [user-guide.md](docs/user-guide.md) | Руководство пользователя |
| [admin-guide.md](docs/admin-guide.md) | Администрирование и мониторинг |
| [technical.md](docs/technical.md) | Техническая документация |
| [CHANGELOG.md](CHANGELOG.md) | История изменений |

## 🛠️ Технологии

### Backend
- **NestJS** 10.3.0 — TypeScript фреймворк
- **TensorFlow.js** 4.16.0 — ML для детекции панелей
- **OpenAI SDK** 4.24.1 — NLP классификация
- **Sharp** 0.33.1 — Обработка изображений
- **Winston** 3.11.0 — Логирование

### Frontend
- **React** 18.2.0 — UI библиотека
- **Google Maps API** — Интерактивная карта
- **Axios** — HTTP клиент

### Infrastructure
- **Docker & Docker Compose** — Контейнеризация
- **n8n** — Workflow автоматизация
- **Nginx** — Web-сервер для фронтенда

### External APIs
- **Overpass API** — OSM данные
- **Mapbox Satellite API** — Спутниковые снимки
- **Google Maps/Places/Sheets** — Геоданные и хранение
- **OpenAI GPT** — Классификация (опционально)

## 📁 Структура проекта

```
.
├── README.md                    # Этот файл
├── QUICKSTART.md               # Быстрый старт
├── CHANGELOG.md                # История версий
├── LICENSE                     # Лицензия
├── docker-compose.yml          # Оркестрация контейнеров
├── .env.example                # Шаблон переменных окружения
├── scripts.sh                  # Скрипты управления
│
├── n8n/                        # n8n оркестратор
│   ├── Dockerfile
│   └── workflows/
│       └── solar-buildings-pipeline.json
│
├── services/                   # Микросервисы
│   ├── solar-detection/        # Детекция панелей
│   │   ├── src/
│   │   │   ├── main.ts
│   │   │   ├── app.module.ts
│   │   │   ├── detection/      # Модуль детекции
│   │   │   ├── mapbox/         # Интеграция Mapbox
│   │   │   ├── model/          # ML модель
│   │   │   ├── logger/         # Логирование
│   │   │   └── health/         # Health checks
│   │   ├── Dockerfile
│   │   ├── package.json
│   │   └── tsconfig.json
│   │
│   └── lead-validation/        # Валидация лидов
│       ├── src/
│       │   ├── main.ts
│       │   ├── app.module.ts
│       │   ├── validation/     # Модуль валидации
│       │   ├── web-scraper/    # Парсинг сайтов
│       │   ├── classifier/     # NLP классификация
│       │   ├── scoring/        # Расчёт скоринга
│       │   ├── logger/         # Логирование
│       │   └── health/         # Health checks
│       ├── Dockerfile
│       ├── package.json
│       └── tsconfig.json
│
├── dashboard/                  # React Dashboard
│   ├── src/
│   │   ├── App.js              # Главный компонент
│   │   ├── components/
│   │   │   ├── Map.js          # Google Maps
│   │   │   └── Sidebar.js      # Фильтры/статистика
│   │   └── services/
│   │       └── dataService.js  # API интеграция
│   ├── public/
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
│
└── docs/                       # Документация
    ├── installation.md         # Установка
    ├── user-guide.md          # Руководство пользователя
    ├── admin-guide.md         # Администрирование
    └── technical.md           # Техническая документация
```

## 🔧 Разработка

### Управление через scripts.sh

```bash
./scripts.sh start          # Запуск системы
./scripts.sh stop           # Остановка
./scripts.sh restart        # Перезапуск
./scripts.sh status         # Статус сервисов
./scripts.sh logs [service] # Просмотр логов
./scripts.sh backup         # Резервная копия
./scripts.sh update         # Обновление
./scripts.sh shell [service] # Shell в контейнере
```

### Локальная разработка

**Solar Detection:**
```bash
cd services/solar-detection
npm install
npm run start:dev  # http://localhost:3001
```

**Lead Validation:**
```bash
cd services/lead-validation
npm install
npm run start:dev  # http://localhost:3002
```

**Dashboard:**
```bash
cd dashboard
npm install
npm start  # http://localhost:3000
```

### Swagger документация

- Solar Detection: http://localhost:3001/api
- Lead Validation: http://localhost:3002/api

## 🔐 Безопасность

- ✅ API ключи хранятся в .env (не в git)
- ✅ CORS настроен для разрешённых доменов
- ✅ Rate limiting на всех эндпоинтах
- ✅ Валидация входных данных через class-validator
- ✅ Health checks для мониторинга
- ✅ Логирование с ротацией файлов

## 📊 Производительность

**Скорость обработки:**
- ~50-100 зданий в час (зависит от региона)
- 2-3 секунды на анализ одного здания
- Кэширование снижает повторные запросы

**Стоимость API (на 1000 зданий):**
- Mapbox Satellite: ~$10
- Google Maps/Places: ~$25
- Google Sheets: бесплатно
- OpenAI (опционально): ~$5
- **Итого:** ~$40

## 🐛 Известные ограничения

- ML модель для детекции панелей — mock (требуется обучение)
- Google Sheets как БД (для production рекомендуется PostgreSQL)
- Нет аутентификации на dashboard (внутреннее использование)
- Ограничения rate limits внешних API

## 🗺️ Roadmap

### v1.1.0 (планируется)
- [ ] Реальная ML модель для детекции
- [ ] Миграция на PostgreSQL
- [ ] Аутентификация пользователей
- [ ] Email уведомления

### v1.2.0
- [ ] Мобильное приложение
- [ ] Расчёт ROI установки панелей
- [ ] Интеграция с CRM
- [ ] Multi-tenancy

## 📞 Поддержка

**Документация:**
- [FAQ](docs/user-guide.md#faq)
- [Troubleshooting](docs/admin-guide.md#troubleshooting)
- [API Reference](docs/technical.md)

**Логи:**
```bash
./scripts.sh logs           # Все сервисы
./scripts.sh logs n8n       # Только n8n
docker compose logs -f      # Real-time
```

**Health Checks:**
```bash
curl http://localhost:3001/health
curl http://localhost:3002/health
```

## 📄 Лицензия

Proprietary Software © 2024

Коммерческое использование и распространение запрещены без письменного разрешения.
См. [LICENSE](LICENSE) для деталей.

---

**Разработано с ❤️ для автоматизации поиска клиентов в солнечной энергетике**

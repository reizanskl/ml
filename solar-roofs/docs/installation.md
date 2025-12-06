# Руководство по установке и развертыванию

## Содержание

1. [Системные требования](#системные-требования)
2. [Предварительная подготовка](#предварительная-подготовка)
3. [Получение API ключей](#получение-api-ключей)
4. [Установка системы](#установка-системы)
5. [Настройка](#настройка)
6. [Запуск системы](#запуск-системы)
7. [Проверка работоспособности](#проверка-работоспособности)
8. [Устранение проблем](#устранение-проблем)

## Системные требования

### Минимальные требования

- **Процессор**: 4 ядра (Intel Core i5 или аналог)
- **Оперативная память**: 8 GB
- **Дисковое пространство**: 50 GB
- **Операционная система**: 
  - Linux (Ubuntu 20.04+ рекомендуется)
  - macOS 11+
  - Windows 10/11 с WSL2

### Рекомендуемые требования

- **Процессор**: 8+ ядер
- **Оперативная память**: 16+ GB
- **Дисковое пространство**: 100+ GB SSD
- **Сетевое подключение**: Стабильное соединение с интернетом

### Необходимое ПО

- **Docker**: версия 20.10 или выше
- **Docker Compose**: версия 2.0 или выше
- **Git**: для клонирования репозитория (опционально)

## Предварительная подготовка

### 1. Установка Docker

#### Ubuntu/Debian

```bash
# Обновление пакетов
sudo apt update
sudo apt upgrade -y

# Установка зависимостей
sudo apt install -y apt-transport-https ca-certificates curl software-properties-common

# Добавление Docker GPG ключа
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /usr/share/keyrings/docker-archive-keyring.gpg

# Добавление репозитория Docker
echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/docker-archive-keyring.gpg] https://download.docker.com/linux/ubuntu $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# Установка Docker
sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

# Добавление пользователя в группу docker
sudo usermod -aG docker $USER
newgrp docker
```

#### macOS

```bash
# Установка через Homebrew
brew install --cask docker

# Или скачайте Docker Desktop с https://www.docker.com/products/docker-desktop
```

#### Windows

1. Установите WSL2: https://docs.microsoft.com/en-us/windows/wsl/install
2. Скачайте и установите Docker Desktop: https://www.docker.com/products/docker-desktop

### 2. Проверка установки

```bash
docker --version
# Docker version 24.0.0 или выше

docker compose version
# Docker Compose version v2.20.0 или выше
```

## Получение API ключей

### Google Cloud Platform

1. **Создайте проект в Google Cloud Console**
   - Перейдите на https://console.cloud.google.com/
   - Нажмите "Создать проект"
   - Введите название проекта
   - Нажмите "Создать"

2. **Включите необходимые API**
   - Перейдите в "APIs & Services" > "Library"
   - Найдите и включите следующие API:
     - Maps JavaScript API
     - Geocoding API
     - Places API
     - Google Sheets API

3. **Создайте API ключ**
   - Перейдите в "APIs & Services" > "Credentials"
   - Нажмите "Create Credentials" > "API key"
   - Скопируйте созданный ключ
   - Рекомендуется: настройте ограничения для ключа

4. **Создайте Service Account для Google Sheets**
   - В "Credentials" нажмите "Create Credentials" > "Service account"
   - Заполните информацию и создайте
   - Скачайте JSON файл с ключами
   - Предоставьте этому аккаунту доступ к вашей Google Sheets таблице

5. **Создайте Google Sheets таблицу**
   - Создайте новую таблицу: https://sheets.google.com/
   - Скопируйте ID таблицы из URL (часть между /d/ и /edit)
   - Предоставьте доступ service account email к таблице

### Mapbox

1. **Создайте аккаунт Mapbox**
   - Перейдите на https://account.mapbox.com/
   - Зарегистрируйтесь или войдите

2. **Получите Access Token**
   - Перейдите на https://account.mapbox.com/access-tokens/
   - Скопируйте Default public token
   - Или создайте новый token с необходимыми правами

### OpenAI (опционально)

1. **Создайте аккаунт OpenAI**
   - Перейдите на https://platform.openai.com/
   - Зарегистрируйтесь или войдите

2. **Получите API ключ**
   - Перейдите на https://platform.openai.com/api-keys
   - Нажмите "Create new secret key"
   - Скопируйте ключ (он показывается только один раз!)

3. **Пополните баланс** (если требуется)
   - Перейдите в Billing и добавьте платежный метод

## Установка системы

### 1. Получение исходного кода

Если проект в Git репозитории:

```bash
git clone <repository-url>
cd solar-buildings-system
```

Или распакуйте архив с исходным кодом:

```bash
unzip solar-buildings-system.zip
cd solar-buildings-system
```

### 2. Создание файла конфигурации

```bash
# Скопируйте пример файла конфигурации
cp .env.example .env
```

### 3. Редактирование конфигурации

Откройте файл `.env` в текстовом редакторе:

```bash
nano .env  # или vim, или любой другой редактор
```

Заполните обязательные параметры:

```env
# Google Cloud Platform
GOOGLE_MAPS_API_KEY=your_google_maps_api_key_here
GOOGLE_SHEETS_SPREADSHEET_ID=your_spreadsheet_id_here
GOOGLE_SERVICE_ACCOUNT_EMAIL=your-service-account@project.iam.gserviceaccount.com

# Mapbox
MAPBOX_ACCESS_TOKEN=your_mapbox_token_here

# OpenAI (опционально)
OPENAI_API_KEY=your_openai_api_key_here

# n8n
N8N_USER=admin
N8N_PASSWORD=create_strong_password_here
```

### 4. Размещение Service Account ключа

```bash
# Скопируйте JSON файл с ключами Google Service Account
cp path/to/your-service-account.json ./google-credentials.json
```

## Запуск системы

### 1. Сборка Docker образов

```bash
docker compose build
```

Этот процесс может занять 10-15 минут при первом запуске.

### 2. Запуск контейнеров

```bash
docker compose up -d
```

Флаг `-d` запускает контейнеры в фоновом режиме.

### 3. Проверка статуса

```bash
docker compose ps
```

Все сервисы должны быть в статусе "Up".

### 4. Просмотр логов

```bash
# Логи всех сервисов
docker compose logs -f

# Логи конкретного сервиса
docker compose logs -f solar-detection
docker compose logs -f lead-validation
docker compose logs -f n8n
docker compose logs -f dashboard
```

## Проверка работоспособности

### 1. Проверка доступности сервисов

```bash
# n8n
curl http://localhost:5678/healthz

# Solar Detection Service
curl http://localhost:3001/health

# Lead Validation Service
curl http://localhost:3002/health

# Dashboard
curl http://localhost:3000
```

### 2. Доступ к веб-интерфейсам

- **n8n**: http://localhost:5678
  - Логин: значение из `N8N_USER` (по умолчанию `admin`)
  - Пароль: значение из `N8N_PASSWORD`

- **Dashboard**: http://localhost:3000

- **Solar Detection API документация**: http://localhost:3001/api

- **Lead Validation API документация**: http://localhost:3002/api

### 3. Импорт workflow в n8n

1. Откройте n8n (http://localhost:5678)
2. Войдите используя учетные данные из `.env`
3. Нажмите на меню (три точки) в правом верхнем углу
4. Выберите "Import from File"
5. Выберите файл `n8n/workflows/solar-buildings-pipeline.json`
6. Workflow будет импортирован

### 4. Настройка Credentials в n8n

1. В n8n перейдите в "Credentials" в левом меню
2. Создайте следующие credentials:
   - **Google Maps API**: введите ваш API ключ
   - **Google Sheets API**: загрузите Service Account JSON
   - **HTTP Request**: для вызовов микросервисов (если требуется аутентификация)

## Устранение проблем

### Проблема: Контейнеры не запускаются

**Решение:**

```bash
# Проверьте логи
docker compose logs

# Проверьте доступные ресурсы
docker system df

# Очистите неиспользуемые ресурсы
docker system prune -a
```

### Проблема: Ошибка "port is already in use"

**Решение:**

```bash
# Найдите процесс, использующий порт
lsof -i :5678  # замените 5678 на нужный порт

# Остановите процесс или измените порт в docker-compose.yml
```

### Проблема: API ключи не работают

**Решение:**

1. Проверьте, что ключи скопированы корректно (без пробелов)
2. Убедитесь, что API включены в Google Cloud Console
3. Проверьте квоты и лимиты в консолях сервисов
4. Убедитесь, что в Google Sheets есть доступ для Service Account

### Проблема: Недостаточно памяти

**Решение:**

```bash
# Увеличьте память для Docker (в Docker Desktop Settings)
# Или уменьшите количество параллельных обработок в .env

MAX_PARALLEL_PROCESSING=5  # вместо 10
```

### Проблема: Медленная работа

**Решение:**

1. Проверьте использование ресурсов: `docker stats`
2. Увеличьте выделенную память и CPU для Docker
3. Убедитесь, что используется SSD
4. Настройте кэширование в `.env`: `CACHE_ENABLED=true`

## Обновление системы

```bash
# Остановите контейнеры
docker compose down

# Получите новую версию кода
git pull  # или распакуйте новый архив

# Пересоберите образы
docker compose build

# Запустите контейнеры
docker compose up -d
```

## Резервное копирование

### Backup Google Sheets данных

Данные автоматически сохраняются в Google Sheets. Создайте копию таблицы:
- File > Make a copy

### Backup конфигурации

```bash
# Сохраните .env файл
cp .env .env.backup

# Экспортируйте workflow из n8n
# Используйте интерфейс n8n для экспорта workflow в JSON
```

## Следующие шаги

После успешной установки переходите к [Руководству пользователя](user-guide.md) для начала работы с системой.

## Поддержка

При возникновении проблем:
1. Проверьте логи: `docker compose logs`
2. Изучите [Руководство администратора](admin-guide.md)
3. Свяжитесь с технической поддержкой

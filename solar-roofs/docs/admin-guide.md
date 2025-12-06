# Руководство администратора

## Содержание

1. [Мониторинг системы](#мониторинг-системы)
2. [Управление контейнерами](#управление-контейнерами)
3. [Настройка производительности](#настройка-производительности)
4. [Резервное копирование](#резервное-копирование)
5. [Обновление системы](#обновление-системы)
6. [Устранение неполадок](#устранение-неполадок)
7. [Безопасность](#безопасность)

## Мониторинг системы

### Проверка состояния контейнеров

```bash
# Список всех контейнеров
docker compose ps

# Детальная информация
docker compose ps -a

# Использование ресурсов в реальном времени
docker stats
```

### Просмотр логов

```bash
# Все логи
docker compose logs

# Последние 100 строк с обновлением
docker compose logs --tail=100 -f

# Логи конкретного сервиса
docker compose logs -f solar-detection
docker compose logs -f lead-validation
docker compose logs -f n8n

# Логи за определенный период
docker compose logs --since 2024-01-20T10:00:00
```

### Проверка здоровья сервисов

```bash
# Solar Detection Service
curl http://localhost:3001/health

# Lead Validation Service
curl http://localhost:3002/health

# n8n
curl http://localhost:5678/healthz
```

### Мониторинг дискового пространства

```bash
# Использование Docker
docker system df

# Детальная информация
docker system df -v
```

## Управление контейнерами

### Запуск и остановка

```bash
# Запуск всех сервисов
docker compose up -d

# Остановка всех сервисов
docker compose stop

# Остановка конкретного сервиса
docker compose stop solar-detection

# Перезапуск всех сервисов
docker compose restart

# Перезапуск конкретного сервиса
docker compose restart lead-validation
```

### Масштабирование

```bash
# Запуск нескольких экземпляров сервиса
docker compose up -d --scale solar-detection=3

# Возврат к одному экземпляру
docker compose up -d --scale solar-detection=1
```

### Обновление конфигурации

```bash
# После изменения .env
docker compose up -d

# Пересборка и запуск
docker compose up -d --build
```

## Настройка производительности

### Параметры в .env

```env
# Количество параллельных обработок
MAX_PARALLEL_PROCESSING=10  # Уменьшите при нехватке памяти

# Таймауты
API_TIMEOUT=30000  # мс

# Кэширование
CACHE_ENABLED=true
CACHE_TTL=86400  # секунды (24 часа)

# Rate Limiting
RATE_LIMIT_MAX=100  # запросов
RATE_LIMIT_WINDOW_MS=60000  # в минуту
```

### Настройка Docker ресурсов

Отредактируйте `docker-compose.yml`:

```yaml
services:
  solar-detection:
    deploy:
      resources:
        limits:
          cpus: '2.0'
          memory: 4G
        reservations:
          cpus: '1.0'
          memory: 2G
```

### Оптимизация базы данных

Google Sheets автоматически оптимизируется, но:

1. Регулярно создавайте копии старых данных
2. Архивируйте данные старше 6 месяцев
3. Используйте фильтры вместо полного сканирования

## Резервное копирование

### Backup данных из Google Sheets

```bash
# Скрипт для экспорта данных
# Создайте файл backup-sheets.sh

#!/bin/bash
DATE=$(date +%Y-%m-%d)
SHEET_ID=$GOOGLE_SHEETS_SPREADSHEET_ID
API_KEY=$GOOGLE_MAPS_API_KEY

curl "https://sheets.googleapis.com/v4/spreadsheets/$SHEET_ID/values/Sheet1!A:Z?key=$API_KEY" \
  > "backup-$DATE.json"
```

### Backup конфигурации

```bash
#!/bin/bash
DATE=$(date +%Y-%m-%d)
BACKUP_DIR="./backups/$DATE"

mkdir -p $BACKUP_DIR

# Сохранить .env
cp .env "$BACKUP_DIR/.env"

# Экспорт n8n workflows
docker exec solar-n8n n8n export:workflow --all --output="/data/backup-$DATE.json"
docker cp solar-n8n:/data/backup-$DATE.json "$BACKUP_DIR/workflows.json"

# Сохранить docker-compose.yml
cp docker-compose.yml "$BACKUP_DIR/"

echo "Backup создан в $BACKUP_DIR"
```

### Восстановление

```bash
# Восстановление .env
cp ./backups/2024-01-20/.env .env

# Восстановление workflows
docker cp ./backups/2024-01-20/workflows.json solar-n8n:/data/workflows.json
docker exec solar-n8n n8n import:workflow --input="/data/workflows.json"
```

## Обновление системы

### Обновление без потери данных

```bash
# 1. Создать backup
./backup.sh

# 2. Остановить контейнеры
docker compose down

# 3. Получить новую версию
git pull origin main
# Или распаковать новый архив

# 4. Проверить изменения в .env.example
diff .env .env.example

# 5. Обновить .env при необходимости

# 6. Пересобрать образы
docker compose build

# 7. Запустить
docker compose up -d

# 8. Проверить логи
docker compose logs -f
```

### Обновление отдельного сервиса

```bash
# Пересобрать только один сервис
docker compose build solar-detection

# Перезапустить
docker compose up -d solar-detection
```

## Устранение неполадок

### Проблема: Контейнер постоянно перезапускается

```bash
# Проверить логи
docker compose logs solar-detection

# Проверить ресурсы
docker stats

# Проверить health check
docker inspect solar-detection | grep -A 20 Health
```

**Решение:**
- Увеличьте память в docker-compose.yml
- Проверьте API ключи в .env
- Проверьте доступность внешних API

### Проблема: Медленная обработка

```bash
# Проверить нагрузку
docker stats

# Проверить сеть
docker network inspect solar-network
```

**Решение:**
- Увеличьте `MAX_PARALLEL_PROCESSING`
- Добавьте больше CPU/RAM
- Включите кэширование
- Масштабируйте сервисы

### Проблема: Ошибки API

```bash
# Проверить логи
docker compose logs -f | grep "error"
docker compose logs -f | grep "API"
```

**Решение:**
- Проверьте квоты API в консолях
- Проверьте правильность ключей
- Настройте rate limiting
- Добавьте retry логику

### Проблема: Заполнено дисковое пространство

```bash
# Проверить использование
docker system df

# Очистить неиспользуемые образы
docker image prune -a

# Очистить старые логи
docker compose logs --tail=0 > /dev/null

# Очистить volumes (ОСТОРОЖНО!)
docker volume prune
```

## Безопасность

### Изменение паролей

```bash
# Изменить пароль n8n
nano .env
# Измените N8N_PASSWORD

# Перезапустить n8n
docker compose restart n8n
```

### Ограничение доступа

```yaml
# В docker-compose.yml
services:
  n8n:
    environment:
      - N8N_BASIC_AUTH_ACTIVE=true
      - N8N_BASIC_AUTH_USER=${N8N_USER}
      - N8N_BASIC_AUTH_PASSWORD=${N8N_PASSWORD}
```

### Обновление зависимостей

```bash
# В каждом сервисе
cd services/solar-detection
npm audit
npm audit fix

cd ../lead-validation
npm audit
npm audit fix
```

### Сканирование на уязвимости

```bash
# Сканирование Docker образов
docker scan solar-detection:latest
docker scan lead-validation:latest
```

## Мониторинг производительности

### Метрики для отслеживания

1. **Время обработки**
   - Среднее время на здание
   - Среднее время детекции
   - Среднее время валидации

2. **Использование ресурсов**
   - CPU %
   - Memory MB
   - Disk I/O

3. **API Usage**
   - Количество запросов
   - Стоимость
   - Ошибки

### Настройка алертов

Создайте скрипт мониторинга:

```bash
#!/bin/bash
# monitor.sh

# Проверка health endpoints
for service in "solar-detection:3001" "lead-validation:3002"; do
  if ! curl -sf http://localhost:${service#*:}/health > /dev/null; then
    echo "ALERT: $service is down!"
    # Отправить email или уведомление
  fi
done

# Проверка дискового пространства
DISK_USAGE=$(df / | tail -1 | awk '{print $5}' | sed 's/%//')
if [ $DISK_USAGE -gt 80 ]; then
  echo "ALERT: Disk usage is ${DISK_USAGE}%"
fi
```

### Автоматизация мониторинга

Добавьте в crontab:

```bash
# Редактировать crontab
crontab -e

# Добавить строку (проверка каждые 5 минут)
*/5 * * * * /path/to/monitor.sh
```

## Логирование

### Ротация логов

Docker автоматически ротирует логи, но можно настроить:

```yaml
# docker-compose.yml
services:
  solar-detection:
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"
```

### Централизованное логирование

Для продакшена рассмотрите:
- ELK Stack (Elasticsearch, Logstash, Kibana)
- Loki + Grafana
- CloudWatch (AWS)

## Планирование задач

### Регулярная очистка

```bash
# Создать файл cleanup.sh
#!/bin/bash

echo "Cleaning Docker resources..."
docker system prune -f

echo "Rotating logs..."
docker compose logs --tail=0 > /dev/null

echo "Cleanup complete"
```

### Автоматические backup

```bash
# Добавить в crontab
0 2 * * * /path/to/backup.sh  # Ежедневно в 2:00
```

### Регулярное обновление данных

Настройте в n8n:
- Trigger: Schedule
- Cron: `0 9 * * 1` (Каждый понедельник в 9:00)
- Workflow: Solar Buildings Pipeline

## Масштабирование для production

### Load Balancer

```yaml
services:
  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf
    depends_on:
      - solar-detection

  solar-detection:
    deploy:
      replicas: 3
```

### Database миграция

Для больших объемов рассмотрите миграцию с Google Sheets на:
- PostgreSQL
- MongoDB
- MySQL

## Поддержка

При возникновении проблем:

1. Проверьте логи
2. Проверьте документацию
3. Создайте issue с деталями:
   - Версия системы
   - Логи ошибок
   - Шаги воспроизведения
   - Конфигурация (без секретов)

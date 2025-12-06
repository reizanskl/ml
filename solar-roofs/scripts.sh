#!/bin/bash

# Скрипты управления системой Solar Buildings
# Используйте: ./scripts.sh [команда]

set -e

# Цвета для вывода
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Функции
print_success() {
    echo -e "${GREEN}✓ $1${NC}"
}

print_error() {
    echo -e "${RED}✗ $1${NC}"
}

print_info() {
    echo -e "${YELLOW}ℹ $1${NC}"
}

# Команды
case "$1" in
    install)
        print_info "Установка системы..."
        
        # Проверка Docker
        if ! command -v docker &> /dev/null; then
            print_error "Docker не установлен. Установите Docker и повторите попытку."
            exit 1
        fi
        
        # Проверка .env
        if [ ! -f .env ]; then
            print_info "Создание .env файла из примера..."
            cp .env.example .env
            print_info "Отредактируйте .env файл и добавьте ваши API ключи"
            print_info "nano .env"
            exit 0
        fi
        
        # Сборка
        print_info "Сборка Docker образов (это может занять 10-15 минут)..."
        docker compose build
        
        print_success "Установка завершена!"
        print_info "Запустите систему командой: ./scripts.sh start"
        ;;
        
    start)
        print_info "Запуск системы..."
        docker compose up -d
        
        sleep 5
        
        # Проверка статуса
        if docker compose ps | grep -q "Up"; then
            print_success "Система запущена!"
            echo ""
            echo "Доступные интерфейсы:"
            echo "  n8n:              http://localhost:5678"
            echo "  Dashboard:        http://localhost:3000"
            echo "  Solar Detection:  http://localhost:3001/api"
            echo "  Lead Validation:  http://localhost:3002/api"
        else
            print_error "Не все сервисы запустились. Проверьте логи: ./scripts.sh logs"
        fi
        ;;
        
    stop)
        print_info "Остановка системы..."
        docker compose stop
        print_success "Система остановлена"
        ;;
        
    restart)
        print_info "Перезапуск системы..."
        docker compose restart
        print_success "Система перезапущена"
        ;;
        
    status)
        print_info "Статус сервисов:"
        docker compose ps
        
        echo ""
        print_info "Проверка здоровья сервисов:"
        
        # Solar Detection
        if curl -sf http://localhost:3001/health > /dev/null 2>&1; then
            print_success "Solar Detection: OK"
        else
            print_error "Solar Detection: FAILED"
        fi
        
        # Lead Validation
        if curl -sf http://localhost:3002/health > /dev/null 2>&1; then
            print_success "Lead Validation: OK"
        else
            print_error "Lead Validation: FAILED"
        fi
        ;;
        
    logs)
        if [ -z "$2" ]; then
            print_info "Логи всех сервисов (Ctrl+C для выхода):"
            docker compose logs -f
        else
            print_info "Логи сервиса $2:"
            docker compose logs -f "$2"
        fi
        ;;
        
    backup)
        print_info "Создание резервной копии..."
        
        DATE=$(date +%Y-%m-%d-%H%M%S)
        BACKUP_DIR="./backups/$DATE"
        
        mkdir -p "$BACKUP_DIR"
        
        # Backup .env
        cp .env "$BACKUP_DIR/.env"
        print_success ".env скопирован"
        
        # Backup docker-compose
        cp docker-compose.yml "$BACKUP_DIR/"
        print_success "docker-compose.yml скопирован"
        
        # Backup n8n workflows
        if docker ps | grep -q solar-n8n; then
            docker exec solar-n8n n8n export:workflow --all --output="/data/backup-$DATE.json" 2>/dev/null || true
            docker cp "solar-n8n:/data/backup-$DATE.json" "$BACKUP_DIR/workflows.json" 2>/dev/null || true
            print_success "n8n workflows экспортированы"
        fi
        
        print_success "Резервная копия создана в $BACKUP_DIR"
        ;;
        
    clean)
        print_info "Очистка Docker ресурсов..."
        
        read -p "Это удалит неиспользуемые образы и контейнеры. Продолжить? (y/n) " -n 1 -r
        echo
        
        if [[ $REPLY =~ ^[Yy]$ ]]; then
            docker system prune -f
            print_success "Очистка завершена"
        else
            print_info "Отменено"
        fi
        ;;
        
    update)
        print_info "Обновление системы..."
        
        # Создать backup
        ./scripts.sh backup
        
        # Остановить
        docker compose down
        
        # Пересобрать
        docker compose build
        
        # Запустить
        docker compose up -d
        
        print_success "Обновление завершено"
        ;;
        
    reset)
        print_error "ВНИМАНИЕ: Это удалит все контейнеры и volumes!"
        read -p "Вы уверены? (yes/no) " -r
        
        if [[ $REPLY == "yes" ]]; then
            print_info "Удаление системы..."
            docker compose down -v
            print_success "Система удалена"
        else
            print_info "Отменено"
        fi
        ;;
        
    shell)
        if [ -z "$2" ]; then
            print_error "Укажите сервис: ./scripts.sh shell [solar-detection|lead-validation|n8n]"
            exit 1
        fi
        
        print_info "Открытие shell в контейнере $2..."
        docker compose exec "$2" /bin/sh
        ;;
        
    *)
        echo "Solar Buildings System - Управление системой"
        echo ""
        echo "Использование: ./scripts.sh [команда]"
        echo ""
        echo "Команды:"
        echo "  install     - Установка и сборка системы"
        echo "  start       - Запуск всех сервисов"
        echo "  stop        - Остановка всех сервисов"
        echo "  restart     - Перезапуск всех сервисов"
        echo "  status      - Проверка статуса сервисов"
        echo "  logs [сервис] - Просмотр логов (опционально для конкретного сервиса)"
        echo "  backup      - Создание резервной копии"
        echo "  clean       - Очистка неиспользуемых Docker ресурсов"
        echo "  update      - Обновление системы"
        echo "  reset       - Полное удаление системы (с данными)"
        echo "  shell [сервис] - Открыть shell в контейнере"
        echo ""
        echo "Примеры:"
        echo "  ./scripts.sh install"
        echo "  ./scripts.sh start"
        echo "  ./scripts.sh logs solar-detection"
        echo "  ./scripts.sh shell n8n"
        ;;
esac

# Используем Debian-based образ для поддержки ONNX Runtime
FROM node:20-slim AS builder

WORKDIR /app

# Установка зависимостей для сборки ONNX Runtime и Sharp
RUN apt-get update && apt-get install -y \
    python3 \
    python3-pip \
    build-essential \
    libglib2.0-0 \
    libvips-dev \
    && rm -rf /var/lib/apt/lists/*

# Копирование файлов зависимостей
COPY package*.json ./
COPY tsconfig*.json ./

# Установка зависимостей
RUN npm install

# Копирование исходного кода
COPY src ./src

# Сборка приложения
RUN npm run build

# Production stage
FROM node:20-slim

WORKDIR /app

# Установка runtime зависимостей для ONNX Runtime и Sharp
RUN apt-get update && apt-get install -y \
    libglib2.0-0 \
    libvips42 \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Копирование package.json и установка только production зависимостей
COPY package*.json ./
RUN npm install --only=production

# Копирование собранного приложения
COPY --from=builder /app/dist ./dist

# Создание директорий для логов, кэша и моделей
RUN mkdir -p /app/logs /app/cache /app/models

# Копирование ONNX модели
COPY models ./models

# Установка прав
RUN chown -R node:node /app

USER node

EXPOSE 3001

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD curl -f http://localhost:3001/health || exit 1

CMD ["node", "dist/main"]

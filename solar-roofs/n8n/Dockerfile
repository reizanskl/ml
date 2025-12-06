FROM n8nio/n8n:latest

USER root

# Установка дополнительных инструментов
RUN apk add --no-cache \
    curl \
    jq

USER node

# Копирование workflows
COPY --chown=node:node workflows /home/node/.n8n/workflows

WORKDIR /home/node/.n8n


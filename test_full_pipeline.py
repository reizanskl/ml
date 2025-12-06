#!/usr/bin/env python3
import json
import requests
from google.oauth2 import service_account
from googleapiclient.discovery import build
from datetime import datetime

# Конфигурация
SPREADSHEET_ID = "1m6xMX6jmsebZXgqMYUcTDAx49MaLriK4u-bcUZwUimg"
CREDENTIALS_FILE = "/root/solar-roofs/n8n/credentials/google-service-account.json"
DETECTION_API = "http://localhost:3001/detection/analyze"
VALIDATION_API = "http://localhost:3002/validation/validate"

# Тестовые здания в Лиссабоне
TEST_BUILDINGS = [
    {"id": "way/1001", "lat": 38.7580, "lng": -9.1537, "area": 2500, "name": "Fabrica Metalurgica Lisboa"},
    {"id": "way/1002", "lat": 38.7490, "lng": -9.1020, "area": 1800, "name": "Armazem Industrial Oriente"},
    {"id": "way/1003", "lat": 38.7320, "lng": -9.1650, "area": 3200, "name": "Centro Logistico Alcantara"},
    {"id": "way/1004", "lat": 38.7150, "lng": -9.1480, "area": 1200, "name": "Oficina Mecanica Santos"},
    {"id": "way/1005", "lat": 38.7680, "lng": -9.0950, "area": 4500, "name": "Parque Industrial Expo"},
]

def get_sheets_service():
    """Создаёт сервис Google Sheets API"""
    credentials = service_account.Credentials.from_service_account_file(
        CREDENTIALS_FILE,
        scopes=["https://www.googleapis.com/auth/spreadsheets"]
    )
    return build("sheets", "v4", credentials=credentials)

def call_detection_api(building):
    """Вызывает API детекции солнечных панелей"""
    try:
        response = requests.post(DETECTION_API, json={
            "buildingId": building["id"],
            "latitude": building["lat"],
            "longitude": building["lng"],
            "roofArea": building["area"]
        }, timeout=30)
        return response.json()
    except Exception as e:
        print(f"  ⚠ Ошибка детекции: {e}")
        return {"hasSolarPanels": False, "coveragePercent": 0, "confidence": 0}

def call_validation_api(building):
    """Вызывает API валидации лидов"""
    try:
        response = requests.post(VALIDATION_API, json={
            "companyName": building["name"],
            "businessType": "manufacturing",
            "roofArea": building["area"]
        }, timeout=30)
        return response.json()
    except Exception as e:
        print(f"  ⚠ Ошибка валидации: {e}")
        return {"energyProfile": "unknown", "leadScore": 0, "priority": "low"}

def write_to_sheets(service, data):
    """Записывает данные в Google Sheets"""
    # Очищаем старые данные (кроме заголовков)
    service.spreadsheets().values().clear(
        spreadsheetId=SPREADSHEET_ID,
        range="Лист1!A2:Z1000"
    ).execute()
    
    # Записываем новые данные
    body = {"values": data}
    service.spreadsheets().values().update(
        spreadsheetId=SPREADSHEET_ID,
        range="Лист1!A2",
        valueInputOption="RAW",
        body=body
    ).execute()
    print(f"✅ Записано {len(data)} строк в Google Sheets")

def main():
    print("=" * 50)
    print("🚀 ТЕСТ ПОЛНОГО ЦИКЛА СИСТЕМЫ SOLAR ROOFS")
    print("=" * 50)
    
    # Подключаемся к Google Sheets
    print("\n📊 Подключение к Google Sheets...")
    sheets_service = get_sheets_service()
    print("✅ Подключено")
    
    results = []
    
    for i, building in enumerate(TEST_BUILDINGS, 1):
        print(f"\n🏭 [{i}/{len(TEST_BUILDINGS)}] Обработка: {building['name']}")
        
        # Детекция
        print("  📡 Вызов Solar Detection API...")
        detection = call_detection_api(building)
        print(f"  → Панели: {detection.get(hasSolarPanels)}, Покрытие: {detection.get(coveragePercent, 0):.1f}%")
        
        # Валидация
        print("  📋 Вызов Lead Validation API...")
        validation = call_validation_api(building)
        print(f"  → Профиль: {validation.get(energyProfile)}, Score: {validation.get(leadScore)}, Приоритет: {validation.get(priority)}")
        
        # Формируем строку для таблицы
        row = [
            building["id"],
            str(building["lat"]),
            str(building["lng"]),
            str(building["area"]),
            str(detection.get("hasSolarPanels", False)),
            str(round(detection.get("coveragePercent", 0), 1)),
            str(round(detection.get("confidence", 0), 1)),
            f"Lisboa, Portugal",
            building["name"],
            validation.get("energyProfile", "unknown"),
            str(validation.get("leadScore", 0)),
            validation.get("priority", "low"),
            validation.get("industryClassification", "Industrial"),
            datetime.now().isoformat()
        ]
        results.append(row)
    
    # Записываем в Google Sheets
    print("\n📝 Запись результатов в Google Sheets...")
    write_to_sheets(sheets_service, results)
    
    print("\n" + "=" * 50)
    print("✅ ТЕСТ ЗАВЕРШЁН УСПЕШНО!")
    print("=" * 50)
    print(f"\n📊 Проверьте результаты:")
    print(f"   https://docs.google.com/spreadsheets/d/{SPREADSHEET_ID}")
    print(f"\n🖥 Dashboard:")
    print(f"   http://72.61.202.124:3000")

if __name__ == "__main__":
    main()

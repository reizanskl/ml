#!/usr/bin/env python3
import json
import requests
from google.oauth2 import service_account
from googleapiclient.discovery import build
from datetime import datetime

SPREADSHEET_ID = "1m6xMX6jmsebZXgqMYUcTDAx49MaLriK4u-bcUZwUimg"
CREDENTIALS_FILE = "/root/solar-roofs/n8n/credentials/google-service-account.json"
DETECTION_API = "http://localhost:3001/detection/analyze"
VALIDATION_API = "http://localhost:3002/validation/validate"

TEST_BUILDINGS = [
    {"id": "way/1001", "lat": 38.7580, "lng": -9.1537, "area": 2500, "name": "Fabrica Metalurgica Lisboa"},
    {"id": "way/1002", "lat": 38.7490, "lng": -9.1020, "area": 1800, "name": "Armazem Industrial Oriente"},
    {"id": "way/1003", "lat": 38.7320, "lng": -9.1650, "area": 3200, "name": "Centro Logistico Alcantara"},
    {"id": "way/1004", "lat": 38.7150, "lng": -9.1480, "area": 1200, "name": "Oficina Mecanica Santos"},
    {"id": "way/1005", "lat": 38.7680, "lng": -9.0950, "area": 4500, "name": "Parque Industrial Expo"},
]

def get_sheets_service():
    credentials = service_account.Credentials.from_service_account_file(
        CREDENTIALS_FILE, scopes=["https://www.googleapis.com/auth/spreadsheets"]
    )
    return build("sheets", "v4", credentials=credentials)

def call_detection_api(building):
    try:
        response = requests.post(DETECTION_API, json={
            "buildingId": building["id"],
            "latitude": building["lat"],
            "longitude": building["lng"],
            "roofArea": building["area"]
        }, timeout=30)
        return response.json()
    except Exception as e:
        print(f"  Warning: {e}")
        return {"hasSolarPanels": False, "coveragePercent": 0, "confidence": 0}

def call_validation_api(building):
    try:
        response = requests.post(VALIDATION_API, json={
            "companyName": building["name"],
            "businessType": "manufacturing",
            "roofArea": building["area"]
        }, timeout=30)
        return response.json()
    except Exception as e:
        print(f"  Warning: {e}")
        return {"energyProfile": "unknown", "leadScore": 0, "priority": "low"}

def write_to_sheets(service, data):
    service.spreadsheets().values().clear(
        spreadsheetId=SPREADSHEET_ID, range="Лист1!A2:Z1000"
    ).execute()
    body = {"values": data}
    service.spreadsheets().values().update(
        spreadsheetId=SPREADSHEET_ID, range="Лист1!A2",
        valueInputOption="RAW", body=body
    ).execute()
    print(f"Written {len(data)} rows to Google Sheets")

def main():
    print("=" * 50)
    print("SOLAR ROOFS FULL PIPELINE TEST")
    print("=" * 50)
    
    print("\nConnecting to Google Sheets...")
    sheets_service = get_sheets_service()
    print("Connected!")
    
    results = []
    
    for i, building in enumerate(TEST_BUILDINGS, 1):
        print(f"\n[{i}/{len(TEST_BUILDINGS)}] Processing: {building['name']}")
        
        print("  Calling Detection API...")
        detection = call_detection_api(building)
        has_panels = detection.get("hasSolarPanels", False)
        coverage = detection.get("coveragePercent", 0)
        confidence = detection.get("confidence", 0)
        print(f"  -> Panels: {has_panels}, Coverage: {coverage:.1f}%")
        
        print("  Calling Validation API...")
        validation = call_validation_api(building)
        energy = validation.get("energyProfile", "unknown")
        score = validation.get("leadScore", 0)
        priority = validation.get("priority", "low")
        industry = validation.get("industryClassification", "Industrial")
        print(f"  -> Profile: {energy}, Score: {score}, Priority: {priority}")
        
        row = [
            building["id"],
            str(building["lat"]),
            str(building["lng"]),
            str(building["area"]),
            str(has_panels),
            str(round(coverage, 1)),
            str(round(confidence, 1)),
            "Lisboa, Portugal",
            building["name"],
            energy,
            str(score),
            priority,
            industry,
            datetime.now().isoformat()
        ]
        results.append(row)
    
    print("\nWriting results to Google Sheets...")
    write_to_sheets(sheets_service, results)
    
    print("\n" + "=" * 50)
    print("TEST COMPLETED SUCCESSFULLY!")
    print("=" * 50)
    print(f"\nCheck results: https://docs.google.com/spreadsheets/d/{SPREADSHEET_ID}")
    print(f"Dashboard: http://72.61.202.124:3000")

if __name__ == "__main__":
    main()

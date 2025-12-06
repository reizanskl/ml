import axios from "axios";

const SPREADSHEET_ID = "1m6xMX6jmsebZXgqMYUcTDAx49MaLriK4u-bcUZwUimg";

/**
 * Загружает данные о зданиях из Google Sheets (публичный доступ через CSV)
 * 
 * Структура данных в CSV (порядок колонок):
 * 0: buildingId (way/1001)
 * 1: latitude (39.04024918)
 * 2: longitude (-8.92601992)
 * 3: roofArea (52856)
 * 4: buildingType (industrial/warehouse/etc)
 * 5: name (название здания)
 * 6: address (адрес)
 * 7: hasSolarPanels (TRUE/FALSE)
 * 8: coveragePercent (0-100)
 * 9: confidence (0-100)
 * 10: leadScore (0-100)
 * 11: priority (low/medium/high)
 * 12: companyName (название компании)
 * 13: phone (телефон)
 * 14: website (сайт)
 * 15: processedAt (timestamp)
 */
export const loadBuildingsData = async () => {
  try {
    // Используем публичный CSV export
    const url = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/gviz/tq?tqx=out:csv`;
    console.log("Загрузка данных из:", url);
    const response = await axios.get(url);
    console.log("Получен ответ, размер:", response.data.length, "байт");
    
    const rows = parseCSV(response.data);
    console.log("Распарсено строк:", rows.length);
    
    if (!rows || rows.length <= 1) {
      console.log("Нет данных в таблице, используем mock");
      return getMockData();
    }

    const buildings = [];
    const seenIds = new Set(); // Для удаления дубликатов

    // Преобразуем строки в объекты (пропускаем заголовок)
    for (let i = 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || row.length < 5) {
        console.log("Пропуск строки", i, "- недостаточно колонок:", row?.length);
        continue;
      }
      
      const buildingId = row[0] || `building-${i}`;
      
      // Пропускаем дубликаты
      if (seenIds.has(buildingId)) continue;
      seenIds.add(buildingId);
      
      // Парсим числа (учитываем запятую как разделитель)
      const parseNumber = (val) => {
        if (!val) return 0;
        return parseFloat(String(val).replace(',', '.')) || 0;
      };
      
      const latitude = parseNumber(row[1]);
      const longitude = parseNumber(row[2]);
      const roofArea = parseNumber(row[3]) || 1000;
      
      // Проверка валидности координат
      if (!latitude || !longitude || latitude === 0 || longitude === 0) {
        console.log("Пропуск", buildingId, "- невалидные координаты:", row[1], row[2]);
        continue;
      }
      
      console.log("Здание", buildingId, "координаты:", latitude, longitude);
      
      const building = {
        buildingId: buildingId,
        latitude: latitude,
        longitude: longitude,
        roofArea: roofArea,
        buildingType: row[4] || "industrial",
        name: row[5] || "",
        address: row[6] || "Portugal",
        hasSolarPanels: row[7] === "True" || row[7] === "true" || row[7] === "TRUE",
        coveragePercent: parseNumber(row[8]),
        confidence: parseNumber(row[9]),
        leadScore: parseInt(row[10]) || 50,
        priority: (row[11] || "medium").toLowerCase(),
        companyName: row[12] || row[5] || "Неизвестная компания",
        phone: row[13] || "",
        website: row[14] || "",
        processedAt: row[15] || new Date().toISOString(),
        // Генерируем полигон на основе координат и площади
        geometry: generatePolygonFromArea(latitude, longitude, roofArea),
      };

      buildings.push(building);
    }

    console.log(`Загружено ${buildings.length} зданий из Google Sheets`);
    console.log("Первое здание:", buildings[0]);
    return buildings.length > 0 ? buildings : getMockData();

  } catch (error) {
    console.error("Ошибка загрузки данных:", error);
    return getMockData();
  }
};

/**
 * Генерирует полигон здания на основе координат и площади
 */
const generatePolygonFromArea = (lat, lon, areaM2) => {
  // Приблизительный размер стороны квадрата в градусах
  // 1 градус широты ≈ 111 км, 1 градус долготы ≈ 111 км * cos(lat)
  const sideM = Math.sqrt(areaM2);
  const latDelta = (sideM / 2) / 111000;
  const lonDelta = (sideM / 2) / (111000 * Math.cos(lat * Math.PI / 180));
  
  return {
    type: "Polygon",
    coordinates: [[
      [lon - lonDelta, lat - latDelta],
      [lon + lonDelta, lat - latDelta],
      [lon + lonDelta, lat + latDelta],
      [lon - lonDelta, lat + latDelta],
      [lon - lonDelta, lat - latDelta],
    ]],
  };
};

/**
 * Парсит CSV строку в массив массивов
 */
const parseCSV = (csvText) => {
  const lines = csvText.split("\n");
  return lines.map(line => {
    const result = [];
    let current = "";
    let inQuotes = false;
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === "," && !inQuotes) {
        result.push(current.trim());
        current = "";
      } else {
        current += char;
      }
    }
    result.push(current.trim());
    return result;
  });
};

/**
 * Mock данные как fallback
 */
const getMockData = () => {
  return [
    {
      buildingId: "way/123456789",
      latitude: 38.7223,
      longitude: -9.1393,
      roofArea: 1500,
      hasSolarPanels: false,
      coveragePercent: 0,
      address: "Rua da Prata, 1100-420 Lisboa, Portugal",
      companyName: "ACME Manufacturing Ltd",
      energyProfile: "high",
      leadScore: 85,
      priority: "high",
      industryClassification: "Metal manufacturing",
      validatedAt: new Date().toISOString(),
      geometry: {
        type: "Polygon",
        coordinates: [[
          [-9.1393, 38.7223],
          [-9.1393, 38.7225],
          [-9.1395, 38.7225],
          [-9.1395, 38.7223],
          [-9.1393, 38.7223],
        ]],
      },
    },
  ];
};

export default {
  loadBuildingsData,
};

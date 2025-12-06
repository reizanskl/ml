import React, { useEffect, useRef, useState } from 'react';
import { Loader } from '@googlemaps/js-api-loader';
import './Map.css';

const PRIORITY_COLORS = {
  high: '#4CAF50',
  medium: '#FFC107',
  low: '#FF9800',
};

const BUILDING_TYPE_ICONS = {
  industrial: '🏭',
  warehouse: '📦',
  commercial: '🏢',
  retail: '🛒',
  office: '🏛️',
  default: '🏗️',
};

const SOLAR_PANEL_COLOR = '#9E9E9E';

function Map({ buildings, onBuildingSelect }) {
  const mapRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const markersRef = useRef([]);
  const infoWindowRef = useRef(null);
  const [selectedBuilding, setSelectedBuilding] = useState(null);
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    initMap();
  }, []);

  useEffect(() => {
    console.log("Map useEffect - mapReady:", mapReady, "buildings:", buildings.length);
    if (mapReady && mapInstanceRef.current && buildings.length > 0) {
      console.log("Вызываем updateMarkers для", buildings.length, "зданий");
      updateMarkers();
    }
  }, [buildings, mapReady]);

  const initMap = async () => {
    console.log("Инициализация карты...");
    const loader = new Loader({
      apiKey: process.env.REACT_APP_GOOGLE_MAPS_API_KEY || '',
      version: 'weekly',
    });

    try {
      await loader.load();
      console.log("Google Maps API загружен");
      
      const map = new window.google.maps.Map(mapRef.current, {
        center: { lat: 39.0, lng: -9.0 }, // Центр Португалии
        zoom: 8,
        mapTypeId: 'hybrid',
        styles: [
          {
            featureType: 'poi',
            elementType: 'labels',
            stylers: [{ visibility: 'off' }]
          }
        ]
      });

      mapInstanceRef.current = map;
      infoWindowRef.current = new window.google.maps.InfoWindow();
      console.log("Карта создана, устанавливаем mapReady=true");
      setMapReady(true);
    } catch (error) {
      console.error('Ошибка загрузки Google Maps:', error);
    }
  };

  const updateMarkers = () => {
    console.log("updateMarkers вызван, зданий:", buildings.length);
    
    // Очистка старых маркеров
    markersRef.current.forEach(marker => marker.setMap(null));
    markersRef.current = [];

    const bounds = new window.google.maps.LatLngBounds();

    buildings.forEach((building, index) => {
      if (!building.latitude || !building.longitude) {
        console.log("Пропуск здания без координат:", building.buildingId);
        return;
      }
      
      const position = { lat: building.latitude, lng: building.longitude };
      bounds.extend(position);
      console.log(`Создаём маркер ${index + 1}:`, building.buildingId, position);

      const color = building.hasSolarPanels 
        ? SOLAR_PANEL_COLOR 
        : PRIORITY_COLORS[building.priority] || PRIORITY_COLORS.low;

      // Создаем маркер
      const marker = new window.google.maps.Marker({
        position: position,
        map: mapInstanceRef.current,
        icon: {
          path: window.google.maps.SymbolPath.CIRCLE,
          scale: Math.min(15, Math.max(8, Math.sqrt(building.roofArea) / 20)),
          fillColor: color,
          fillOpacity: 0.9,
          strokeColor: '#fff',
          strokeWeight: 2,
        },
        title: building.companyName || building.name || building.buildingId,
      });

      // Также создаем полигон для площади
      if (building.geometry?.coordinates?.[0]) {
        const polygon = new window.google.maps.Polygon({
          paths: building.geometry.coordinates[0].map(coord => ({
            lat: coord[1],
            lng: coord[0],
          })),
          strokeColor: color,
          strokeOpacity: 0.8,
          strokeWeight: 2,
          fillColor: color,
          fillOpacity: 0.25,
          map: mapInstanceRef.current,
        });

        polygon.addListener('click', () => handleBuildingClick(building));
        markersRef.current.push(polygon);
      }

      marker.addListener('click', () => handleBuildingClick(building));
      markersRef.current.push(marker);
    });

    // Автоматически подстроить границы карты
    if (buildings.length > 0) {
      mapInstanceRef.current.fitBounds(bounds);
      // Ограничиваем zoom
      const listener = window.google.maps.event.addListener(mapInstanceRef.current, 'idle', () => {
        if (mapInstanceRef.current.getZoom() > 16) {
          mapInstanceRef.current.setZoom(16);
        }
        window.google.maps.event.removeListener(listener);
      });
    }
  };

  const handleBuildingClick = (building) => {
    setSelectedBuilding(building);
    if (onBuildingSelect) {
      onBuildingSelect(building);
    }
    showInfoWindow(building);
  };

  const showInfoWindow = (building) => {
    const content = createInfoWindowContent(building);
    infoWindowRef.current.setContent(content);
    infoWindowRef.current.setPosition({ lat: building.latitude, lng: building.longitude });
    infoWindowRef.current.open(mapInstanceRef.current);
  };

  const createInfoWindowContent = (building) => {
    const icon = BUILDING_TYPE_ICONS[building.buildingType] || BUILDING_TYPE_ICONS.default;
    const priorityColor = PRIORITY_COLORS[building.priority] || '#999';
    
    return `
      <div style="padding: 12px; max-width: 320px; font-family: 'Segoe UI', Arial, sans-serif;">
        <div style="display: flex; align-items: center; margin-bottom: 10px;">
          <span style="font-size: 24px; margin-right: 8px;">${icon}</span>
          <h3 style="margin: 0; color: #333; font-size: 16px;">${building.companyName || building.name || 'Без названия'}</h3>
        </div>
        
        <div style="background: #f5f5f5; padding: 8px; border-radius: 6px; margin-bottom: 10px;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
            <span style="color: #666;">Приоритет:</span>
            <span style="color: ${priorityColor}; font-weight: bold;">${building.priority?.toUpperCase() || 'N/A'}</span>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 4px;">
            <span style="color: #666;">Оценка лида:</span>
            <span style="font-weight: bold;">${building.leadScore || 0}/100</span>
          </div>
          <div style="display: flex; justify-content: space-between;">
            <span style="color: #666;">Уверенность:</span>
            <span style="font-weight: bold;">${building.confidence?.toFixed(1) || 0}%</span>
          </div>
        </div>
        
        <div style="font-size: 13px; color: #555;">
          <p style="margin: 4px 0;"><strong>📍 Адрес:</strong> ${building.address || 'Не определен'}</p>
          <p style="margin: 4px 0;"><strong>📐 Площадь крыши:</strong> ${building.roofArea?.toLocaleString() || 0} м²</p>
          <p style="margin: 4px 0;"><strong>🏢 Тип:</strong> ${building.buildingType || 'industrial'}</p>
          ${building.hasSolarPanels ? '<p style="margin: 4px 0; color: #999;">☀️ Уже есть солнечные панели</p>' : '<p style="margin: 4px 0; color: #4CAF50;">✅ Нет солнечных панелей - потенциальный клиент!</p>'}
        </div>
        
        ${building.phone || building.website ? `
        <div style="margin-top: 10px; padding-top: 10px; border-top: 1px solid #eee;">
          ${building.phone ? `<p style="margin: 4px 0;"><strong>📞</strong> <a href="tel:${building.phone}" style="color: #1976D2;">${building.phone}</a></p>` : ''}
          ${building.website ? `<p style="margin: 4px 0;"><strong>🌐</strong> <a href="${building.website.startsWith('http') ? building.website : 'https://' + building.website}" target="_blank" style="color: #1976D2;">${building.website}</a></p>` : ''}
        </div>
        ` : ''}
        
        <div style="margin-top: 10px; text-align: center;">
          <a href="https://www.google.com/maps?q=${building.latitude},${building.longitude}" target="_blank" 
             style="display: inline-block; padding: 6px 12px; background: #1976D2; color: white; text-decoration: none; border-radius: 4px; font-size: 12px;">
            📍 Открыть в Google Maps
          </a>
        </div>
      </div>
    `;
  };

  return (
    <div className="map-container">
      <div ref={mapRef} className="map" />
      {!mapReady && (
        <div className="map-loading">
          <div className="spinner"></div>
          <p>Загрузка карты...</p>
        </div>
      )}
      <div className="map-legend">
        <h4>🗺️ Легенда</h4>
        <div className="legend-item">
          <span className="legend-color" style={{ backgroundColor: PRIORITY_COLORS.high }}></span>
          <span>Высокий приоритет</span>
        </div>
        <div className="legend-item">
          <span className="legend-color" style={{ backgroundColor: PRIORITY_COLORS.medium }}></span>
          <span>Средний приоритет</span>
        </div>
        <div className="legend-item">
          <span className="legend-color" style={{ backgroundColor: PRIORITY_COLORS.low }}></span>
          <span>Низкий приоритет</span>
        </div>
        <div className="legend-item">
          <span className="legend-color" style={{ backgroundColor: SOLAR_PANEL_COLOR }}></span>
          <span>С панелями (пропустить)</span>
        </div>
        <div className="legend-stats">
          <small>Всего объектов: {buildings.length}</small>
        </div>
      </div>
    </div>
  );
}

export default Map;

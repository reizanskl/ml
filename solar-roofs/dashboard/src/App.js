import React, { useState, useEffect } from 'react';
import './App.css';
import Map from './components/Map';
import Sidebar from './components/Sidebar';
import { loadBuildingsData } from './services/dataService';

function App() {
  const [buildings, setBuildings] = useState([]);
  const [filteredBuildings, setFilteredBuildings] = useState([]);
  const [filters, setFilters] = useState({
    priority: 'all',
    minArea: 0,
    maxArea: 100000,  // Увеличено для больших промышленных зданий
    energyProfile: 'all',
  });
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    total: 0,
    highPriority: 0,
    mediumPriority: 0,
    lowPriority: 0,
    withSolarPanels: 0,
  });

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    applyFilters();
  }, [buildings, filters]);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await loadBuildingsData();
      setBuildings(data);
      calculateStats(data);
    } catch (error) {
      console.error('Ошибка загрузки данных:', error);
    } finally {
      setLoading(false);
    }
  };

  const calculateStats = (data) => {
    const stats = {
      total: data.length,
      highPriority: data.filter(b => b.priority === 'high').length,
      mediumPriority: data.filter(b => b.priority === 'medium').length,
      lowPriority: data.filter(b => b.priority === 'low').length,
      withSolarPanels: data.filter(b => b.hasSolarPanels).length,
    };
    setStats(stats);
  };

  const applyFilters = () => {
    let filtered = buildings;
    console.log("applyFilters - всего зданий:", buildings.length);

    if (filters.priority !== 'all') {
      filtered = filtered.filter(b => b.priority === filters.priority);
    }

    if (filters.energyProfile !== 'all') {
      filtered = filtered.filter(b => b.energyProfile === filters.energyProfile);
    }

    filtered = filtered.filter(b => 
      b.roofArea >= filters.minArea && b.roofArea <= filters.maxArea
    );

    console.log("applyFilters - после фильтрации:", filtered.length, "фильтры:", filters);
    setFilteredBuildings(filtered);
  };

  const handleFilterChange = (newFilters) => {
    setFilters({ ...filters, ...newFilters });
  };

  const handleExport = () => {
    const csv = convertToCSV(filteredBuildings);
    downloadCSV(csv, 'solar-buildings-export.csv');
  };

  const convertToCSV = (data) => {
    if (!data || data.length === 0) return '';

    const headers = Object.keys(data[0]);
    const csvRows = [headers.join(',')];

    data.forEach(row => {
      const values = headers.map(header => {
        const val = row[header];
        return `"${val}"`;
      });
      csvRows.push(values.join(','));
    });

    return csvRows.join('\n');
  };

  const downloadCSV = (csv, filename) => {
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('hidden', '');
    a.setAttribute('href', url);
    a.setAttribute('download', filename);
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="App">
      <header className="App-header">
        <h1>🌞 Solar Buildings Dashboard</h1>
        <p>Система поиска промышленных объектов для установки солнечных электростанций</p>
      </header>
      
      <div className="App-content">
        <Sidebar
          stats={stats}
          filters={filters}
          onFilterChange={handleFilterChange}
          onExport={handleExport}
          resultsCount={filteredBuildings.length}
        />
        
        <div className="App-map-container">
          {loading ? (
            <div className="loading">Загрузка данных...</div>
          ) : (
            <Map buildings={filteredBuildings} />
          )}
        </div>
      </div>
    </div>
  );
}

export default App;

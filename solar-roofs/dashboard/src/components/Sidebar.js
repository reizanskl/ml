import React from 'react';
import './Sidebar.css';

function Sidebar({ stats, filters, onFilterChange, onExport, resultsCount }) {
  return (
    <div className="sidebar">
      <section className="sidebar-section">
        <h3>📊 Статистика</h3>
        <div className="stats-grid">
          <div className="stat-item">
            <div className="stat-value">{stats.total}</div>
            <div className="stat-label">Всего зданий</div>
          </div>
          <div className="stat-item">
            <div className="stat-value">{stats.total - stats.withSolarPanels}</div>
            <div className="stat-label">Потенциальных</div>
          </div>
          <div className="stat-item high">
            <div className="stat-value">{stats.highPriority}</div>
            <div className="stat-label">Высокий приоритет</div>
          </div>
          <div className="stat-item medium">
            <div className="stat-value">{stats.mediumPriority}</div>
            <div className="stat-label">Средний приоритет</div>
          </div>
          <div className="stat-item low">
            <div className="stat-value">{stats.lowPriority}</div>
            <div className="stat-label">Низкий приоритет</div>
          </div>
          <div className="stat-item">
            <div className="stat-value">{stats.withSolarPanels}</div>
            <div className="stat-label">С панелями</div>
          </div>
        </div>
      </section>

      <section className="sidebar-section">
        <h3>🔍 Фильтры</h3>
        
        <div className="filter-group">
          <label>Приоритет</label>
          <select 
            value={filters.priority}
            onChange={(e) => onFilterChange({ priority: e.target.value })}
          >
            <option value="all">Все</option>
            <option value="high">Высокий</option>
            <option value="medium">Средний</option>
            <option value="low">Низкий</option>
          </select>
        </div>

        <div className="filter-group">
          <label>Энергопрофиль</label>
          <select 
            value={filters.energyProfile}
            onChange={(e) => onFilterChange({ energyProfile: e.target.value })}
          >
            <option value="all">Все</option>
            <option value="high">Высокое потребление</option>
            <option value="medium">Среднее потребление</option>
            <option value="low">Низкое потребление</option>
          </select>
        </div>

        <div className="filter-group">
          <label>Площадь крыши (м²)</label>
          <div className="range-inputs">
            <input 
              type="number" 
              placeholder="От"
              value={filters.minArea}
              onChange={(e) => onFilterChange({ minArea: parseInt(e.target.value) || 0 })}
            />
            <span>—</span>
            <input 
              type="number" 
              placeholder="До"
              value={filters.maxArea}
              onChange={(e) => onFilterChange({ maxArea: parseInt(e.target.value) || 10000 })}
            />
          </div>
        </div>

        <div className="filter-results">
          Найдено: <strong>{resultsCount}</strong> объектов
        </div>
      </section>

      <section className="sidebar-section">
        <button className="export-button" onClick={onExport}>
          📥 Экспортировать в CSV
        </button>
      </section>
    </div>
  );
}

export default Sidebar;

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { fetchWithFallback, probeAllEndpoints } from './api/client';
import TopBar from './components/TopBar';
import {
  buildOverviewPreview,
  buildTrafficAnomaliesPreview,
} from './data/previewData';
import ConnectionsView from './views/ConnectionsView';
import FleetView from './views/FleetView';
import ForecastView from './views/ForecastView';
import OverviewView from './views/OverviewView';
import TrafficView from './views/TrafficView';

const VALID_TABS = new Set(['overview', 'forecast', 'traffic', 'fleet', 'connections']);

function readInitialUrlState() {
  const params = new URLSearchParams(window.location.search);
  const tab = params.get('tab');
  return {
    tab: VALID_TABS.has(tab) ? tab : 'overview',
    borough: params.get('borough') || 'All',
    timeWindow: params.get('window') || 'all',
    dayType: params.get('day') || 'all',
    weather: params.get('weather') || 'all',
    zoneId: Number(params.get('zone')) || 161,
  };
}

export default function App() {
  const initial = useMemo(() => readInitialUrlState(), []);
  const [activeTab, setActiveTab] = useState(initial.tab);
  const [filters, setFilters] = useState({
    borough: initial.borough,
    timeWindow: initial.timeWindow,
    dayType: initial.dayType,
    weather: initial.weather,
  });
  const [selectedZoneId, setSelectedZoneId] = useState(initial.zoneId);
  const [zonesMeta, setZonesMeta] = useState([]);
  const [geoAssetReady, setGeoAssetReady] = useState(false);

  const [probeResults, setProbeResults] = useState([]);
  const [probing, setProbing] = useState(false);
  const [overviewState, setOverviewState] = useState({ data: null, probe: null });
  const [trafficState, setTrafficState] = useState({ data: null, probe: null });

  // Sync URL search params cleanly without a routing library
  useEffect(() => {
    const params = new URLSearchParams();
    params.set('tab', activeTab);
    if (filters.borough !== 'All') params.set('borough', filters.borough);
    if (filters.timeWindow !== 'all') params.set('window', filters.timeWindow);
    if (filters.dayType !== 'all') params.set('day', filters.dayType);
    if (filters.weather !== 'all') params.set('weather', filters.weather);
    if (selectedZoneId) params.set('zone', String(selectedZoneId));
    const nextUrl = `${window.location.pathname}?${params.toString()}`;
    window.history.replaceState(null, '', nextUrl);
  }, [activeTab, filters, selectedZoneId]);

  // Load official NYC 263-zone lookup metadata
  useEffect(() => {
    fetch('/data/nyc_zones_meta.json')
      .then((res) => (res.ok ? res.json() : []))
      .then((list) => {
        if (Array.isArray(list) && list.length > 0) {
          setZonesMeta(list);
          setGeoAssetReady(true);
        }
      })
      .catch(() => {
        setGeoAssetReady(false);
      });
  }, []);

  const runDiagnostics = useCallback(async () => {
    setProbing(true);
    const results = await probeAllEndpoints();
    setProbeResults(results);
    setProbing(false);
  }, []);

  useEffect(() => {
    runDiagnostics();
  }, [runDiagnostics]);

  // Fetch Overview & Traffic data with honest fallback
  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({
      borough: filters.borough,
      window: filters.timeWindow,
      day_type: filters.dayType,
      weather: filters.weather,
    }).toString();

    fetchWithFallback(
      `/analytics/overview?${query}`,
      () => buildOverviewPreview(filters, zonesMeta)
    ).then((res) => {
      if (active) setOverviewState({ data: res.payload, probe: res });
    });

    fetchWithFallback(
      `/traffic/anomalies?${query}`,
      () => buildTrafficAnomaliesPreview(filters)
    ).then((res) => {
      if (active) setTrafficState({ data: res.payload, probe: res });
    });

    return () => {
      active = false;
    };
  }, [filters, zonesMeta]);

  const probeById = useMemo(
    () => new Map(probeResults.map((p) => [p.id, p])),
    [probeResults]
  );

  const probeSummary = useMemo(
    () => ({
      connectedCount: probeResults.filter((p) => p.connected).length,
      totalCount: probeResults.length || 6,
    }),
    [probeResults]
  );

  const workspaceHeaders = {
    overview: {
      title: 'Urban Mobility & Spatial Hotspots',
      subtitle:
        'Explore NYC Yellow Taxi pickup intensity, hourly commuter cadence, and popular origin-destination corridors across 263 zones.',
    },
    forecast: {
      title: 'Demand Forecasting & ML Evaluation',
      subtitle:
        'Estimate hourly zone pickups across weather and special-event conditions and compare Random Forest, XGBoost, and LSTM error metrics.',
    },
    traffic: {
      title: 'Traffic Congestion & Anomaly Monitor',
      subtitle:
        'Inspect corridor travel-time variance against free-flow baselines and review Isolation Forest demand or speed anomaly flags.',
    },
    fleet: {
      title: 'Supply-Demand Gap & Fleet Optimization',
      subtitle:
        'Compare predicted zone demand with estimated taxi availability to generate rule-based repositioning recommendations.',
    },
    connections: {
      title: 'Pipeline Architecture & Live Connections',
      subtitle:
        'Verify which layers, FastAPI routes, PostgreSQL tables, PySpark jobs, and Kafka topics are currently connected or offline.',
    },
  };

  const currentMeta = workspaceHeaders[activeTab] || workspaceHeaders.overview;

  return (
    <div className="app-shell">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        probeSummary={probeSummary}
        probing={probing}
        onReprobe={runDiagnostics}
      />

      <main className="workspace">
        <header className="workspace-header">
          <div className="workspace-heading-group">
            <h1>{currentMeta.title}</h1>
            <p className="workspace-subtitle">{currentMeta.subtitle}</p>
          </div>

          {activeTab !== 'connections' && (
            <div className="filter-toolbar" aria-label="Analytical slice filters">
              <div className="field-group">
                <label className="field-label" htmlFor="filter-borough">
                  Borough
                </label>
                <select
                  id="filter-borough"
                  className="control-select"
                  value={filters.borough}
                  onChange={(e) => setFilters((f) => ({ ...f, borough: e.target.value }))}
                >
                  <option value="All">All NYC</option>
                  <option value="Manhattan">Manhattan</option>
                  <option value="Queens">Queens</option>
                  <option value="Brooklyn">Brooklyn</option>
                  <option value="Bronx">Bronx</option>
                  <option value="Staten Island">Staten Island</option>
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="filter-window">
                  Time window
                </label>
                <select
                  id="filter-window"
                  className="control-select"
                  value={filters.timeWindow}
                  onChange={(e) => setFilters((f) => ({ ...f, timeWindow: e.target.value }))}
                >
                  <option value="all">All day (24h)</option>
                  <option value="am_peak">AM Peak (07 to 10)</option>
                  <option value="midday">Midday (11 to 15)</option>
                  <option value="pm_peak">PM Peak (16 to 20)</option>
                  <option value="late_night">Late Night (21 to 04)</option>
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="filter-day">
                  Day profile
                </label>
                <select
                  id="filter-day"
                  className="control-select"
                  value={filters.dayType}
                  onChange={(e) => setFilters((f) => ({ ...f, dayType: e.target.value }))}
                >
                  <option value="all">All days</option>
                  <option value="weekday">Weekday</option>
                  <option value="weekend">Weekend</option>
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="filter-weather">
                  Weather condition
                </label>
                <select
                  id="filter-weather"
                  className="control-select"
                  value={filters.weather}
                  onChange={(e) => setFilters((f) => ({ ...f, weather: e.target.value }))}
                >
                  <option value="all">All weather</option>
                  <option value="clear">Clear</option>
                  <option value="rain">Rain</option>
                  <option value="snow">Snow</option>
                </select>
              </div>
            </div>
          )}
        </header>

        {activeTab === 'overview' && (
          <OverviewView
            data={overviewState.data}
            probeState={overviewState.probe}
            selectedZoneId={selectedZoneId}
            onSelectZone={setSelectedZoneId}
            onInspectConnections={() => setActiveTab('connections')}
            onNavigateForecast={(zoneId) => {
              setSelectedZoneId(zoneId);
              setActiveTab('forecast');
            }}
          />
        )}

        {activeTab === 'forecast' && (
          <ForecastView
            zonesMeta={zonesMeta}
            selectedZoneId={selectedZoneId}
            onSelectZone={setSelectedZoneId}
            probeState={probeById.get('forecast')}
            onInspectConnections={() => setActiveTab('connections')}
          />
        )}

        {activeTab === 'traffic' && (
          <TrafficView
            data={trafficState.data}
            probeState={trafficState.probe}
            onInspectConnections={() => setActiveTab('connections')}
          />
        )}

        {activeTab === 'fleet' && (
          <FleetView
            filters={filters}
            probeState={probeById.get('fleet')}
            selectedZoneId={selectedZoneId}
            onSelectZone={setSelectedZoneId}
            onInspectConnections={() => setActiveTab('connections')}
          />
        )}

        {activeTab === 'connections' && (
          <ConnectionsView
            probeResults={probeResults}
            probing={probing}
            onReprobe={runDiagnostics}
            geoAssetReady={geoAssetReady}
          />
        )}
      </main>

      <footer className="app-footer">
        <span>
          NYC Urban Mobility Intelligence: React, Leaflet, Recharts, FastAPI, PySpark, Kafka, and PostgreSQL architecture
        </span>
        <span>
          Supply estimates reflect historical trip turnover rather than live GPS telemetry.
        </span>
      </footer>
    </div>
  );
}

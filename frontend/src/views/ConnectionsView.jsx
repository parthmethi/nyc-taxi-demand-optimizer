import React, { useCallback, useEffect, useState } from 'react';
import { fetchWithFallback, probeEndpoint } from '../api/client';

export default function ConnectionsView({
  probeResults = [],
  probing,
  onReprobe,
  geoAssetReady,
}) {
  const [selectedEndpointId, setSelectedEndpointId] = useState('health');
  const [replayProbe, setReplayProbe] = useState(null);
  const [replaying, setReplaying] = useState(false);
  const [activityLogs, setActivityLogs] = useState({ replayLogs: [], fleetSimulations: [] });

  const loadActivityLogs = useCallback(async () => {
    const res = await fetchWithFallback('/system/activity-logs', () => ({
      connected: false,
      replayLogs: [],
      fleetSimulations: [],
    }));
    if (res.payload) setActivityLogs(res.payload);
  }, []);

  useEffect(() => {
    loadActivityLogs();
  }, [loadActivityLogs, probeResults]);

  const byId = new Map(probeResults.map((r) => [r.id, r]));
  const health = byId.get('health');
  const pipeline = byId.get('pipeline');
  const overview = byId.get('overview');
  const forecast = byId.get('forecast');
  const traffic = byId.get('traffic');
  const fleet = byId.get('fleet');

  const backendMeta = pipeline?.data || health?.data || null;
  const kafkaLive = Boolean(backendMeta?.kafka?.connected);
  const dbConnected = Boolean(backendMeta?.storage?.database);
  const dbLabel = backendMeta?.storage?.is_postgres
    ? 'Connected (PostgreSQL)'
    : dbConnected
    ? `Connected (SQLite ${backendMeta.storage.db_location || 'mobility.db'})`
    : 'Not Connected';

  async function handleKafkaReplayTest() {
    setReplaying(true);
    const res = await probeEndpoint('/streaming/replay', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: { batch_size: 50 },
    });
    setReplayProbe(res);
    setReplaying(false);
    loadActivityLogs();
  }

  const layers = [
    {
      num: 'Layer 1',
      title: 'Data Sources',
      phase: 'Phase 2',
      items: [
        {
          name: 'NYC Yellow Taxi Trip Records',
          status: backendMeta?.sources?.taxi
            ? `Connected (${Number(backendMeta.sources.taxi_records || 0).toLocaleString('en-US')} rows)`
            : 'Not Connected',
          tone: backendMeta?.sources?.taxi ? 'is-connected' : 'is-offline',
        },
        {
          name: 'NYC TLC Taxi Zones (263 polygons)',
          status: geoAssetReady ? 'Connected (Local GeoJSON)' : 'Error',
          tone: geoAssetReady ? 'is-connected' : 'is-offline',
        },
        {
          name: 'Weather & Special-Event Feeds',
          status: backendMeta?.sources?.weather
            ? `Connected (${backendMeta.sources.weather_records}h / ${backendMeta.sources.events_records} ev)`
            : 'Not Connected',
          tone: backendMeta?.sources?.weather ? 'is-connected' : 'is-offline',
        },
        {
          name: 'Traffic Corridor Baselines',
          status: backendMeta?.sources?.traffic ? 'Connected (6 corridors)' : 'Not Connected',
          tone: backendMeta?.sources?.traffic ? 'is-connected' : 'is-offline',
        },
      ],
    },
    {
      num: 'Layer 2',
      title: 'Data Ingestion (Apache Kafka)',
      phase: 'Phase 4',
      items: [
        {
          name: 'Kafka Broker (127.0.0.1:9092)',
          status: kafkaLive ? 'Connected (:9092)' : backendMeta ? 'Broker Offline (Replay Ready)' : 'Not Connected',
          tone: kafkaLive ? 'is-connected' : backendMeta ? 'is-preview' : 'is-offline',
        },
        {
          name: 'Topic: nyc.taxi.trips',
          status: kafkaLive ? 'Streaming' : 'Broker Not Running',
          tone: kafkaLive ? 'is-connected' : 'is-offline',
        },
        {
          name: 'Topics: weather, traffic, events',
          status: kafkaLive ? 'Streaming (3 topics)' : 'Broker Not Running',
          tone: kafkaLive ? 'is-connected' : 'is-offline',
        },
      ],
    },
    {
      num: 'Layer 3',
      title: 'Big Data Processing (PySpark)',
      phase: 'Phase 2',
      items: [
        {
          name: 'PySpark Cleaning & Deduplication',
          status: backendMeta?.spark?.ready
            ? `Connected (Spark ${backendMeta.spark.version})`
            : 'Not Connected',
          tone: backendMeta?.spark?.ready ? 'is-connected' : 'is-offline',
        },
        {
          name: 'Cleaned Records & Spatial Join',
          status: overview?.connected && backendMeta?.spark?.cleaned_records
            ? `Connected (${Number(backendMeta.spark.cleaned_records).toLocaleString('en-US')} trips)`
            : 'Not Connected',
          tone: overview?.connected ? 'is-connected' : 'is-offline',
        },
        {
          name: 'Parquet Analytical Warehouse',
          status: backendMeta?.storage?.parquet ? 'Connected (6 tables)' : 'Not Connected',
          tone: backendMeta?.storage?.parquet ? 'is-connected' : 'is-offline',
        },
      ],
    },
    {
      num: 'Layer 4',
      title: 'Analytics & ML Engine',
      phase: 'Phase 3',
      items: [
        {
          name: 'Demand ML (XGBoost & Random Forest)',
          status: forecast?.connected && backendMeta?.ml?.xgboost_ready
            ? `Connected (R² ${backendMeta.ml.primary_r2})`
            : 'Preview Fallback',
          tone: forecast?.connected && backendMeta?.ml?.xgboost_ready ? 'is-connected' : 'is-preview',
        },
        {
          name: 'Traffic & Isolation Forest',
          status: traffic?.connected && backendMeta?.ml?.anomaly_ready
            ? 'Connected (Trained)'
            : 'Preview Fallback',
          tone: traffic?.connected && backendMeta?.ml?.anomaly_ready ? 'is-connected' : 'is-preview',
        },
        {
          name: 'Supply-Demand & Fleet Scorer',
          status: fleet?.connected ? 'Connected (Rule Scorer)' : 'Preview Fallback',
          tone: fleet?.connected ? 'is-connected' : 'is-preview',
        },
      ],
    },
    {
      num: 'Layer 5',
      title: 'Backend & Storage',
      phase: 'Phase 4',
      items: [
        {
          name: 'FastAPI Server (127.0.0.1:8000)',
          status: health?.connected ? 'Connected (:8000)' : 'Not Running',
          tone: health?.connected ? 'is-connected' : 'is-offline',
        },
        {
          name: 'Relational Store (SQLAlchemy)',
          status: dbLabel,
          tone: dbConnected ? 'is-connected' : 'is-offline',
        },
        {
          name: 'Vite Dev Proxy (/api/v1)',
          status: health?.connected ? 'Forwarding Live' : 'Returning 503 Offline',
          tone: health?.connected ? 'is-connected' : 'is-preview',
        },
      ],
    },
    {
      num: 'Layer 6',
      title: 'React Frontend Dashboard',
      phase: 'Phase 1 (Active)',
      items: [
        {
          name: 'React + Vite + Apple HIG Tokens',
          status: 'Connected (Active)',
          tone: 'is-connected',
        },
        {
          name: 'Leaflet + OpenStreetMap Cartography',
          status: geoAssetReady ? 'Connected (263 Zones)' : 'Loading',
          tone: geoAssetReady ? 'is-connected' : 'is-preview',
        },
        {
          name: 'Recharts Analytical Visualizers',
          status: 'Connected (Active)',
          tone: 'is-connected',
        },
      ],
    },
  ];

  const selectedProbe = byId.get(selectedEndpointId) || probeResults[0] || null;
  const connectedEndpoints = probeResults.filter((r) => r.connected).length;

  return (
    <>
      <section className="metric-band" aria-label="Architecture connection summary">
        <div className="metric-cell">
          <span className="metric-label">Live FastAPI endpoints</span>
          <span className="metric-value">
            {connectedEndpoints} / {probeResults.length}
          </span>
          <span className="metric-qualifier">Real HTTP probe results against /api/v1</span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">PySpark & Parquet warehouse</span>
          <span className="metric-value">
            {backendMeta?.spark?.cleaned_records
              ? `${(backendMeta.spark.cleaned_records / 1e6).toFixed(2)}M trips`
              : geoAssetReady
              ? '263 Zones'
              : 'Loading'}
          </span>
          <span className="metric-qualifier">
            {backendMeta?.spark?.ready
              ? `Spark ${backendMeta.spark.version} warehouse active`
              : 'Official NYC TLC GeoJSON loaded locally'}
          </span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Kafka broker (:9092)</span>
          <span className="metric-value">
            {kafkaLive ? 'Live' : 'Offline'}
          </span>
          <span className="metric-qualifier">
            {kafkaLive
              ? 'Streaming across 4 historical topics'
              : 'No :9092 broker running; replay client ready'}
          </span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Relational persistence</span>
          <span className="metric-value">
            {backendMeta?.storage?.is_postgres ? 'PostgreSQL' : dbConnected ? 'SQLite' : 'Offline'}
          </span>
          <span className="metric-qualifier">
            {dbConnected
              ? `${backendMeta.storage.tables?.length || 0} synced relational tables`
              : 'Waiting for FastAPI startup'}
          </span>
        </div>
      </section>

      <section className="stack-section" aria-label="Six layer architecture connection status">
        <div className="sheet-header">
          <div className="sheet-title-group">
            <h2>6-Layer Architecture Connection Status</h2>
            <p className="sheet-caption">
              Live status across Data Sources, Kafka, PySpark, ML Engine, FastAPI, and React UI.
            </p>
          </div>
          <div className="provenance-actions">
            <button
              type="button"
              className="btn"
              onClick={handleKafkaReplayTest}
              disabled={replaying}
            >
              {replaying ? 'Testing Kafka…' : 'Test Kafka Replay'}
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={onReprobe}
              disabled={probing}
            >
              {probing ? 'Probing All Layers…' : 'Probe All Endpoints Now'}
            </button>
          </div>
        </div>

        {replayProbe && (
          <div className="notice-well" role="status">
            <span>
              <strong>Kafka Replay Check:</strong>{' '}
              {replayProbe.connected && replayProbe.data
                ? replayProbe.data.note
                : 'FastAPI /api/v1/streaming/replay is unreachable right now.'}
            </span>
          </div>
        )}

        <div className="layer-grid">
          {layers.map((layer) => (
            <article key={layer.num} className="layer-card">
              <div className="layer-head">
                <div>
                  <span className="layer-number">{layer.num}</span>
                  <h3 className="layer-title">{layer.title}</h3>
                </div>
                <span className="badge is-accent">{layer.phase}</span>
              </div>

              <ul className="layer-items">
                {layer.items.map((item) => (
                  <li key={item.name} className="layer-item">
                    <span>{item.name}</span>
                    <span className={`badge ${item.tone}`}>{item.status}</span>
                  </li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      <section className="split-primary" aria-label="Endpoint diagnostic probe table">
        <article className="sheet">
          <div className="sheet-header">
            <div className="sheet-title-group">
              <h2>FastAPI Endpoint Probe Matrix</h2>
              <p className="sheet-caption">
                Click any endpoint row to inspect the latest HTTP status, dependencies, and response payload.
              </p>
            </div>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Endpoint</th>
                  <th>Layer</th>
                  <th>Dependencies</th>
                  <th className="num">HTTP</th>
                  <th className="num">Latency</th>
                  <th>Connection</th>
                </tr>
              </thead>
              <tbody>
                {probeResults.map((ep) => {
                  const isSel = selectedProbe && selectedProbe.id === ep.id;
                  return (
                    <tr
                      key={ep.id}
                      className={`is-selectable ${isSel ? 'is-selected' : ''}`}
                      onClick={() => setSelectedEndpointId(ep.id)}
                    >
                      <td className="mono-code">
                        {ep.method} /api/v1{ep.path}
                      </td>
                      <td>{ep.layer}</td>
                      <td>{ep.dependsOn.join(', ')}</td>
                      <td className="num">{ep.httpStatus || 'ERR'}</td>
                      <td className="num">{ep.latencyMs} ms</td>
                      <td>
                        <span className={`badge ${ep.connected ? 'is-connected' : 'is-offline'}`}>
                          {ep.connected ? 'Connected' : 'Not Connected'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>

        <article className="sheet">
          <div className="sheet-header">
            <div className="sheet-title-group">
              <h2>Selected Probe Telemetry</h2>
              <p className="sheet-caption">
                Diagnostic answer captured during the latest browser fetch check.
              </p>
            </div>
          </div>

          {selectedProbe ? (
            <div className="inspector-well">
              <div className="inspector-head">
                <h3>{selectedProbe.name}</h3>
                <span className={`badge ${selectedProbe.connected ? 'is-connected' : 'is-offline'}`}>
                  {selectedProbe.connected ? 'Live' : 'Offline'}
                </span>
              </div>
              <dl className="inspector-dl">
                <div>
                  <dt>HTTP status</dt>
                  <dd>{selectedProbe.httpStatus || 'Network error'}</dd>
                </div>
                <div>
                  <dt>Round-trip</dt>
                  <dd>{selectedProbe.latencyMs} ms</dd>
                </div>
                <div>
                  <dt>Active mode</dt>
                  <dd>{selectedProbe.source}</dd>
                </div>
              </dl>
              <p className="field-helper">{selectedProbe.reason}</p>
              <pre className="mono-code" style={{ whiteSpace: 'pre-wrap', margin: 0 }}>
                {JSON.stringify(
                  selectedProbe.data || {
                    connected: false,
                    endpoint: `/api/v1${selectedProbe.path}`,
                    fallback: 'Client preview fixture active',
                    checkedAt: selectedProbe.checkedAt,
                  },
                  null,
                  2
                )}
              </pre>
            </div>
          ) : (
            <div className="empty-state">
              <h3>No probe results recorded yet</h3>
              <p>Run the probe to verify live API endpoints.</p>
            </div>
          )}
        </article>
      </section>

      <section className="split-equal" aria-label="Persisted Kafka replay and fleet dispatch logs">
        <article className="sheet">
          <div className="sheet-header">
            <div className="sheet-title-group">
              <h2>Kafka Replay Audit Log</h2>
              <p className="sheet-caption">
                Recent replay batch checks recorded in relational storage.
              </p>
            </div>
          </div>
          {activityLogs.replayLogs?.length ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Mode</th>
                    <th className="num">Published</th>
                    <th>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {activityLogs.replayLogs.slice(0, 5).map((log) => (
                    <tr key={log.id}>
                      <td className="mono-code">#{log.id}</td>
                      <td>{log.mode}</td>
                      <td className="num">{log.recordsPublished}</td>
                      <td>{log.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state">
              <h3>No replay events logged yet</h3>
              <p>Click Test Kafka Replay above when FastAPI is running to log an event check.</p>
            </div>
          )}
        </article>

        <article className="sheet">
          <div className="sheet-header">
            <div className="sheet-title-group">
              <h2>Fleet Simulation Persistence Log</h2>
              <p className="sheet-caption">
                Recent dispatch optimization runs saved from Fleet Optimization.
              </p>
            </div>
          </div>
          {activityLogs.fleetSimulations?.length ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Batch</th>
                    <th>Borough</th>
                    <th>Window</th>
                    <th className="num">Taxis</th>
                    <th className="num">Reduction</th>
                  </tr>
                </thead>
                <tbody>
                  {activityLogs.fleetSimulations.slice(0, 5).map((sim) => (
                    <tr key={sim.id}>
                      <td className="mono-code">#{sim.id}</td>
                      <td>{sim.borough}</td>
                      <td>{sim.timeWindow}</td>
                      <td className="num">{sim.reallocatedTaxis}</td>
                      <td className="num">{sim.imbalanceReductionPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state">
              <h3>No fleet simulations saved yet</h3>
              <p>Submit a dispatch plan in Fleet Optimization to persist a batch here.</p>
            </div>
          )}
        </article>
      </section>
    </>
  );
}

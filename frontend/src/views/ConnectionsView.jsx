import React, { useState } from 'react';

export default function ConnectionsView({
  probeResults = [],
  probing,
  onReprobe,
  geoAssetReady,
}) {
  const [selectedEndpointId, setSelectedEndpointId] = useState('health');

  const byId = new Map(probeResults.map((r) => [r.id, r]));
  const health = byId.get('health');
  const pipeline = byId.get('pipeline');
  const overview = byId.get('overview');
  const forecast = byId.get('forecast');
  const traffic = byId.get('traffic');
  const fleet = byId.get('fleet');

  const backendMeta = pipeline?.data || health?.data || null;

  const layers = [
    {
      num: 'Layer 1',
      title: 'Data Sources',
      phase: 'Phase 2',
      items: [
        {
          name: 'NYC Yellow Taxi Trip Records',
          status: backendMeta?.sources?.taxi ? 'Connected' : 'Not Connected',
          tone: backendMeta?.sources?.taxi ? 'is-connected' : 'is-offline',
        },
        {
          name: 'NYC TLC Taxi Zones (263 polygons)',
          status: geoAssetReady ? 'Connected (Local GeoJSON)' : 'Error',
          tone: geoAssetReady ? 'is-connected' : 'is-offline',
        },
        {
          name: 'Weather & Special-Event Feeds',
          status: backendMeta?.sources?.weather ? 'Connected' : 'Not Connected',
          tone: backendMeta?.sources?.weather ? 'is-connected' : 'is-offline',
        },
        {
          name: 'Traffic Speed & Travel-Time Feed',
          status: backendMeta?.sources?.traffic ? 'Connected' : 'Not Connected',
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
          name: 'Topic: nyc.taxi.trips',
          status: backendMeta?.kafka?.connected ? 'Connected' : 'Not Connected',
          tone: backendMeta?.kafka?.connected ? 'is-connected' : 'is-offline',
        },
        {
          name: 'Topic: nyc.weather.updates',
          status: backendMeta?.kafka?.connected ? 'Connected' : 'Not Connected',
          tone: backendMeta?.kafka?.connected ? 'is-connected' : 'is-offline',
        },
        {
          name: 'Topic: nyc.traffic.segments',
          status: backendMeta?.kafka?.connected ? 'Connected' : 'Not Connected',
          tone: backendMeta?.kafka?.connected ? 'is-connected' : 'is-offline',
        },
        {
          name: 'Topic: nyc.city.events',
          status: backendMeta?.kafka?.connected ? 'Connected' : 'Not Connected',
          tone: backendMeta?.kafka?.connected ? 'is-connected' : 'is-offline',
        },
      ],
    },
    {
      num: 'Layer 3',
      title: 'Big Data Processing (PySpark)',
      phase: 'Phase 2',
      items: [
        {
          name: 'Spark Cleaning & Deduplication',
          status: backendMeta?.spark?.ready ? 'Connected' : 'Not Connected',
          tone: backendMeta?.spark?.ready ? 'is-connected' : 'is-offline',
        },
        {
          name: 'Spatial Zone Join & Temporal Features',
          status: overview?.connected ? 'Connected' : 'Not Connected',
          tone: overview?.connected ? 'is-connected' : 'is-offline',
        },
        {
          name: 'Parquet Analytical Warehouse',
          status: backendMeta?.storage?.parquet ? 'Connected' : 'Not Connected',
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
          name: 'Demand Forecast (RF & XGBoost)',
          status: forecast?.connected ? 'Connected' : 'Preview Fallback',
          tone: forecast?.connected ? 'is-connected' : 'is-preview',
        },
        {
          name: 'Traffic & Isolation Forest',
          status: traffic?.connected ? 'Connected' : 'Preview Fallback',
          tone: traffic?.connected ? 'is-connected' : 'is-preview',
        },
        {
          name: 'Supply-Demand & Fleet Scorer',
          status: fleet?.connected ? 'Connected' : 'Preview Fallback',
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
          status: health?.connected ? 'Connected' : 'Not Running',
          tone: health?.connected ? 'is-connected' : 'is-offline',
        },
        {
          name: 'PostgreSQL / Relational Store',
          status: backendMeta?.storage?.database ? 'Connected' : 'Not Connected',
          tone: backendMeta?.storage?.database ? 'is-connected' : 'is-offline',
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
          <span className="metric-label">Frontend spatial layer</span>
          <span className="metric-value">{geoAssetReady ? '263 Zones' : 'Loading'}</span>
          <span className="metric-qualifier">Official NYC TLC GeoJSON loaded locally</span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Kafka streaming status</span>
          <span className="metric-value">
            {backendMeta?.kafka?.connected ? 'Live' : 'Disconnected'}
          </span>
          <span className="metric-qualifier">Historical replay topics pending Phase 4</span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Current build phase</span>
          <span className="metric-value">Phase 1</span>
          <span className="metric-qualifier">Frontend complete; backend phases queued</span>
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
          <button
            type="button"
            className="btn btn-primary"
            onClick={onReprobe}
            disabled={probing}
          >
            {probing ? 'Probing All Layers…' : 'Probe All Endpoints Now'}
          </button>
        </div>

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
    </>
  );
}

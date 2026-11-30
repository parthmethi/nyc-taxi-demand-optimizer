import React, { useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import SourceBanner from '../components/SourceBanner';

export default function TrafficView({
  data,
  probeState,
  onInspectConnections,
}) {
  const [typeFilter, setTypeFilter] = useState('All');
  const [selectedAnomalyId, setSelectedAnomalyId] = useState(null);

  if (!data) {
    return <div className="skeleton-block" aria-label="Loading traffic and anomaly diagnostics" />;
  }

  const filteredAnomalies =
    typeFilter === 'All'
      ? data.anomalies
      : data.anomalies.filter((a) => a.type === typeFilter);

  const selectedAnomaly =
    filteredAnomalies.find((a) => a.id === selectedAnomalyId) ||
    filteredAnomalies[0] ||
    null;

  return (
    <>
      <SourceBanner
        endpointPath="/traffic/anomalies"
        probeState={probeState}
        fallbackNote="showing preview corridor travel-time estimates and Isolation Forest anomaly samples."
        onInspectConnections={onInspectConnections}
      />

      <section className="metric-band" aria-label="Traffic and anomaly evaluation metrics">
        <div className="metric-cell">
          <span className="metric-label">Travel-time MAE</span>
          <span className="metric-value">{data.metrics.corridorMaeMin} min</span>
          <span className="metric-qualifier">Observed vs predicted corridor duration</span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Travel-time RMSE</span>
          <span className="metric-value">{data.metrics.corridorRmseMin} min</span>
          <span className="metric-qualifier">Airport and Midtown corridors</span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Flagged anomaly windows</span>
          <span className="metric-value">
            {(data.metrics.flaggedWindows || data.anomalies.length).toLocaleString('en-US')}
          </span>
          <span className="metric-qualifier">
            Showing top {data.anomalies.length} surges, drops, and speed shocks
          </span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Isolation Forest contamination</span>
          <span className="metric-value">{data.metrics.isolationContamination}</span>
          <span className="metric-qualifier">Unsupervised anomaly threshold</span>
        </div>
      </section>

      <section className="split-equal" aria-label="Corridor travel time and speed profiles">
        <article className="sheet">
          <div className="sheet-header">
            <div className="sheet-title-group">
              <h2>Travel-Time Variation vs Free-Flow</h2>
              <p className="sheet-caption">
                Minutes required along primary Midtown-Airport corridor across 24 hours.
              </p>
            </div>
          </div>

          <div className="chart-legend-row">
            <span className="chart-legend-item">
              <span className="chart-swatch is-primary" aria-hidden="true" />
              Observed / estimated travel time (min)
            </span>
            <span className="chart-legend-item">
              <span className="chart-swatch is-baseline" aria-hidden="true" />
              Free-flow baseline (min)
            </span>
          </div>

          <div className="chart-box">
            <ResponsiveContainer width="100%" height={290} minWidth={260}>
              <LineChart data={data.corridorSeries} margin={{ top: 8, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--color-rule)" vertical={false} />
                <XAxis
                  dataKey="hourLabel"
                  tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
                  axisLine={{ stroke: 'var(--color-rule)' }}
                  tickLine={false}
                  interval={3}
                />
                <YAxis
                  tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={42}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-paper-3)',
                    borderColor: 'var(--color-rule-strong)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="observedMin"
                  name="Observed travel time (min)"
                  stroke="var(--color-chart-primary)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="freeFlowMin"
                  name="Free-flow baseline (min)"
                  stroke="var(--color-chart-baseline)"
                  strokeWidth={1.75}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="sheet">
          <div className="sheet-header">
            <div className="sheet-title-group">
              <h2>Hourly Traffic Speed Profile</h2>
              <p className="sheet-caption">
                Estimated arterial speed (mph) derived from trip distance and duration records.
              </p>
            </div>
          </div>

          <div className="chart-legend-row">
            <span className="chart-legend-item">
              <span className="chart-swatch is-secondary" aria-hidden="true" />
              Average corridor speed (mph)
            </span>
          </div>

          <div className="chart-box">
            <ResponsiveContainer width="100%" height={290} minWidth={260}>
              <LineChart data={data.corridorSeries} margin={{ top: 8, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--color-rule)" vertical={false} />
                <XAxis
                  dataKey="hourLabel"
                  tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
                  axisLine={{ stroke: 'var(--color-rule)' }}
                  tickLine={false}
                  interval={3}
                />
                <YAxis
                  tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={42}
                  domain={[0, 35]}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-paper-3)',
                    borderColor: 'var(--color-rule-strong)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="speedMph"
                  name="Average speed (mph)"
                  stroke="var(--color-chart-secondary)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </article>
      </section>

      <section className="sheet" aria-label="Isolation Forest anomaly alerts">
        <div className="sheet-header">
          <div className="sheet-title-group">
            <h2>Isolation Forest Anomaly Detection Log</h2>
            <p className="sheet-caption">
              Unusual demand spikes, sudden drops, and abnormal travel-time events flagged for review.
            </p>
          </div>

          <div className="provenance-actions">
            {['All', 'Demand Surge', 'Travel-Time Spike', 'Demand Drop'].map((kind) => (
              <button
                key={kind}
                type="button"
                className={`btn btn-compact ${typeFilter === kind ? 'btn-primary' : ''}`}
                onClick={() => setTypeFilter(kind)}
              >
                {kind}
              </button>
            ))}
          </div>
        </div>

        {selectedAnomaly && (
          <div className="inspector-well">
            <div className="inspector-head">
              <h3>
                {selectedAnomaly.zone} ({selectedAnomaly.type})
              </h3>
              <span className="mono-code">
                {selectedAnomaly.id} | Score {selectedAnomaly.score}
              </span>
            </div>
            <p className="sheet-caption">
              Observed {selectedAnomaly.observed} against expected {selectedAnomaly.expected}. Likely context: {selectedAnomaly.driver}.
            </p>
          </div>
        )}

        {filteredAnomalies.length === 0 ? (
          <div className="empty-state">
            <h3>No anomalies match the current filters</h3>
            <p>Broaden the anomaly category or borough filter to inspect historical events.</p>
            <button type="button" className="btn btn-compact" onClick={() => setTypeFilter('All')}>
              Show All Anomalies
            </button>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Event ID</th>
                  <th>Timestamp</th>
                  <th>Zone</th>
                  <th>Category</th>
                  <th className="num">Observed</th>
                  <th className="num">Expected</th>
                  <th className="num">IF Score</th>
                  <th>Severity</th>
                </tr>
              </thead>
              <tbody>
                {filteredAnomalies.map((row) => {
                  const isSel = selectedAnomaly && selectedAnomaly.id === row.id;
                  return (
                    <tr
                      key={row.id}
                      className={`is-selectable ${isSel ? 'is-selected' : ''}`}
                      onClick={() => setSelectedAnomalyId(row.id)}
                    >
                      <td className="mono-code">{row.id}</td>
                      <td>{row.timestamp}</td>
                      <td>{row.zone}</td>
                      <td>{row.type}</td>
                      <td className="num">{row.observed}</td>
                      <td className="num">{row.expected}</td>
                      <td className="num">{row.score}</td>
                      <td>
                        <span
                          className={`badge ${
                            row.severity === 'High'
                              ? 'is-offline'
                              : row.severity === 'Medium'
                              ? 'is-preview'
                              : ''
                          }`}
                        >
                          {row.severity}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import NycZoneMap from '../components/NycZoneMap';
import SourceBanner from '../components/SourceBanner';

export default function OverviewView({
  data,
  probeState,
  selectedZoneId,
  onSelectZone,
  onInspectConnections,
  onNavigateForecast,
}) {
  const [showCorridors, setShowCorridors] = useState(false);

  const selectedZone = useMemo(() => {
    if (!data?.zones?.length) return null;
    return (
      data.zones.find((z) => Number(z.LocationID ?? z.id) === Number(selectedZoneId)) ||
      data.topZones?.[0] ||
      data.zones[0]
    );
  }, [data, selectedZoneId]);

  if (!data) {
    return <div className="skeleton-block" aria-label="Loading overview metrics" />;
  }

  const { summary, topZones, hourlyTrend, boroughSummary, corridors } = data;

  return (
    <>
      <SourceBanner
        endpointPath="/analytics/overview"
        probeState={probeState}
        fallbackNote="rendering deterministic preview data mapped to 263 official NYC TLC Taxi Zones."
        onInspectConnections={onInspectConnections}
      />

      <section aria-label="Key mobility indicators" className="metric-band">
        <div className="metric-cell">
          <span className="metric-label">Trips in selection</span>
          <span className="metric-value">{summary.totalTrips.toLocaleString('en-US')}</span>
          <span className="metric-qualifier">
            {data.isPreview ? 'Preview sample volume' : 'PySpark aggregated records'}
          </span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Peak zone cadence</span>
          <span className="metric-value">{summary.peakZoneHourly.toLocaleString('en-US')} / hr</span>
          <span className="metric-qualifier">{summary.peakZoneName}</span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Mean trip distance & time</span>
          <span className="metric-value">{summary.meanDistanceKm} km</span>
          <span className="metric-qualifier">{summary.meanDurationMin} min average duration</span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Mean fare & tip rate</span>
          <span className="metric-value">${summary.meanFareUsd.toFixed(2)}</span>
          <span className="metric-qualifier">{summary.tipSharePct}% average tip share</span>
        </div>
      </section>

      <section className="split-primary" aria-label="Spatial hotspots and zone rankings">
        <article className="sheet">
          <div className="sheet-header">
            <div className="sheet-title-group">
              <h2>NYC Spatial Demand Heatmap</h2>
              <p className="sheet-caption">
                Click any of the 263 official TLC zones to inspect demand, speed, and OD corridors.
              </p>
            </div>
            <div className="provenance-actions">
              <button
                type="button"
                className={`btn btn-compact ${!showCorridors ? 'btn-primary' : ''}`}
                onClick={() => setShowCorridors(false)}
              >
                Zones
              </button>
              <button
                type="button"
                className={`btn btn-compact ${showCorridors ? 'btn-primary' : ''}`}
                onClick={() => setShowCorridors(true)}
              >
                OD Routes
              </button>
            </div>
          </div>

          <NycZoneMap
            zones={data.zones}
            selectedZoneId={selectedZone?.LocationID}
            onSelectZone={onSelectZone}
            mode="demand"
            corridors={corridors}
            showCorridors={showCorridors}
          />

          <div className="map-legend">
            <div className="legend-scale">
              <span>Low demand</span>
              <span className="legend-swatches" aria-hidden="true">
                <span className="legend-swatch swatch-low" />
                <span className="legend-swatch swatch-mid" />
                <span className="legend-swatch swatch-high" />
                <span className="legend-swatch swatch-peak" />
              </span>
              <span>Peak hotspot</span>
            </div>
            <span>Geometry: NYC TLC Taxi Zones (EPSG:4326)</span>
          </div>
        </article>

        <article className="sheet">
          <div className="sheet-header">
            <div className="sheet-title-group">
              <h2>Zone Inspector & Hotspots</h2>
              <p className="sheet-caption">
                Select a row or polygon to inspect metrics and launch zone demand forecasting.
              </p>
            </div>
            {selectedZone && (
              <button
                type="button"
                className="btn btn-compact btn-primary"
                onClick={() => onNavigateForecast(selectedZone.LocationID)}
              >
                Forecast Zone
              </button>
            )}
          </div>

          {selectedZone && (
            <div className="inspector-well">
              <div className="inspector-head">
                <h3>
                  {selectedZone.zone}
                </h3>
                <span className="mono-code">
                  ID {selectedZone.LocationID} ({selectedZone.borough})
                </span>
              </div>
              <dl className="inspector-dl">
                <div>
                  <dt>Pickups</dt>
                  <dd>{selectedZone.pickups?.toLocaleString('en-US')}</dd>
                </div>
                <div>
                  <dt>Drop-offs</dt>
                  <dd>{selectedZone.dropoffs?.toLocaleString('en-US')}</dd>
                </div>
                <div>
                  <dt>Mean speed</dt>
                  <dd>{selectedZone.avgSpeedMph} mph</dd>
                </div>
              </dl>
            </div>
          )}

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Zone</th>
                  <th>Borough</th>
                  <th className="num">Pickups</th>
                  <th className="num">Hourly</th>
                  <th className="num">Avg fare</th>
                </tr>
              </thead>
              <tbody>
                {topZones.slice(0, 8).map((z) => {
                  const isSel = Number(selectedZone?.LocationID) === Number(z.LocationID);
                  return (
                    <tr
                      key={z.LocationID}
                      className={`is-selectable ${isSel ? 'is-selected' : ''}`}
                      onClick={() => onSelectZone(z.LocationID)}
                    >
                      <td>{z.zone}</td>
                      <td>{z.borough}</td>
                      <td className="num">{z.pickups.toLocaleString('en-US')}</td>
                      <td className="num">{z.hourlyDemand}</td>
                      <td className="num">${z.avgFare.toFixed(2)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      <section className="split-equal" aria-label="Temporal and origin-destination analytics">
        <article className="sheet">
          <div className="sheet-header">
            <div className="sheet-title-group">
              <h2>Hourly Demand Curve (Weekday vs Weekend)</h2>
              <p className="sheet-caption">
                Aggregated hourly trip cadence showing morning and evening commuter peaks.
              </p>
            </div>
          </div>

          <div className="chart-legend-row">
            <span className="chart-legend-item">
              <span className="chart-swatch is-primary" aria-hidden="true" />
              Weekday hourly trips
            </span>
            <span className="chart-legend-item">
              <span className="chart-swatch is-baseline" aria-hidden="true" />
              Weekend hourly trips
            </span>
          </div>

          <div className="chart-box">
            <ResponsiveContainer width="100%" height={290} minWidth={260}>
              <AreaChart data={hourlyTrend} margin={{ top: 8, right: 20, left: 0, bottom: 0 }}>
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
                  width={48}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-paper-3)',
                    borderColor: 'var(--color-rule-strong)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="weekdayTrips"
                  name="Weekday trips"
                  stroke="var(--color-chart-primary)"
                  strokeWidth={2}
                  fill="var(--color-accent-soft)"
                  fillOpacity={0.7}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="weekendTrips"
                  name="Weekend trips"
                  stroke="var(--color-chart-baseline)"
                  strokeWidth={2}
                  fill="transparent"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article className="sheet">
          <div className="sheet-header">
            <div className="sheet-title-group">
              <h2>Pickup vs Drop-off Balance by Borough</h2>
              <p className="sheet-caption">
                Comparison of total zone origins and destinations across the five boroughs.
              </p>
            </div>
          </div>

          <div className="chart-legend-row">
            <span className="chart-legend-item">
              <span className="chart-swatch is-primary" aria-hidden="true" />
              Pickups
            </span>
            <span className="chart-legend-item">
              <span className="chart-swatch is-secondary" aria-hidden="true" />
              Drop-offs
            </span>
          </div>

          <div className="chart-box">
            <ResponsiveContainer width="100%" height={290} minWidth={260}>
              <BarChart data={boroughSummary} margin={{ top: 8, right: 20, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--color-rule)" vertical={false} />
                <XAxis
                  dataKey="borough"
                  tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
                  axisLine={{ stroke: 'var(--color-rule)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--color-muted)', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  width={56}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-paper-3)',
                    borderColor: 'var(--color-rule-strong)',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="pickups" name="Pickups" fill="var(--color-chart-primary)" radius={[3, 3, 0, 0]} maxBarSize={24} isAnimationActive={false} />
                <Bar dataKey="dropoffs" name="Drop-offs" fill="var(--color-chart-secondary)" radius={[3, 3, 0, 0]} maxBarSize={24} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
      </section>

      <section className="sheet" aria-label="Popular origin destination corridors">
        <div className="sheet-header">
          <div className="sheet-title-group">
            <h2>Popular Origin-Destination Corridors</h2>
            <p className="sheet-caption">
              Highest-volume zone pairs with observed mean travel time, distance, and fare.
            </p>
          </div>
        </div>

        {corridors.length === 0 ? (
          <div className="empty-state">
            <h3>No origin-destination corridors match this filter</h3>
            <p>Select All NYC or Manhattan to inspect the highest-volume cross-zone corridors.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Origin zone</th>
                  <th>Destination zone</th>
                  <th className="num">Trip volume</th>
                  <th className="num">Mean time</th>
                  <th className="num">Distance</th>
                  <th className="num">Mean fare</th>
                </tr>
              </thead>
              <tbody>
                {corridors.map((c) => (
                  <tr key={`${c.originId}-${c.destId}`}>
                    <td>{c.originZone}</td>
                    <td>{c.destZone}</td>
                    <td className="num">{c.trips.toLocaleString('en-US')}</td>
                    <td className="num">{c.avgMin} min</td>
                    <td className="num">{c.avgKm} km</td>
                    <td className="num">${c.avgFare.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fetchWithFallback, probeEndpoint } from '../api/client';
import NycZoneMap from '../components/NycZoneMap';
import SourceBanner from '../components/SourceBanner';
import { buildFleetOptimizationPreview } from '../data/previewData';

export default function FleetView({
  filters,
  probeState,
  selectedZoneId,
  onSelectZone,
  onInspectConnections,
}) {
  const [horizonHours, setHorizonHours] = useState(1);
  const [maxDistanceKm, setMaxDistanceKm] = useState(6.5);
  const [minImbalance, setMinImbalance] = useState(15);
  const [fleetState, setFleetState] = useState({ data: null, probe: null });
  const [dispatchProbe, setDispatchProbe] = useState(null);
  const [simulating, setSimulating] = useState(false);

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({
      borough: filters.borough,
      window: filters.timeWindow,
      weather: filters.weather,
      horizon_hours: String(horizonHours),
      max_distance_km: String(maxDistanceKm),
      min_imbalance: String(minImbalance),
    }).toString();

    fetchWithFallback(
      `/fleet/recommendations?${query}`,
      () =>
        buildFleetOptimizationPreview(filters, {
          horizonHours,
          maxDistanceKm,
          minImbalance,
        })
    ).then((res) => {
      if (active) setFleetState({ data: res.payload, probe: res });
    });

    return () => {
      active = false;
    };
  }, [filters, horizonHours, maxDistanceKm, minImbalance]);

  const fleetData =
    fleetState.data ||
    buildFleetOptimizationPreview(filters, {
      horizonHours,
      maxDistanceKm,
      minImbalance,
    });

  const chartRows = useMemo(
    () =>
      [...fleetData.zoneBalances]
        .sort((a, b) => Math.abs(b.imbalance) - Math.abs(a.imbalance))
        .slice(0, 8),
    [fleetData.zoneBalances]
  );

  async function handleDispatchSimulation() {
    setSimulating(true);
    const res = await probeEndpoint('/fleet/recommendations/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: {
        borough: filters.borough,
        time_window: filters.timeWindow,
        weather: filters.weather,
        horizon_hours: horizonHours,
        max_distance_km: maxDistanceKm,
        min_imbalance: minImbalance,
      },
    });
    setDispatchProbe(res);
    setSimulating(false);
  }

  return (
    <>
      <SourceBanner
        endpointPath="/fleet/recommendations"
        probeState={fleetState.probe || probeState}
        fallbackNote="computing rule-based repositioning recommendations locally on estimated zone supply."
        onInspectConnections={onInspectConnections}
      />

      <div className="notice-well" role="note">
        <Info size={16} strokeWidth={1.8} aria-hidden="true" />
        <span>
          <strong>Estimated supply methodology:</strong> {fleetData.supplyDisclaimer}
        </span>
      </div>

      <section className="metric-band" aria-label="Fleet optimization impact summary">
        <div className="metric-cell">
          <span className="metric-label">Imbalance reduction</span>
          <span className="metric-value">{fleetData.impact.imbalanceReductionPct}%</span>
          <span className="metric-qualifier">
            {fleetData.impact.reallocatedTaxis} taxis repositioned across NYC
          </span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Shortage zones covered</span>
          <span className="metric-value">
            {fleetData.impact.coveredZonesCount} / {fleetData.impact.shortageZonesCount}
          </span>
          <span className="metric-qualifier">High-demand deficit neighborhoods</span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Mean reposition distance</span>
          <span className="metric-value">{fleetData.impact.meanDistanceKm} km</span>
          <span className="metric-qualifier">Within {maxDistanceKm} km constraint</span>
        </div>
        <div className="metric-cell">
          <span className="metric-label">Mean reposition travel time</span>
          <span className="metric-value">{fleetData.impact.meanTravelMin} min</span>
          <span className="metric-qualifier">Estimated corridor transit delay</span>
        </div>
      </section>

      <section className="split-primary" aria-label="Supply demand map and optimizer parameters">
        <article className="sheet">
          <div className="sheet-header">
            <div className="sheet-title-group">
              <h2>Supply-Demand Imbalance & Repositioning Arcs</h2>
              <p className="sheet-caption">
                Dashed blue lines indicate recommended empty-taxi moves from surplus to shortage zones.
              </p>
            </div>
          </div>

          <NycZoneMap
            zones={fleetData.zoneBalances}
            selectedZoneId={selectedZoneId}
            onSelectZone={onSelectZone}
            mode="imbalance"
            repositioningArcs={fleetData.recommendations}
          />

          <div className="map-legend">
            <div className="legend-scale">
              <span className="legend-swatch swatch-shortage" aria-hidden="true" />
              <span>Shortage</span>
              <span className="legend-swatch swatch-balanced" aria-hidden="true" />
              <span>Balanced</span>
              <span className="legend-swatch swatch-surplus" aria-hidden="true" />
              <span>Surplus (Donor)</span>
            </div>
            <span>Scoring: surplus, deficit severity, distance, travel time</span>
          </div>
        </article>

        <article className="sheet">
          <div className="sheet-header">
            <div className="sheet-title-group">
              <h2>Repositioning Rule Engine Controls</h2>
              <p className="sheet-caption">
                Adjust operational constraints to inspect donor-to-shortage scoring in real time.
              </p>
            </div>
          </div>

          <div className="form-stack">
            <div className="field-group">
              <label className="field-label" htmlFor="fleet-horizon">
                Forecast horizon ({horizonHours} hour{horizonHours > 1 ? 's' : ''})
              </label>
              <select
                id="fleet-horizon"
                className="control-select"
                value={horizonHours}
                onChange={(e) => setHorizonHours(Number(e.target.value))}
              >
                <option value={1}>Next 1 hour</option>
                <option value={2}>Next 2 hours</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="fleet-dist">
                Max repositioning distance: {maxDistanceKm} km
              </label>
              <input
                id="fleet-dist"
                type="range"
                min="2"
                max="15"
                step="0.5"
                value={maxDistanceKm}
                onChange={(e) => setMaxDistanceKm(Number(e.target.value))}
                className="range-input"
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="fleet-threshold">
                Minimum zone imbalance threshold: {minImbalance} taxis
              </label>
              <input
                id="fleet-threshold"
                type="range"
                min="5"
                max="40"
                step="5"
                value={minImbalance}
                onChange={(e) => setMinImbalance(Number(e.target.value))}
                className="range-input"
              />
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleDispatchSimulation}
              disabled={simulating}
            >
              {simulating ? 'Sending to FastAPI…' : 'Submit Dispatch Plan to Backend'}
            </button>

            <p className="field-helper">
              {dispatchProbe && !dispatchProbe.connected
                ? 'Nothing was sent: POST /api/v1/fleet/recommendations/simulate is not connected yet.'
                : dispatchProbe && dispatchProbe.connected
                ? `Saved dispatch batch #${dispatchProbe.data?.simulationId || 'live'} to relational storage (${dispatchProbe.latencyMs} ms).`
                : 'Adjust constraints above to recalculate candidate pairings.'}
            </p>
          </div>

          <div className="chart-box">
            <ResponsiveContainer width="100%" height={290} minWidth={260}>
              <BarChart data={chartRows} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="var(--color-rule)" vertical={false} />
                <XAxis
                  dataKey="LocationID"
                  tick={{ fill: 'var(--color-muted)', fontSize: 11 }}
                  axisLine={{ stroke: 'var(--color-rule)' }}
                  tickLine={false}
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
                <Bar dataKey="predictedDemand" name="Predicted demand" fill="var(--color-chart-primary)" radius={[3, 3, 0, 0]} maxBarSize={20} isAnimationActive={false} />
                <Bar dataKey="estimatedSupply" name="Estimated supply" fill="var(--color-chart-secondary)" radius={[3, 3, 0, 0]} maxBarSize={20} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
      </section>

      <section className="sheet" aria-label="Recommended fleet repositioning pairs">
        <div className="sheet-header">
          <div className="sheet-title-group">
            <h2>Ranked Repositioning Recommendations</h2>
            <p className="sheet-caption">
              Rule-based donor-to-recipient pairings balancing expected shortage relief against deadhead distance.
            </p>
          </div>
        </div>

        {fleetData.recommendations.length === 0 ? (
          <div className="empty-state">
            <h3>No repositioning pairs satisfy the current distance or threshold</h3>
            <p>Increase maximum repositioning distance or lower the minimum imbalance threshold.</p>
            <button
              type="button"
              className="btn btn-compact"
              onClick={() => {
                setMaxDistanceKm(10);
                setMinImbalance(10);
              }}
            >
              Reset Constraints
            </button>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>From surplus zone</th>
                  <th>To shortage zone</th>
                  <th className="num">Recommended taxis</th>
                  <th className="num">Donor surplus</th>
                  <th className="num">Target gap</th>
                  <th className="num">Distance</th>
                  <th className="num">Est. transit</th>
                  <th className="num">Priority score</th>
                </tr>
              </thead>
              <tbody>
                {fleetData.recommendations.map((rec) => (
                  <tr key={rec.id}>
                    <td>
                      {rec.fromZone} <span className="mono-code">#{rec.fromId}</span>
                    </td>
                    <td>
                      {rec.toZone} <span className="mono-code">#{rec.toId}</span>
                    </td>
                    <td className="num">
                      <strong>{rec.recommendedTaxis}</strong>
                    </td>
                    <td className="num">+{rec.fromSurplus}</td>
                    <td className="num">{rec.toShortage}</td>
                    <td className="num">{rec.distanceKm} km</td>
                    <td className="num">{rec.estTravelMin} min</td>
                    <td className="num">{rec.score.toFixed(2)}</td>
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

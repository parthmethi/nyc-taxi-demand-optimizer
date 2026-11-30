import React, { useEffect, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { fetchWithFallback, probeEndpoint } from '../api/client';
import SourceBanner from '../components/SourceBanner';
import { buildForecastPreview } from '../data/previewData';

const DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];

export default function ForecastView({
  zonesMeta = [],
  selectedZoneId,
  onSelectZone,
  probeState,
  onInspectConnections,
}) {
  const [zoneId, setZoneId] = useState(selectedZoneId || 161);
  const [dayOfWeek, setDayOfWeek] = useState('Thursday');
  const [hour, setHour] = useState(18);
  const [weather, setWeather] = useState('clear');
  const [eventType, setEventType] = useState('none');
  const [model, setModel] = useState('xgboost');
  const [forecastState, setForecastState] = useState({ data: null, probe: null });
  const [predictProbe, setPredictProbe] = useState(null);
  const [predicting, setPredicting] = useState(false);

  useEffect(() => {
    if (selectedZoneId) setZoneId(Number(selectedZoneId));
  }, [selectedZoneId]);

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({
      zone_id: String(zoneId),
      day_of_week: dayOfWeek,
      hour: String(hour),
      weather,
      event_type: eventType,
      model,
    }).toString();

    fetchWithFallback(
      `/demand/forecast?${query}`,
      () => buildForecastPreview({ zoneId, dayOfWeek, hour, weather, eventType, model })
    ).then((res) => {
      if (active) {
        setForecastState({ data: res.payload, probe: res });
        setPredictProbe(null);
      }
    });

    return () => {
      active = false;
    };
  }, [zoneId, dayOfWeek, hour, weather, eventType, model]);

  const activeResult =
    predictProbe && predictProbe.connected && predictProbe.data
      ? predictProbe.data
      : forecastState.data || buildForecastPreview({ zoneId, dayOfWeek, hour, weather, eventType, model });

  const bannerProbe = predictProbe || forecastState.probe || probeState;

  async function handleRunPrediction(e) {
    e.preventDefault();
    setPredicting(true);
    const res = await probeEndpoint('/demand/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: {
        zone_id: Number(zoneId),
        day_of_week: dayOfWeek,
        hour: Number(hour),
        weather,
        event_type: eventType,
        model,
      },
    });
    setPredictProbe(res);
    setPredicting(false);
  }

  return (
    <>
      <SourceBanner
        endpointPath="/demand/forecast"
        probeState={bannerProbe}
        fallbackNote="using local demand curve preview until XGBoost and Random Forest artifacts are served by FastAPI."
        onInspectConnections={onInspectConnections}
      />

      <section className="split-asymmetric" aria-label="Interactive demand predictor and 24 hour curve">
        <article className="sheet">
          <div className="sheet-header">
            <div className="sheet-title-group">
              <h2>Zone Demand Estimator</h2>
              <p className="sheet-caption">
                Select zone, day, hour, weather, and event context to estimate expected taxi pickups.
              </p>
            </div>
          </div>

          <form className="form-stack" onSubmit={handleRunPrediction}>
            <div className="field-group">
              <label className="field-label" htmlFor="forecast-zone">
                Pickup zone (NYC TLC LocationID)
              </label>
              <select
                id="forecast-zone"
                className="control-select"
                value={zoneId}
                onChange={(e) => {
                  const nextId = Number(e.target.value);
                  setZoneId(nextId);
                  if (onSelectZone) onSelectZone(nextId);
                }}
              >
                {(zonesMeta.length
                  ? zonesMeta
                  : [{ LocationID: 161, zone: 'Midtown Center', borough: 'Manhattan' }]
                ).map((z) => (
                  <option key={z.LocationID} value={z.LocationID}>
                    #{z.LocationID} {z.zone} ({z.borough})
                  </option>
                ))}
              </select>
            </div>

            <div className="form-grid-2">
              <div className="field-group">
                <label className="field-label" htmlFor="forecast-day">
                  Day of week
                </label>
                <select
                  id="forecast-day"
                  className="control-select"
                  value={dayOfWeek}
                  onChange={(e) => setDayOfWeek(e.target.value)}
                >
                  {DAYS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="forecast-hour">
                  Pickup hour
                </label>
                <select
                  id="forecast-hour"
                  className="control-select"
                  value={hour}
                  onChange={(e) => setHour(Number(e.target.value))}
                >
                  {Array.from({ length: 24 }, (_, h) => (
                    <option key={h} value={h}>
                      {String(h).padStart(2, '0')}:00
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field-group">
                <label className="field-label" htmlFor="forecast-weather">
                  Weather condition
                </label>
                <select
                  id="forecast-weather"
                  className="control-select"
                  value={weather}
                  onChange={(e) => setWeather(e.target.value)}
                >
                  <option value="clear">Clear sky</option>
                  <option value="light_rain">Light rain</option>
                  <option value="heavy_rain">Heavy rain</option>
                  <option value="snow">Snow / sleet</option>
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="forecast-event">
                  Special event context
                </label>
                <select
                  id="forecast-event"
                  className="control-select"
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                >
                  <option value="none">No special event</option>
                  <option value="msg_event">MSG concert or sports exit</option>
                  <option value="parade">Midtown parade / UN assembly</option>
                  <option value="holiday">Public holiday peak</option>
                </select>
              </div>
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="forecast-model">
                Prediction model
              </label>
              <select
                id="forecast-model"
                className="control-select"
                value={model}
                onChange={(e) => setModel(e.target.value)}
              >
                <option value="xgboost">XGBoost Regressor</option>
                <option value="random_forest">Random Forest Regressor</option>
                <option value="baseline">Historical Zone-Hour Baseline</option>
              </select>
            </div>

            <button type="submit" className="btn btn-primary" disabled={predicting}>
              {predicting ? 'Querying FastAPI ML Endpoint…' : 'Query Live ML Prediction'}
            </button>

            <p className="field-helper">
              {predictProbe && !predictProbe.connected
                ? 'POST /api/v1/demand/predict is not connected yet. Values below come from the local preview estimator.'
                : predictProbe && predictProbe.connected
                ? `Live inference returned by FastAPI (${predictProbe.source}) in ${predictProbe.latencyMs} ms.`
                : activeResult.isPreview
                ? 'Preview updates automatically. Click Query Live ML Prediction to test POST /api/v1/demand/predict.'
                : `Connected to trained ${model.toUpperCase()} model via FastAPI.`}
            </p>
          </form>

          <div className="prediction-readout">
            <span className="metric-label">
              Expected hourly pickups ({activeResult.isPreview ? 'Preview estimate' : 'Live ML inference'})
            </span>
            <span className="prediction-figure">
              {activeResult.predictedTrips.toLocaleString('en-US')} trips/hr
            </span>
            <span className="metric-qualifier">
              90% interval: {activeResult.confidenceLow.toLocaleString('en-US')} to {activeResult.confidenceHigh.toLocaleString('en-US')} trips
            </span>
            <ul className="factor-list">
              {activeResult.factors.map((f) => (
                <li key={f.label} className="factor-row">
                  <span>{f.label}</span>
                  <strong className="num">{f.value}</strong>
                </li>
              ))}
            </ul>
          </div>
        </article>

        <article className="sheet">
          <div className="sheet-header">
            <div className="sheet-title-group">
              <h2>24-Hour Zone Demand Forecast Comparison</h2>
              <p className="sheet-caption">
                Actual historical demand compared against XGBoost, Random Forest, and baseline average.
              </p>
            </div>
          </div>

          <div className="chart-legend-row">
            <span className="chart-legend-item">
              <span className="chart-swatch is-baseline" aria-hidden="true" />
              Historical actual
            </span>
            <span className="chart-legend-item">
              <span className="chart-swatch is-primary" aria-hidden="true" />
              XGBoost forecast
            </span>
            <span className="chart-legend-item">
              <span className="chart-swatch is-secondary" aria-hidden="true" />
              Random Forest
            </span>
          </div>

          <div className="chart-box-tall">
            <ResponsiveContainer width="100%" height={330} minWidth={260}>
              <LineChart data={activeResult.series24h} margin={{ top: 8, right: 20, left: 0, bottom: 0 }}>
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
                <Line
                  type="monotone"
                  dataKey="actual"
                  name="Actual historical"
                  stroke="var(--color-chart-baseline)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="xgboost"
                  name="XGBoost"
                  stroke="var(--color-chart-primary)"
                  strokeWidth={2.2}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="randomForest"
                  name="Random Forest"
                  stroke="var(--color-chart-secondary)"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Model</th>
                  <th className="num">MAE (trips/h)</th>
                  <th className="num">RMSE</th>
                  <th className="num">R² Score</th>
                  <th className="num">Latency</th>
                  <th>Backend status</th>
                </tr>
              </thead>
              <tbody>
                {activeResult.benchmarks.map((b) => (
                  <tr key={b.id}>
                    <td>{b.model}</td>
                    <td className="num">{b.mae}</td>
                    <td className="num">{b.rmse}</td>
                    <td className="num">{Number(b.r2).toFixed(4)}</td>
                    <td className="num">{b.latencyMs} ms</td>
                    <td>
                      <span className={`badge ${activeResult.isPreview ? 'is-preview' : 'is-connected'}`}>
                        {b.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </section>
    </>
  );
}

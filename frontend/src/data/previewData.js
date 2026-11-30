/**
 * Deterministic preview fixtures keyed to real NYC TLC LocationIDs.
 * Used strictly when FastAPI (/api/v1/*) is offline or unreachable so
 * the frontend explicitly discloses preview mode vs. live pipeline data.
 */

export const ZONE_DEMAND_PROFILES = [
  { id: 161, zone: 'Midtown Center', borough: 'Manhattan', basePickups: 540, baseDropoffs: 510, avgSpeedMph: 9.8, avgDistanceKm: 3.1, avgDurationMin: 16.4, avgFare: 18.6, lat: 40.75803, lng: -73.9777 },
  { id: 237, zone: 'Upper East Side South', borough: 'Manhattan', basePickups: 515, baseDropoffs: 485, avgSpeedMph: 11.4, avgDistanceKm: 2.8, avgDurationMin: 13.8, avgFare: 16.4, lat: 40.76862, lng: -73.96563 },
  { id: 236, zone: 'Upper East Side North', borough: 'Manhattan', basePickups: 470, baseDropoffs: 448, avgSpeedMph: 12.2, avgDistanceKm: 3.2, avgDurationMin: 14.2, avgFare: 17.1, lat: 40.78044, lng: -73.95701 },
  { id: 132, zone: 'JFK Airport', borough: 'Queens', basePickups: 430, baseDropoffs: 382, avgSpeedMph: 26.4, avgDistanceKm: 27.6, avgDurationMin: 44.5, avgFare: 71.5, lat: 40.64699, lng: -73.78653 },
  { id: 186, zone: 'Penn Station/Madison Sq West', borough: 'Manhattan', basePickups: 418, baseDropoffs: 402, avgSpeedMph: 9.2, avgDistanceKm: 3.0, avgDurationMin: 17.1, avgFare: 18.2, lat: 40.7485, lng: -73.99244 },
  { id: 162, zone: 'Midtown East', borough: 'Manhattan', basePickups: 396, baseDropoffs: 388, avgSpeedMph: 10.1, avgDistanceKm: 3.3, avgDurationMin: 16.2, avgFare: 18.4, lat: 40.75669, lng: -73.97236 },
  { id: 230, zone: 'Times Sq/Theatre District', borough: 'Manhattan', basePickups: 382, baseDropoffs: 356, avgSpeedMph: 8.6, avgDistanceKm: 3.4, avgDurationMin: 18.9, avgFare: 20.1, lat: 40.75982, lng: -73.9842 },
  { id: 138, zone: 'LaGuardia Airport', borough: 'Queens', basePickups: 364, baseDropoffs: 334, avgSpeedMph: 23.1, avgDistanceKm: 15.8, avgDurationMin: 29.4, avgFare: 44.8, lat: 40.77438, lng: -73.87363 },
  { id: 142, zone: 'Lincoln Square East', borough: 'Manhattan', basePickups: 338, baseDropoffs: 325, avgSpeedMph: 11.7, avgDistanceKm: 3.1, avgDurationMin: 14.5, avgFare: 17.3, lat: 40.77363, lng: -73.98153 },
  { id: 170, zone: 'Murray Hill', borough: 'Manhattan', basePickups: 324, baseDropoffs: 350, avgSpeedMph: 10.8, avgDistanceKm: 2.9, avgDurationMin: 14.9, avgFare: 16.9, lat: 40.74775, lng: -73.97849 },
  { id: 234, zone: 'Union Sq', borough: 'Manhattan', basePickups: 318, baseDropoffs: 336, avgSpeedMph: 10.4, avgDistanceKm: 2.7, avgDurationMin: 14.3, avgFare: 16.5, lat: 40.74034, lng: -73.99046 },
  { id: 163, zone: 'Midtown North', borough: 'Manhattan', basePickups: 309, baseDropoffs: 298, avgSpeedMph: 9.6, avgDistanceKm: 3.2, avgDurationMin: 16.6, avgFare: 18.7, lat: 40.76442, lng: -73.97757 },
  { id: 239, zone: 'Upper West Side South', borough: 'Manhattan', basePickups: 302, baseDropoffs: 326, avgSpeedMph: 12.8, avgDistanceKm: 3.4, avgDurationMin: 14.1, avgFare: 17.6, lat: 40.78396, lng: -73.97863 },
  { id: 164, zone: 'Midtown South', borough: 'Manhattan', basePickups: 294, baseDropoffs: 312, avgSpeedMph: 9.7, avgDistanceKm: 3.0, avgDurationMin: 16.0, avgFare: 17.9, lat: 40.74857, lng: -73.98516 },
  { id: 107, zone: 'Gramercy', borough: 'Manhattan', basePickups: 268, baseDropoffs: 312, avgSpeedMph: 11.2, avgDistanceKm: 2.6, avgDurationMin: 13.4, avgFare: 15.8, lat: 40.73682, lng: -73.98405 },
  { id: 79, zone: 'East Village', borough: 'Manhattan', basePickups: 256, baseDropoffs: 278, avgSpeedMph: 11.1, avgDistanceKm: 2.9, avgDurationMin: 14.1, avgFare: 16.7, lat: 40.72762, lng: -73.98594 },
  { id: 211, zone: 'SoHo', borough: 'Manhattan', basePickups: 238, baseDropoffs: 244, avgSpeedMph: 10.3, avgDistanceKm: 3.1, avgDurationMin: 15.6, avgFare: 18.0, lat: 40.72389, lng: -74.00154 },
  { id: 246, zone: 'West Chelsea/Hudson Yards', borough: 'Manhattan', basePickups: 229, baseDropoffs: 251, avgSpeedMph: 10.9, avgDistanceKm: 3.3, avgDurationMin: 15.2, avgFare: 18.2, lat: 40.75331, lng: -74.00402 },
  { id: 231, zone: 'TriBeCa/Civic Center', borough: 'Manhattan', basePickups: 215, baseDropoffs: 228, avgSpeedMph: 11.6, avgDistanceKm: 3.5, avgDurationMin: 15.8, avgFare: 18.9, lat: 40.71777, lng: -74.00788 },
  { id: 68, zone: 'East Chelsea', borough: 'Manhattan', basePickups: 245, baseDropoffs: 262, avgSpeedMph: 10.7, avgDistanceKm: 2.8, avgDurationMin: 14.2, avgFare: 16.8, lat: 40.74843, lng: -73.99992 },
  { id: 87, zone: 'Financial District North', borough: 'Manhattan', basePickups: 182, baseDropoffs: 212, avgSpeedMph: 12.1, avgDistanceKm: 4.1, avgDurationMin: 17.5, avgFare: 21.3, lat: 40.70681, lng: -74.0075 },
  { id: 255, zone: 'Williamsburg (North Side)', borough: 'Brooklyn', basePickups: 128, baseDropoffs: 156, avgSpeedMph: 13.4, avgDistanceKm: 4.6, avgDurationMin: 18.2, avgFare: 22.4, lat: 40.7188, lng: -73.95742 },
  { id: 7, zone: 'Astoria', borough: 'Queens', basePickups: 96, baseDropoffs: 114, avgSpeedMph: 14.9, avgDistanceKm: 5.2, avgDurationMin: 18.8, avgFare: 23.6, lat: 40.76149, lng: -73.91969 },
  { id: 43, zone: 'Central Park', borough: 'Manhattan', basePickups: 164, baseDropoffs: 148, avgSpeedMph: 13.8, avgDistanceKm: 2.5, avgDurationMin: 11.9, avgFare: 14.9, lat: 40.78248, lng: -73.96556 },
];

export const TOP_OD_CORRIDORS = [
  { originId: 237, originZone: 'Upper East Side South', destId: 236, destZone: 'Upper East Side North', trips: 1420, avgMin: 9.4, avgKm: 2.1, avgFare: 13.8 },
  { originId: 236, originZone: 'Upper East Side North', destId: 237, destZone: 'Upper East Side South', trips: 1310, avgMin: 9.8, avgKm: 2.1, avgFare: 14.1 },
  { originId: 161, originZone: 'Midtown Center', destId: 237, destZone: 'Upper East Side South', trips: 1190, avgMin: 12.6, avgKm: 2.6, avgFare: 16.4 },
  { originId: 132, originZone: 'JFK Airport', destId: 161, destZone: 'Midtown Center', trips: 1085, avgMin: 46.2, avgKm: 27.8, avgFare: 72.0 },
  { originId: 186, originZone: 'Penn Station/Madison Sq West', destId: 161, destZone: 'Midtown Center', trips: 1040, avgMin: 11.4, avgKm: 1.9, avgFare: 14.9 },
  { originId: 138, originZone: 'LaGuardia Airport', destId: 162, destZone: 'Midtown East', trips: 960, avgMin: 27.8, avgKm: 14.9, avgFare: 42.5 },
  { originId: 230, originZone: 'Times Sq/Theatre District', destId: 186, destZone: 'Penn Station/Madison Sq West', trips: 910, avgMin: 10.9, avgKm: 1.7, avgFare: 14.2 },
  { originId: 161, originZone: 'Midtown Center', destId: 132, destZone: 'JFK Airport', trips: 865, avgMin: 48.5, avgKm: 28.1, avgFare: 72.0 },
];

const WINDOW_MULTIPLIER = {
  all: 1.0,
  am_peak: 1.24,
  midday: 0.94,
  pm_peak: 1.38,
  late_night: 0.68,
};

const WEATHER_MULTIPLIER = {
  all: 1.0,
  clear: 0.97,
  rain: 1.18,
  snow: 1.29,
};

const DAY_MULTIPLIER = {
  all: 1.0,
  weekday: 1.06,
  weekend: 0.89,
};

const HOUR_SHAPE_WEEKDAY = [
  0.28, 0.19, 0.14, 0.11, 0.13, 0.24,
  0.52, 0.88, 1.18, 1.12, 0.96, 0.98,
  1.04, 1.06, 1.11, 1.17, 1.21, 1.36,
  1.45, 1.38, 1.22, 1.08, 0.86, 0.54,
];

const HOUR_SHAPE_WEEKEND = [
  0.64, 0.56, 0.44, 0.31, 0.21, 0.16,
  0.23, 0.36, 0.54, 0.74, 0.92, 1.06,
  1.14, 1.18, 1.21, 1.22, 1.24, 1.27,
  1.32, 1.35, 1.28, 1.19, 1.09, 0.89,
];

function stableHash(n) {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function buildOverviewPreview(filters, allZonesMeta = []) {
  const wMul = WINDOW_MULTIPLIER[filters.timeWindow] || 1;
  const dMul = DAY_MULTIPLIER[filters.dayType] || 1;
  const wxMul = WEATHER_MULTIPLIER[filters.weather] || 1;
  const scale = wMul * dMul * wxMul;

  const profileMap = new Map(ZONE_DEMAND_PROFILES.map((z) => [z.id, z]));
  const zoneList = (allZonesMeta.length ? allZonesMeta : ZONE_DEMAND_PROFILES).map((meta) => {
    const id = meta.LocationID ?? meta.id;
    const prof = profileMap.get(id);
    if (prof) {
      const pickups = Math.round(prof.basePickups * scale * 22);
      const dropoffs = Math.round(prof.baseDropoffs * scale * 22);
      const estSupply = Math.max(12, Math.round((dropoffs / 22) * (0.94 + (id % 5) * 0.04)));
      const predDemand = Math.max(12, Math.round(pickups / 22));
      return {
        ...prof,
        LocationID: id,
        pickups,
        dropoffs,
        hourlyDemand: predDemand,
        estSupply,
        imbalance: estSupply - predDemand,
        avgSpeedMph: Number((prof.avgSpeedMph / (wxMul > 1 ? 1.14 : 1)).toFixed(1)),
      };
    }

    const boroughFactor =
      meta.borough === 'Manhattan' ? 1.0 :
      meta.borough === 'Queens' ? 0.42 :
      meta.borough === 'Brooklyn' ? 0.48 :
      meta.borough === 'Bronx' ? 0.24 : 0.12;
    const h = stableHash(id);
    const baseHourly = Math.max(8, Math.round((22 + h * 92) * boroughFactor));
    const pickups = Math.round(baseHourly * scale * 22);
    const dropoffs = Math.round(pickups * (0.9 + h * 0.22));
    const estSupply = Math.max(6, Math.round((dropoffs / 22) * (0.92 + h * 0.18)));
    const predDemand = Math.max(6, Math.round(pickups / 22));
    return {
      LocationID: id,
      id,
      zone: meta.zone,
      borough: meta.borough,
      lat: meta.centroid_lat,
      lng: meta.centroid_lng,
      pickups,
      dropoffs,
      hourlyDemand: predDemand,
      estSupply,
      imbalance: estSupply - predDemand,
      avgSpeedMph: Number((12 + h * 9).toFixed(1)),
      avgDistanceKm: Number((2.6 + h * 4.5).toFixed(1)),
      avgDurationMin: Number((12 + h * 11).toFixed(1)),
      avgFare: Number((14 + h * 11).toFixed(2)),
    };
  });

  const filteredZones = filters.borough === 'All'
    ? zoneList
    : zoneList.filter((z) => z.borough === filters.borough);

  const sortedTop = [...filteredZones].sort((a, b) => b.pickups - a.pickups);
  const totalTrips = filteredZones.reduce((acc, z) => acc + z.pickups, 0);
  const peakZone = sortedTop[0] || zoneList[0];
  const meanDist = filteredZones.length
    ? (filteredZones.reduce((a, z) => a + z.avgDistanceKm, 0) / filteredZones.length).toFixed(1)
    : '0.0';
  const meanDur = filteredZones.length
    ? (filteredZones.reduce((a, z) => a + z.avgDurationMin, 0) / filteredZones.length).toFixed(1)
    : '0.0';
  const meanFare = filteredZones.length
    ? (filteredZones.reduce((a, z) => a + z.avgFare, 0) / filteredZones.length).toFixed(2)
    : '0.00';

  const hourlyTrend = Array.from({ length: 24 }, (_, hour) => {
    const baseVol = filters.borough === 'All' ? 9800 : filters.borough === 'Manhattan' ? 7600 : 1450;
    const weekdayTrips = Math.round(baseVol * HOUR_SHAPE_WEEKDAY[hour] * wxMul);
    const weekendTrips = Math.round(baseVol * HOUR_SHAPE_WEEKEND[hour] * wxMul);
    return {
      hourLabel: `${String(hour).padStart(2, '0')}:00`,
      hour,
      weekdayTrips,
      weekendTrips,
      activeTrips: filters.dayType === 'weekend' ? weekendTrips : filters.dayType === 'weekday' ? weekdayTrips : Math.round((weekdayTrips * 5 + weekendTrips * 2) / 7),
    };
  });

  const boroughSummary = ['Manhattan', 'Queens', 'Brooklyn', 'Bronx', 'Staten Island'].map((b) => {
    const rows = zoneList.filter((z) => z.borough === b);
    return {
      borough: b,
      pickups: rows.reduce((s, r) => s + r.pickups, 0),
      dropoffs: rows.reduce((s, r) => s + r.dropoffs, 0),
    };
  });

  const corridors = TOP_OD_CORRIDORS.filter((c) => {
    if (filters.borough === 'All') return true;
    const orig = zoneList.find((z) => z.LocationID === c.originId);
    return orig && orig.borough === filters.borough;
  }).map((c) => ({
    ...c,
    trips: Math.round(c.trips * scale),
  }));

  return {
    isPreview: true,
    summary: {
      totalTrips,
      peakZoneName: peakZone ? peakZone.zone : 'Midtown Center',
      peakZoneHourly: peakZone ? peakZone.hourlyDemand : 540,
      meanDistanceKm: Number(meanDist),
      meanDurationMin: Number(meanDur),
      meanFareUsd: Number(meanFare),
      tipSharePct: 19.4,
    },
    zones: zoneList,
    topZones: sortedTop.slice(0, 12),
    hourlyTrend,
    boroughSummary,
    corridors,
  };
}

export function buildForecastPreview({ zoneId, dayOfWeek, hour, weather, eventType, model }) {
  const profile = ZONE_DEMAND_PROFILES.find((z) => z.id === Number(zoneId)) || ZONE_DEMAND_PROFILES[0];
  const isWeekend = dayOfWeek === 'Saturday' || dayOfWeek === 'Sunday';
  const shape = isWeekend ? HOUR_SHAPE_WEEKEND : HOUR_SHAPE_WEEKDAY;
  const hFactor = shape[Number(hour)] || 1.0;

  const weatherMap = {
    clear: { label: 'Clear sky', delta: 0, mult: 1.0 },
    light_rain: { label: 'Light rain (4 mm/h)', delta: 48, mult: 1.15 },
    heavy_rain: { label: 'Heavy rain (14 mm/h)', delta: 96, mult: 1.27 },
    snow: { label: 'Winter snow / sleet', delta: 122, mult: 1.34 },
  };
  const eventMap = {
    none: { label: 'No nearby special event', mult: 1.0 },
    msg_event: { label: 'Madison Square Garden arena exit', mult: 1.28 },
    parade: { label: 'Midtown civic parade / UN assembly', mult: 1.36 },
    holiday: { label: 'Public holiday travel surge', mult: 1.19 },
  };
  const modelBias = {
    xgboost: 1.0,
    random_forest: 0.97,
    lstm: 1.02,
    baseline: 0.89,
  };

  const wx = weatherMap[weather] || weatherMap.clear;
  const ev = eventMap[eventType] || eventMap.none;
  const baseSpatial = profile.basePickups;
  const rawPredicted = Math.round(baseSpatial * hFactor * wx.mult * ev.mult * (modelBias[model] || 1.0));
  const ciSpread = model === 'baseline' ? 0.19 : model === 'random_forest' ? 0.11 : 0.08;

  const series24h = Array.from({ length: 24 }, (_, h) => {
    const actual = Math.round(baseSpatial * shape[h] * (1 + (stableHash(h + profile.id) - 0.5) * 0.08) * (wx.mult * 0.96));
    const xgboost = Math.round(baseSpatial * shape[h] * wx.mult * (h === Number(hour) ? ev.mult : 1));
    const randomForest = Math.round(xgboost * 0.96 + 6);
    const baseline = Math.round(baseSpatial * 0.88 * (0.65 + shape[h] * 0.35));
    return {
      hourLabel: `${String(h).padStart(2, '0')}:00`,
      hour: h,
      actual,
      xgboost,
      randomForest,
      baseline,
    };
  });

  const benchmarks = [
    {
      id: 'xgboost',
      model: 'XGBoost Regressor',
      mae: 14.2,
      rmse: 21.8,
      r2: 0.914,
      latencyMs: 6,
      status: 'Offline (Preview Spec)',
    },
    {
      id: 'random_forest',
      model: 'Random Forest (150 trees)',
      mae: 17.6,
      rmse: 26.4,
      r2: 0.887,
      latencyMs: 9,
      status: 'Offline (Preview Spec)',
    },
    {
      id: 'lstm',
      model: 'LSTM Sequence (24h window)',
      mae: 15.8,
      rmse: 23.9,
      r2: 0.898,
      latencyMs: 18,
      status: 'Optional / Not Trained',
    },
    {
      id: 'baseline',
      model: 'Historical Zone-Hour Mean',
      mae: 31.5,
      rmse: 46.2,
      r2: 0.712,
      latencyMs: 2,
      status: 'Reference Baseline',
    },
  ];

  return {
    isPreview: true,
    zone: profile,
    predictedTrips: rawPredicted,
    confidenceLow: Math.max(0, Math.round(rawPredicted * (1 - ciSpread))),
    confidenceHigh: Math.round(rawPredicted * (1 + ciSpread)),
    factors: [
      { label: 'Zone spatial baseline', value: `${baseSpatial} trips/h` },
      { label: `Temporal profile (${dayOfWeek}, ${String(hour).padStart(2, '0')}:00)`, value: `${hFactor.toFixed(2)}x` },
      { label: wx.label, value: `${wx.mult.toFixed(2)}x` },
      { label: ev.label, value: `${ev.mult.toFixed(2)}x` },
    ],
    series24h,
    benchmarks,
  };
}

export function buildTrafficAnomaliesPreview(filters) {
  const wxDelay = filters.weather === 'snow' ? 1.38 : filters.weather === 'rain' ? 1.21 : 1.0;

  const corridorSeries = Array.from({ length: 24 }, (_, h) => {
    const congestionFactor = 1 + Math.max(0, HOUR_SHAPE_WEEKDAY[h] - 0.5) * 0.58;
    const freeFlowMin = 24;
    const observedMin = Number((freeFlowMin * congestionFactor * wxDelay).toFixed(1));
    const speedMph = Number((27.5 / (congestionFactor * wxDelay)).toFixed(1));
    return {
      hourLabel: `${String(h).padStart(2, '0')}:00`,
      freeFlowMin,
      observedMin,
      speedMph,
      anomalyScore: Number((h === 18 || h === 8 || h === 22 ? 0.78 : 0.18 + stableHash(h) * 0.25).toFixed(2)),
    };
  });

  const anomalies = [
    {
      id: 'ANM-1041',
      timestamp: '2026-11-18 18:15 EST',
      zoneId: 186,
      zone: 'Penn Station/Madison Sq West',
      borough: 'Manhattan',
      type: 'Demand Surge',
      observed: '742 trips/h',
      expected: '435 trips/h',
      score: -0.24,
      severity: 'High',
      driver: 'MSG evening event exit + NJ Transit delay',
    },
    {
      id: 'ANM-1042',
      timestamp: '2026-11-18 17:40 EST',
      zoneId: 132,
      zone: 'JFK Airport',
      borough: 'Queens',
      type: 'Travel-Time Spike',
      observed: '68.4 min',
      expected: '44.5 min',
      score: -0.21,
      severity: 'High',
      driver: 'Van Wyck Expressway lane closure + light rain',
    },
    {
      id: 'ANM-1043',
      timestamp: '2026-11-17 09:20 EST',
      zoneId: 230,
      zone: 'Times Sq/Theatre District',
      borough: 'Manhattan',
      type: 'Travel-Time Spike',
      observed: '27.6 min',
      expected: '18.9 min',
      score: -0.17,
      severity: 'Medium',
      driver: 'Midtown cross-street utility bottleneck',
    },
    {
      id: 'ANM-1044',
      timestamp: '2026-11-16 03:10 EST',
      zoneId: 87,
      zone: 'Financial District North',
      borough: 'Manhattan',
      type: 'Demand Drop',
      observed: '19 trips/h',
      expected: '52 trips/h',
      score: -0.14,
      severity: 'Low',
      driver: 'Subway overnight maintenance shift',
    },
    {
      id: 'ANM-1045',
      timestamp: '2026-11-15 22:05 EST',
      zoneId: 138,
      zone: 'LaGuardia Airport',
      borough: 'Queens',
      type: 'Demand Surge',
      expected: '285 trips/h',
      observed: '468 trips/h',
      score: -0.23,
      severity: 'High',
      driver: 'Delayed evening flight bank arrivals',
    },
  ].filter((a) => filters.borough === 'All' || a.borough === filters.borough);

  return {
    isPreview: true,
    metrics: {
      corridorMaeMin: 3.1,
      corridorRmseMin: 4.8,
      flaggedWindows: anomalies.length,
      isolationContamination: '2.5%',
    },
    corridorSeries,
    anomalies,
  };
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function buildFleetOptimizationPreview(filters, { maxDistanceKm = 6.5, minImbalance = 15, horizonHours = 1 } = {}) {
  const scale = (WINDOW_MULTIPLIER[filters.timeWindow] || 1) * (WEATHER_MULTIPLIER[filters.weather] || 1) * horizonHours;

  const zoneBalances = ZONE_DEMAND_PROFILES.map((z) => {
    const predictedDemand = Math.round(z.basePickups * 0.24 * scale);
    // Deliberately realistic structural imbalances (e.g. Gramercy / Murray Hill / Upper West surplus vs Midtown / JFK / Penn shortage)
    const supplyBias =
      z.id === 161 ? 0.62 :
      z.id === 186 ? 0.66 :
      z.id === 230 ? 0.68 :
      z.id === 132 ? 0.72 :
      z.id === 107 ? 1.46 :
      z.id === 170 ? 1.34 :
      z.id === 239 ? 1.32 :
      z.id === 79 ? 1.28 :
      z.id === 234 ? 1.24 :
      z.id === 255 ? 1.38 : 1.01;
    const estimatedSupply = Math.max(8, Math.round(z.baseDropoffs * 0.24 * scale * supplyBias));
    const imbalance = estimatedSupply - predictedDemand;
    return {
      LocationID: z.id,
      zone: z.zone,
      borough: z.borough,
      lat: z.lat,
      lng: z.lng,
      predictedDemand,
      estimatedSupply,
      imbalance,
      status: imbalance <= -minImbalance ? 'Shortage' : imbalance >= minImbalance ? 'Surplus' : 'Balanced',
    };
  }).filter((z) => filters.borough === 'All' || z.borough === filters.borough);

  const shortages = zoneBalances.filter((z) => z.imbalance <= -minImbalance).sort((a, b) => a.imbalance - b.imbalance);
  const surpluses = zoneBalances.filter((z) => z.imbalance >= minImbalance).sort((a, b) => b.imbalance - a.imbalance);

  const remainingSurplus = new Map(surpluses.map((s) => [s.LocationID, s.imbalance]));
  const recommendations = [];

  for (const target of shortages) {
    const needed = Math.abs(target.imbalance);
    let bestCandidate = null;
    for (const donor of surpluses) {
      const avail = remainingSurplus.get(donor.LocationID) || 0;
      if (avail < 8) continue;
      const distKm = haversineKm(donor.lat, donor.lng, target.lat, target.lng);
      if (distKm > maxDistanceKm || distKm < 0.2) continue;
      const travelMin = Math.max(4, Math.round(distKm * 3.6));
      const dispatchQty = Math.min(avail, needed, 32);
      const score = Number(((dispatchQty / (1 + distKm * 0.45)) * (needed / 60)).toFixed(2));
      if (!bestCandidate || score > bestCandidate.score) {
        bestCandidate = {
          id: `REC-${donor.LocationID}-${target.LocationID}`,
          fromId: donor.LocationID,
          fromZone: donor.zone,
          fromLat: donor.lat,
          fromLng: donor.lng,
          fromSurplus: donor.imbalance,
          toId: target.LocationID,
          toZone: target.zone,
          toLat: target.lat,
          toLng: target.lng,
          toShortage: target.imbalance,
          recommendedTaxis: dispatchQty,
          distanceKm: Number(distKm.toFixed(1)),
          estTravelMin: travelMin,
          score,
        };
      }
    }
    if (bestCandidate) {
      recommendations.push(bestCandidate);
      remainingSurplus.set(
        bestCandidate.fromId,
        (remainingSurplus.get(bestCandidate.fromId) || 0) - bestCandidate.recommendedTaxis
      );
    }
  }

  recommendations.sort((a, b) => b.score - a.score);

  const totalImbalanceAbs = shortages.reduce((acc, s) => acc + Math.abs(s.imbalance), 0);
  const reallocatedTotal = recommendations.reduce((acc, r) => acc + r.recommendedTaxis, 0);
  const imbalanceReductionPct = totalImbalanceAbs > 0
    ? Number(((reallocatedTotal / totalImbalanceAbs) * 100).toFixed(1))
    : 0;

  return {
    isPreview: true,
    supplyDisclaimer:
      'Taxi availability is estimated from historical trip drop-off cadence and turnover intervals, not real-time vehicle GPS telemetry.',
    zoneBalances,
    recommendations,
    impact: {
      shortageZonesCount: shortages.length,
      coveredZonesCount: recommendations.length,
      reallocatedTaxis: reallocatedTotal,
      imbalanceReductionPct,
      meanDistanceKm: recommendations.length
        ? Number((recommendations.reduce((a, r) => a + r.distanceKm, 0) / recommendations.length).toFixed(1))
        : 0,
      meanTravelMin: recommendations.length
        ? Math.round(recommendations.reduce((a, r) => a + r.estTravelMin, 0) / recommendations.length)
        : 0,
    },
  };
}

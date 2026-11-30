const API_BASE = import.meta.env.VITE_API_BASE || '/api/v1';

/**
 * Endpoints mapped to the 6-layer architecture so the frontend reports
 * exact live connectivity per module rather than guessing.
 */
export const ENDPOINT_REGISTRY = [
  {
    id: 'health',
    layer: 'Backend API',
    name: 'FastAPI Gateway Health',
    method: 'GET',
    path: '/system/health',
    dependsOn: ['FastAPI Uvicorn :8000'],
  },
  {
    id: 'pipeline',
    layer: 'Data & Streaming',
    name: 'Pipeline, Kafka & PySpark Status',
    method: 'GET',
    path: '/system/pipeline-status',
    dependsOn: ['Apache Kafka', 'PySpark Engine', 'PostgreSQL', 'Parquet Store'],
  },
  {
    id: 'overview',
    layer: 'Spatial Analytics',
    name: 'Zone Demand & OD Flow Overview',
    method: 'GET',
    path: '/analytics/overview',
    dependsOn: ['PostgreSQL', 'PySpark Aggregations'],
  },
  {
    id: 'forecast',
    layer: 'ML Engine',
    name: 'Zone Demand Forecast & Benchmarks',
    method: 'GET',
    path: '/demand/forecast',
    dependsOn: ['Random Forest', 'XGBoost', 'LSTM (optional)'],
  },
  {
    id: 'traffic',
    layer: 'Traffic & Anomalies',
    name: 'Corridor Travel-Time & Isolation Forest',
    method: 'GET',
    path: '/traffic/anomalies',
    dependsOn: ['Traffic Estimator', 'Isolation Forest'],
  },
  {
    id: 'fleet',
    layer: 'Fleet Optimization',
    name: 'Supply-Demand Gap & Repositioning',
    method: 'GET',
    path: '/fleet/recommendations',
    dependsOn: ['Supply Estimator', 'Rule-Based Scorer'],
  },
];

export async function probeEndpoint(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const started = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options.timeoutMs || 2500);

  try {
    const res = await fetch(url, {
      method: options.method || 'GET',
      headers: { Accept: 'application/json', ...(options.headers || {}) },
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    const latencyMs = Math.round(performance.now() - started);

    let payload = null;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        payload = await res.json();
      } catch {
        payload = null;
      }
    }

    if (!res.ok || (payload && payload.connected === false)) {
      return {
        connected: false,
        status: 'disconnected',
        httpStatus: (payload && payload.httpStatus) || res.status,
        latencyMs,
        source: 'client-preview',
        reason:
          (payload && payload.message) ||
          `HTTP ${res.status} from ${url}`,
        data: null,
        checkedAt: new Date().toISOString(),
      };
    }

    return {
      connected: true,
      status: 'connected',
      httpStatus: res.status,
      latencyMs,
      source: res.headers.get('x-data-source') || (payload && payload.source) || 'fastapi-live',
      reason: 'Connected to FastAPI backend',
      data: payload,
      checkedAt: new Date().toISOString(),
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - started);
    return {
      connected: false,
      status: 'disconnected',
      httpStatus: 0,
      latencyMs,
      source: 'client-preview',
      reason: err.name === 'AbortError' ? 'Request timed out (2.5 s)' : 'Backend unreachable',
      data: null,
      checkedAt: new Date().toISOString(),
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function probeAllEndpoints() {
  const results = await Promise.all(
    ENDPOINT_REGISTRY.map(async (ep) => {
      const result = await probeEndpoint(ep.path, { method: 'GET' });
      return {
        ...ep,
        ...result,
      };
    })
  );
  return results;
}

export async function fetchWithFallback(path, fallbackBuilder, options = {}) {
  const probe = await probeEndpoint(path, options);
  if (probe.connected && probe.data) {
    return {
      ...probe,
      payload: probe.data,
    };
  }
  return {
    ...probe,
    payload: typeof fallbackBuilder === 'function' ? fallbackBuilder() : fallbackBuilder,
  };
}

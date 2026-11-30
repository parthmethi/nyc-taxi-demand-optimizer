import React from 'react';
import { CheckCircle2, Unplug } from 'lucide-react';

export default function SourceBanner({
  endpointPath,
  probeState,
  fallbackNote,
  onInspectConnections,
}) {
  const isConnected = Boolean(probeState && probeState.connected);

  return (
    <div
      className={`provenance-bar ${isConnected ? 'is-connected' : 'is-disconnected'}`}
      role="status"
    >
      <div className="provenance-main">
        {isConnected ? (
          <CheckCircle2 size={16} strokeWidth={1.8} aria-hidden="true" />
        ) : (
          <Unplug size={16} strokeWidth={1.8} aria-hidden="true" />
        )}
        <div className="provenance-text">
          <strong>{isConnected ? 'Connected' : 'Not Connected'}</strong>
          <code className="provenance-endpoint">GET /api/v1{endpointPath}</code>
          <span>
            {isConnected
              ? `Live source (${probeState.source}) responded in ${probeState.latencyMs} ms.`
              : `${(probeState?.reason || 'Backend unavailable').replace(/\.+$/, '')}: ${fallbackNote}`}
          </span>
        </div>
      </div>

      <div className="provenance-actions">
        <button
          type="button"
          className="btn btn-compact"
          onClick={onInspectConnections}
        >
          Connection Matrix
        </button>
      </div>
    </div>
  );
}

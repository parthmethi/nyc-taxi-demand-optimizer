import React from 'react';
import {
  Activity,
  Cable,
  Compass,
  GitBranch,
  Map as MapIcon,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';

const TABS = [
  { id: 'overview', label: 'Overview', Icon: MapIcon },
  { id: 'forecast', label: 'Forecast & ML', Icon: TrendingUp },
  { id: 'traffic', label: 'Traffic & Anomalies', Icon: Activity },
  { id: 'fleet', label: 'Fleet Optimization', Icon: GitBranch },
  { id: 'connections', label: 'Connections', Icon: Cable },
];

export default function TopBar({
  activeTab,
  onSelectTab,
  probeSummary,
  probing,
  onReprobe,
}) {
  const { connectedCount, totalCount } = probeSummary;
  const statusClass =
    connectedCount === totalCount && totalCount > 0
      ? 'is-connected'
      : connectedCount > 0
      ? 'is-partial'
      : 'is-offline';

  const statusText =
    connectedCount === totalCount && totalCount > 0
      ? `Connected (${connectedCount}/${totalCount} APIs)`
      : connectedCount > 0
      ? `Partial (${connectedCount}/${totalCount} APIs)`
      : `Preview Mode (0/${totalCount} Live)`;

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <button
          type="button"
          className="brand-lockup"
          onClick={() => onSelectTab('overview')}
          aria-label="NYC Mobility Intelligence overview"
        >
          <span className="brand-mark" aria-hidden="true">
            <Compass size={18} strokeWidth={1.8} />
          </span>
          <span className="brand-title">NYC Mobility</span>
        </button>

        <nav className="segmented-nav" aria-label="Primary workspaces">
          {TABS.map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                className={`segmented-tab ${active ? 'is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => onSelectTab(id)}
              >
                <Icon size={15} strokeWidth={1.75} aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="topbar-status-group">
          <button
            type="button"
            role="status"
            className={`status-pill ${statusClass}`}
            onClick={() => onSelectTab('connections')}
            title="Inspect 6-layer pipeline and endpoint connection matrix"
          >
            <span className={`status-indicator ${statusClass}`} aria-hidden="true" />
            <span>{statusText}</span>
          </button>

          <button
            type="button"
            className="btn btn-compact"
            onClick={onReprobe}
            disabled={probing}
            aria-label="Re-test backend and pipeline endpoints"
          >
            <RefreshCw size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>{probing ? 'Probing…' : 'Probe'}</span>
          </button>
        </div>
      </div>
    </header>
  );
}

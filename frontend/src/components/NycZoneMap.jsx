import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { getMapPalette } from '../styles/themeColors';

let cachedGeoJson = null;

export default function NycZoneMap({
  zones = [],
  selectedZoneId,
  onSelectZone,
  mode = 'demand',
  corridors = [],
  repositioningArcs = [],
  showCorridors = false,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const geoLayerRef = useRef(null);
  const arcLayerRef = useRef(null);
  const [geoData, setGeoData] = useState(cachedGeoJson);
  const [geoStatus, setGeoStatus] = useState(cachedGeoJson ? 'ready' : 'loading');

  useEffect(() => {
    if (cachedGeoJson) return;
    let active = true;
    fetch('/data/nyc_taxi_zones.geojson')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json) => {
        cachedGeoJson = json;
        if (active) {
          setGeoData(json);
          setGeoStatus('ready');
        }
      })
      .catch(() => {
        if (active) setGeoStatus('error');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [40.738, -73.955],
      zoom: 11,
      minZoom: 10,
      maxZoom: 15,
      zoomControl: true,
      scrollWheelZoom: false,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    arcLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      geoLayerRef.current = null;
      arcLayerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !geoData) return;

    const palette = getMapPalette();
    const zoneById = new Map(zones.map((z) => [Number(z.LocationID ?? z.id), z]));

    if (geoLayerRef.current) {
      geoLayerRef.current.remove();
      geoLayerRef.current = null;
    }

    const maxPickups = Math.max(1, ...zones.map((z) => z.pickups || z.hourlyDemand || 1));

    const layer = L.geoJSON(geoData, {
      style: (feature) => {
        const id = Number(feature.properties.LocationID);
        const info = zoneById.get(id);
        const isSelected = Number(selectedZoneId) === id;

        if (!info) {
          return {
            fillColor: palette.paper,
            fillOpacity: 0.25,
            color: palette.rule,
            weight: 0.7,
          };
        }

        let fillColor = palette.low;
        let fillOpacity = 0.72;

        if (mode === 'imbalance') {
          if (info.imbalance <= -15) {
            fillColor = palette.error;
            fillOpacity = 0.62;
          } else if (info.imbalance >= 15) {
            fillColor = palette.success;
            fillOpacity = 0.56;
          } else {
            fillColor = palette.paper;
            fillOpacity = 0.45;
          }
        } else {
          const val = info.pickups || info.hourlyDemand || 0;
          const ratio = val / maxPickups;
          if (ratio > 0.65) fillColor = palette.peak;
          else if (ratio > 0.35) fillColor = palette.high;
          else if (ratio > 0.16) fillColor = palette.mid;
          else fillColor = palette.low;
        }

        return {
          fillColor,
          fillOpacity: isSelected ? 0.88 : fillOpacity,
          color: isSelected ? palette.ink : palette.rule,
          weight: isSelected ? 2.2 : 0.75,
        };
      },
      onEachFeature: (feature, polyLayer) => {
        const id = Number(feature.properties.LocationID);
        const info = zoneById.get(id);
        const zoneName = feature.properties.zone;
        const borough = feature.properties.borough;

        const metricLine = info
          ? mode === 'imbalance'
            ? `Demand ${info.predictedDemand} | Est. Supply ${info.estimatedSupply} | Net ${info.imbalance >= 0 ? '+' : ''}${info.imbalance}`
            : `Pickups ${info.pickups?.toLocaleString('en-US')} | Hourly ${info.hourlyDemand}/h | Avg ${info.avgSpeedMph} mph`
          : 'Outside current filter';

        polyLayer.bindTooltip(
          `<strong>${zoneName}</strong> (#${id}, ${borough})<br/>${metricLine}`,
          { sticky: true, direction: 'top' }
        );

        polyLayer.on('click', () => {
          if (onSelectZone) onSelectZone(id);
        });
      },
    }).addTo(map);

    geoLayerRef.current = layer;

    if (arcLayerRef.current) {
      arcLayerRef.current.clearLayers();
      if (mode === 'imbalance' && repositioningArcs.length) {
        repositioningArcs.forEach((arc) => {
          const line = L.polyline(
            [
              [arc.fromLat, arc.fromLng],
              [arc.toLat, arc.toLng],
            ],
            {
              color: palette.accent,
              weight: Math.min(5, Math.max(2, arc.recommendedTaxis / 8)),
              opacity: 0.85,
              dashArray: '6 5',
            }
          );
          line.bindTooltip(
            `Reposition ${arc.recommendedTaxis} taxis: ${arc.fromZone} to ${arc.toZone} (${arc.distanceKm} km, ~${arc.estTravelMin} min)`
          );
          arcLayerRef.current.addLayer(line);
        });
      } else if (showCorridors && corridors.length) {
        const lookup = new Map(zones.map((z) => [Number(z.LocationID ?? z.id), z]));
        corridors.forEach((c) => {
          const orig = lookup.get(c.originId);
          const dest = lookup.get(c.destId);
          if (!orig || !dest) return;
          const line = L.polyline(
            [
              [orig.lat, orig.lng],
              [dest.lat, dest.lng],
            ],
            {
              color: palette.ink,
              weight: 2.5,
              opacity: 0.72,
            }
          );
          line.bindTooltip(`${c.originZone} to ${c.destZone}: ${c.trips.toLocaleString('en-US')} trips`);
          arcLayerRef.current.addLayer(line);
        });
      }
    }
  }, [geoData, zones, selectedZoneId, mode, showCorridors, corridors, repositioningArcs, onSelectZone]);

  if (geoStatus === 'error') {
    return (
      <div className="empty-state">
        <h3>NYC Taxi Zone GeoJSON unavailable</h3>
        <p>Could not load `/data/nyc_taxi_zones.geojson`. Verify static asset hosting in `frontend/public/data`.</p>
      </div>
    );
  }

  return (
    <div className="map-frame">
      {geoStatus === 'loading' && (
        <div className="skeleton-block" aria-label="Loading 263 NYC taxi zone boundaries" />
      )}
      <div ref={containerRef} className="map-canvas" aria-label="Interactive NYC taxi zone map" />
    </div>
  );
}

export interface MapSegmentPayload {
  coords: [number, number][];
  color: string;
  severity: string;
}

export interface MapWaypointPayload {
  index: number;
  lat: number;
  lon: number;
  icon: string;
  tempLabel: string;
  etaLabel: string;
  conditionLabel: string;
  severity: string;
  color: string;
  reasons: string[];
}

export interface MapStatePayload {
  segments: MapSegmentPayload[];
  waypoints: MapWaypointPayload[];
  radarTileUrl: string | null;
  radarVisible: boolean;
  radarOpacity: number;
  basemap: 'dark' | 'light';
  selectedWaypointIndex: number | null;
  focusWaypointIndex: number | null;
  fitBoundsKey: string;
  center?: [number, number];
}

export function buildRadarMapHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body, #map { width: 100%; height: 100%; background: #0b1120; overflow: hidden; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
    .leaflet-control-attribution {
      background: rgba(11, 17, 32, 0.72) !important;
      color: #94a3b8 !important;
      font-size: 10px !important;
    }
    .leaflet-control-attribution a { color: #60a5fa !important; }
    .wp-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      width: max-content;
      padding: 3px 8px;
      border-radius: 999px;
      background: rgba(15, 23, 42, 0.94);
      border: 2px solid #10b981;
      color: #f8fafc;
      font-size: 11px;
      font-weight: 800;
      white-space: nowrap;
      box-shadow: 0 3px 10px rgba(0,0,0,0.5);
      transform: translate(-50%, -50%);
      transition: transform 0.15s ease, box-shadow 0.15s ease;
    }
    .dark-basemap-tiles {
      filter: invert(100%) hue-rotate(180deg) brightness(88%) contrast(95%) saturate(80%);
    }
    .leaflet-bottom.leaflet-right {
      margin-bottom: 54px;
    }
    .wp-badge.selected {
      transform: translate(-50%, -50%) scale(1.18);
      box-shadow: 0 0 0 4px rgba(56, 189, 248, 0.45), 0 4px 14px rgba(0,0,0,0.6);
      z-index: 900 !important;
    }
    .end-pin {
      width: 26px;
      height: 26px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      font-weight: 800;
      font-size: 12px;
      border: 2.5px solid #fff;
      box-shadow: 0 3px 10px rgba(0,0,0,0.5);
      transform: translate(-50%, -50%);
    }
    .leaflet-popup-content-wrapper {
      background: #0f172a;
      color: #f8fafc;
      border: 1px solid #334155;
      border-radius: 12px;
    }
    .leaflet-popup-tip { background: #0f172a; }
    .popup-title { font-weight: 700; font-size: 13px; margin-bottom: 4px; }
    .popup-sub { font-size: 11px; color: #cbd5e1; margin-bottom: 4px; }
    .popup-reason { font-size: 11px; color: #fbbf24; margin-top: 2px; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    (function() {
      var map = L.map('map', {
        center: [39.5, -98.35],
        zoom: 4,
        zoomControl: false,
        preferCanvas: true
      });
      L.control.zoom({ position: 'bottomright' }).addTo(map);

      var darkTiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap | Radar: RainViewer',
        maxZoom: 18,
        className: 'dark-basemap-tiles'
      });
      var lightTiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap | Radar: RainViewer',
        maxZoom: 18
      });
      var currentBasemap = 'dark';
      darkTiles.addTo(map);

      var radarLayer = null;
      var currentRadarUrl = null;
      var routeGroup = L.layerGroup().addTo(map);
      var markerGroup = L.layerGroup().addTo(map);
      var markerMap = {};
      var lastFitKey = '';
      var lastFocusKey = '';

      function postBack(payload) {
        var msg = JSON.stringify(payload);
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(msg);
        } else if (window.parent && window.parent !== window) {
          window.parent.postMessage(msg, '*');
        }
      }

      function applyState(state) {
        if (!state) return;

        // Basemap toggle
        if (state.basemap && state.basemap !== currentBasemap) {
          if (state.basemap === 'light') {
            map.removeLayer(darkTiles);
            lightTiles.addTo(map);
          } else {
            map.removeLayer(lightTiles);
            darkTiles.addTo(map);
          }
          currentBasemap = state.basemap;
        }

        // Radar overlay
        if (state.radarVisible && state.radarTileUrl) {
          if (currentRadarUrl !== state.radarTileUrl || !radarLayer) {
            var nextLayer = L.tileLayer(state.radarTileUrl, {
              opacity: state.radarOpacity != null ? state.radarOpacity : 0.68,
              zIndex: 400,
              maxNativeZoom: 7,
              maxZoom: 18,
              tileSize: 256
            });
            nextLayer.addTo(map);
            if (radarLayer) {
              var oldLayer = radarLayer;
              setTimeout(function() {
                if (map.hasLayer(oldLayer)) map.removeLayer(oldLayer);
              }, 250);
            }
            radarLayer = nextLayer;
            currentRadarUrl = state.radarTileUrl;
          } else if (radarLayer) {
            radarLayer.setOpacity(state.radarOpacity != null ? state.radarOpacity : 0.68);
          }
        } else if (radarLayer) {
          map.removeLayer(radarLayer);
          radarLayer = null;
          currentRadarUrl = null;
        }

        // Route segments
        routeGroup.clearLayers();
        var allCoords = [];
        var segments = state.segments || [];
        for (var i = 0; i < segments.length; i++) {
          var seg = segments[i];
          if (!seg.coords || seg.coords.length < 2) continue;
          // Dark outline casing for readability over radar
          L.polyline(seg.coords, {
            color: '#020617',
            weight: 9,
            opacity: 0.78,
            lineCap: 'round',
            lineJoin: 'round'
          }).addTo(routeGroup);
          // Severity-colored route stroke
          L.polyline(seg.coords, {
            color: seg.color || '#10b981',
            weight: 5,
            opacity: 0.96,
            lineCap: 'round',
            lineJoin: 'round'
          }).addTo(routeGroup);
          for (var j = 0; j < seg.coords.length; j += 4) {
            allCoords.push(seg.coords[j]);
          }
        }

        // Waypoint markers
        markerGroup.clearLayers();
        markerMap = {};
        var waypoints = state.waypoints || [];
        var step = waypoints.length > 10 ? 2 : 1;

        for (var w = 0; w < waypoints.length; w++) {
          var wp = waypoints[w];
          var isStart = w === 0;
          var isEnd = w === waypoints.length - 1;
          var isSelected = state.selectedWaypointIndex === wp.index;
          var isHazard = wp.severity === 'severe' || wp.severity === 'warning';

          if (!isStart && !isEnd && !isSelected && !isHazard && w % step !== 0) {
            continue;
          }

          var icon;
          if (isStart || isEnd) {
            icon = L.divIcon({
              className: '',
              html: '<div class="end-pin" style="background:' + (isStart ? '#2563eb' : '#7c3aed') + '">' + (isStart ? 'A' : 'B') + '</div>',
              iconSize: [0, 0]
            });
          } else {
            icon = L.divIcon({
              className: '',
              html: '<div class="wp-badge ' + (isSelected ? 'selected' : '') + '" style="border-color:' + wp.color + '"><span>' + wp.icon + '</span><span>' + wp.tempLabel + '</span></div>',
              iconSize: [0, 0]
            });
          }

          var marker = L.marker([wp.lat, wp.lon], {
            icon: icon,
            zIndexOffset: isSelected ? 900 : (isHazard ? 600 : 300)
          }).addTo(markerGroup);

          var reasonsHtml = (wp.reasons || []).slice(0, 2).map(function(r) {
            return '<div class="popup-reason">&bull; ' + r + '</div>';
          }).join('');

          marker.bindPopup(
            '<div class="popup-title">' + wp.icon + ' ' + wp.conditionLabel + ' (' + wp.tempLabel + ')</div>' +
            '<div class="popup-sub">ETA: ' + wp.etaLabel + '</div>' +
            reasonsHtml
          );

          (function(idx) {
            marker.on('click', function() {
              postBack({ type: 'selectWaypoint', index: idx });
            });
          })(wp.index);

          markerMap[wp.index] = marker;
        }

        // Fit bounds when route changes
        if (state.fitBoundsKey && state.fitBoundsKey !== lastFitKey && allCoords.length >= 2) {
          lastFitKey = state.fitBoundsKey;
          var bounds = L.latLngBounds(allCoords);
          map.fitBounds(bounds, { padding: [36, 36], maxZoom: 12 });
        } else if (state.center && !lastFitKey && allCoords.length === 0) {
          map.setView(state.center, 6);
        }

        // Focus specific waypoint when clicked from timeline
        if (state.focusWaypointIndex != null) {
          var fKey = state.fitBoundsKey + '_' + state.focusWaypointIndex;
          if (fKey !== lastFocusKey) {
            lastFocusKey = fKey;
            var target = waypoints.find(function(x) { return x.index === state.focusWaypointIndex; });
            if (target) {
              map.flyTo([target.lat, target.lon], Math.max(map.getZoom(), 8), { duration: 0.55 });
              var mk = markerMap[target.index];
              if (mk) mk.openPopup();
            }
          }
        }
      }

      window.__updateStormRouteMap = applyState;

      function onMessage(event) {
        try {
          var payload = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
          if (payload && payload.type === 'updateState') {
            applyState(payload.state);
          }
        } catch (e) {}
      }

      window.addEventListener('message', onMessage);
      document.addEventListener('message', onMessage);
      postBack({ type: 'ready' });
    })();
  </script>
</body>
</html>`;
}

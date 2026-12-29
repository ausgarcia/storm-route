import { ForecastFieldOverlay, MapLayerMode } from '../types/weather';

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
  layerMode: MapLayerMode;
  forecastField: ForecastFieldOverlay | null;
  radarOpacity: number;
  basemap: 'dark' | 'light';
  selectedWaypointIndex: number | null;
  focusWaypointIndex: number | null;
  fitBoundsKey: string;
  center?: [number, number];
  pinDropTarget?: 'origin' | 'destination' | null;
  draftOrigin?: [number, number] | null;
  draftDestination?: [number, number] | null;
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

      // Explicit z-index panes so weather overlays ALWAYS sit underneath route lines & markers
      map.createPane('forecastPane');
      map.getPane('forecastPane').style.zIndex = '340';
      map.getPane('forecastPane').style.pointerEvents = 'none';

      map.createPane('radarPane');
      map.getPane('radarPane').style.zIndex = '350';
      map.getPane('radarPane').style.pointerEvents = 'none';

      map.createPane('routePane');
      map.getPane('routePane').style.zIndex = '450';
      var routeRenderer = L.canvas({ pane: 'routePane' });

      var radarLayer = null;
      var currentRadarUrl = null;
      var forecastLayer = null;
      var lastForecastKey = '';
      var routeGroup = L.layerGroup().addTo(map);
      var markerGroup = L.layerGroup().addTo(map);
      var draftPinGroup = L.layerGroup().addTo(map);
      var markerMap = {};
      var lastFitKey = '';
      var lastFocusKey = '';
      var hasCenteredOnUser = false;
      var userInteracted = false;
      var activePinDropTarget = null;

      map.on('zoomstart dragstart', function() {
        userInteracted = true;
      });

      map.on('click', function(e) {
        if (!activePinDropTarget || !e || !e.latlng) return;
        postBack({ type: 'mapClick', lat: e.latlng.lat, lon: e.latlng.lng });
      });

      function lerp(a, b, t) { return a + (b - a) * t; }
      function smoothstep(t) { return t * t * (3 - 2 * t); }

      function sampleColor(v) {
        if (v <= 0.06) return [0, 0, 0, 0];
        var stops = [
          [0.06, 16, 185, 129, 0],
          [0.20, 34, 197, 94, 130],
          [0.38, 234, 179, 8, 175],
          [0.60, 249, 115, 22, 205],
          [0.82, 239, 68, 68, 225],
          [1.00, 232, 121, 249, 235]
        ];
        for (var i = 0; i < stops.length - 1; i++) {
          var s0 = stops[i], s1 = stops[i + 1];
          if (v >= s0[0] && v <= s1[0]) {
            var t = (v - s0[0]) / (s1[0] - s0[0]);
            return [
              Math.round(lerp(s0[1], s1[1], t)),
              Math.round(lerp(s0[2], s1[2], t)),
              Math.round(lerp(s0[3], s1[3], t)),
              Math.round(lerp(s0[4], s1[4], t))
            ];
          }
        }
        return [232, 121, 249, 235];
      }

      function renderForecastCanvasUrl(field) {
        var W = 128, H = 128;
        var canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        var ctx = canvas.getContext('2d');
        var img = ctx.createImageData(W, H);
        var data = img.data;
        var rows = field.rows;
        var cols = field.cols;
        var vals = field.values;

        for (var y = 0; y < H; y++) {
          // Canvas y=0 is north (row = rows-1), y=H-1 is south (row = 0)
          var vNorm = 1 - y / (H - 1);
          var rFloat = vNorm * (rows - 1);
          var r0 = Math.floor(rFloat);
          var r1 = Math.min(rows - 1, r0 + 1);
          var tr = smoothstep(rFloat - r0);

          // Soft edge feather so the field blends seamlessly into the map
          var fadeY = Math.min(1, Math.min(vNorm, 1 - vNorm) / 0.14);
          fadeY = smoothstep(Math.max(0, fadeY));

          for (var x = 0; x < W; x++) {
            var uNorm = x / (W - 1);
            var cFloat = uNorm * (cols - 1);
            var c0 = Math.floor(cFloat);
            var c1 = Math.min(cols - 1, c0 + 1);
            var tc = smoothstep(cFloat - c0);

            var fadeX = Math.min(1, Math.min(uNorm, 1 - uNorm) / 0.14);
            fadeX = smoothstep(Math.max(0, fadeX));

            var v00 = vals[r0 * cols + c0] || 0;
            var v10 = vals[r0 * cols + c1] || 0;
            var v01 = vals[r1 * cols + c0] || 0;
            var v11 = vals[r1 * cols + c1] || 0;

            var top = lerp(v00, v10, tc);
            var bot = lerp(v01, v11, tc);
            var val = lerp(top, bot, tr);

            var rgba = sampleColor(val);
            var p = (y * W + x) * 4;
            data[p] = rgba[0];
            data[p + 1] = rgba[1];
            data[p + 2] = rgba[2];
            data[p + 3] = Math.round(rgba[3] * fadeX * fadeY);
          }
        }
        ctx.putImageData(img, 0, 0);
        return canvas.toDataURL('image/png');
      }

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

        var layerMode = state.layerMode || 'radar';

        // Live RainViewer Radar overlay
        if (layerMode === 'radar' && state.radarTileUrl) {
          if (currentRadarUrl !== state.radarTileUrl || !radarLayer) {
            var nextLayer = L.tileLayer(state.radarTileUrl, {
              pane: 'radarPane',
              opacity: state.radarOpacity != null ? state.radarOpacity : 0.68,
              zIndex: 350,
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

        // Forecast Gradient Field overlay (time-synced to chosen departure time)
        if (layerMode === 'gradient' && state.forecastField && state.forecastField.values && state.forecastField.values.length > 0) {
          var field = state.forecastField;
          var fKey = JSON.stringify(field.bounds) + '|' + field.values.join(',');
          if (fKey !== lastForecastKey || !forecastLayer) {
            lastForecastKey = fKey;
            var dataUrl = renderForecastCanvasUrl(field);
            if (forecastLayer) {
              map.removeLayer(forecastLayer);
            }
            forecastLayer = L.imageOverlay(dataUrl, field.bounds, {
              pane: 'forecastPane',
              opacity: 0.78,
              interactive: false
            }).addTo(map);
          }
        } else if (forecastLayer) {
          map.removeLayer(forecastLayer);
          forecastLayer = null;
          lastForecastKey = '';
        }

        // Route segments
        routeGroup.clearLayers();
        var allCoords = [];
        var segments = state.segments || [];
        for (var i = 0; i < segments.length; i++) {
          var seg = segments[i];
          if (!seg.coords || seg.coords.length < 2) continue;
          // Dark outline casing for readability over radar/forecast field
          L.polyline(seg.coords, {
            renderer: routeRenderer,
            pane: 'routePane',
            color: '#020617',
            weight: 10,
            opacity: 0.88,
            lineCap: 'round',
            lineJoin: 'round'
          }).addTo(routeGroup);
          // Severity-colored route stroke
          L.polyline(seg.coords, {
            renderer: routeRenderer,
            pane: 'routePane',
            color: seg.color || '#10b981',
            weight: 5.5,
            opacity: 1,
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

        // Pin-drop mode cursor & draft A/B pins before route is calculated
        activePinDropTarget = state.pinDropTarget || null;
        map.getContainer().style.cursor = activePinDropTarget ? 'crosshair' : '';
        draftPinGroup.clearLayers();
        if (waypoints.length === 0 || activePinDropTarget) {
          if (state.draftOrigin && state.draftOrigin.length === 2) {
            L.marker(state.draftOrigin, {
              interactive: false,
              zIndexOffset: 950,
              icon: L.divIcon({
                className: '',
                html: '<div class="end-pin" style="background:#2563eb">A</div>',
                iconSize: [0, 0]
              })
            }).addTo(draftPinGroup);
          }
          if (state.draftDestination && state.draftDestination.length === 2) {
            L.marker(state.draftDestination, {
              interactive: false,
              zIndexOffset: 950,
              icon: L.divIcon({
                className: '',
                html: '<div class="end-pin" style="background:#7c3aed">B</div>',
                iconSize: [0, 0]
              })
            }).addTo(draftPinGroup);
          }
        }

        // Fit bounds when route changes
        if (state.fitBoundsKey && state.fitBoundsKey !== lastFitKey && allCoords.length >= 2) {
          lastFitKey = state.fitBoundsKey;
          hasCenteredOnUser = true;
          var bounds = L.latLngBounds(allCoords);
          map.fitBounds(bounds, { padding: [36, 36], maxZoom: 12 });
        } else if (state.center && !hasCenteredOnUser && !userInteracted && !lastFitKey && allCoords.length === 0) {
          hasCenteredOnUser = true;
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

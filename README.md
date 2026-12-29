<p align="center">
  <img src="assets/icon.png" alt="StormRoute" width="96" />
</p>

<h1 align="center">StormRoute</h1>

<p align="center">
  Global weather-aware route planning, live precipitation radar, and departure advisor built with Expo (Android + Web).
</p>

<p align="center">
  <a href="https://github.com/ausgarcia/storm-route/releases/latest">
    <img src="https://img.shields.io/github/v/release/ausgarcia/storm-route?label=release" alt="Latest Release" />
  </a>
  <a href="https://github.com/ausgarcia/storm-route/releases">
    <img src="https://img.shields.io/badge/Android-APK%20Releases-3DDC84?logo=android&logoColor=white" alt="Android APK Releases" />
  </a>
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/license-MIT-blue" alt="License" />
  </a>
</p>

<p align="center">
  <img src="docs/store/feature-graphic.png" alt="StormRoute — Outsmart storms on every drive with live radar and smarter departures" width="100%" />
</p>

## Google Play Store Showcase

<p align="center">
  <img src="docs/store/phone-1.png" alt="Beat Storms Before You Drive — Departure Advisor" width="210" />
  <img src="docs/store/phone-2.png" alt="Live Precipitation Radar — Full-Screen RainViewer Map" width="210" />
  <img src="docs/store/phone-3.png" alt="Clear Go-or-Wait Verdicts — Forecast Field" width="210" />
  <img src="docs/store/phone-4.png" alt="Plan Any Drive Worldwide — Global Routing" width="210" />
</p>

## Desktop View

<p align="center">
  <img src="docs/screenshots/desktop.png" alt="StormRoute desktop view" width="100%" />
</p>

## Features in Release (`v1.0.3`)

- **Weather-Aware Route Planning**: Evaluates up to 3 OSRM driving route alternatives globally, sampling waypoints along each corridor and scoring segments for rain, snow, freezing precipitation, fog, visibility, and crosswind gusts via Open-Meteo (no API keys required).
- **Forecast Field & Live Radar Map**: Interactive Leaflet map with dark/light OSM basemaps, animated global RainViewer radar/nowcast tiles, a 5x5 regional Forecast Field storm-intensity overlay synced to your departure time, vertical severity key, and waypoint temperature/condition pills.
- **Post-Storm Road Hazard Modeling**: Estimates lingering snowpack and refreeze/black-ice risk using a dynamic road-clearing decay curve weighted by road class (interstate, primary, local), regional readiness, temperature melt, and daytime solar boost.
- **Departure Window Advisor**: Shifts departure times (`Now` through `+12h`) against already-fetched hourly series to highlight lower-risk departure windows with an interactive hour-by-hour risk bar and prominent recommendation banner.
- **US Severe Weather Alerts**: Automatically surfaces official NOAA/NWS active weather alerts along US route segments.
- **Flexible Location Input**: Global place autocomplete (Photon with Nominatim and Open-Meteo Geocoding fallbacks), GPS current location, interactive Drop Pin on Map, preset routes, and imperial/metric unit switching.
- **Android Home-Screen Widgets**:
  - **StormRoute Commute**: Pin any analyzed route to track hazard severity and safer departure windows from the home screen.
  - **StormRoute Local Alert**: Device-GPS-tied immediate-area Forecast Field mini-map with Leave Now / Wait guidance and hazard reasons, re-rendered immediately on app launch/resume.

## Features in Prerelease

There are currently no prereleases or unreleased features ahead of `v1.0.3` (the latest prerelease tag, `v0.4.0-alpha.1`, preceded `v1.0.0` and all of its features are included in `v1.0.3`). Check [Releases](https://github.com/ausgarcia/storm-route/releases) for future alpha/beta builds and Android APKs.

## Tech Stack

- **App Framework**: Expo (~58), React Native (0.88), React (19), TypeScript
- **Mapping & Widgets**: Leaflet (via WebView on native / iframe on web), `react-native-android-widget`, `expo-location`, `@react-native-async-storage/async-storage`
- **Data Sources** (free, no API keys): OSRM (routing), Open-Meteo (hourly weather & geocoding fallback), RainViewer (global radar & nowcast), Photon / Nominatim (geocoding), NOAA/NWS (US severe weather alerts)
- **Testing & CI**: Vitest, TypeScript (`tsc --noEmit`), GitHub Actions Android APK release workflow (`.github/workflows/release-apk.yml`)

## Getting Started

### Prerequisites

- Node.js 22+ and npm

### Install & Run

```bash
npm ci
```

```bash
# Run web app locally
npm run web

# Run on Android (requires Android SDK / emulator or device)
npm run android

# Run on iOS (macOS with Xcode)
npm run ios
```

### Checks

```bash
npm run typecheck
npm test
```

### Android APK Releases

Prebuilt `arm64-v8a` Android APKs are published automatically on [GitHub Releases](https://github.com/ausgarcia/storm-route/releases) whenever a `v*` tag is pushed.

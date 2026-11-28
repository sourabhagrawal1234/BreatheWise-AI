import axios from 'axios';
import { computeFreshness, formatPollutantValue, resolveAqiResult, slugifyCity } from './aqiRules.js';
import { validateAndNormalizeUnit } from './unitRegistry.js';
import { sha256Hex } from '../../utils/crypto.js';

export const DEFAULT_INDIAN_CITIES = [
  { city: 'New Delhi', state: 'Delhi', latitude: 28.6139, longitude: 77.209 },
  { city: 'Gwalior', state: 'Madhya Pradesh', latitude: 26.2183, longitude: 78.1828 },
  { city: 'Indore', state: 'Madhya Pradesh', latitude: 22.7196, longitude: 75.8577 },
  { city: 'Morena', state: 'Madhya Pradesh', latitude: 26.4997, longitude: 77.9949 },
  { city: 'Bhopal', state: 'Madhya Pradesh', latitude: 23.2599, longitude: 77.4126 },
  { city: 'Jabalpur', state: 'Madhya Pradesh', latitude: 23.1815, longitude: 79.9864 },
  { city: 'Ujjain', state: 'Madhya Pradesh', latitude: 23.1765, longitude: 75.7885 },
  { city: 'Mumbai', state: 'Maharashtra', latitude: 19.076, longitude: 72.8777 },
  { city: 'Bengaluru', state: 'Karnataka', latitude: 12.9716, longitude: 77.5946 },
  { city: 'Pune', state: 'Maharashtra', latitude: 18.5204, longitude: 73.8567 },
  { city: 'Jaipur', state: 'Rajasthan', latitude: 26.9124, longitude: 75.7873 },
  { city: 'Lucknow', state: 'Uttar Pradesh', latitude: 26.8467, longitude: 80.9462 },
  { city: 'Agra', state: 'Uttar Pradesh', latitude: 27.1767, longitude: 78.0081 },
  { city: 'Chennai', state: 'Tamil Nadu', latitude: 13.0827, longitude: 80.2707 },
  { city: 'Hyderabad', state: 'Telangana', latitude: 17.385, longitude: 78.4867 },
  { city: 'Kolkata', state: 'West Bengal', latitude: 22.5726, longitude: 88.3639 },
];

const providerStats = {
  provider: 'open-meteo',
  label: 'Open-Meteo Air Quality (Supplementary)',
  lastAttemptAt: null,
  lastSuccessAt: null,
  lastError: null,
  totalRequests: 0,
  failedRequests: 0,
};

export function getOpenMeteoAirStatus() {
  return {
    ...providerStats,
    configured: true,
  };
}

export async function resolveCityCoordinates(cityQuery) {
  const clean = String(cityQuery || '').trim();
  if (!clean) return DEFAULT_INDIAN_CITIES.slice(0, 6);

  const localMatches = DEFAULT_INDIAN_CITIES.filter(
    (c) =>
      c.city.toLowerCase().includes(clean.toLowerCase()) ||
      clean.toLowerCase().includes(c.city.toLowerCase())
  );
  if (localMatches.length > 0) return localMatches;

  try {
    const geoRes = await axios.get('https://geocoding-api.open-meteo.com/v1/search', {
      params: { name: clean, count: 1, language: 'en', format: 'json' },
      timeout: 6000,
    });
    const first = geoRes.data?.results?.[0];
    if (first) {
      return [
        {
          city: first.name,
          state: first.admin1 || '',
          country: first.country || 'India',
          latitude: first.latitude,
          longitude: first.longitude,
        },
      ];
    }
  } catch {
    return [];
  }
  return [];
}

export async function fetchOpenMeteoAirObservations({ city = '', thresholds = {} } = {}) {
  const targets = await resolveCityCoordinates(city);
  if (targets.length === 0) {
    return {
      configured: true,
      provider: 'open-meteo',
      stations: [],
      measurements: [],
      error: null,
    };
  }

  providerStats.totalRequests += 1;
  providerStats.lastAttemptAt = new Date().toISOString();

  const stations = [];
  const measurements = [];

  try {
    await Promise.all(targets.map(async (loc) => {
      const res = await axios.get('https://air-quality-api.open-meteo.com/v1/air-quality', {
        params: {
          latitude: loc.latitude,
          longitude: loc.longitude,
          current: 'pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone',
          hourly: 'pm2_5,pm10',
          past_days: 1,
          forecast_days: 1,
          timezone: 'GMT',
        },
        timeout: 8000,
      });

      const current = res.data?.current;
      if (!current) return;

      const currentUnits = res.data?.current_units || {};
      const hourlyUnits = res.data?.hourly_units || {};
      const gridLat = Number.isFinite(Number(res.data?.latitude))
        ? Number(res.data.latitude)
        : loc.latitude;
      const gridLon = Number.isFinite(Number(res.data?.longitude))
        ? Number(res.data.longitude)
        : loc.longitude;
      const elevationMeters = Number.isFinite(Number(res.data?.elevation))
        ? Number(res.data.elevation)
        : null;

      const modelType = 'ECMWF CAMS Global Forecast / Model-Analysis';
      const spatialResolution = 'Approximately 0.4° / 45 km spatial resolution';
      const temporalResolution =
        current.interval === 3600
          ? '1-hourly current step (3-hourly stored trend series; CAMS Global ~0.4°)'
          : 'Hourly model step';
      const sourceId = slugifyCity(`${loc.city}-open-meteo`);
      const stationKey = `open-meteo:${sourceId}`;
      const forecastValidTime = new Date(`${current.time}Z`);
      const fetchTime = new Date();
      const freshness = computeFreshness(forecastValidTime, thresholds, { isModelled: true, provider: 'open-meteo' });

      const rawSpecs = [
        { pollutant: 'PM2.5', value: current.pm2_5, unit: currentUnits.pm2_5, display: 'PM2.5' },
        { pollutant: 'PM10', value: current.pm10, unit: currentUnits.pm10, display: 'PM10' },
        { pollutant: 'NO2', value: current.nitrogen_dioxide, unit: currentUnits.nitrogen_dioxide, display: 'NO₂' },
        { pollutant: 'SO2', value: current.sulphur_dioxide, unit: currentUnits.sulphur_dioxide, display: 'SO₂' },
        { pollutant: 'CO', value: current.carbon_monoxide, unit: currentUnits.carbon_monoxide, display: 'CO' },
        { pollutant: 'O3', value: current.ozone, unit: currentUnits.ozone, display: 'O₃' },
      ];
      const meteoFlags = new Set(['Official AQI unavailable for modelled CAMS atmospheric estimates']);
      const pollutants = [];
      for (const p of rawSpecs) {
        const isMissing = p.value === null || p.value === undefined || String(p.value).trim() === '';
        const rawVal = isMissing ? NaN : Number(p.value);
        if (!Number.isFinite(rawVal) || rawVal < 0) {
          meteoFlags.add(`Missing or invalid ${p.pollutant} value in Open-Meteo response`);
          continue;
        }
        const unitMeta = validateAndNormalizeUnit({
          provider: 'open-meteo',
          pollutant: p.pollutant,
          sourceUnit: p.unit,
          rawValue: rawVal,
        });
        const formatted = formatPollutantValue(rawVal);
        pollutants.push({
          pollutant: p.pollutant,
          value: formatted,
          unit: unitMeta.unit,
          originalValue: rawVal,
          originalUnit: unitMeta.originalUnit,
          parameterDisplayName: p.display,
          unitVerified: unitMeta.unitVerified,
          unitConverted: unitMeta.unitConverted,
          unitSource: unitMeta.unitSource,
          conversionNote: unitMeta.conversionNote,
          qualityFlag: unitMeta.qualityFlag,
          min: null,
          max: null,
          avg: formatted,
        });
      }

      const aqiResult = resolveAqiResult({
        officialAqi: null,
        pollutants,
        provider: 'open-meteo',
        observationTime: forecastValidTime,
        dataSource: 'CAMS Modelled Estimate',
      });

      const attribution =
        'Open-Meteo / CAMS Global — Modelled atmospheric estimate (Approximately 0.4° / 45 km spatial resolution; NOT ground monitoring station observations or official CPCB AQI)';

      stations.push({
        stationKey,
        provider: 'open-meteo',
        sourceId,
        upstreamProviderName: 'Open-Meteo / CAMS Global',
        name: `${loc.city} Modelled Grid (${gridLat.toFixed(2)}°, ${gridLon.toFixed(2)}°)`,
        city: loc.city,
        citySlug: slugifyCity(loc.city),
        state: loc.state || '',
        country: loc.country || 'India',
        coordinates: { latitude: gridLat, longitude: gridLon },
        availableSensors: pollutants.map((p) => p.pollutant),
        attribution,
        dataCategory: 'modelled_atmospheric_estimate',
        modelType,
        spatialResolution,
        temporalResolution,
        elevationMeters,
        lastMeasurementAt: forecastValidTime,
        lastFetchedAt: fetchTime,
      });

      measurements.push({
        stationKey,
        provider: 'open-meteo',
        sourceId,
        upstreamProviderName: 'Open-Meteo / CAMS Global',
        stationName: `${loc.city} Modelled Grid (${gridLat.toFixed(2)}°, ${gridLon.toFixed(2)}°)`,
        city: loc.city,
        state: loc.state || '',
        coordinates: { latitude: gridLat, longitude: gridLon },
        officialAqi: null, // Strictly NEVER compute fake CPCB AQI from Open-Meteo model estimates
        aqiCategory: 'Unavailable',
        aqiResult,
        predominantPollutant: '',
        pollutants,
        measurementTime: forecastValidTime,
        forecastValidTime,
        temporalResolution,
        fetchTime,
        observedAt: forecastValidTime,
        fetchedAt: fetchTime,
        source: 'CAMS Modelled Estimate',
        freshness,
        freshnessStatus: freshness,
        dataCategory: 'modelled_atmospheric_estimate',
        measurementStatus: 'modelled_forecast',
        modelType,
        spatialResolution,
        elevationMeters,
        attribution,
        dataQualityStatus: pollutants.length > 0 ? 'verified' : 'partial',
        qualityFlags: [...meteoFlags],
        rawHash: sha256Hex(`${stationKey}:${forecastValidTime.toISOString()}`),
      });

      // Also persist recent past-24h 3-hourly series preserving exact API units
      const hourlyTimes = res.data?.hourly?.time || [];
      const hourlyPm25 = res.data?.hourly?.pm2_5 || [];
      const hourlyPm10 = res.data?.hourly?.pm10 || [];
      const nowMs = Date.now();
      for (let i = 0; i < hourlyTimes.length; i += 3) {
        const t = new Date(`${hourlyTimes[i]}Z`);
        if (
          Number.isNaN(t.getTime()) ||
          t.getTime() === forecastValidTime.getTime() ||
          t.getTime() > nowMs ||
          nowMs - t.getTime() > 24 * 3600000
        ) {
          continue;
        }
        const rawPm25 = hourlyPm25[i];
        const rawPm10 = hourlyPm10[i];
        const pm25 = rawPm25 === null || rawPm25 === undefined || rawPm25 === '' ? NaN : Number(rawPm25);
        const pm10 = rawPm10 === null || rawPm10 === undefined || rawPm10 === '' ? NaN : Number(rawPm10);
        if (!Number.isFinite(pm25) && !Number.isFinite(pm10)) continue;

        const hPollutants = [];
        if (Number.isFinite(pm25) && pm25 >= 0) {
          const f = formatPollutantValue(pm25);
          hPollutants.push({
            pollutant: 'PM2.5',
            value: f,
            unit: hourlyUnits.pm2_5 || 'Unit not provided by source',
            originalValue: pm25,
            originalUnit: hourlyUnits.pm2_5 || 'Unit not provided by source',
          });
        }
        if (Number.isFinite(pm10) && pm10 >= 0) {
          const f = formatPollutantValue(pm10);
          hPollutants.push({
            pollutant: 'PM10',
            value: f,
            unit: hourlyUnits.pm10 || 'Unit not provided by source',
            originalValue: pm10,
            originalUnit: hourlyUnits.pm10 || 'Unit not provided by source',
          });
        }

        const hFresh = computeFreshness(t, thresholds, { isModelled: true, provider: 'open-meteo' });
        measurements.push({
          stationKey,
          provider: 'open-meteo',
          sourceId,
          upstreamProviderName: 'Open-Meteo / CAMS Global',
          stationName: `${loc.city} Modelled Grid (${gridLat.toFixed(2)}°, ${gridLon.toFixed(2)}°)`,
          city: loc.city,
          state: loc.state || '',
          coordinates: { latitude: gridLat, longitude: gridLon },
          officialAqi: null,
          aqiCategory: 'Unavailable',
          aqiResult,
          pollutants: hPollutants,
          measurementTime: t,
          forecastValidTime: t,
          temporalResolution: '3-hourly temporal resolution',
          fetchTime,
          observedAt: t,
          fetchedAt: fetchTime,
          source: 'CAMS Modelled Estimate',
          freshness: hFresh,
          freshnessStatus: hFresh,
          dataCategory: 'modelled_atmospheric_estimate',
          measurementStatus: 'modelled_forecast',
          modelType,
          spatialResolution,
          elevationMeters,
          attribution,
          dataQualityStatus: 'verified',
          rawHash: sha256Hex(`${stationKey}:${t.toISOString()}`),
        });
      }
    }));

    providerStats.lastSuccessAt = new Date().toISOString();
    providerStats.lastError = null;
    return {
      configured: true,
      provider: 'open-meteo',
      stations,
      measurements,
      error: null,
    };
  } catch (err) {
    providerStats.failedRequests += 1;
    providerStats.lastError = err.message;
    return {
      configured: true,
      provider: 'open-meteo',
      stations: [],
      measurements: [],
      error: err.message,
    };
  }
}

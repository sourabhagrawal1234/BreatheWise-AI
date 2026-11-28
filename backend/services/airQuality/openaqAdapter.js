import axios from 'axios';
import { env } from '../../config/env.js';
import { computeFreshness, formatPollutantValue, resolveAqiResult, slugifyCity } from './aqiRules.js';
import { MISSING_UNIT_LABEL, normalizePollutantCode, validateAndNormalizeUnit } from './unitRegistry.js';
import { sha256Hex } from '../../utils/crypto.js';

const OPENAQ_BASE_URL = 'https://api.openaq.org/v3';
const LOCATION_CACHE_TTL_MS = 180 * 1000;
const locationCache = new Map();

const METEOROLOGY_PARAMS = new Set([
  'TEMPERATURE',
  'RELATIVEHUMIDITY',
  'HUMIDITY',
  'WIND_SPEED',
  'WIND_DIRECTION',
  'PRESSURE',
  'SOLAR_RADIATION',
  'RAINFALL',
]);

function extractOpenAqCityName(loc, requestedCity = '') {
  if (loc.locality && String(loc.locality).trim()) {
    return String(loc.locality).trim();
  }
  const rawName = String(loc.name || '').trim();
  const commaDash = rawName.match(/,\s*([^,-]+?)\s*-/);
  if (commaDash && commaDash[1]) {
    return commaDash[1].trim();
  }
  const cleanRequested = String(requestedCity || '').trim();
  if (cleanRequested) {
    const terms = getCityMatchTerms(cleanRequested);
    if (terms.some((term) => rawName.toLowerCase().includes(term))) {
      return cleanRequested;
    }
  }
  const parts = rawName.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return parts[parts.length - 1];
  }
  return rawName || 'Unknown';
}

const CITY_ALIASES = {
  bengaluru: ['bengaluru', 'bangalore'],
  bangalore: ['bengaluru', 'bangalore'],
  mumbai: ['mumbai', 'bombay'],
  delhi: ['delhi', 'new delhi'],
  'new delhi': ['new delhi', 'delhi'],
  gurugram: ['gurugram', 'gurgaon'],
  gurgaon: ['gurugram', 'gurgaon'],
  kolkata: ['kolkata', 'calcutta'],
  chennai: ['chennai', 'madras'],
  thiruvananthapuram: ['thiruvananthapuram', 'trivandrum'],
};

const providerStats = {
  provider: 'openaq',
  label: 'OpenAQ API v3',
  lastAttemptAt: null,
  lastSuccessAt: null,
  lastError: null,
  totalRequests: 0,
  failedRequests: 0,
};

export function getOpenAqProviderStatus() {
  return {
    ...providerStats,
    configured: Boolean(env.openaqApiKey),
    baseUrl: OPENAQ_BASE_URL,
  };
}

export function clearOpenAqCache() {
  locationCache.clear();
}

function getHeaders() {
  return {
    'X-API-Key': env.openaqApiKey,
    Accept: 'application/json',
  };
}

function getCityMatchTerms(city) {
  const lower = String(city || '').trim().toLowerCase();
  if (!lower) return [];
  return CITY_ALIASES[lower] || [lower];
}

function matchesLocationCity(loc, cityTerms) {
  if (!cityTerms.length) return true;
  const hay = `${loc.locality || ''} ${loc.name || ''}`.toLowerCase();
  return cityTerms.some((term) => hay.includes(term));
}

async function mapWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length);
  let cursor = 0;

  async function runNext() {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const workers = Array.from({ length: Math.min(concurrency, Math.max(items.length, 1)) }, () =>
    runNext()
  );
  await Promise.all(workers);
  return results;
}

function formatOpenAqError(err) {
  const status = err.response?.status;
  if (status === 401 || status === 403) {
    return 'OpenAQ API authentication failed (check OPENAQ_API_KEY)';
  }
  if (status === 404) {
    return 'OpenAQ endpoint or location was not found (404).';
  }
  if (status === 429) {
    return 'OpenAQ API rate limit reached (429). Please retry shortly.';
  }
  if (err.code === 'ECONNABORTED' || /timeout/i.test(err.message || '')) {
    return 'OpenAQ API request timed out.';
  }
  return err.response?.data?.message || err.message || 'OpenAQ request failed';
}

export async function fetchOpenAqLocations({
  city = '',
  country = 'IN',
  coordinates = '',
  radiusMeters = 25000,
  limit = 100,
  page = 1,
  maxPages = 5,
  thresholds = {},
  bypassCache = false,
} = {}) {
  if (!env.openaqApiKey) {
    return {
      configured: false,
      provider: 'openaq',
      stations: [],
      measurements: [],
      error: 'OPENAQ_API_KEY is not configured.',
    };
  }

  providerStats.totalRequests += 1;
  providerStats.lastAttemptAt = new Date().toISOString();

  try {
    const cityTerms = getCityMatchTerms(city);
    const perPage = Math.min(Number(limit) || 100, 100);
    const startPage = Math.max(Number(page) || 1, 1);
    const pageBudget = coordinates ? 1 : cityTerms.length > 0 ? Math.max(maxPages, 1) : 1;

    const dedupedLocations = new Map();

    const fetchPageRange = async ({ useCoords, budget }) => {
      for (let p = startPage; p < startPage + budget; p += 1) {
        const params = {
          limit: perPage,
          page: p,
        };
        if (useCoords) {
          params.coordinates = useCoords;
          params.radius = Math.min(Number(radiusMeters) || 25000, 25000);
        } else if (country) {
          params.iso = country;
        }

        const cacheKey = JSON.stringify(params);
        const cached = !bypassCache ? locationCache.get(cacheKey) : null;
        let results;
        if (cached && Date.now() - cached.at < LOCATION_CACHE_TTL_MS && env.nodeEnv !== 'test') {
          results = cached.results;
        } else {
          const locRes = await axios.get(`${OPENAQ_BASE_URL}/locations`, {
            headers: getHeaders(),
            params,
            timeout: 8000,
          });
          results = Array.isArray(locRes.data?.results) ? locRes.data.results : [];
          if (env.nodeEnv !== 'test') {
            locationCache.set(cacheKey, { at: Date.now(), results });
          }
        }

        for (const loc of results) {
          if (loc?.id !== undefined && matchesLocationCity(loc, cityTerms)) {
            dedupedLocations.set(String(loc.id), loc);
          }
        }

        if (results.length < perPage || dedupedLocations.size >= 25) {
          break;
        }
      }
    };

    await fetchPageRange({ useCoords: coordinates, budget: pageBudget });

    // If coordinate-radius query found no city match, fall back to country-wide pagination
    if (coordinates && dedupedLocations.size === 0 && cityTerms.length > 0 && env.nodeEnv !== 'test') {
      await fetchPageRange({ useCoords: '', budget: Math.max(maxPages, 1) });
    }

    providerStats.lastSuccessAt = new Date().toISOString();
    providerStats.lastError = null;

    const targetLocations = [...dedupedLocations.values()].slice(0, 20);
    const stations = [];
    const measurements = [];
    const seenMeasurementKeys = new Set();

    await mapWithConcurrency(targetLocations, 8, async (loc) => {
      const sourceId = String(loc.id);
      const stationKey = `openaq:${sourceId}`;
      const cityName = extractOpenAqCityName(loc, city);
      const sensors = Array.isArray(loc.sensors) ? loc.sensors : [];
      const sensorMap = new Map(sensors.map((s) => [s.id, s]));

      let latestResData = [];
      let latestFetchFailed = false;
      try {
        const latestRes = await axios.get(`${OPENAQ_BASE_URL}/locations/${sourceId}/latest`, {
          headers: getHeaders(),
          timeout: 4500,
        });
        latestResData = Array.isArray(latestRes.data?.results) ? latestRes.data.results : [];
      } catch {
        latestFetchFailed = true;
        latestResData = [];
      }

      const pollutantMap = new Map();
      const qualityFlags = new Set(['Official AQI unavailable for raw OpenAQ sensor stream']);
      if (latestFetchFailed) {
        qualityFlags.add('OpenAQ /latest request failed or timed out for this station');
      } else if (latestResData.length === 0) {
        qualityFlags.add('OpenAQ /latest endpoint returned no active sensor readings');
      }
      let invalidCount = 0;
      let latestTimestamp = loc.datetimeLast?.utc ? new Date(loc.datetimeLast.utc) : null;
      let latestLocalStr = loc.datetimeLast?.local ? String(loc.datetimeLast.local) : '';

      for (const reading of latestResData) {
        const sensor = sensorMap.get(reading.sensorsId);
        const paramName = sensor?.parameter?.name?.toUpperCase() || 'UNKNOWN';
        if (METEOROLOGY_PARAMS.has(paramName)) continue;

        // Preserve exact unit reported by OpenAQ sensor metadata (never assume ppb or µg/m³ if missing)
        const rawUnit = sensor?.parameter?.units ? String(sensor.parameter.units).trim() : '';
        const isMissingVal =
          reading.value === null || reading.value === undefined || String(reading.value).trim() === '';
        const rawVal = isMissingVal ? NaN : Number(reading.value);
        const normalizedCode = normalizePollutantCode(paramName);
        if (!Number.isFinite(rawVal) || rawVal < 0 || rawVal > 100000) {
          invalidCount += 1;
          qualityFlags.add(
            `Abnormal/invalid ${normalizedCode} reading excluded (value=${reading.value}, sensor #${reading.sensorsId || sensor?.id || 'unknown'})`
          );
          continue;
        }
        if (!rawUnit || rawUnit === MISSING_UNIT_LABEL || rawUnit === 'Unit unavailable') {
          qualityFlags.add(`Unit metadata omitted by OpenAQ for ${normalizedCode}`);
        }
        const formattedVal = formatPollutantValue(rawVal);
        const unitMeta = validateAndNormalizeUnit({
          provider: 'openaq',
          pollutant: normalizedCode,
          sourceUnit: rawUnit,
          rawValue: rawVal,
        });
        const readingTime = reading.datetime?.utc ? new Date(reading.datetime.utc) : null;
        const readingMs = readingTime && !Number.isNaN(readingTime.getTime()) ? readingTime.getTime() : 0;

        if (readingMs && (!latestTimestamp || readingTime > latestTimestamp)) {
          latestTimestamp = readingTime;
          if (reading.datetime?.local) {
            latestLocalStr = String(reading.datetime.local);
          }
        }

        const prev = pollutantMap.get(normalizedCode);
        if (
          !prev ||
          readingMs > prev._readingMs ||
          (readingMs === prev._readingMs &&
            /µg\/m³|μg\/m³|mg\/m³/i.test(unitMeta.unit) &&
            !/µg\/m³|μg\/m³|mg\/m³/i.test(prev.unit))
        ) {
          pollutantMap.set(normalizedCode, {
            pollutant: normalizedCode,
            value: formattedVal,
            unit: unitMeta.unit,
            originalValue: rawVal,
            originalUnit: unitMeta.originalUnit,
            sensorId: String(reading.sensorsId || sensor?.id || ''),
            parameterDisplayName: sensor?.parameter?.displayName || normalizedCode,
            unitVerified: unitMeta.unitVerified,
            unitConverted: unitMeta.unitConverted,
            unitSource: unitMeta.unitSource,
            conversionNote: unitMeta.conversionNote,
            qualityFlag: unitMeta.qualityFlag,
            min: null,
            max: null,
            avg: formattedVal,
            _readingMs: readingMs,
          });
        }
      }

      const pollutants = [...pollutantMap.values()].map(({ _readingMs, ...clean }) => clean);
      const upstreamProviderName = loc.provider?.name || '';
      const stationOwnerName = loc.owner?.name || '';
      const fetchTime = new Date();

      const lat = loc.coordinates?.latitude;
      const lon = loc.coordinates?.longitude;
      const stationObj = {
        stationKey,
        provider: 'openaq',
        sourceId,
        locationId: sourceId,
        upstreamProviderName,
        stationOwnerName,
        name: loc.name || `OpenAQ Station ${sourceId}`,
        city: cityName,
        citySlug: slugifyCity(cityName),
        state: loc.country?.name || '',
        country: loc.country?.code || country || 'IN',
        coordinates: {
          latitude: Number.isFinite(Number(lat)) ? Number(lat) : null,
          longitude: Number.isFinite(Number(lon)) ? Number(lon) : null,
        },
        availableSensors: sensors.map((s) => s.parameter?.name?.toUpperCase()).filter(Boolean),
        attribution: `OpenAQ API v3${
          stationOwnerName || upstreamProviderName
            ? ` (${[stationOwnerName, upstreamProviderName].filter(Boolean).join(' via ')})`
            : ''
        } — Ground monitoring sensor observations; not official CPCB composite AQI`,
        dataCategory: 'ground_sensor_station',
        modelType: '',
        spatialResolution: 'Point ground monitoring sensor',
        temporalResolution: 'Latest reported sensor interval',
        lastMeasurementAt: latestTimestamp && !Number.isNaN(latestTimestamp.getTime()) ? latestTimestamp : null,
        lastFetchedAt: fetchTime,
      };
      stations.push(stationObj);

      if (latestTimestamp && !Number.isNaN(latestTimestamp.getTime())) {
        const dedupeKey = `${stationKey}:${latestTimestamp.toISOString()}`;
        if (!seenMeasurementKeys.has(dedupeKey)) {
          seenMeasurementKeys.add(dedupeKey);
          const freshness = computeFreshness(latestTimestamp, thresholds, { provider: 'openaq' });
          const aqiResult = resolveAqiResult({
            officialAqi: null,
            pollutants,
            provider: 'openaq',
            observationTime: latestTimestamp,
            dataSource: 'OpenAQ Ground Sensor',
          });
          measurements.push({
            stationKey,
            provider: 'openaq',
            sourceId,
            locationId: sourceId,
            upstreamProviderName,
            stationOwnerName,
            stationName: stationObj.name,
            city: stationObj.city,
            state: stationObj.state,
            coordinates: stationObj.coordinates,
            officialAqi: null, // Strictly NEVER convert/fake raw OpenAQ concentrations as official CPCB AQI
            aqiCategory: 'Unavailable',
            aqiResult,
            predominantPollutant: '',
            pollutants,
            measurementTime: latestTimestamp,
            measurementTimeLocal: latestLocalStr,
            forecastValidTime: null,
            fetchTime,
            observedAt: latestTimestamp,
            fetchedAt: fetchTime,
            source: 'OpenAQ Ground Sensor',
            freshness,
            freshnessStatus: freshness,
            dataCategory: 'ground_sensor_station',
            measurementStatus: 'observed_ground',
            modelType: '',
            spatialResolution: 'Point ground monitoring sensor',
            temporalResolution: 'Latest reported sensor interval',
            attribution: stationObj.attribution,
            dataQualityStatus:
              pollutants.length === 0
                ? 'partial'
                : invalidCount > 0
                  ? 'partial'
                  : freshness === 'Stale'
                    ? 'stale'
                    : 'verified',
            qualityFlags: [...qualityFlags],
            rawHash: sha256Hex(`${dedupeKey}:${JSON.stringify(pollutants)}`),
          });
        }
      }
    });

    return {
      configured: true,
      provider: 'openaq',
      stations,
      measurements,
      error: null,
    };
  } catch (err) {
    providerStats.failedRequests += 1;
    providerStats.lastError = formatOpenAqError(err);
    return {
      configured: true,
      provider: 'openaq',
      stations: [],
      measurements: [],
      error: providerStats.lastError,
    };
  }
}

export async function fetchOpenAqSensorHistory(sensorId, limit = 48) {
  if (!env.openaqApiKey || !sensorId) {
    return { configured: Boolean(env.openaqApiKey), results: [], error: 'OpenAQ key or sensorId missing' };
  }
  try {
    const res = await axios.get(`${OPENAQ_BASE_URL}/sensors/${sensorId}/measurements`, {
      headers: getHeaders(),
      params: { limit },
      timeout: 10000,
    });
    return {
      configured: true,
      results: Array.isArray(res.data?.results) ? res.data.results : [],
      error: null,
    };
  } catch (err) {
    return {
      configured: true,
      results: [],
      error: formatOpenAqError(err),
    };
  }
}

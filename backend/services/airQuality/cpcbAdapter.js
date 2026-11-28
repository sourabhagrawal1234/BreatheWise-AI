import axios from 'axios';
import { env } from '../../config/env.js';
import {
  classifyCpcbAqi,
  computeFreshness,
  formatPollutantValue,
  resolveAqiResult,
  slugifyCity,
} from './aqiRules.js';
import { normalizePollutantCode, validateAndNormalizeUnit } from './unitRegistry.js';
import { sha256Hex } from '../../utils/crypto.js';

const providerStats = {
  provider: 'cpcb',
  label: 'CPCB / data.gov.in',
  lastAttemptAt: null,
  lastSuccessAt: null,
  lastError: null,
  totalRequests: 0,
  failedRequests: 0,
  schemaVerified: false,
};

export function getCpcbProviderStatus() {
  return {
    ...providerStats,
    configured: Boolean(env.dataGovInApiKey),
    resourceId: env.cpcbResourceId,
  };
}

/**
 * Parse Indian CPCB timestamps cleanly using documented Asia/Kolkata (+05:30)
 * when timezone designator is omitted.
 */
export function parseCpcbTimestamp(rawDateStr) {
  if (!rawDateStr) return null;
  const trimmed = String(rawDateStr).trim();

  // DD-MM-YYYY HH:mm:ss or DD/MM/YYYY HH:mm:ss (India IST +05:30)
  const ddmmyyyy = trimmed.match(
    /^(\d{2})[-/](\d{2})[-/](\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/
  );
  if (ddmmyyyy) {
    const [, dd, mm, yyyy, hh, min, ss = '00'] = ddmmyyyy;
    const parsed = new Date(`${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}+05:30`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  // YYYY-MM-DD HH:mm:ss without timezone -> interpret as IST (+05:30)
  const yyyymmdd = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?$/
  );
  if (yyyymmdd) {
    const [, yyyy, mm, dd, hh, min, ss = '00'] = yyyymmdd;
    const parsed = new Date(`${yyyy}-${mm}-${dd}T${hh}:${min}:${ss}+05:30`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  // Explicit ISO with Z or ±HH:MM offset
  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

function parseFiniteMetric(raw, maxLimit = 10000) {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed || /^na$/i.test(trimmed) || /^null$/i.test(trimmed)) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || num > maxLimit) {
    return NaN; // explicit impossible value signal
  }
  return num;
}

function formatCpcbError(err) {
  const status = err.response?.status;
  if (status === 401 || status === 403) {
    return 'data.gov.in API authentication failed (check DATA_GOV_IN_API_KEY).';
  }
  if (status === 404) {
    return 'CPCB resource ID not found on data.gov.in (404).';
  }
  if (status === 429) {
    return 'data.gov.in API rate limit reached (429).';
  }
  if (err.code === 'ECONNABORTED' || /timeout/i.test(err.message || '')) {
    return 'data.gov.in CPCB API request timed out.';
  }
  return err.response?.data?.message || err.message || 'CPCB request failed';
}

function normalizeFilterText(str) {
  const cleaned = String(str || '').replace(/_/g, ' ').trim();
  if (/^new\s+delhi$/i.test(cleaned)) return 'Delhi';
  return cleaned;
}

export async function fetchCpcbObservations({
  city = '',
  state = '',
  limit = 100,
  offset = 0,
  maxPages = 5,
  thresholds = {},
} = {}) {
  if (!env.dataGovInApiKey) {
    return {
      configured: false,
      provider: 'cpcb',
      stations: [],
      measurements: [],
      error: 'DATA_GOV_IN_API_KEY is not configured.',
    };
  }

  providerStats.totalRequests += 1;
  providerStats.lastAttemptAt = new Date().toISOString();

  const url = `https://api.data.gov.in/resource/${env.cpcbResourceId}`;
  const cleanCity = normalizeFilterText(city);
  const cleanState = normalizeFilterText(state);
  const pageLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
  const initialOffset = Math.max(Number(offset) || 0, 0);
  const pageCap = Math.max(Number(maxPages) || 1, 1);

  try {
    const allRecords = [];
    let currentOffset = initialOffset;
    let totalAvailable = null;
    let pagesFetched = 0;

    for (let pageIdx = 0; pageIdx < pageCap; pageIdx += 1) {
      const params = {
        'api-key': env.dataGovInApiKey,
        format: 'json',
        limit: pageLimit,
        offset: currentOffset,
      };
      if (cleanCity) params['filters[city]'] = cleanCity;
      if (cleanState) params['filters[state]'] = cleanState;

      const response = await axios.get(url, { params, timeout: 12000 });
      if (!response.data || !Array.isArray(response.data.records)) {
        providerStats.schemaVerified = false;
        throw new Error('Unexpected CPCB schema: response.data.records array missing.');
      }

      const pageRecords = response.data.records;
      pagesFetched += 1;
      if (totalAvailable === null && Number.isFinite(Number(response.data.total))) {
        totalAvailable = Number(response.data.total);
      }

      providerStats.schemaVerified = Boolean(
        providerStats.schemaVerified || response.data?.field || pageRecords.length > 0
      );
      allRecords.push(...pageRecords);

      const nextOffset = currentOffset + pageRecords.length;
      if (
        pageRecords.length === 0 ||
        pageRecords.length < pageLimit ||
        (totalAvailable !== null && nextOffset >= totalAvailable)
      ) {
        break;
      }
      currentOffset = nextOffset;
    }

    providerStats.lastSuccessAt = new Date().toISOString();
    providerStats.lastError = null;

    const filteredRecords = allRecords.filter((row) => {
      if (cleanCity && !String(row.city || '').toLowerCase().includes(cleanCity.toLowerCase())) {
        return false;
      }
      if (cleanState && !String(row.state || '').toLowerCase().includes(cleanState.toLowerCase())) {
        return false;
      }
      return true;
    });

    const grouped = new Map();

    for (const row of filteredRecords) {
      const stationName = String(row.station || '').trim();
      const rowCity = String(row.city || cleanCity || '').trim();
      if (!stationName || !rowCity) continue;

      const rowState = String(row.state || cleanState || '').trim();
      const rowCountry = String(row.country || 'India').trim();
      const sourceId = slugifyCity(`${rowCity}-${stationName}`);
      const stationKey = `cpcb:${sourceId}`;
      const measurementTime = parseCpcbTimestamp(row.last_update);

      if (!grouped.has(stationKey)) {
        const lat = row.latitude !== undefined && row.latitude !== '' ? Number(row.latitude) : null;
        const lon = row.longitude !== undefined && row.longitude !== '' ? Number(row.longitude) : null;
        const rawAqi = parseFiniteMetric(row.aqi, 999);
        const validAqi = rawAqi !== null && !Number.isNaN(rawAqi) ? rawAqi : null;
        const qualityFlags = new Set();
        if (Number.isNaN(rawAqi)) {
          qualityFlags.add(`Invalid CPCB AQI value rejected (${row.aqi})`);
        } else if (validAqi === null) {
          qualityFlags.add('Official AQI unavailable in CPCB API response');
        }
        if (!measurementTime) {
          qualityFlags.add('Missing or invalid observation timestamp');
        }

        grouped.set(stationKey, {
          stationKey,
          provider: 'cpcb',
          sourceId,
          locationId: sourceId,
          upstreamProviderName: 'CPCB / data.gov.in',
          stationOwnerName: stationName.includes('MPPCB')
            ? 'Madhya Pradesh Pollution Control Board'
            : 'CPCB / State PCB',
          stationName,
          city: rowCity,
          citySlug: slugifyCity(rowCity),
          state: rowState,
          country: rowCountry,
          coordinates: {
            latitude: Number.isFinite(lat) ? lat : null,
            longitude: Number.isFinite(lon) ? lon : null,
          },
          officialAqi: validAqi,
          hasInvalidMetrics: Number.isNaN(rawAqi),
          qualityFlags,
          predominantPollutant: row.predominant_parameter || '',
          pollutantMap: new Map(),
          measurementTime,
          measurementTimeLocal: row.last_update ? String(row.last_update).trim() : '',
          fetchTime: new Date(),
          attribution: `Central Pollution Control Board (CPCB) via data.gov.in (resource ${env.cpcbResourceId})`,
        });
      }

      const entry = grouped.get(stationKey);
      const pollutant = normalizePollutantCode(row.pollutant_id);
      if (pollutant === 'UNKNOWN') continue;

      // Live resource 3b01bcb8 uses avg_value / min_value / max_value; also support legacy pollutant_* keys
      const rawAvg = row.avg_value !== undefined ? row.avg_value : row.pollutant_avg;
      const rawMin = row.min_value !== undefined ? row.min_value : row.pollutant_min;
      const rawMax = row.max_value !== undefined ? row.max_value : row.pollutant_max;

      const avgVal = parseFiniteMetric(rawAvg, 50000);
      const minVal = parseFiniteMetric(rawMin, 50000);
      const maxVal = parseFiniteMetric(rawMax, 50000);

      if (Number.isNaN(avgVal) || Number.isNaN(minVal) || Number.isNaN(maxVal)) {
        entry.hasInvalidMetrics = true;
        entry.qualityFlags.add(
          `Abnormal/invalid reading rejected for ${pollutant} (avg=${rawAvg ?? 'null'}, min=${rawMin ?? 'null'}, max=${rawMax ?? 'null'})`
        );
      } else if (avgVal === null) {
        entry.hasInvalidMetrics = true;
        entry.qualityFlags.add(`Missing avg_value for ${pollutant}`);
      } else {
        const unitMeta = validateAndNormalizeUnit({
          provider: 'cpcb',
          pollutant,
          sourceUnit: row.pollutant_unit,
          rawValue: avgVal,
        });
        if (!unitMeta.unitVerified) {
          entry.qualityFlags.add('Pollutant unit metadata omitted by CPCB data.gov.in response');
        }
        const formattedAvg = formatPollutantValue(avgVal);
        const formattedMin = minVal !== null ? formatPollutantValue(minVal) : null;
        const formattedMax = maxVal !== null ? formatPollutantValue(maxVal) : null;
        let rangeFlag = '';
        if (
          (formattedMin !== null && formattedMin > formattedAvg) ||
          (formattedMax !== null && formattedAvg > formattedMax) ||
          (formattedMin !== null && formattedMax !== null && formattedMin > formattedMax)
        ) {
          rangeFlag = `Inconsistent bounds (min=${formattedMin}, avg=${formattedAvg}, max=${formattedMax})`;
          entry.qualityFlags.add(`${pollutant}: ${rangeFlag}`);
        }

        if (!entry.pollutantMap.has(pollutant)) {
          entry.pollutantMap.set(pollutant, {
            pollutant,
            value: formattedAvg,
            unit: unitMeta.unit,
            originalValue: avgVal,
            originalUnit: unitMeta.originalUnit,
            parameterDisplayName: String(row.pollutant_id || pollutant).trim(),
            unitVerified: unitMeta.unitVerified,
            unitConverted: unitMeta.unitConverted,
            unitSource: unitMeta.unitSource,
            conversionNote: unitMeta.conversionNote,
            qualityFlag: rangeFlag || unitMeta.qualityFlag,
            min: formattedMin,
            max: formattedMax,
            avg: formattedAvg,
          });
        }
      }

      if (measurementTime && (!entry.measurementTime || measurementTime > entry.measurementTime)) {
        entry.measurementTime = measurementTime;
        entry.measurementTimeLocal = row.last_update ? String(row.last_update).trim() : '';
      }
    }

    const measurements = [];
    const stations = [];

    for (const item of grouped.values()) {
      const pollutants = [...item.pollutantMap.values()];
      const hasValidMeasurement =
        Boolean(item.measurementTime) && (pollutants.length > 0 || item.officialAqi !== null);

      const aqiInfo = classifyCpcbAqi(item.officialAqi);
      const freshness = hasValidMeasurement
        ? computeFreshness(item.measurementTime, thresholds, { provider: 'cpcb' })
        : 'Unavailable';

      stations.push({
        stationKey: item.stationKey,
        provider: 'cpcb',
        sourceId: item.sourceId,
        locationId: item.locationId,
        upstreamProviderName: item.upstreamProviderName,
        stationOwnerName: item.stationOwnerName,
        name: item.stationName,
        city: item.city,
        citySlug: item.citySlug,
        state: item.state,
        country: item.country,
        coordinates: item.coordinates,
        availableSensors: pollutants.map((p) => p.pollutant),
        attribution: item.attribution,
        dataCategory: 'official_aqi_station',
        modelType: '',
        spatialResolution: 'Fixed CPCB ground monitoring station',
        temporalResolution: 'CPCB hourly / 24h rolling reporting window',
        lastMeasurementAt: hasValidMeasurement ? item.measurementTime : null,
        lastFetchedAt: item.fetchTime,
      });

      // Strictly do NOT treat metadata-only station responses as valid measurements
      if (hasValidMeasurement) {
        const { hasInvalidMetrics, pollutantMap, qualityFlags, ...cleanItem } = item;
        const verifiedMassUnitsCount = pollutants.filter((p) => p.unitVerified).length;
        const aqiResult = resolveAqiResult({
          officialAqi: item.officialAqi,
          predominantPollutant: item.predominantPollutant,
          pollutants,
          provider: 'cpcb',
          averagingVerified: verifiedMassUnitsCount >= 3,
          observationTime: item.measurementTime,
          dataSource: 'CPCB Ground Station',
        });

        measurements.push({
          ...cleanItem,
          pollutants,
          aqiCategory: aqiInfo.category,
          aqiResult,
          predominantPollutant: item.predominantPollutant || aqiResult.dominantPollutant || '',
          freshness,
          freshnessStatus: freshness,
          source: 'CPCB Ground Station',
          observedAt: item.measurementTime,
          fetchedAt: item.fetchTime,
          dataCategory: 'official_aqi_station',
          measurementStatus: 'observed_official',
          forecastValidTime: null,
          modelType: '',
          spatialResolution: 'Fixed CPCB ground monitoring station',
          temporalResolution: 'CPCB hourly / 24h rolling reporting window',
          dataQualityStatus: hasInvalidMetrics
            ? 'partial'
            : freshness === 'Stale'
              ? 'stale'
              : pollutants.length > 0
                ? 'verified'
                : 'partial',
          qualityFlags: [...qualityFlags],
          rawHash: sha256Hex(
            `${item.stationKey}:${item.measurementTime.toISOString()}:${JSON.stringify(pollutants)}`
          ),
        });
      }
    }

    return {
      configured: true,
      provider: 'cpcb',
      totalRecords: totalAvailable ?? allRecords.length,
      pagesFetched,
      stations,
      measurements,
      error: null,
    };
  } catch (err) {
    providerStats.failedRequests += 1;
    providerStats.lastError = formatCpcbError(err);
    return {
      configured: true,
      provider: 'cpcb',
      stations: [],
      measurements: [],
      error: providerStats.lastError,
    };
  }
}

import mongoose from 'mongoose';
import { MonitoringStation } from '../../models/MonitoringStation.js';
import { AirQualityMeasurement } from '../../models/AirQualityMeasurement.js';
import { ApiSyncLog } from '../../models/ApiSyncLog.js';
import { SystemSetting } from '../../models/SystemSetting.js';
import { fetchCpcbObservations, getCpcbProviderStatus } from './cpcbAdapter.js';
import { fetchOpenAqLocations, getOpenAqProviderStatus } from './openaqAdapter.js';
import {
  fetchOpenMeteoAirObservations,
  getOpenMeteoAirStatus,
  resolveCityCoordinates,
} from './openMeteoAirAdapter.js';
import { fetchWeatherContext } from './openMeteoAdapter.js';
import { isMissingUnitLabel, MISSING_UNIT_LABEL } from './unitRegistry.js';
import { env } from '../../config/env.js';
import { buildSafeRegExp } from '../../utils/regex.js';
import {
  classifyCpcbAqi,
  computeFreshnessDetails,
  formatPollutantValue,
  resolveAqiResult,
  resolveSourceThresholds,
  slugifyCity,
} from './aqiRules.js';

async function getThresholds() {
  let dbThresholds = {};
  try {
    const setting = await SystemSetting.findOne({ key: 'global' }).lean();
    dbThresholds = setting?.freshnessThresholds || {};
  } catch {
    dbThresholds = {};
  }

  const cpcbDefaults = resolveSourceThresholds('cpcb');
  const openaqDefaults = resolveSourceThresholds('openaq');
  const meteoDefaults = resolveSourceThresholds('open-meteo');

  // Preserve source-specific defaults unless Admin/SystemSetting customized thresholds away from stock globals
  const isCustomFresh = dbThresholds.freshMinutes && dbThresholds.freshMinutes !== 90;
  return {
    freshMinutes: env.freshnessFreshMinutes || dbThresholds.freshMinutes || 90,
    delayedMinutes: dbThresholds.delayedMinutes ?? env.freshnessDelayedMinutes ?? 360,
    staleMinutes: dbThresholds.staleMinutes ?? env.freshnessStaleMinutes ?? 1440,
    byProvider: {
      cpcb: {
        freshMinutes: isCustomFresh ? dbThresholds.freshMinutes : cpcbDefaults.freshMinutes,
        delayedMinutes: dbThresholds.delayedMinutes ?? cpcbDefaults.delayedMinutes,
        staleMinutes: dbThresholds.staleMinutes ?? cpcbDefaults.staleMinutes,
      },
      openaq: {
        freshMinutes: isCustomFresh ? dbThresholds.freshMinutes : openaqDefaults.freshMinutes,
        delayedMinutes: dbThresholds.delayedMinutes ?? openaqDefaults.delayedMinutes,
        staleMinutes: dbThresholds.staleMinutes ?? openaqDefaults.staleMinutes,
      },
      'open-meteo': {
        freshMinutes: isCustomFresh ? dbThresholds.freshMinutes : meteoDefaults.freshMinutes,
        delayedMinutes: dbThresholds.delayedMinutes ?? meteoDefaults.delayedMinutes,
        staleMinutes: dbThresholds.staleMinutes ?? meteoDefaults.staleMinutes,
      },
    },
  };
}

/**
 * Upsert unique monitoring stations and return a lookup map from stationKey to Mongo _id.
 */
async function upsertMonitoringStations(stations = []) {
  const uniqueStationsMap = new Map();
  for (const st of stations) {
    if (st?.stationKey) uniqueStationsMap.set(st.stationKey, st);
  }
  const uniqueStations = [...uniqueStationsMap.values()];
  const stationIdMap = new Map();
  if (uniqueStations.length === 0) return stationIdMap;

  await MonitoringStation.bulkWrite(
    uniqueStations.map((st) => ({
      updateOne: {
        filter: { stationKey: st.stationKey },
        update: {
          $set: {
            provider: st.provider,
            sourceId: st.sourceId,
            locationId: st.locationId || st.sourceId || '',
            upstreamProviderName: st.upstreamProviderName || '',
            stationOwnerName: st.stationOwnerName || '',
            name: st.name,
            city: st.city,
            citySlug: st.citySlug || slugifyCity(st.city),
            state: st.state || '',
            country: st.country || 'IN',
            coordinates: st.coordinates,
            availableSensors: st.availableSensors || [],
            attribution: st.attribution,
            dataCategory:
              st.dataCategory ||
              (st.provider === 'open-meteo'
                ? 'modelled_atmospheric_estimate'
                : st.provider === 'cpcb'
                  ? 'official_aqi_station'
                  : 'ground_sensor_station'),
            modelType: st.modelType || '',
            spatialResolution: st.spatialResolution || '',
            temporalResolution: st.temporalResolution || '',
            elevationMeters: st.elevationMeters ?? null,
            lastMeasurementAt: st.lastMeasurementAt,
            lastFetchedAt: st.lastFetchedAt || new Date(),
          },
        },
        upsert: true,
      },
    })),
    { ordered: false }
  );

  const savedStations = await MonitoringStation.find(
    { stationKey: { $in: uniqueStations.map((s) => s.stationKey) } },
    { _id: 1, stationKey: 1 }
  ).lean();
  for (const doc of savedStations) {
    stationIdMap.set(doc.stationKey, doc._id);
  }
  return stationIdMap;
}

/**
 * Deduplicate and upsert station measurements without overwriting existing pollutant readings with empty arrays.
 */
async function upsertStationMeasurements(measurements = [], stationIdMap = new Map()) {
  const dedupedMeasurements = new Map();
  for (const m of measurements) {
    if (!m?.stationKey || !m?.measurementTime) continue;
    dedupedMeasurements.set(`${m.stationKey}:${new Date(m.measurementTime).toISOString()}`, m);
  }

  const allMeasurements = [...dedupedMeasurements.values()];
  if (allMeasurements.length === 0) return;

  // Never overwrite existing verified pollutants with an empty pollutant array when a transient /latest cycle fails
  const emptyCandidates = allMeasurements.filter(
    (m) => !Array.isArray(m.pollutants) || m.pollutants.length === 0
  );
  const preserveSet = new Set();
  if (emptyCandidates.length > 0) {
    const existingWithPollutants = await AirQualityMeasurement.find(
      {
        $or: emptyCandidates.map((m) => ({
          stationKey: m.stationKey,
          measurementTime: m.measurementTime,
        })),
        'pollutants.0': { $exists: true },
      },
      { stationKey: 1, measurementTime: 1 }
    ).lean();
    for (const doc of existingWithPollutants) {
      preserveSet.add(`${doc.stationKey}:${new Date(doc.measurementTime).toISOString()}`);
    }
  }

  const measurementOps = [];
  for (const m of allMeasurements) {
    const dedupeKey = `${m.stationKey}:${new Date(m.measurementTime).toISOString()}`;
    if ((!Array.isArray(m.pollutants) || m.pollutants.length === 0) && preserveSet.has(dedupeKey)) {
      continue;
    }
    const stationRef = stationIdMap.get(m.stationKey) || null;
    measurementOps.push({
      updateOne: {
        filter: {
          stationKey: m.stationKey,
          measurementTime: m.measurementTime,
        },
        update: {
          $set: {
            ...m,
            stationRef,
            observedAt: m.observedAt || m.measurementTime,
            fetchedAt: m.fetchedAt || m.fetchTime || new Date(),
            freshnessStatus: m.freshnessStatus || m.freshness || 'Unavailable',
          },
        },
        upsert: true,
      },
    });
  }

  if (measurementOps.length > 0) {
    await AirQualityMeasurement.bulkWrite(measurementOps, { ordered: false });
  }
}

async function persistStationsAndMeasurements(stations = [], measurements = []) {
  const stationIdMap = await upsertMonitoringStations(stations);
  await upsertStationMeasurements(measurements, stationIdMap);
}

export async function syncDefaultOpenMeteoCities() {
  const thresholds = await getThresholds();
  const res = await fetchOpenMeteoAirObservations({ city: '', thresholds });
  if (res.stations.length > 0) {
    await persistStationsAndMeasurements(res.stations, res.measurements);
  }
  return res;
}

function buildSourceMeta(station, latest, freshnessDetails) {
  const provider = station.provider;
  if (provider === 'open-meteo') {
    return {
      dataProvider: 'Open-Meteo / CAMS Global',
      sourceBadgeLabel: 'CAMS Modelled Estimate',
      dataTypeLabel: 'Modelled Atmospheric Estimate',
      isModelled: true,
      isGroundObservation: false,
      measurementStatus: latest ? 'modelled_forecast' : 'unavailable',
      measurementStatusLabel: freshnessDetails?.modelRecency || (latest ? 'Current Model Run' : 'Unavailable'),
      modelType:
        station.modelType ||
        latest?.modelType ||
        'ECMWF CAMS Global Forecast / Model-Analysis',
      spatialResolution:
        station.spatialResolution ||
        latest?.spatialResolution ||
        'Approximately 0.4° / 45 km spatial resolution',
      temporalResolution:
        station.temporalResolution ||
        latest?.temporalResolution ||
        '1-hourly current step (3-hourly series)',
      elevationMeters: latest?.elevationMeters ?? station.elevationMeters ?? null,
      fetchedTimestamp: latest?.fetchTime || station.lastFetchedAt || null,
      forecastValidTimestamp: latest?.forecastValidTime || latest?.measurementTime || null,
      officialAqiStatus: 'Official AQI unavailable',
    };
  }
  if (provider === 'openaq') {
    return {
      dataProvider: 'OpenAQ v3',
      sourceBadgeLabel: 'OpenAQ Ground Sensor',
      dataTypeLabel: 'Ground Monitoring Sensor Observation',
      isModelled: false,
      isGroundObservation: true,
      locationId: latest?.locationId || station.locationId || station.sourceId,
      upstreamProviderName: latest?.upstreamProviderName || station.upstreamProviderName || '',
      stationOwnerName: latest?.stationOwnerName || station.stationOwnerName || '',
      measurementStatus: latest ? 'observed_ground' : 'unavailable',
      measurementStatusLabel: latest ? 'Measured Ground Observation' : 'Unavailable',
      modelType: null,
      spatialResolution: station.spatialResolution || 'Point ground monitoring sensor',
      temporalResolution: latest?.temporalResolution || station.temporalResolution || 'Latest reported sensor interval',
      elevationMeters: latest?.elevationMeters ?? station.elevationMeters ?? null,
      fetchedTimestamp: latest?.fetchTime || station.lastFetchedAt || null,
      forecastValidTimestamp: null,
      observationLocalTimestamp: latest?.measurementTimeLocal || '',
      officialAqiStatus: 'Official AQI unavailable',
    };
  }
  return {
    dataProvider: 'CPCB / data.gov.in',
    sourceBadgeLabel: 'CPCB Ground Station',
    dataTypeLabel: 'Official Indian AQI Station',
    isModelled: false,
    isGroundObservation: true,
    locationId: latest?.locationId || station.locationId || station.sourceId || '',
    upstreamProviderName: latest?.upstreamProviderName || station.upstreamProviderName || 'CPCB / data.gov.in',
    stationOwnerName: latest?.stationOwnerName || station.stationOwnerName || '',
    measurementStatus: latest ? 'observed_official' : 'unavailable',
    measurementStatusLabel: latest ? 'Official Station Measurement' : 'Unavailable',
    modelType: null,
    spatialResolution: station.spatialResolution || 'Fixed ground monitoring station',
    temporalResolution: latest?.temporalResolution || station.temporalResolution || 'Station reporting window',
    elevationMeters: latest?.elevationMeters ?? station.elevationMeters ?? null,
    fetchedTimestamp: latest?.fetchTime || station.lastFetchedAt || null,
    forecastValidTimestamp: null,
    officialAqiStatus:
      latest?.officialAqi !== null && latest?.officialAqi !== undefined
        ? 'Official CPCB AQI'
        : 'Official AQI unavailable',
  };
}

function enrichStationEntry(station, latest, thresholds, dataOrigin = 'cached_database') {
  const isModelled = station.provider === 'open-meteo';
  const freshnessDetails = computeFreshnessDetails(
    latest?.forecastValidTime || latest?.measurementTime,
    thresholds,
    { isModelled, provider: station.provider }
  );
  const aqiMeta = classifyCpcbAqi(latest?.officialAqi ?? null);
  const sourceMeta = buildSourceMeta(station, latest, freshnessDetails);
  const normalizedPollutants = (latest?.pollutants || []).map((p) => {
    const formatted = formatPollutantValue(p.value);
    const missingUnit = isMissingUnitLabel(p.unit);
    return {
      ...p,
      value: formatted !== null ? formatted : p.value,
      unit: missingUnit ? MISSING_UNIT_LABEL : p.unit,
      unitVerified: missingUnit ? false : Boolean(p.unitVerified),
      originalValue: p.originalValue ?? p.value,
      originalUnit: isMissingUnitLabel(p.originalUnit || p.unit)
        ? MISSING_UNIT_LABEL
        : p.originalUnit || p.unit,
      unitSource: p.unitSource || sourceMeta.dataProvider,
    };
  });

  const resolvedAqiResult =
    latest?.aqiResult?.aqiSourceType
      ? latest.aqiResult
      : resolveAqiResult({
          officialAqi: latest?.officialAqi ?? null,
          predominantPollutant: latest?.predominantPollutant || '',
          pollutants: normalizedPollutants,
          provider: station.provider,
          averagingVerified: station.provider === 'cpcb' && normalizedPollutants.every((p) => p.unitVerified),
          observationTime: latest?.measurementTime || null,
          dataSource: sourceMeta.sourceBadgeLabel,
        });

  return {
    station,
    sourceMeta,
    dataOrigin,
    latestMeasurement: latest
      ? {
          ...latest,
          pollutants: normalizedPollutants,
          aqiResult: resolvedAqiResult,
          source: latest.source || sourceMeta.sourceBadgeLabel,
          observedAt: latest.observedAt || latest.forecastValidTime || latest.measurementTime || null,
          fetchedAt: latest.fetchedAt || latest.fetchTime || null,
          freshness: freshnessDetails.status,
          freshnessStatus: freshnessDetails.status,
          freshnessDetails,
          aqiDetails: aqiMeta,
          measurementStatus: latest.measurementStatus || sourceMeta.measurementStatus,
        }
      : null,
  };
}

const inFlightSearches = new Map();
const recentCitySyncMap = new Map();
const RECENT_SYNC_TTL_MS = 10 * 60 * 1000;

function clearRecentSyncForTest() {
  recentCitySyncMap.clear();
}

export async function searchAirQuality({
  city = '',
  state = '',
  provider = 'all',
  refresh = false,
  forceRefresh = false,
} = {}) {
  const doRefresh = Boolean(refresh || forceRefresh);
  const flightKey = `${provider}:${String(city).trim().toLowerCase()}:${String(state).trim().toLowerCase()}:${doRefresh}`;
  if (env.nodeEnv !== 'test' && inFlightSearches.has(flightKey)) {
    return inFlightSearches.get(flightKey);
  }
  const runPromise = executeSearchAirQuality({ city, state, provider, refresh: doRefresh });
  if (env.nodeEnv !== 'test') {
    inFlightSearches.set(flightKey, runPromise);
  }
  try {
    return await runPromise;
  } finally {
    inFlightSearches.delete(flightKey);
  }
}

async function executeSearchAirQuality({ city = '', state = '', provider = 'all', refresh = false } = {}) {
  const thresholds = await getThresholds();
  const providerNotices = [];
  const syncedStationKeys = new Set();
  const liveProvidersOk = new Set();

  const cleanCity = String(city || '').trim();
  const cleanState = String(state || '').trim();
  const syncCacheKey = `${provider}:${cleanCity.toLowerCase()}:${cleanState.toLowerCase()}`;

  let shouldRunLiveSync = refresh;
  if (!shouldRunLiveSync && (cleanCity || cleanState)) {
    const recentMem = env.nodeEnv !== 'test' ? recentCitySyncMap.get(syncCacheKey) : null;
    if (recentMem && Date.now() - recentMem < RECENT_SYNC_TTL_MS) {
      shouldRunLiveSync = false;
    } else {
      // Cached-first: return existing DB stations when present; only auto-sync when 0 matching stations exist
      const cacheProbe = { isVisible: true };
      if (cleanCity) {
        const variants = /^new\s+delhi$/i.test(cleanCity) ? [cleanCity, 'Delhi'] : [cleanCity];
        cacheProbe.$or = variants.map((c) => ({ citySlug: slugifyCity(c) }));
      }
      if (cleanState) {
        cacheProbe.state = buildSafeRegExp(cleanState, { exact: true });
      }
      if (provider && provider !== 'all') {
        cacheProbe.provider = provider;
      }
      const hasCachedStation = await MonitoringStation.exists(cacheProbe);
      shouldRunLiveSync = !hasCachedStation;
    }
  }

  if (shouldRunLiveSync) {
    let shouldFetchOpenMeteo =
      (provider === 'open-meteo' || (provider === 'all' && refresh)) && env.nodeEnv !== 'test';

    if (!shouldFetchOpenMeteo && city && provider === 'all' && env.nodeEnv !== 'test') {
      const existingMatch = await MonitoringStation.countDocuments({
        isVisible: true,
        $or: [
          { city: buildSafeRegExp(city) },
          { citySlug: slugifyCity(city) },
        ],
      });
      if (existingMatch === 0) {
        shouldFetchOpenMeteo = true;
      }
    }

    let resolvedCoordsStr = '';
    if (city && (provider === 'all' || provider === 'openaq') && env.nodeEnv !== 'test') {
      const resolved = await resolveCityCoordinates(city);
      if (resolved?.[0]?.latitude !== undefined && resolved?.[0]?.longitude !== undefined) {
        resolvedCoordsStr = `${resolved[0].latitude},${resolved[0].longitude}`;
      }
    }

    const tasks = [];
    if (provider === 'all' || provider === 'cpcb') {
      tasks.push(fetchCpcbObservations({ city, state, limit: 100, thresholds }));
    }
    if (provider === 'all' || provider === 'openaq') {
      tasks.push(
        fetchOpenAqLocations({
          city,
          country: 'IN',
          coordinates: resolvedCoordsStr,
          limit: 100,
          maxPages: 5,
          thresholds,
          bypassCache: false,
        })
      );
    }
    if (shouldFetchOpenMeteo) {
      tasks.push(fetchOpenMeteoAirObservations({ city, thresholds }));
    }

    const syncStarted = Date.now();
    const results = await Promise.all(tasks);
    const syncDurationMs = Date.now() - syncStarted;
    const allStations = [];
    const allMeasurements = [];
    const syncLogDocs = [];

    for (const res of results) {
      if (!res.configured) {
        providerNotices.push({
          provider: res.provider,
          status: 'not_configured',
          message: res.error,
        });
      } else if (res.error) {
        providerNotices.push({
          provider: res.provider,
          status: 'error',
          message: res.error,
        });
      } else {
        providerNotices.push({
          provider: res.provider,
          status: 'ok',
          count: res.measurements.length,
        });
        liveProvidersOk.add(res.provider);
        for (const st of res.stations || []) {
          if (st?.stationKey) syncedStationKeys.add(st.stationKey);
        }
        allStations.push(...(res.stations || []));
        allMeasurements.push(...(res.measurements || []));
      }

      syncLogDocs.push({
        provider: res.provider,
        city,
        state,
        status: !res.configured
          ? 'not_configured'
          : res.error
            ? /429|rate limit/i.test(res.error)
              ? 'rate_limited'
              : 'error'
            : 'ok',
        recordsReceived: res.totalRecords ?? res.measurements?.length ?? 0,
        stationsUpserted: res.stations?.length ?? 0,
        measurementsStored: res.measurements?.length ?? 0,
        durationMs: syncDurationMs,
        errorMessage: res.error || '',
        syncedAt: new Date(),
      });
    }

    if (allStations.length > 0 || allMeasurements.length > 0) {
      await persistStationsAndMeasurements(allStations, allMeasurements);
    }

    if (syncLogDocs.length > 0) {
      try {
        await ApiSyncLog.insertMany(syncLogDocs, { ordered: false });
      } catch {
        // Sync logging failures must never break public search API
      }
    }
    if (env.nodeEnv !== 'test' && (cleanCity || cleanState)) {
      recentCitySyncMap.set(syncCacheKey, Date.now());
    }
  }

  const stationQuery = { isVisible: true };
  if (state) {
    stationQuery.state = buildSafeRegExp(state);
  }
  if (provider && provider !== 'all') {
    stationQuery.provider = provider;
  }

  let stations = [];
  if (city) {
    const cleanCityTrim = city.trim();
    const cityVariants = /^new\s+delhi$/i.test(cleanCityTrim)
      ? [cleanCityTrim, 'Delhi']
      : [cleanCityTrim];
    stations = await MonitoringStation.find({
      ...stationQuery,
      citySlug: { $in: cityVariants.map((c) => slugifyCity(c)) },
    })
      .sort({ lastMeasurementAt: -1, name: 1 })
      .limit(100)
      .lean();

    if (stations.length === 0) {
      stations = await MonitoringStation.find({
        ...stationQuery,
        $or: cityVariants.map((c) => ({
          city: buildSafeRegExp(c),
        })),
      })
        .sort({ lastMeasurementAt: -1, name: 1 })
        .limit(100)
        .lean();
    }
  } else {
    stations = await MonitoringStation.find(stationQuery)
      .sort({ lastMeasurementAt: -1, name: 1 })
      .limit(100)
      .lean();
  }

  // Strictly never present old orphaned DB stations from a succeeded provider as part of a live refresh
  if (refresh && liveProvidersOk.size > 0) {
    stations = stations.filter((st) => {
      if (!liveProvidersOk.has(st.provider)) {
        return true;
      }
      return syncedStationKeys.has(st.stationKey);
    });
  }

  const stationKeys = stations.map((s) => s.stationKey);
  const latestReadings =
    stationKeys.length === 0
      ? []
      : await AirQualityMeasurement.aggregate([
          { $match: { stationKey: { $in: stationKeys } } },
          { $sort: { measurementTime: -1 } },
          {
            $group: {
              _id: '$stationKey',
              doc: { $first: '$$ROOT' },
            },
          },
        ]);

  const readingMap = new Map(latestReadings.map((r) => [r._id, r.doc]));

  // Sort deterministically: CPCB -> OpenAQ -> Open-Meteo, preferring verified PM2.5 streams & newest timestamp
  const enriched = stations
    .map((st) =>
      enrichStationEntry(
        st,
        readingMap.get(st.stationKey) || null,
        thresholds,
        syncedStationKeys.has(st.stationKey) ? 'live_api' : 'cached_database'
      )
    )
    .sort((a, b) => {
      const rank = (p) => (p === 'cpcb' ? 0 : p === 'openaq' ? 1 : 2);
      const diff = rank(a.station.provider) - rank(b.station.provider);
      if (diff !== 0) return diff;
      const aHasPm25 = Boolean(a.latestMeasurement?.pollutants?.some((p) => p.pollutant === 'PM2.5'));
      const bHasPm25 = Boolean(b.latestMeasurement?.pollutants?.some((p) => p.pollutant === 'PM2.5'));
      if (aHasPm25 !== bHasPm25) return aHasPm25 ? -1 : 1;
      const aCount = a.latestMeasurement?.pollutants?.length || 0;
      const bCount = b.latestMeasurement?.pollutants?.length || 0;
      if ((aCount > 0) !== (bCount > 0)) return bCount > 0 ? 1 : -1;
      const timeDiff =
        new Date(b.latestMeasurement?.measurementTime || 0).getTime() -
        new Date(a.latestMeasurement?.measurementTime || 0).getTime();
      if (timeDiff !== 0) return timeDiff;
      return String(a.station.name || '').localeCompare(String(b.station.name || ''));
    });

  const liveStationsCount = enriched.filter((e) => e.dataOrigin === 'live_api').length;
  const cachedStationsCount = enriched.filter((e) => e.dataOrigin !== 'live_api').length;

  return {
    items: enriched,
    syncMetadata: {
      mode: refresh ? 'live_refresh' : liveProvidersOk.size > 0 ? 'live_query' : 'cached_lookup',
      liveStationsCount,
      cachedStationsCount,
      syncedAt: new Date().toISOString(),
    },
    separatedByProvider: {
      cpcb: enriched.filter((e) => e.station.provider === 'cpcb'),
      openaq: enriched.filter((e) => e.station.provider === 'openaq'),
      openMeteo: enriched.filter((e) => e.station.provider === 'open-meteo'),
    },
    providerNotices,
    providers: {
      cpcb: getCpcbProviderStatus(),
      openaq: getOpenAqProviderStatus(),
      openMeteo: getOpenMeteoAirStatus(),
    },
  };
}

export async function listSupportedCities({ search = '', state = '', provider = 'all' } = {}) {
  const match = { isVisible: true };
  if (search) {
    match.city = buildSafeRegExp(search);
  }
  if (state) {
    match.state = buildSafeRegExp(state);
  }
  if (provider && provider !== 'all') {
    match.provider = provider;
  }

  const cities = await MonitoringStation.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$citySlug',
        city: { $first: '$city' },
        citySlug: { $first: '$citySlug' },
        state: { $first: '$state' },
        stationCount: { $sum: 1 },
        providers: { $addToSet: '$provider' },
        lastMeasurementAt: { $max: '$lastMeasurementAt' },
      },
    },
    { $sort: { stationCount: -1, city: 1 } },
    { $limit: 150 },
  ]);

  return cities;
}

export async function getCityDetails(citySlug) {
  const thresholds = await getThresholds();
  const normalizedSlug = slugifyCity(citySlug);
  const stations = await MonitoringStation.find({
    $or: [{ citySlug: normalizedSlug }, { city: buildSafeRegExp(citySlug, { exact: true }) }],
    isVisible: true,
  }).lean();

  if (stations.length === 0) {
    return null;
  }

  const stationKeys = stations.map((s) => s.stationKey);
  const latestReadings = await AirQualityMeasurement.aggregate([
    { $match: { stationKey: { $in: stationKeys } } },
    { $sort: { measurementTime: -1 } },
    { $group: { _id: '$stationKey', doc: { $first: '$$ROOT' } } },
  ]);
  const readingMap = new Map(latestReadings.map((r) => [r._id, r.doc]));

  const history = await AirQualityMeasurement.find({
    stationKey: { $in: stationKeys },
  })
    .sort({ measurementTime: -1 })
    .limit(60)
    .lean();

  const coordStation = stations.find(
    (s) => s.coordinates?.latitude !== null && s.coordinates?.longitude !== null
  );
  const weather = coordStation
    ? await fetchWeatherContext(coordStation.coordinates.latitude, coordStation.coordinates.longitude)
    : null;

  const primaryCpcb = stations
    .filter((s) => s.provider === 'cpcb')
    .map((s) => readingMap.get(s.stationKey))
    .find((m) => m && m.officialAqi !== null);

  return {
    city: stations[0].city,
    citySlug: stations[0].citySlug,
    state: stations[0].state,
    stationCount: stations.length,
    officialAqi: primaryCpcb?.officialAqi ?? null,
    aqiCategory: primaryCpcb ? classifyCpcbAqi(primaryCpcb.officialAqi) : classifyCpcbAqi(null),
    weather,
    stations: stations.map((st) =>
      enrichStationEntry(st, readingMap.get(st.stationKey) || null, thresholds)
    ),
    history,
  };
}

export async function findMonitoringStation(stationId) {
  const orConditions = [{ stationKey: stationId }, { sourceId: stationId }];
  if (mongoose.Types.ObjectId.isValid(stationId)) {
    orConditions.push({ _id: stationId });
  }
  return MonitoringStation.findOne({ $or: orConditions }).lean();
}

export async function getStationById(stationId) {
  const thresholds = await getThresholds();
  const station = await findMonitoringStation(stationId);

  if (!station) return null;

  const latest = await AirQualityMeasurement.findOne({ stationKey: station.stationKey })
    .sort({ measurementTime: -1 })
    .lean();

  const history = await AirQualityMeasurement.find({ stationKey: station.stationKey })
    .sort({ measurementTime: -1 })
    .limit(48)
    .lean();

  const weather =
    station.coordinates?.latitude !== null && station.coordinates?.longitude !== null
      ? await fetchWeatherContext(station.coordinates.latitude, station.coordinates.longitude)
      : null;

  const enriched = enrichStationEntry(station, latest, thresholds);
  return {
    ...enriched,
    history,
    weather,
  };
}

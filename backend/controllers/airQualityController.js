import { asyncHandler, AppError } from '../utils/asyncHandler.js';
import { buildSafeRegExp } from '../utils/regex.js';
import {
  searchAirQuality,
  listSupportedCities,
  getCityDetails,
  getStationById,
  findMonitoringStation,
} from '../services/airQuality/airQualityService.js';
import { getCpcbProviderStatus } from '../services/airQuality/cpcbAdapter.js';
import { getOpenAqProviderStatus } from '../services/airQuality/openaqAdapter.js';
import { MonitoringStation } from '../models/MonitoringStation.js';
import { AirQualityMeasurement } from '../models/AirQualityMeasurement.js';
import { Advisory } from '../models/Advisory.js';
import { ContentPage } from '../models/ContentPage.js';
import { getUserEntitlements } from '../services/subscription/entitlementService.js';

export const searchAirQualityController = asyncHandler(async (req, res) => {
  const { city = '', state = '', provider = 'all', refresh = 'false' } = req.query;
  const result = await searchAirQuality({
    city: String(city),
    state: String(state),
    provider: String(provider),
    refresh: refresh === 'true',
  });
  res.json({
    success: true,
    data: result,
  });
});

export const listLocationsController = asyncHandler(async (req, res) => {
  const { search = '', state = '', provider = 'all' } = req.query;
  const cities = await listSupportedCities({
    search: String(search),
    state: String(state),
    provider: String(provider),
  });
  res.json({
    success: true,
    data: {
      cities,
      providers: {
        cpcb: getCpcbProviderStatus(),
        openaq: getOpenAqProviderStatus(),
      },
    },
  });
});

export const getCityDetailsController = asyncHandler(async (req, res) => {
  const details = await getCityDetails(req.params.citySlug);
  if (!details) {
    throw new AppError(
      'No monitoring stations found for this city in current provider records.',
      404,
      'CITY_NOT_FOUND'
    );
  }
  const advisories = await Advisory.find({
    reviewStatus: 'approved',
    $or: [
      { locationScope: buildSafeRegExp(details.city) },
      { locationScope: /all|india|national/i },
    ],
  })
    .sort({ publicationDate: -1 })
    .limit(5)
    .lean();

  res.json({
    success: true,
    data: {
      ...details,
      advisories,
    },
  });
});

export const listStationsController = asyncHandler(async (req, res) => {
  const { city = '', state = '', provider = 'all', limit = 100 } = req.query;
  const query = { isVisible: true };
  if (city) query.city = buildSafeRegExp(city);
  if (state) query.state = buildSafeRegExp(state);
  if (provider !== 'all') query.provider = String(provider);

  const stations = await MonitoringStation.find(query)
    .sort({ lastMeasurementAt: -1, name: 1 })
    .limit(Math.min(Number(limit) || 100, 200))
    .lean();

  res.json({
    success: true,
    data: { stations },
  });
});

export const getStationController = asyncHandler(async (req, res) => {
  const data = await getStationById(req.params.id);
  if (!data) {
    throw new AppError('Monitoring station not found', 404, 'STATION_NOT_FOUND');
  }
  res.json({ success: true, data });
});

export const getStationLatestController = asyncHandler(async (req, res) => {
  const data = await getStationById(req.params.id);
  if (!data) {
    throw new AppError('Monitoring station not found', 404, 'STATION_NOT_FOUND');
  }
  res.json({
    success: true,
    data: {
      station: data.station,
      latestMeasurement: data.latestMeasurement,
      weather: data.weather,
    },
  });
});

export const getStationHistoryController = asyncHandler(async (req, res) => {
  const station = await findMonitoringStation(req.params.id);
  if (!station) {
    throw new AppError('Monitoring station not found', 404, 'STATION_NOT_FOUND');
  }

  let maxDays = 7;
  if (req.user) {
    const entitlements = await getUserEntitlements(req.user._id);
    maxDays = entitlements.limits?.extendedHistoryDays || 7;
  }

  const requestedDays = Math.min(Number(req.query.days) || 7, maxDays);
  const since = new Date(Date.now() - requestedDays * 86400000);

  const history = await AirQualityMeasurement.find({
    stationKey: station.stationKey,
    measurementTime: { $gte: since },
  })
    .sort({ measurementTime: 1 })
    .limit(500)
    .lean();

  res.json({
    success: true,
    data: {
      station,
      daysReturned: requestedDays,
      maxAllowedDays: maxDays,
      history,
    },
  });
});

export const getProviderStatusController = asyncHandler(async (_req, res) => {
  res.json({
    success: true,
    data: {
      cpcb: getCpcbProviderStatus(),
      openaq: getOpenAqProviderStatus(),
      openMeteo: {
        provider: 'open-meteo',
        label: 'Open-Meteo Weather Context',
        configured: true,
      },
    },
  });
});

export const getPublicAdvisoriesAndSearch = asyncHandler(async (req, res) => {
  const advisories = await Advisory.find({ reviewStatus: 'approved' })
    .sort({ publicationDate: -1 })
    .limit(20)
    .lean();
  const contentPages = await ContentPage.find({ status: 'published' }).lean();
  res.json({
    success: true,
    data: { advisories, contentPages },
  });
});

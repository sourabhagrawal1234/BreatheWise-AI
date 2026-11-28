import { User } from '../models/User.js';
import { UserProfile } from '../models/UserProfile.js';
import { FamilyPreference } from '../models/FamilyPreference.js';
import { SavedLocation } from '../models/SavedLocation.js';
import { Recommendation } from '../models/Recommendation.js';
import { AirQualityMeasurement } from '../models/AirQualityMeasurement.js';
import { Notification } from '../models/Notification.js';
import { SupportTicket } from '../models/SupportTicket.js';
import { Report } from '../models/Report.js';
import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { asyncHandler, AppError } from '../utils/asyncHandler.js';
import { getUserEntitlements } from '../services/subscription/entitlementService.js';
import {
  buildPersonalizedRecommendations,
  buildDailyRoutinePlan,
} from '../services/recommendationEngine.js';
import { searchAirQuality } from '../services/airQuality/airQualityService.js';
import { streamAirQualityReportPdf } from '../services/invoice/pdfInvoiceService.js';
import { generateRandomToken } from '../utils/crypto.js';
import { recordAuditLog } from '../utils/auditLogger.js';

export const getProfile = asyncHandler(async (req, res) => {
  let profile = await UserProfile.findOne({ userId: req.user._id }).lean();
  if (!profile) {
    profile = await UserProfile.create({ userId: req.user._id });
  }
  const familyPreferences = await FamilyPreference.findOne({ userId: req.user._id }).lean();
  const entitlements = await getUserEntitlements(req.user._id);
  res.json({
    success: true,
    data: {
      user: {
        id: req.user._id,
        name: req.user.name,
        email: req.user.email,
        role: req.user.role,
        emailVerified: req.user.emailVerified,
        activeSessions: (req.user.activeSessions || []).map((s) => ({
          tokenId: s.tokenId,
          userAgent: s.userAgent,
          createdAt: s.createdAt,
        })),
      },
      profile,
      familyPreferences,
      entitlements,
    },
  });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const {
    name,
    preferredLanguage,
    preferredCity,
    preferredState,
    profileVisibility,
    consentAnalytics,
    consentEmailAlerts,
    notificationSettings,
  } = req.body;

  if (name) {
    await User.updateOne({ _id: req.user._id }, { $set: { name } });
  }

  const updateFields = {};
  if (preferredLanguage !== undefined) updateFields.preferredLanguage = preferredLanguage;
  if (preferredCity !== undefined) updateFields.preferredCity = preferredCity;
  if (preferredState !== undefined) updateFields.preferredState = preferredState;
  if (profileVisibility !== undefined) updateFields.profileVisibility = profileVisibility;
  if (consentAnalytics !== undefined) updateFields.consentAnalytics = consentAnalytics;
  if (consentEmailAlerts !== undefined) updateFields.consentEmailAlerts = consentEmailAlerts;

  if (notificationSettings) {
    const existing = await UserProfile.findOne({ userId: req.user._id }).lean();
    updateFields.notificationSettings = {
      ...(existing?.notificationSettings || {}),
      ...notificationSettings,
    };
  }

  const profile = await UserProfile.findOneAndUpdate(
    { userId: req.user._id },
    { $set: updateFields },
    { new: true, upsert: true }
  );

  res.json({ success: true, data: { profile } });
});

export const deleteAccountData = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  await Promise.all([
    SavedLocation.deleteMany({ userId }),
    Recommendation.deleteMany({ userId }),
    Conversation.deleteMany({ userId }),
    Message.deleteMany({ userId }),
    FamilyPreference.deleteMany({ userId }),
    Notification.deleteMany({ userId }),
  ]);

  await User.updateOne({ _id: userId }, { $set: { status: 'disabled', activeSessions: [] } });
  await recordAuditLog({
    actor: req.user,
    action: 'user_self_deactivated',
    resource: 'User',
    resourceId: userId,
    ipAddress: req.ip,
  });

  res.json({
    success: true,
    message: 'Your personal profile data has been cleared and your account deactivated.',
  });
});

export const getFamilyPreferences = asyncHandler(async (req, res) => {
  let pref = await FamilyPreference.findOne({ userId: req.user._id }).lean();
  if (!pref) {
    pref = await FamilyPreference.create({ userId: req.user._id });
  }
  res.json({ success: true, data: { familyPreferences: pref } });
});

export const updateFamilyPreferences = asyncHandler(async (req, res) => {
  const entitlements = await getUserEntitlements(req.user._id);
  const maxProfiles = entitlements.limits?.householdProfilesLimit || 1;
  if (
    Array.isArray(req.body.householdProfiles) &&
    req.body.householdProfiles.length > maxProfiles
  ) {
    throw new AppError(
      `Your ${entitlements.planName} allows up to ${maxProfiles} detailed household member profiles.`,
      403,
      'PLAN_LIMIT_EXCEEDED'
    );
  }

  const pref = await FamilyPreference.findOneAndUpdate(
    { userId: req.user._id },
    { $set: req.body },
    { new: true, upsert: true, runValidators: true }
  );
  res.json({ success: true, data: { familyPreferences: pref } });
});

export const deleteFamilyPreferences = asyncHandler(async (req, res) => {
  await FamilyPreference.findOneAndDelete({ userId: req.user._id });
  res.json({ success: true, message: 'Family preferences deleted.' });
});

export const listSavedLocations = asyncHandler(async (req, res) => {
  const locations = await SavedLocation.find({ userId: req.user._id })
    .sort({ isDefault: -1, createdAt: -1 })
    .lean();
  const entitlements = await getUserEntitlements(req.user._id);
  res.json({
    success: true,
    data: {
      locations,
      maxAllowed: entitlements.limits?.maxSavedLocations || 1,
    },
  });
});

export const createSavedLocation = asyncHandler(async (req, res) => {
  const entitlements = await getUserEntitlements(req.user._id);
  const maxAllowed = entitlements.limits?.maxSavedLocations || 1;
  const count = await SavedLocation.countDocuments({ userId: req.user._id });

  if (count >= maxAllowed) {
    throw new AppError(
      `You have reached the saved location limit (${maxAllowed}) for your ${entitlements.planName}.`,
      403,
      'LOCATION_LIMIT_REACHED'
    );
  }

  if (req.body.isDefault || count === 0) {
    await SavedLocation.updateMany({ userId: req.user._id }, { $set: { isDefault: false } });
  }

  const loc = await SavedLocation.create({
    ...req.body,
    userId: req.user._id,
    isDefault: req.body.isDefault || count === 0,
  });

  res.status(201).json({ success: true, data: { location: loc } });
});

export const updateSavedLocation = asyncHandler(async (req, res) => {
  const existing = await SavedLocation.findOne({ _id: req.params.id, userId: req.user._id });
  if (!existing) {
    throw new AppError('Saved location not found', 404, 'NOT_FOUND');
  }
  if (req.body.isDefault) {
    await SavedLocation.updateMany({ userId: req.user._id }, { $set: { isDefault: false } });
  }
  Object.assign(existing, req.body);
  await existing.save();
  res.json({ success: true, data: { location: existing } });
});

export const deleteSavedLocation = asyncHandler(async (req, res) => {
  const deleted = await SavedLocation.findOneAndDelete({
    _id: req.params.id,
    userId: req.user._id,
  });
  if (!deleted) {
    throw new AppError('Saved location not found', 404, 'NOT_FOUND');
  }
  res.json({ success: true, message: 'Saved location removed' });
});

export const listRecommendations = asyncHandler(async (req, res) => {
  const recommendations = await Recommendation.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.json({ success: true, data: { recommendations } });
});

export const generateRecommendations = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const defaultLoc = await SavedLocation.findOne({ userId, isDefault: true }).lean();
  const profile = await UserProfile.findOne({ userId }).lean();
  const city = String(req.body.city || defaultLoc?.city || profile?.preferredCity || 'Delhi').trim();

  let searchRes = await searchAirQuality({ city, refresh: false });
  if (!searchRes.items?.some((i) => i.latestMeasurement?.pollutants?.length > 0)) {
    searchRes = await searchAirQuality({ city, refresh: true });
  }
  const latest =
    searchRes.items.find((i) => i.latestMeasurement?.pollutants?.length > 0)?.latestMeasurement ||
    searchRes.items.find((i) => i.latestMeasurement)?.latestMeasurement ||
    null;
  const familyPref = await FamilyPreference.findOne({ userId }).lean();

  const generated = buildPersonalizedRecommendations({
    locationLabel: city,
    measurement: latest,
    familyPref,
  });

  // Refresh unsaved ('active') recommendations for this city while preserving user 'saved' bookmarks
  await Recommendation.deleteMany({ userId, location: city, status: 'active' });
  const saved = await Recommendation.insertMany(
    generated.map((r) => ({ ...r, userId }))
  );

  res.status(201).json({ success: true, data: { recommendations: saved } });
});

export const updateRecommendationStatus = asyncHandler(async (req, res) => {
  const rec = await Recommendation.findOneAndUpdate(
    { _id: req.params.id, userId: req.user._id },
    { $set: { status: req.body.status || 'saved' } },
    { new: true }
  );
  if (!rec) throw new AppError('Recommendation not found', 404, 'NOT_FOUND');
  res.json({ success: true, data: { recommendation: rec } });
});

export const deleteRecommendation = asyncHandler(async (req, res) => {
  const rec = await Recommendation.findOneAndDelete({
    _id: req.params.id,
    userId: req.user._id,
  });
  if (!rec) throw new AppError('Recommendation not found', 404, 'NOT_FOUND');
  res.json({ success: true, message: 'Recommendation deleted' });
});

export const generateDailyRoutine = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const defaultLoc = await SavedLocation.findOne({ userId, isDefault: true }).lean();
  const profile = await UserProfile.findOne({ userId }).lean();
  const city = String(req.body.city || defaultLoc?.city || profile?.preferredCity || 'Delhi').trim();

  let searchRes = await searchAirQuality({ city, refresh: false });
  if (!searchRes.items?.some((i) => i.latestMeasurement?.pollutants?.length > 0)) {
    searchRes = await searchAirQuality({ city, refresh: true });
  }
  const latest =
    searchRes.items.find((i) => i.latestMeasurement?.pollutants?.length > 0)?.latestMeasurement ||
    searchRes.items.find((i) => i.latestMeasurement)?.latestMeasurement ||
    null;
  const familyPref = await FamilyPreference.findOne({ userId }).lean();

  const routine = buildDailyRoutinePlan({
    locationLabel: city,
    measurement: latest,
    familyPref,
  });

  res.json({ success: true, data: { routine } });
});

// Reproducible emission factors (kg CO2e per passenger-km, UK DEFRA / India GHG Platform reference approximations)
const EMISSION_FACTORS_KG_PER_KM = {
  petrol_car_solo: 0.171,
  diesel_car_solo: 0.168,
  two_wheeler: 0.084,
  carpool_2: 0.086,
  city_bus: 0.052,
  metro_rail: 0.029,
  bicycle: 0,
  walking: 0,
};

export const calculateImpact = asyncHandler(async (req, res) => {
  const distanceKm = Math.max(0.1, Number(req.body.distanceKm) || 10);
  const currentMode = req.body.currentMode || 'petrol_car_solo';
  const alternativeMode = req.body.alternativeMode || 'metro_rail';
  const tripsPerWeek = Math.max(1, Math.min(30, Number(req.body.tripsPerWeek) || 10));

  const currentFactor = EMISSION_FACTORS_KG_PER_KM[currentMode] ?? 0.171;
  const altFactor = EMISSION_FACTORS_KG_PER_KM[alternativeMode] ?? 0.029;

  const currentTripKg = Number((distanceKm * currentFactor).toFixed(3));
  const altTripKg = Number((distanceKm * altFactor).toFixed(3));
  const savedPerTripKg = Number((currentTripKg - altTripKg).toFixed(3));
  const savedMonthlyKg = Number((savedPerTripKg * tripsPerWeek * 4.33).toFixed(2));

  res.json({
    success: true,
    data: {
      distanceKm,
      currentMode,
      alternativeMode,
      tripsPerWeek,
      currentTripKg,
      alternativeTripKg: altTripKg,
      savedPerTripKg,
      savedMonthlyKg,
      emissionFactorsUsed: {
        [currentMode]: currentFactor,
        [alternativeMode]: altFactor,
        unit: 'kg CO2e / passenger-km',
      },
      sourceNote:
        'Illustrative lifecycle passenger-km CO2e factors (DEFRA / India transport benchmark averages). Greenhouse gas totals differ from local PM2.5/NO2 street concentrations.',
    },
  });
});

export const listReports = asyncHandler(async (req, res) => {
  const reports = await Report.find({ userId: req.user._id }).sort({ createdAt: -1 }).lean();
  res.json({ success: true, data: { reports } });
});

export const createReport = asyncHandler(async (req, res) => {
  const { title, city, reportType = 'air_quality_summary' } = req.body;
  const targetCity = city || 'Delhi';
  const searchRes = await searchAirQuality({ city: targetCity, refresh: false });
  const latest = searchRes.items.find((i) => i.latestMeasurement)?.latestMeasurement || null;

  const report = await Report.create({
    userId: req.user._id,
    title: title || `Air Quality Summary — ${targetCity}`,
    location: {
      city: targetCity,
      state: latest?.state || '',
      stationId: latest?.stationKey || '',
      provider: latest?.provider || 'unavailable',
    },
    reportType,
    summaryData: latest
      ? {
          stationName: latest.stationName,
          officialAqi: latest.officialAqi,
          aqiCategory: latest.aqiCategory,
          freshness: latest.freshness,
          measurementTime: latest.measurementTime,
          pollutants: latest.pollutants,
        }
      : { message: 'No cached or live station readings were available at report generation time.' },
    sources: latest ? [latest.attribution] : ['No live provider reading available'],
    limitations: [
      'Observations reflect point-in-time monitoring station data and may differ from hyper-local street levels.',
      'Not medical advice.',
    ],
    shareToken: generateRandomToken(12),
  });

  res.status(201).json({ success: true, data: { report } });
});

export const downloadReportPdf = asyncHandler(async (req, res) => {
  const entitlements = await getUserEntitlements(req.user._id);
  if (!entitlements.limits?.detailedPdfReports) {
    throw new AppError(
      'Detailed PDF report downloads require an active BreatheWise Plus or Family membership.',
      403,
      'PREMIUM_REQUIRED'
    );
  }
  const report = await Report.findOne({ _id: req.params.id, userId: req.user._id }).lean();
  if (!report) throw new AppError('Report not found', 404, 'NOT_FOUND');
  streamAirQualityReportPdf(report, res);
});

export const listNotifications = asyncHandler(async (req, res) => {
  const notifications = await Notification.find({
    $or: [{ userId: req.user._id }, { audience: 'public' }],
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  res.json({ success: true, data: { notifications } });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  await Notification.updateOne(
    { _id: req.params.id, userId: req.user._id },
    { $set: { isRead: true } }
  );
  res.json({ success: true });
});

export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ userId: req.user._id }, { $set: { isRead: true } });
  res.json({ success: true });
});

export const listSupportTickets = asyncHandler(async (req, res) => {
  const tickets = await SupportTicket.find({ userId: req.user._id })
    .sort({ createdAt: -1 })
    .lean();
  res.json({ success: true, data: { tickets } });
});

export const createSupportTicket = asyncHandler(async (req, res) => {
  const ticketNumber = `BW-TKT-${Math.floor(100000 + Math.random() * 900000)}`;
  const ticket = await SupportTicket.create({
    userId: req.user._id,
    ticketNumber,
    category: req.body.category || 'general',
    subject: req.body.subject,
    description: req.body.description,
    relatedOrderId: req.body.relatedOrderId || '',
  });
  res.status(201).json({ success: true, data: { ticket } });
});

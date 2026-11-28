import { Feedback } from '../models/Feedback.js';
import { SystemSetting } from '../models/SystemSetting.js';
import { MonitoringStation } from '../models/MonitoringStation.js';
import { Advisory } from '../models/Advisory.js';
import { ContentPage } from '../models/ContentPage.js';
import { asyncHandler, AppError } from '../utils/asyncHandler.js';
import { buildSafeRegExp } from '../utils/regex.js';

export const submitPublicFeedback = asyncHandler(async (req, res) => {
  const {
    type,
    category,
    subject,
    message,
    pageReference,
    stationId,
    contactEmail,
    contactName,
    attachmentName,
  } = req.body;

  // Validate safe screenshot filename extension if supplied
  if (attachmentName) {
    const allowedExt = /\.(png|jpe?g|webp)$/i;
    if (!allowedExt.test(attachmentName)) {
      throw new AppError('Only PNG, JPG, or WEBP screenshot references are accepted.', 400, 'INVALID_ATTACHMENT');
    }
  }

  const record = await Feedback.create({
    userId: req.user?._id || null,
    type: type || 'feedback',
    category,
    subject,
    message,
    pageReference,
    stationId,
    contactEmail: contactEmail || req.user?.email || '',
    contactName: contactName || req.user?.name || '',
    attachmentName,
  });

  res.status(201).json({
    success: true,
    data: {
      feedback: {
        id: record._id,
        type: record.type,
        status: record.status,
        createdAt: record.createdAt,
      },
      message: 'Thank you. Your submission has been recorded for review.',
    },
  });
});

export const getPublicSettings = asyncHandler(async (_req, res) => {
  const settings = await SystemSetting.findOne({ key: 'global' }).lean();
  res.json({
    success: true,
    data: {
      appTitle: settings?.appTitle || 'BreatheWise AI',
      tagline: settings?.tagline || 'Your Intelligent Urban Air Quality & Family Safety Assistant',
      maintenanceMode: Boolean(settings?.maintenanceMode),
      maintenanceMessage: settings?.maintenanceMessage || '',
      publicFeatures: settings?.publicFeatures || {},
      supportedLanguages: settings?.supportedLanguages || ['en', 'hi'],
    },
  });
});

const PUBLIC_GUIDE_INDEX = [
  { title: 'Live Air Quality Dashboard', path: '/air-quality', category: 'Monitor' },
  { title: 'City Explorer', path: '/explore-cities', category: 'Monitor' },
  { title: 'Interactive Station Map', path: '/map', category: 'Monitor' },
  { title: 'Pollutant Guide (PM2.5, PM10, NO2, SO2, CO, O3, NH3)', path: '/pollutant-guide', category: 'Guide' },
  { title: 'Indian National AQI Categories Guide', path: '/aqi-guide', category: 'Guide' },
  { title: 'Indoor Air Quality Guide', path: '/indoor-air', category: 'Guide' },
  { title: 'Healthy Daily Lifestyle Guide', path: '/healthy-living', category: 'Guide' },
  { title: 'Low-Emission Sustainable Living', path: '/sustainable-living', category: 'Guide' },
  { title: 'Data Sources & Transparency', path: '/data-sources', category: 'Transparency' },
  { title: 'Frequently Asked Questions (FAQ)', path: '/faq', category: 'Help' },
  { title: 'BreatheWise Plus Pricing', path: '/pricing', category: 'Membership' },
];

export const globalSearch = asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    return res.json({ success: true, data: { guides: PUBLIC_GUIDE_INDEX, stations: [], advisories: [] } });
  }
  const rx = buildSafeRegExp(q);

  const [stations, advisories, contentPages] = await Promise.all([
    MonitoringStation.find({
      isVisible: true,
      $or: [{ name: rx }, { city: rx }, { state: rx }],
    })
      .limit(20)
      .lean(),
    Advisory.find({
      reviewStatus: 'approved',
      $or: [{ title: rx }, { description: rx }, { locationScope: rx }],
    })
      .limit(10)
      .lean(),
    ContentPage.find({
      status: 'published',
      $or: [{ title: rx }, { summary: rx }],
    })
      .limit(10)
      .lean(),
  ]);

  const guides = PUBLIC_GUIDE_INDEX.filter(
    (g) => rx.test(g.title) || rx.test(g.category)
  );

  res.json({
    success: true,
    data: { guides, stations, advisories, contentPages },
  });
});

import { pathToFileURL } from 'url';
import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { Plan } from '../models/Plan.js';
import { SystemSetting } from '../models/SystemSetting.js';
import { ContentPage } from '../models/ContentPage.js';
import { User } from '../models/User.js';
import { UserProfile } from '../models/UserProfile.js';
import { FamilyPreference } from '../models/FamilyPreference.js';
import { SavedLocation } from '../models/SavedLocation.js';
import { Advisory } from '../models/Advisory.js';
import { Coupon } from '../models/Coupon.js';
import { Notification } from '../models/Notification.js';
import { Feedback } from '../models/Feedback.js';
import { SupportTicket } from '../models/SupportTicket.js';
import { MonitoringStation } from '../models/MonitoringStation.js';
import { Recommendation } from '../models/Recommendation.js';
import { Report } from '../models/Report.js';
import { syncDefaultOpenMeteoCities } from '../services/airQuality/airQualityService.js';
import { env } from '../config/env.js';
import { DEFAULT_STAFF_PERMISSIONS } from '../config/permissions.js';

export const DEFAULT_PLANS = [
  {
    name: 'Free Plan',
    slug: 'free',
    tier: 'FREE',
    description:
      'Essential public air quality monitoring, basic city search, educational guides, and fair-use AI assistance.',
    amountPaise: 0,
    currency: 'INR',
    interval: 'free',
    billingType: 'free',
    durationDays: 36500,
    features: [
      'Live AQI & pollutant dashboard (CPCB & OpenAQ)',
      'Public city & monitoring station explorer',
      'Interactive station map',
      'Basic BreatheWise Copilot AI assistance (15 messages/day)',
      'General indoor air quality & lifestyle guidance',
      '1 default saved location',
      'Up to 7 days of available historical readings',
    ],
    limits: {
      maxSavedLocations: 1,
      maxAiMessagesPerDay: 15,
      detailedPdfReports: false,
      extendedHistoryDays: 7,
      householdProfilesLimit: 1,
      customAlerts: false,
    },
    isActive: true,
  },
  {
    name: 'BreatheWise Plus Monthly',
    slug: 'plus-monthly',
    tier: 'PLUS',
    description:
      'Extended analytics, multiple saved locations, downloadable PDF reports, and custom alert configuration.',
    amountPaise: 29900,
    currency: 'INR',
    interval: 'monthly',
    billingType: 'one_time_period',
    durationDays: 30,
    features: [
      'Everything in Free Plan',
      'Up to 10 saved locations across India & global stations',
      'Extended AI Copilot fair-use quota (200 messages/day)',
      'Up to 90 days of historical pollutant analytics & comparisons',
      'Downloadable detailed PDF air quality reports',
      'Custom alert categories & frequency controls',
      'Extended recommendation & routine history',
    ],
    limits: {
      maxSavedLocations: 10,
      maxAiMessagesPerDay: 200,
      detailedPdfReports: true,
      extendedHistoryDays: 90,
      householdProfilesLimit: 3,
      customAlerts: true,
    },
    isActive: true,
  },
  {
    name: 'BreatheWise Plus Yearly',
    slug: 'plus-yearly',
    tier: 'PLUS',
    description:
      'Full annual access to BreatheWise Plus analytics, downloadable reports, and custom air quality alerts.',
    amountPaise: 299900,
    currency: 'INR',
    interval: 'yearly',
    billingType: 'one_time_period',
    durationDays: 365,
    features: [
      'Everything in BreatheWise Plus Monthly',
      'Single annual billing cycle (365 days)',
      'Up to 10 saved locations & 90-day analytics',
      'Downloadable PDF reports with source attribution',
      'Custom alert preferences',
    ],
    limits: {
      maxSavedLocations: 10,
      maxAiMessagesPerDay: 200,
      detailedPdfReports: true,
      extendedHistoryDays: 90,
      householdProfilesLimit: 3,
      customAlerts: true,
    },
    isActive: true,
  },
  {
    name: 'Family Plan Monthly',
    slug: 'family-monthly',
    tier: 'FAMILY',
    description:
      'Household-level air quality dashboard supporting multiple family member preference profiles and extended locations.',
    amountPaise: 49900,
    currency: 'INR',
    interval: 'monthly',
    billingType: 'one_time_period',
    durationDays: 30,
    features: [
      'Everything in BreatheWise Plus',
      'Up to 6 household member profiles (children, older adults, commuters)',
      'Up to 20 saved locations (home, school, workplace, parents)',
      'Family-aware daily routine & indoor checklists',
      'Extended AI Copilot fair-use quota (300 messages/day)',
      'Downloadable family safety & historical PDF reports',
    ],
    limits: {
      maxSavedLocations: 20,
      maxAiMessagesPerDay: 300,
      detailedPdfReports: true,
      extendedHistoryDays: 180,
      householdProfilesLimit: 6,
      customAlerts: true,
    },
    isActive: true,
  },
];

export const DEFAULT_CONTENT_PAGES = [
  {
    slug: 'pollutant-guide-note',
    title: 'Understanding Urban Air Pollutants',
    summary: 'Educational reference on PM2.5, PM10, NO2, SO2, CO, O3, and NH3.',
    body: 'Monitoring stations report concentrations using specific averaging windows and physical units (µg/m³ or mg/m³). Always review the measurement timestamp and monitoring provider before comparing locations.',
    status: 'published',
  },
  {
    slug: 'indoor-air-guidance-note',
    title: 'Indoor Air Quality Principles',
    summary: 'Source control, targeted ventilation, and filtration awareness.',
    body: 'Reducing indoor smoke, venting cooking fumes with exhaust fans, damp-mopping settled dust, and using properly sized HEPA filtration are evidence-aligned steps. Houseplants alone do not replace ventilation or HEPA filtration.',
    status: 'published',
  },
  {
    slug: 'winter-smog-preparedness',
    title: 'Winter Smog & Inversion Awareness',
    summary: 'Practical outdoor timing and indoor filtration steps during winter stagnation.',
    body: 'Cool winter mornings and evenings often trap urban emissions near ground level. Check live station freshness before outdoor workouts and prefer midday windows or indoor alternatives when AQI rises.',
    status: 'published',
  },
];

export async function ensureDefaultSeedData({ includeDevRecords = false } = {}) {
  for (const planData of DEFAULT_PLANS) {
    await Plan.updateOne({ slug: planData.slug }, { $setOnInsert: planData }, { upsert: true });
  }

  await SystemSetting.updateOne(
    { key: 'global' },
    {
      $setOnInsert: {
        key: 'global',
        appTitle: 'BreatheWise AI',
        tagline: 'Your Intelligent Urban Air Quality & Family Safety Assistant',
      },
    },
    { upsert: true }
  );

  for (const page of DEFAULT_CONTENT_PAGES) {
    await ContentPage.updateOne({ slug: page.slug }, { $setOnInsert: page }, { upsert: true });
  }

  // NEVER seed hardcoded demo credentials or test coupons in production
  if (env.nodeEnv === 'production') {
    return;
  }

  // Seed development accounts & non-reading operational records only in dev or explicit CLI seed
  if (includeDevRecords || env.nodeEnv === 'development') {
    const devAccounts = [
      {
        name: 'BreatheWise Admin',
        email: 'admin@breathewise.local',
        passwordPlain: 'AdminPass123',
        role: 'admin',
        permissions: ['all'],
      },
      {
        name: 'BreatheWise Operations Staff',
        email: 'staff@breathewise.local',
        passwordPlain: 'StaffPass123',
        role: 'staff',
        permissions: [...DEFAULT_STAFF_PERMISSIONS],
      },
      {
        name: 'Aarav Demo User',
        email: 'user@breathewise.local',
        passwordPlain: 'UserPass123',
        role: 'user',
        permissions: [],
      },
    ];

    const createdUsers = {};
    for (const acc of devAccounts) {
      let existing = await User.findOne({ email: acc.email });
      if (!existing) {
        const passwordHash = await bcrypt.hash(acc.passwordPlain, 10);
        existing = await User.create({
          name: acc.name,
          email: acc.email,
          passwordHash,
          role: acc.role,
          permissions: acc.permissions,
          status: 'active',
          emailVerified: true,
          acceptedTermsAt: new Date(),
        });
        await UserProfile.create({
          userId: existing._id,
          preferredCity: 'Delhi',
          preferredState: 'Delhi',
        });
        await FamilyPreference.create({
          userId: existing._id,
          householdSize: acc.role === 'user' ? 4 : 1,
          childrenPresent: acc.role === 'user',
          olderAdultsPresent: acc.role === 'user',
          sensitiveGroupPrecautions: acc.role === 'user',
          generalRequirements:
            acc.role === 'user' ? 'Morning school commute and evening family walk planning.' : '',
        });
      }
      createdUsers[acc.role] = existing;
    }

    const demoUser = createdUsers.user;
    const adminUser = createdUsers.admin;
    const staffUser = createdUsers.staff;

    if (demoUser) {
      const locCount = await SavedLocation.countDocuments({ userId: demoUser._id });
      if (locCount === 0) {
        await SavedLocation.create({
          userId: demoUser._id,
          label: 'Home (Delhi)',
          city: 'Delhi',
          state: 'Delhi',
          country: 'India',
          isDefault: true,
        });
      }

      const notifCount = await Notification.countDocuments({ userId: demoUser._id });
      if (notifCount === 0) {
        await Notification.create({
          userId: demoUser._id,
          audience: 'user',
          category: 'system',
          title: 'Welcome to BreatheWise AI',
          message:
            'Your family profile and default location (Delhi) are configured. Configure CPCB/OpenAQ keys in backend/.env for live station feeds.',
          link: '/dashboard/air-quality',
        });
      }

      const ticketCount = await SupportTicket.countDocuments({ userId: demoUser._id });
      if (ticketCount === 0) {
        await SupportTicket.create({
          userId: demoUser._id,
          ticketNumber: 'BW-TKT-100001',
          category: 'general',
          subject: 'How to enable live CPCB station updates',
          description: 'Looking for guidance on setting DATA_GOV_IN_API_KEY for live Indian AQI feeds.',
          status: 'resolved',
          assignedStaffId: staffUser?._id || null,
          resolutionNotes: 'Set DATA_GOV_IN_API_KEY inside backend/.env and click Refresh Providers.',
        });
      }
    }

    await Coupon.updateOne(
      { code: 'BREATHE20' },
      {
        $setOnInsert: {
          code: 'BREATHE20',
          discountType: 'percent',
          discountValue: 20,
          usageLimit: 100,
          isActive: true,
        },
      },
      { upsert: true }
    );

    if (staffUser && adminUser) {
      const advCount = await Advisory.countDocuments();
      if (advCount === 0) {
        await Advisory.insertMany([
          {
            title: 'Check Station Freshness Before Morning Outdoor Exercise',
            description:
              'Always confirm whether a monitoring station reading is marked Fresh or Delayed before relying on it for vigorous outdoor exercise.',
            locationScope: 'All Indian Cities',
            severity: 'info',
            sourceReference: 'BreatheWise AI Data Transparency Guidelines',
            reviewStatus: 'approved',
            createdBy: staffUser._id,
            reviewedBy: adminUser._id,
          },
          {
            title: 'Indoor Kitchen Ventilation & Particulate Control Guidance',
            description:
              'Use kitchen exhaust fans when cooking and damp-mop settled dust. Houseplants alone do not replace HEPA filtration or proper ventilation.',
            locationScope: 'National',
            severity: 'info',
            sourceReference: 'BreatheWise AI Indoor Air Guide',
            reviewStatus: 'approved',
            createdBy: staffUser._id,
            reviewedBy: adminUser._id,
          },
        ]);
      }

      const fbCount = await Feedback.countDocuments();
      if (fbCount === 0) {
        await Feedback.create({
          userId: demoUser?._id || null,
          type: 'feedback',
          category: 'usability',
          subject: 'Clear separation between CPCB AQI and OpenAQ concentrations',
          message: 'Helpful to see explicit timestamps and freshness badges on each station card.',
          pageReference: '/air-quality',
          status: 'in_review',
          assignedStaffId: staffUser._id,
        });
      }
    }

    // Sync genuine Open-Meteo supplementary atmospheric readings if no stations exist yet
    if (env.nodeEnv !== 'test') {
      const stationCount = await MonitoringStation.countDocuments();
      if (stationCount === 0) {
        try {
          await syncDefaultOpenMeteoCities();
        } catch (err) {
          console.warn('[Seed] Open-Meteo initial sync skipped:', err.message);
        }
      }
    }

    if (demoUser) {
      const recCount = await Recommendation.countDocuments({ userId: demoUser._id });
      if (recCount === 0) {
        await Recommendation.create({
          userId: demoUser._id,
          title: 'Verify Station Freshness Before Morning Outdoor Exercise',
          category: 'outdoor_activity',
          reason:
            'Review latest pollutant readings and station timestamps before running or cycling along traffic corridors.',
          location: 'Delhi',
          source: 'BreatheWise Safety Rules',
          status: 'active',
        });
      }

      const repCount = await Report.countDocuments({ userId: demoUser._id });
      if (repCount === 0) {
        await Report.create({
          userId: demoUser._id,
          title: 'Initial Household Air Quality Summary — New Delhi',
          location: { city: 'New Delhi', state: 'Delhi', provider: 'open-meteo' },
          reportType: 'air_quality_summary',
          summaryData: { note: 'Generated from available supplementary monitoring records.' },
          sources: ['Open-Meteo Air Quality (CAMS Copernicus Model)'],
          limitations: ['Supplementary atmospheric concentrations; not official CPCB AQI.'],
        });
      }
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  connectDatabase()
    .then(async (ok) => {
      if (!ok) throw new Error('MONGODB_URI is required to run seed script.');
      await ensureDefaultSeedData({ includeDevRecords: true });
      console.log('[Seed] Default plans, settings, content pages, dev accounts, and operational records seeded.');
      await disconnectDatabase();
    })
    .catch((err) => {
      console.error('[Seed] Failed:', err.message);
      process.exit(1);
    });
}

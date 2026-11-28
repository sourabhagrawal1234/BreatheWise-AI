import { isUnitCompatibleWithCpcbNaqi, normalizePollutantCode } from './unitRegistry.js';

export const CPCB_AQI_CATEGORIES = [
  {
    name: 'Good',
    min: 0,
    max: 50,
    color: '#10B981',
    bgClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    impact: 'Minimal impact.',
    guidance: 'Air quality is considered satisfactory for routine outdoor activities.',
  },
  {
    name: 'Satisfactory',
    min: 51,
    max: 100,
    color: '#84CC16',
    bgClass: 'bg-lime-50 text-lime-800 border-lime-200',
    impact: 'May cause minor breathing discomfort to sensitive people.',
    guidance: 'Most people can continue outdoor activities; unusually sensitive individuals should pace exertion.',
  },
  {
    name: 'Moderate',
    min: 101,
    max: 200,
    color: '#EAB308',
    bgClass: 'bg-amber-50 text-amber-800 border-amber-200',
    impact: 'May cause breathing discomfort to people with lung or heart conditions, children, and older adults.',
    guidance: 'Sensitive groups should reduce prolonged or heavy outdoor exertion and monitor local readings.',
  },
  {
    name: 'Poor',
    min: 201,
    max: 300,
    color: '#F97316',
    bgClass: 'bg-orange-50 text-orange-800 border-orange-200',
    impact: 'May cause breathing discomfort to people on prolonged exposure, and discomfort to people with heart conditions.',
    guidance: 'Prefer indoor alternatives for vigorous workouts, keep windows closed during peak traffic/smog hours, and protect sensitive family members.',
  },
  {
    name: 'Very Poor',
    min: 301,
    max: 400,
    color: '#EF4444',
    bgClass: 'bg-red-50 text-red-800 border-red-200',
    impact: 'May cause respiratory illness to the people on prolonged exposure. Effect may be more pronounced in sensitive groups.',
    guidance: 'Avoid prolonged outdoor exertion, shift exercise indoors, reduce indoor smoke sources, and use properly sized HEPA filtration if available.',
  },
  {
    name: 'Severe',
    min: 401,
    max: 500,
    color: '#7F1D1D',
    bgClass: 'bg-rose-950/10 text-rose-950 border-rose-300',
    impact: 'May affect healthy people and seriously impact those with existing respiratory or cardiac conditions.',
    guidance: 'Minimize outdoor exposure, stay indoors with clean indoor air practices, avoid high-traffic commutes when possible, and follow local official advisories.',
  },
];

// Official CPCB National Air Quality Index Breakpoints: [bpLo, bpHi, iLo, iHi]
export const CPCB_NAQI_BREAKPOINTS = {
  PM10: [
    [0, 50, 0, 50],
    [51, 100, 51, 100],
    [101, 250, 101, 200],
    [251, 350, 201, 300],
    [351, 430, 301, 400],
    [431, 600, 401, 500],
  ],
  'PM2.5': [
    [0, 30, 0, 50],
    [31, 60, 51, 100],
    [61, 90, 101, 200],
    [91, 120, 201, 300],
    [121, 250, 301, 400],
    [251, 500, 401, 500],
  ],
  NO2: [
    [0, 40, 0, 50],
    [41, 80, 51, 100],
    [81, 180, 101, 200],
    [181, 280, 201, 300],
    [281, 400, 301, 400],
    [401, 800, 401, 500],
  ],
  O3: [
    [0, 50, 0, 50],
    [51, 100, 51, 100],
    [101, 168, 101, 200],
    [169, 208, 201, 300],
    [209, 748, 301, 400],
    [749, 1000, 401, 500],
  ],
  CO: [
    [0, 1.0, 0, 50],
    [1.1, 2.0, 51, 100],
    [2.1, 10.0, 101, 200],
    [10.1, 17.0, 201, 300],
    [17.1, 34.0, 301, 400],
    [34.1, 60.0, 401, 500],
  ],
  SO2: [
    [0, 40, 0, 50],
    [41, 80, 51, 100],
    [81, 380, 101, 200],
    [381, 800, 201, 300],
    [801, 1600, 301, 400],
    [1601, 2500, 401, 500],
  ],
  NH3: [
    [0, 200, 0, 50],
    [201, 400, 51, 100],
    [401, 800, 101, 200],
    [801, 1200, 201, 300],
    [1201, 1800, 301, 400],
    [1801, 2500, 401, 500],
  ],
  PB: [
    [0, 0.5, 0, 50],
    [0.51, 1.0, 51, 100],
    [1.1, 2.0, 101, 200],
    [2.1, 3.0, 201, 300],
    [3.1, 3.5, 301, 400],
    [3.51, 5.0, 401, 500],
  ],
};

export function classifyCpcbAqi(aqiValue) {
  if (aqiValue === null || aqiValue === undefined || Number.isNaN(Number(aqiValue))) {
    return {
      category: 'Unavailable',
      color: '#64748B',
      impact: 'Verified AQI value is not available in this observation.',
      guidance: 'Review individual pollutant concentrations and measurement timestamps before making decisions.',
    };
  }
  const num = Number(aqiValue);
  const match =
    CPCB_AQI_CATEGORIES.find((c) => num >= c.min && num <= c.max) ||
    (num > 500 ? CPCB_AQI_CATEGORIES[CPCB_AQI_CATEGORIES.length - 1] : CPCB_AQI_CATEGORIES[0]);
  return {
    category: match.name,
    color: match.color,
    impact: match.impact,
    guidance: match.guidance,
  };
}

/**
 * Compute official CPCB sub-index for a single pollutant concentration in verified units.
 */
export function computePollutantSubIndex(pollutant, concentration, unit = '') {
  if (concentration === null || concentration === undefined || String(concentration).trim() === '') {
    return null;
  }
  const code = normalizePollutantCode(pollutant);
  const num = Number(concentration);
  if (!Number.isFinite(num) || num < 0) return null;
  if (unit && !isUnitCompatibleWithCpcbNaqi(code, unit)) return null;

  const brackets = CPCB_NAQI_BREAKPOINTS[code];
  if (!brackets) return null;

  // Locate exact bracket or bridge narrow boundary gaps cleanly (e.g., 30 < c < 31)
  for (let i = 0; i < brackets.length; i += 1) {
    const [bpLo, bpHi, iLo, iHi] = brackets[i];
    if (num >= bpLo && num <= bpHi) {
      const sub = ((iHi - iLo) / (bpHi - bpLo)) * (num - bpLo) + iLo;
      return Math.min(500, Math.max(0, Math.round(sub)));
    }
    const next = brackets[i + 1];
    if (next && num > bpHi && num < next[0]) {
      const sub = ((next[2] - iHi) / (next[0] - bpHi)) * (num - bpHi) + iHi;
      return Math.min(500, Math.max(0, Math.round(sub)));
    }
  }

  // Above highest documented breakpoint -> cap at 500 (Severe)
  const last = brackets[brackets.length - 1];
  if (num > last[1]) return 500;
  return null;
}

/**
 * Calculate Indian AQI using official CPCB NAQI methodology strictly when
 * verified concentration units, averaging compatibility, and sufficiency rules are satisfied.
 */
export function calculateCpcbNaqi(
  pollutants = [],
  { averagingVerified = false, observationTime = null, dataSource = '' } = {}
) {
  if (!averagingVerified) {
    return {
      aqiSourceType: 'unavailable',
      aqiSourceLabel: 'AQI unavailable',
      aqiValue: null,
      aqiCategory: 'Unavailable',
      dominantPollutant: '',
      subIndices: [],
      calculationMethod: 'Not calculated — required CPCB 24h/8h averaging window is not verified',
      observationTime,
      dataSource,
      sufficiencyReason: 'AQI unavailable – insufficient valid pollutant data (24h/8h averaging window unverified).',
    };
  }

  const subIndices = [];
  const seen = new Set();

  for (const p of pollutants || []) {
    const code = normalizePollutantCode(p.pollutant);
    if (seen.has(code)) continue;
    const rawConc = p.avg ?? p.value;
    if (rawConc === null || rawConc === undefined || String(rawConc).trim() === '') continue;
    const val = Number(rawConc);
    const unit = String(p.unit || '').trim();
    if (!Number.isFinite(val) || val < 0) continue;
    if (!isUnitCompatibleWithCpcbNaqi(code, unit)) continue;

    const sub = computePollutantSubIndex(code, val, unit);
    if (sub !== null) {
      seen.add(code);
      subIndices.push({
        pollutant: code,
        concentration: val,
        unit,
        subIndex: sub,
        category: classifyCpcbAqi(sub).category,
      });
    }
  }

  const hasParticulate = subIndices.some((s) => s.pollutant === 'PM2.5' || s.pollutant === 'PM10');
  if (subIndices.length < 3 || !hasParticulate) {
    return {
      aqiSourceType: 'unavailable',
      aqiSourceLabel: 'AQI unavailable',
      aqiValue: null,
      aqiCategory: 'Unavailable',
      dominantPollutant: '',
      subIndices,
      calculationMethod: 'CPCB NAQI requires >= 3 valid pollutants in verified units including PM2.5 or PM10',
      observationTime,
      dataSource,
      sufficiencyReason:
        'AQI unavailable – insufficient valid pollutant data (need >= 3 verified compatible pollutants including PM2.5 or PM10).',
    };
  }

  const dominant = subIndices.reduce((best, cur) => (cur.subIndex > best.subIndex ? cur : best), subIndices[0]);
  const aqiMeta = classifyCpcbAqi(dominant.subIndex);

  return {
    aqiSourceType: 'calculated_cpcb_methodology',
    aqiSourceLabel: 'Calculated Indian AQI (CPCB methodology)',
    aqiValue: dominant.subIndex,
    aqiCategory: aqiMeta.category,
    dominantPollutant: dominant.pollutant,
    subIndices,
    calculationMethod: 'Official CPCB NAQI piecewise linear breakpoint interpolation (max sub-index)',
    observationTime,
    dataSource,
    sufficiencyReason: `Calculated from ${subIndices.length} verified CPCB-compatible pollutants including ${
      subIndices.find((s) => s.pollutant === 'PM2.5' || s.pollutant === 'PM10')?.pollutant
    }.`,
  };
}

/**
 * Resolve station AQI result cleanly across A. Official CPCB AQI,
 * B. Calculated Indian AQI (CPCB methodology), and C. AQI unavailable.
 */
export function resolveAqiResult({
  officialAqi = null,
  predominantPollutant = '',
  pollutants = [],
  provider = '',
  averagingVerified = false,
  observationTime = null,
  dataSource = '',
} = {}) {
  if (officialAqi !== null && officialAqi !== undefined && Number.isFinite(Number(officialAqi))) {
    const val = Math.round(Number(officialAqi));
    const meta = classifyCpcbAqi(val);
    const subAttempt = averagingVerified
      ? calculateCpcbNaqi(pollutants, { averagingVerified, observationTime, dataSource }).subIndices
      : [];
    return {
      aqiSourceType: 'official_cpcb',
      aqiSourceLabel: 'Official CPCB AQI',
      aqiValue: val,
      aqiCategory: meta.category,
      dominantPollutant: predominantPollutant || '',
      subIndices: subAttempt,
      calculationMethod: 'Official composite AQI reported directly by CPCB',
      observationTime,
      dataSource,
      sufficiencyReason: 'Explicit official CPCB AQI supplied in source record.',
    };
  }

  if (provider !== 'cpcb') {
    return {
      aqiSourceType: 'unavailable',
      aqiSourceLabel: 'AQI unavailable',
      aqiValue: null,
      aqiCategory: 'Unavailable',
      dominantPollutant: '',
      subIndices: [],
      calculationMethod: 'Not calculated — official CPCB AQI applies only to CPCB compliant 24h/8h station streams',
      observationTime,
      dataSource,
      sufficiencyReason:
        provider === 'open-meteo'
          ? 'AQI unavailable – Open-Meteo provides modelled atmospheric estimates rather than official CPCB station observations.'
          : 'AQI unavailable – OpenAQ reports short-interval sensor streams without official CPCB 24h/8h averaging.',
    };
  }

  return calculateCpcbNaqi(pollutants, { averagingVerified, observationTime, dataSource });
}

export function formatPollutantValue(rawValue) {
  if (rawValue === null || rawValue === undefined || String(rawValue).trim() === '') return null;
  const num = Number(rawValue);
  if (!Number.isFinite(num)) return null;
  if (num === 0) return 0;
  const abs = Math.abs(num);
  if (abs >= 10) return Number(num.toFixed(2));
  if (abs >= 1) return Number(num.toFixed(3));
  return Number(num.toPrecision(4));
}

export const SOURCE_DEFAULT_THRESHOLDS = {
  cpcb: { freshMinutes: 120, delayedMinutes: 360, staleMinutes: 1440 },
  openaq: { freshMinutes: 90, delayedMinutes: 360, staleMinutes: 1440 },
  'open-meteo': { freshMinutes: 90, delayedMinutes: 360, staleMinutes: 1440 },
};

export function resolveSourceThresholds(provider = '', thresholds = {}) {
  const normalizedProvider = provider === 'open-meteo' ? 'open-meteo' : provider === 'cpcb' ? 'cpcb' : 'openaq';
  const base = SOURCE_DEFAULT_THRESHOLDS[normalizedProvider] || SOURCE_DEFAULT_THRESHOLDS.openaq;
  const byProv = thresholds?.byProvider?.[normalizedProvider] || {};
  return {
    freshMinutes: byProv.freshMinutes ?? thresholds?.freshMinutes ?? base.freshMinutes,
    delayedMinutes: byProv.delayedMinutes ?? thresholds?.delayedMinutes ?? base.delayedMinutes,
    staleMinutes: byProv.staleMinutes ?? thresholds?.staleMinutes ?? base.staleMinutes,
  };
}

export function computeFreshnessDetails(
  measurementTime,
  thresholds = {},
  { isModelled = false, provider = '' } = {}
) {
  const effectiveProvider = provider || (isModelled ? 'open-meteo' : 'openaq');
  const resolved = resolveSourceThresholds(effectiveProvider, thresholds);
  const freshMax = resolved.freshMinutes;
  const delayedMax = resolved.delayedMinutes;
  const staleMax = resolved.staleMinutes;
  const normalizedThresholds = { freshMinutes: freshMax, delayedMinutes: delayedMax, staleMinutes: staleMax };

  if (!measurementTime) {
    return {
      status: 'Unavailable',
      ageMinutes: null,
      thresholds: normalizedThresholds,
      reason: 'No verified timestamp was provided by the upstream source.',
      modelRecency: isModelled ? 'Unavailable' : null,
    };
  }

  const ts = new Date(measurementTime).getTime();
  if (Number.isNaN(ts)) {
    return {
      status: 'Unavailable',
      ageMinutes: null,
      thresholds: normalizedThresholds,
      reason: 'Upstream timestamp could not be parsed.',
      modelRecency: isModelled ? 'Unavailable' : null,
    };
  }

  const ageMinutes = Math.round((Date.now() - ts) / 60000);

  if (isModelled) {
    if (ageMinutes < 0) {
      return {
        status: 'Fresh',
        ageMinutes,
        thresholds: normalizedThresholds,
        reason: `Forecast step is valid ${Math.abs(ageMinutes)} min ahead of current time.`,
        modelRecency: 'Forecast Ahead / Current Step',
      };
    }
    if (ageMinutes <= freshMax) {
      return {
        status: 'Fresh',
        ageMinutes,
        thresholds: normalizedThresholds,
        reason: `Model output valid time is ${ageMinutes} min ago (within ${freshMax} min window).`,
        modelRecency: 'Current Model Run',
      };
    }
    if (ageMinutes <= delayedMax) {
      return {
        status: 'Delayed',
        ageMinutes,
        thresholds: normalizedThresholds,
        reason: `Model valid time is ${ageMinutes} min old (exceeds ${freshMax} min; within ${delayedMax} min).`,
        modelRecency: 'Previous Model Slot',
      };
    }
    return {
      status: 'Stale',
      ageMinutes,
      thresholds: normalizedThresholds,
      reason: `Model output is ${ageMinutes} min old (exceeds ${delayedMax} min window).`,
      modelRecency: 'Outdated Model Run',
    };
  }

  if (ageMinutes < 0) {
    return {
      status: 'Fresh',
      ageMinutes: 0,
      thresholds: normalizedThresholds,
      reason: 'Station timestamp is current (minor clock offset).',
      modelRecency: null,
    };
  }
  if (ageMinutes <= freshMax) {
    return {
      status: 'Fresh',
      ageMinutes,
      thresholds: normalizedThresholds,
      reason: `Ground observation is ${ageMinutes} min old (within ${freshMax} min Fresh threshold).`,
      modelRecency: null,
    };
  }
  if (ageMinutes <= delayedMax) {
    return {
      status: 'Delayed',
      ageMinutes,
      thresholds: normalizedThresholds,
      reason: `Ground observation is ${ageMinutes} min old (exceeds ${freshMax} min Fresh threshold; within ${delayedMax} min Delayed window).`,
      modelRecency: null,
    };
  }
  return {
    status: 'Stale',
    ageMinutes,
    thresholds: normalizedThresholds,
    reason: `Ground observation is ${ageMinutes} min old (exceeds ${delayedMax} min Delayed threshold${
      ageMinutes > staleMax ? ` and ${staleMax} min Stale limit` : ''
    }).`,
    modelRecency: null,
  };
}

export function computeFreshness(measurementTime, thresholds = {}, options = {}) {
  return computeFreshnessDetails(measurementTime, thresholds, options).status;
}

export function slugifyCity(city) {
  return String(city || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

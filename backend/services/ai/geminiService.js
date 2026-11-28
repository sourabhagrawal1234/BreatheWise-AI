import { GoogleGenAI, Type } from '@google/genai';
import { env } from '../../config/env.js';
import { classifyCpcbAqi, resolveAqiResult } from '../airQuality/aqiRules.js';

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: { type: Type.STRING },
    location: { type: Type.STRING },
    dataUsed: { type: Type.ARRAY, items: { type: Type.STRING } },
    dataTimestamp: { type: Type.STRING },
    dataLimitations: { type: Type.ARRAY, items: { type: Type.STRING } },
    recommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
    reasoning: { type: Type.ARRAY, items: { type: Type.STRING } },
    indoorGuidance: { type: Type.ARRAY, items: { type: Type.STRING } },
    alternativeActivities: { type: Type.ARRAY, items: { type: Type.STRING } },
    sources: { type: Type.ARRAY, items: { type: Type.STRING } },
    disclaimer: { type: Type.STRING },
  },
  required: [
    'summary',
    'location',
    'dataUsed',
    'dataTimestamp',
    'dataLimitations',
    'recommendations',
    'reasoning',
    'indoorGuidance',
    'alternativeActivities',
    'sources',
    'disclaimer',
  ],
};

const SUPPORTED_GEMINI_MODELS = new Set([
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-flash-latest',
  'gemini-3.1-pro-preview',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
]);

const DEFAULT_LIVE_GEMINI_MODEL = 'gemini-3-flash-preview';

const geminiStats = {
  lastAttemptAt: null,
  lastSuccessAt: null,
  lastError: null,
  lastModelUsed: null,
};

export function getGeminiStatus() {
  return {
    configured: Boolean(env.geminiApiKey),
    configuredModel: resolveGeminiModel(),
    ...geminiStats,
  };
}

function resolveGeminiModel() {
  return SUPPORTED_GEMINI_MODELS.has(env.geminiModel) ? env.geminiModel : DEFAULT_LIVE_GEMINI_MODEL;
}

function resolveSourceCategoryLabel(measurement) {
  if (!measurement) return 'No verified measurement source';
  const aqiType = measurement.aqiResult?.aqiSourceType;
  if (measurement.provider === 'open-meteo') {
    return 'CAMS Modelled Estimate (Open-Meteo / ECMWF CAMS Global — NOT ground observation)';
  }
  if (measurement.provider === 'openaq') {
    return 'OpenAQ Ground Sensor (short-interval physical sensor — not official composite AQI)';
  }
  if (measurement.provider === 'cpcb') {
    if (aqiType === 'official_cpcb') return 'Official CPCB Ground Station (Official CPCB AQI)';
    if (aqiType === 'calculated_cpcb_methodology') {
      return 'CPCB Ground Station — Calculated Indian AQI (CPCB methodology)';
    }
    return 'CPCB Ground Station (verified station pollutant metrics; Official/Calculated AQI unavailable)';
  }
  return measurement.source || String(measurement.provider || 'Unknown source');
}

function withTimeout(promise, timeoutMs, message) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      const timer = setTimeout(() => reject(new Error(message)), timeoutMs);
      timer.unref?.();
    }),
  ]);
}

let geminiClientOverride = null;

export function setGeminiClientOverride(client) {
  geminiClientOverride = client;
}

const STANDARD_DISCLAIMER =
  'BreatheWise AI provides educational environmental guidance based on verified available monitoring data. It is not medical advice; consult a qualified healthcare professional for personal health conditions.';

function getEffectiveAqiInfo(measurement) {
  if (!measurement) {
    return {
      aqiValue: null,
      aqiSourceType: 'unavailable',
      aqiSourceLabel: 'AQI unavailable',
      aqiCategory: 'Unavailable',
      sufficiencyReason: 'No measurement record available.',
    };
  }
  if (measurement.aqiResult?.aqiSourceType) {
    return measurement.aqiResult;
  }
  return resolveAqiResult({
    officialAqi: measurement.officialAqi ?? null,
    predominantPollutant: measurement.predominantPollutant || '',
    pollutants: measurement.pollutants || [],
    provider: measurement.provider,
    averagingVerified: false,
    observationTime: measurement.measurementTime || null,
    dataSource: resolveSourceCategoryLabel(measurement),
  });
}

function buildDeterministicFallback({ userMessage, locationLabel, measurement, familyPref, userProfile, reason }) {
  const hasMeasurement = Boolean(measurement);
  const aqiInfo = getEffectiveAqiInfo(measurement);
  const effectiveAqi = aqiInfo.aqiValue;
  const aqiMeta = classifyCpcbAqi(effectiveAqi);
  const freshness = measurement?.freshness || measurement?.freshnessStatus || 'Unavailable';
  const sourceCategory = resolveSourceCategoryLabel(measurement);
  const observedIso = measurement?.observedAt || measurement?.measurementTime
    ? new Date(measurement.observedAt || measurement.measurementTime).toISOString()
    : 'Unavailable';
  const fetchedIso = measurement?.fetchedAt || measurement?.fetchTime
    ? new Date(measurement.fetchedAt || measurement.fetchTime).toISOString()
    : 'Unavailable';

  const dataUsed = hasMeasurement
    ? [
        `Source: ${sourceCategory}`,
        `Freshness: ${freshness} (Observed: ${observedIso}; Fetched: ${fetchedIso})`,
        effectiveAqi !== null
          ? `${aqiInfo.aqiSourceLabel}: ${effectiveAqi} (${aqiMeta.category})`
          : aqiInfo.sufficiencyReason || 'AQI unavailable – insufficient valid pollutant data',
        ...(measurement.pollutants || []).map((p) => `${p.pollutant}: ${p.avg ?? p.value} ${p.unit}`),
      ]
    : ['No live or cached monitoring measurements available for the requested location.'];

  const limitations = [];
  if (!hasMeasurement) {
    limitations.push('No verified real-time station or model observation was available for this location.');
  } else {
    if (freshness !== 'Fresh') {
      limitations.push(`Latest reading freshness is "${freshness}" (observed ${observedIso}), so conditions may have shifted.`);
    }
    if (measurement.provider === 'open-meteo') {
      limitations.push('Source is Open-Meteo / CAMS Global (Modelled Atmospheric Estimate at ~0.4° / 45 km), not a ground monitor.');
    }
    if (effectiveAqi === null) {
      limitations.push(
        aqiInfo.sufficiencyReason ||
          'Verified AQI (official CPCB or calculated CPCB methodology) is unavailable for this observation.'
      );
    }
    if (Array.isArray(measurement.qualityFlags) && measurement.qualityFlags.length > 0) {
      limitations.push(`Data quality notes: ${measurement.qualityFlags.slice(0, 3).join('; ')}.`);
    }
  }
  if (reason) {
    limitations.push(reason);
  }

  const recommendations = [];
  const reasoning = [];
  const indoorGuidance = [
    'Keep cooking areas ventilated using exhaust fans or open kitchen vents during cooking.',
    'Use damp mopping instead of dry sweeping to avoid resuspending settled particulate dust.',
    'Houseplants alone do not substitute for mechanical ventilation or appropriately sized HEPA filtration.',
  ];
  const alternativeActivities = [];

  if (!hasMeasurement || freshness === 'Stale' || freshness === 'Unavailable') {
    recommendations.push(
      'Check the latest verified local monitoring station before planning strenuous outdoor exercise.'
    );
    recommendations.push(
      'Take conservative precautions if visible haze or traffic smog is present, especially for sensitive household members.'
    );
    reasoning.push(`Because verified data is unavailable or "${freshness}", conservative outdoor precautions apply.`);
    alternativeActivities.push('Indoor stretching, yoga, or light bodyweight mobility routines.');
  } else if (effectiveAqi !== null && effectiveAqi > 200) {
    recommendations.push(
      `Air quality is ${aqiMeta.category} (${aqiInfo.aqiSourceLabel}: ${effectiveAqi}). Shift vigorous outdoor workouts indoors today.`
    );
    recommendations.push('Avoid high-traffic roadside walks and reduce exposure duration outdoors.');
    reasoning.push(`${aqiInfo.aqiSourceLabel} (${effectiveAqi}) falls in the ${aqiMeta.category} CPCB band.`);
    alternativeActivities.push('Indoor treadmill/stationary cycling, yoga, or home strength workouts.');
    indoorGuidance.unshift('Keep outdoor windows closed during peak traffic/smog hours and run HEPA filtration if available.');
  } else if (effectiveAqi !== null && effectiveAqi > 100) {
    recommendations.push(
      `Air quality is ${aqiMeta.category} (${aqiInfo.aqiSourceLabel}: ${effectiveAqi}). Pace intense outdoor activity and shorten prolonged exertion.`
    );
    reasoning.push(`${aqiInfo.aqiSourceLabel} (${effectiveAqi}) falls in the Moderate (101–200) CPCB band.`);
    alternativeActivities.push('Shorten outdoor runs or move high-intensity sessions to ventilated indoor spaces.');
  } else if (effectiveAqi !== null) {
    recommendations.push(
      `${aqiInfo.aqiSourceLabel} is ${effectiveAqi} (${aqiMeta.category}). Standard outdoor routines are generally suitable while avoiding congested traffic corridors.`
    );
    reasoning.push(`Derived from ${aqiInfo.aqiSourceLabel} (${effectiveAqi}) within lower CPCB bands.`);
    alternativeActivities.push('Low-traffic park walks or moderate cycling away from arterial roads.');
  } else {
    recommendations.push(
      'Verified AQI is unavailable for this source. Review individual pollutant values and prioritize low-traffic routes away from heavy emissions.'
    );
    reasoning.push(
      `Guidance uses individual readings from ${sourceCategory} (${freshness}) without fabricating an AQI category.`
    );
    alternativeActivities.push('Moderate walking or cycling away from arterial traffic, or indoor workouts if visibility drops.');
  }

  if (familyPref?.childrenPresent || familyPref?.olderAdultsPresent || familyPref?.sensitiveGroupPrecautions) {
    recommendations.push(
      'Household profile notes children, older adults, or sensitive members: prioritize indoor alternatives or low-traffic morning/midday windows.'
    );
    reasoning.push('Applied household sensitivity flags (children, older adults, or sensitive precautions) from saved Family Preferences.');
  }
  if (familyPref?.outdoorWorkerPreference) {
    recommendations.push(
      'Outdoor work preference noted: schedule heavy physical tasks away from peak traffic hours and use well-fitted N95/FFP2 protection in dusty/smoky zones.'
    );
    reasoning.push('Included outdoor worker lifestyle precautions from saved Family Preferences.');
  }
  if (familyPref?.generalRequirements) {
    reasoning.push(`Considered user household/lifestyle note: "${familyPref.generalRequirements}".`);
  }

  return {
    summary: hasMeasurement
      ? `Based on ${sourceCategory} at "${measurement.stationName}" (${freshness}), ${
          effectiveAqi !== null ? `${aqiInfo.aqiSourceLabel} is ${effectiveAqi} (${aqiMeta.category}). ` : 'verified AQI is unavailable. '
        }${aqiMeta.guidance}`
      : `Unable to verify live air-quality readings for ${locationLabel || userProfile?.preferredCity || 'your selected location'} for "${userMessage.slice(
          0,
          80
        )}". Conservative precautions apply until live data is fetched.`,
    location: locationLabel || measurement?.city || userProfile?.preferredCity || 'Unspecified location',
    dataUsed,
    dataTimestamp: observedIso,
    dataLimitations: limitations,
    recommendations,
    reasoning,
    indoorGuidance,
    alternativeActivities,
    sources: hasMeasurement ? [sourceCategory, measurement.attribution].filter(Boolean) : ['No live provider reading available'],
    disclaimer: STANDARD_DISCLAIMER,
    fallbackUsed: true,
  };
}

function applySafetyRulesPostCheck(aiResponse, measurement) {
  const aqiInfo = getEffectiveAqiInfo(measurement);
  const sourceCategory = resolveSourceCategoryLabel(measurement);
  const observedIso =
    measurement?.observedAt || measurement?.measurementTime
      ? new Date(measurement.observedAt || measurement.measurementTime).toISOString()
      : 'Unavailable';

  const safe = {
    summary: aiResponse.summary || '',
    location: aiResponse.location || measurement?.city || 'Unknown',
    dataUsed: Array.isArray(aiResponse.dataUsed) ? aiResponse.dataUsed : [],
    dataTimestamp: observedIso !== 'Unavailable' ? observedIso : aiResponse.dataTimestamp || 'Unavailable',
    dataLimitations: Array.isArray(aiResponse.dataLimitations) ? aiResponse.dataLimitations : [],
    recommendations: Array.isArray(aiResponse.recommendations) ? aiResponse.recommendations : [],
    reasoning: Array.isArray(aiResponse.reasoning) ? aiResponse.reasoning : [],
    indoorGuidance: Array.isArray(aiResponse.indoorGuidance) ? aiResponse.indoorGuidance : [],
    alternativeActivities: Array.isArray(aiResponse.alternativeActivities)
      ? aiResponse.alternativeActivities
      : [],
    sources:
      Array.isArray(aiResponse.sources) && aiResponse.sources.length > 0
        ? aiResponse.sources
        : measurement?.attribution
          ? [sourceCategory, measurement.attribution]
          : ['No verified live source'],
    disclaimer: STANDARD_DISCLAIMER,
  };

  if (measurement && (measurement.freshness || measurement.freshnessStatus) !== 'Fresh') {
    const f = measurement.freshness || measurement.freshnessStatus;
    const freshnessNote = `Data freshness is "${f}" (observed ${observedIso}).`;
    if (!safe.dataLimitations.some((d) => d.includes(f))) {
      safe.dataLimitations.unshift(freshnessNote);
    }
  }

  if (measurement && aqiInfo.aqiValue === null) {
    const unavailableNote =
      aqiInfo.sufficiencyReason ||
      'Verified AQI (official or calculated CPCB) is unavailable for this reading; no AQI category was inferred.';
    if (!safe.dataLimitations.some((d) => /aqi/i.test(d) && /unavailable|not/i.test(d))) {
      safe.dataLimitations.unshift(unavailableNote);
    }
  }

  if (measurement?.provider === 'open-meteo') {
    if (!safe.dataLimitations.some((d) => /model|cams/i.test(d))) {
      safe.dataLimitations.unshift(
        'Open-Meteo / CAMS Global provides modelled atmospheric estimates (~0.4° / 45 km), not ground station truth.'
      );
    }
  }

  return safe;
}

export async function generateCopilotResponse({
  userMessage,
  locationLabel,
  measurement,
  familyPref,
  userProfile = null,
  historyMessages = [],
}) {
  if (!env.geminiApiKey) {
    return buildDeterministicFallback({
      userMessage,
      locationLabel,
      measurement,
      familyPref,
      userProfile,
      reason: 'GEMINI_API_KEY is not configured; deterministic rule-based guidance was generated.',
    });
  }

  geminiStats.lastAttemptAt = new Date().toISOString();

  try {
    const primaryModel = resolveGeminiModel();
    const ai = geminiClientOverride || new GoogleGenAI({ apiKey: env.geminiApiKey });
    const aqiInfo = getEffectiveAqiInfo(measurement);
    const sourceCategory = resolveSourceCategoryLabel(measurement);

    const validatedPollutants = (measurement?.pollutants || [])
      .filter((p) => Number.isFinite(Number(p.avg ?? p.value)) && Number(p.avg ?? p.value) >= 0)
      .map((p) => ({
        pollutant: p.pollutant,
        value: p.avg ?? p.value,
        min: p.min ?? null,
        max: p.max ?? null,
        unit: p.unit && p.unit !== 'Unit unavailable' ? p.unit : 'Unit not provided by source',
        unitVerified: Boolean(p.unitVerified),
        qualityFlag: p.qualityFlag || '',
      }));

    const contextBlock = {
      selectedLocation: locationLabel || measurement?.city || userProfile?.preferredCity || 'Not specified',
      verifiedMeasurement: measurement
        ? {
            sourceCategory,
            provider: measurement.provider,
            stationName: measurement.stationName,
            city: measurement.city,
            state: measurement.state,
            isModelledEstimate: measurement.provider === 'open-meteo',
            aqiStatus: {
              aqiSourceType: aqiInfo.aqiSourceType,
              aqiSourceLabel: aqiInfo.aqiSourceLabel,
              officialAqi: measurement.officialAqi ?? null,
              aqiValue: aqiInfo.aqiValue,
              aqiCategory: aqiInfo.aqiCategory,
              dominantPollutant: aqiInfo.dominantPollutant || '',
              subIndices: aqiInfo.subIndices || [],
              sufficiencyReason: aqiInfo.sufficiencyReason || '',
            },
            pollutants: validatedPollutants,
            observedAt: measurement.observedAt || measurement.measurementTime || null,
            fetchedAt: measurement.fetchedAt || measurement.fetchTime || null,
            freshness: measurement.freshness || measurement.freshnessStatus || 'Unavailable',
            qualityFlags: measurement.qualityFlags || [],
            attribution: measurement.attribution,
          }
        : null,
      userLifestyleAndFamily: familyPref
        ? {
            householdSize: familyPref.householdSize,
            childrenPresent: familyPref.childrenPresent,
            olderAdultsPresent: familyPref.olderAdultsPresent,
            sensitiveGroupPrecautions: familyPref.sensitiveGroupPrecautions,
            outdoorWorkerPreference: familyPref.outdoorWorkerPreference,
            generalRequirements: familyPref.generalRequirements,
            householdProfiles: familyPref.householdProfiles || [],
          }
        : null,
    };

    const systemInstruction = `You are BreatheWise Copilot, an explainable urban air quality and family safety assistant.
STRICT SAFETY & ACCURACY RULES:
1. NEVER invent, estimate, or hallucinate any AQI number, AQI category, pollutant concentration, or timestamp. Use ONLY verifiedMeasurement JSON.
2. Distinguish clearly between: (a) Official CPCB AQI, (b) Calculated Indian AQI (CPCB methodology), (c) OpenAQ ground sensors, and (d) Open-Meteo/CAMS Global modelled estimates (NEVER call modelled data ground truth).
3. If aqiStatus.aqiValue is null, explicitly state that verified AQI is unavailable and discuss ONLY verified pollutant concentrations with their exact units (or note "Unit not provided by source").
4. If verifiedMeasurement is null or freshness is Delayed/Stale/Unavailable, state that limitation clearly in summary and dataLimitations.
5. Every response must address: (1) which data source was used, (2) which measurements influenced guidance, (3) data freshness/timestamps, (4) why the recommendation fits household members/children/older adults/outdoor or indoor activity, and (5) what data is unavailable.
6. Never claim medical diagnosis or cure; remember houseplants alone do not replace ventilation or HEPA filtration.`;

    const recentContext = historyMessages
      .slice(-4)
      .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
      .join('\n');

    const prompt = `${systemInstruction}

VERIFIED CONTEXT JSON:
${JSON.stringify(contextBlock, null, 2)}

RECENT CONVERSATION:
${recentContext || 'None'}

USER QUESTION:
${userMessage}`;

    const candidateModels = geminiClientOverride
      ? [primaryModel]
      : [...new Set([primaryModel, 'gemini-3-flash-preview', 'gemini-3.1-flash-lite'])];

    let result = null;
    let modelUsed = primaryModel;
    let lastModelErr = null;

    for (const candidate of candidateModels) {
      try {
        modelUsed = candidate;
        result = await withTimeout(
          ai.models.generateContent({
            model: candidate,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: RESPONSE_SCHEMA,
              temperature: 0.2,
              maxOutputTokens: 4096,
            },
          }),
          25000,
          'Gemini API request timed out'
        );
        break;
      } catch (err) {
        lastModelErr = err;
        const st = err?.status || err?.response?.status;
        if (geminiClientOverride || (st !== 404 && st !== 503)) {
          throw err;
        }
      }
    }

    if (!result && lastModelErr) {
      throw lastModelErr;
    }

    let parsed;
    try {
      const cleanedText =
        typeof result?.text === 'string'
          ? result.text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim()
          : '';
      parsed = cleanedText ? JSON.parse(cleanedText) : null;
    } catch {
      parsed = null;
    }

    if (!parsed || typeof parsed !== 'object' || typeof parsed.summary !== 'string' || !parsed.summary.trim()) {
      throw new Error('Malformed JSON output returned by AI model');
    }

    geminiStats.lastSuccessAt = new Date().toISOString();
    geminiStats.lastError = null;
    geminiStats.lastModelUsed = modelUsed;

    return {
      ...applySafetyRulesPostCheck(parsed, measurement),
      fallbackUsed: false,
      modelUsed,
    };
  } catch (err) {
    const status = err?.status || err?.response?.status;
    const msg = String(err?.message || '');
    geminiStats.lastError = msg.slice(0, 180);
    let reason;
    if (status === 429 || /quota|rate limit|resource_exhausted/i.test(msg)) {
      reason = 'Gemini API rate limit or quota exceeded; deterministic safety guidance was provided instead.';
    } else if (/timed out/i.test(msg)) {
      reason = 'Gemini API request timed out; deterministic safety guidance was provided instead.';
    } else if (/malformed/i.test(msg)) {
      reason = 'Gemini returned an unexpected output format; deterministic safety guidance was provided instead.';
    } else {
      reason = 'Gemini API unavailable; deterministic safety guidance was provided instead.';
    }
    return buildDeterministicFallback({
      userMessage,
      locationLabel,
      measurement,
      familyPref,
      userProfile,
      reason,
    });
  }
}

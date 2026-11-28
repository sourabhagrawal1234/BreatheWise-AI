import { classifyCpcbAqi } from './airQuality/aqiRules.js';

function getPollutantMetric(measurement, code) {
  const entry = (measurement?.pollutants || []).find((p) => p.pollutant === code);
  if (!entry) return null;
  const raw = entry.avg ?? entry.value;
  if (raw === null || raw === undefined || Number.isNaN(Number(raw))) return null;
  const unitText = entry.unit && !/unit not provided/i.test(entry.unit) ? ` ${entry.unit}` : '';
  return { value: Number(raw), formatted: `${raw}${unitText}`, unit: entry.unit || '' };
}

export function buildPersonalizedRecommendations({ locationLabel, measurement, familyPref }) {
  const officialAqi = measurement?.officialAqi ?? null;
  const aqiMeta = classifyCpcbAqi(officialAqi);
  const freshness = measurement?.freshness || 'Unavailable';
  const timestamp = measurement?.measurementTime || null;
  const stationName = measurement?.stationName || locationLabel;
  const sourceLabel = measurement?.attribution || 'No live monitoring source';
  const pm25 = getPollutantMetric(measurement, 'PM2.5');
  const pm10 = getPollutantMetric(measurement, 'PM10');
  const no2 = getPollutantMetric(measurement, 'NO2');

  const highParticulate =
    officialAqi === null && ((pm25 && pm25.value >= 120) || (pm10 && pm10.value >= 250));
  const moderateParticulate =
    officialAqi === null && !highParticulate && ((pm25 && pm25.value >= 60) || (pm10 && pm10.value >= 100));

  const sharedSupporting = {
    officialAqi,
    freshness,
    station: stationName,
    pm25: pm25?.value ?? null,
    pm10: pm10?.value ?? null,
  };

  const recs = [];

  if (!measurement || freshness === 'Stale' || freshness === 'Unavailable') {
    recs.push({
      title: 'Verify Fresh Local Readings Before Outdoor Exercise',
      category: 'outdoor_activity',
      reason: `Available data for ${locationLabel} (${stationName}) is marked "${freshness}". Sync live station readings before planning vigorous outdoor exercise.`,
      supportingData: sharedSupporting,
      location: locationLabel,
      measurementTimestamp: timestamp,
      source: sourceLabel,
    });
  } else if (officialAqi !== null && officialAqi >= 201) {
    recs.push({
      title: `Shift Vigorous Exercise Indoors (${aqiMeta.category} AQI ${officialAqi})`,
      category: 'outdoor_activity',
      reason: `Official AQI at ${stationName} is ${officialAqi} (${aqiMeta.category}), increasing respiratory load during heavy outdoor exertion.`,
      supportingData: { ...sharedSupporting, category: aqiMeta.category },
      location: locationLabel,
      measurementTimestamp: timestamp,
      source: sourceLabel,
    });
    recs.push({
      title: 'Minimize Peak-Traffic Commute Exposure',
      category: 'commute',
      reason: 'High particulate levels compound along congested corridors. Prefer enclosed metro/bus transit or off-peak travel windows.',
      supportingData: sharedSupporting,
      location: locationLabel,
      measurementTimestamp: timestamp,
      source: sourceLabel,
    });
  } else if (highParticulate) {
    recs.push({
      title: `Limit Vigorous Outdoor Activity — Elevated ${pm25 ? `PM2.5 (${pm25.formatted})` : `PM10 (${pm10.formatted})`}`,
      category: 'outdoor_activity',
      reason: `${stationName} reports ${pm25 ? `PM2.5 at ${pm25.formatted}` : `PM10 at ${pm10.formatted}`}${
        pm25 && pm10 ? ` and PM10 at ${pm10.formatted}` : ''
      }. Official CPCB composite AQI is unavailable from upstream source, but high particulate concentration warrants moving strenuous workouts indoors.`,
      supportingData: sharedSupporting,
      location: locationLabel,
      measurementTimestamp: timestamp,
      source: sourceLabel,
    });
    recs.push({
      title: 'Choose Enclosed Transit Over Roadside Walking or Cycling',
      category: 'commute',
      reason: `With ${pm25 ? `PM2.5 at ${pm25.formatted}` : `PM10 at ${pm10.formatted}`}${
        no2 ? ` and NO2 at ${no2.formatted}` : ''
      }, heavy corridor traffic amplifies inhaled particulates. Use enclosed metro/public transit where practical.`,
      supportingData: sharedSupporting,
      location: locationLabel,
      measurementTimestamp: timestamp,
      source: sourceLabel,
    });
  } else if (officialAqi !== null && officialAqi >= 101) {
    recs.push({
      title: `Pace Outdoor Activity (${aqiMeta.category} AQI ${officialAqi})`,
      category: 'outdoor_activity',
      reason: `Official AQI is ${officialAqi} (${aqiMeta.category}). Take shorter outdoor intervals away from busy roads if sensitive.`,
      supportingData: { ...sharedSupporting, category: aqiMeta.category },
      location: locationLabel,
      measurementTimestamp: timestamp,
      source: sourceLabel,
    });
  } else if (moderateParticulate) {
    recs.push({
      title: `Prefer Off-Peak Outdoor Windows (${pm25 ? `PM2.5 ${pm25.formatted}` : `PM10 ${pm10.formatted}`})`,
      category: 'outdoor_activity',
      reason: `${stationName} shows moderate particulate buildup (${
        pm25 ? `PM2.5: ${pm25.formatted}` : `PM10: ${pm10.formatted}`
      }; Official AQI unavailable from source). Opt for parks away from main roads during calmer midday hours.`,
      supportingData: sharedSupporting,
      location: locationLabel,
      measurementTimestamp: timestamp,
      source: sourceLabel,
    });
  } else {
    recs.push({
      title:
        officialAqi !== null
          ? `Outdoor Routine Suitable (${aqiMeta.category} AQI ${officialAqi})`
          : pm25 || pm10
            ? `Current Levels Tolerable (${pm25 ? `PM2.5 ${pm25.formatted}` : `PM10 ${pm10.formatted}`})`
            : 'Review Live Station Measurements Before Stepping Out',
      category: 'outdoor_activity',
      reason:
        officialAqi !== null
          ? `Observed AQI (${officialAqi}) at ${stationName} is within lower CPCB bands. Still prefer routes away from heavy diesel traffic.`
          : pm25 || pm10
            ? `${stationName} reports ${pm25 ? `PM2.5 at ${pm25.formatted}` : `PM10 at ${pm10.formatted}`} (Official CPCB AQI unavailable from upstream source). Monitor roadside traffic spikes before extended exercise.`
            : 'Station did not supply numeric PM2.5/PM10 concentration or composite AQI in this cycle.',
      supportingData: { ...sharedSupporting, pollutants: measurement?.pollutants || [] },
      location: locationLabel,
      measurementTimestamp: timestamp,
      source: sourceLabel,
    });
  }

  recs.push({
    title:
      highParticulate || (officialAqi !== null && officialAqi >= 201)
        ? 'Keep Windows Closed & Prioritize Indoor Exhaust + HEPA'
        : 'Indoor Kitchen Ventilation & Damp Dust Control',
    category: 'indoor_air',
    reason:
      highParticulate || (officialAqi !== null && officialAqi >= 201)
        ? `Outdoor ${pm25 ? `PM2.5 (${pm25.formatted})` : 'particulate load'} is high around ${locationLabel}. Keep roadside windows shut, run kitchen exhaust while cooking, damp-mop floors, and use bedroom HEPA filtration if available.`
        : 'Indoor cooking fumes and dry sweeping sharply elevate indoor PM2.5. Use kitchen exhaust fans and damp mopping rather than relying on houseplants.',
    supportingData: { ...sharedSupporting, indoorRule: 'source_control_and_ventilation' },
    location: locationLabel,
    measurementTimestamp: timestamp,
    source: 'BreatheWise Indoor Safety Rules',
  });

  if (familyPref?.childrenPresent || familyPref?.olderAdultsPresent || familyPref?.sensitiveGroupPrecautions) {
    recs.push({
      title: 'Family Sensitive-Group Precautionary Window',
      category: 'family_safety',
      reason:
        'Your household profile includes children, older adults, or sensitive-group preferences. Keep outdoor play/walks shorter and monitor local station timestamps closely.',
      supportingData: {
        ...sharedSupporting,
        childrenPresent: familyPref.childrenPresent,
        olderAdultsPresent: familyPref.olderAdultsPresent,
        sensitiveGroupPrecautions: familyPref.sensitiveGroupPrecautions,
      },
      location: locationLabel,
      measurementTimestamp: timestamp,
      source: sourceLabel,
    });
  }

  return recs;
}

export function buildDailyRoutinePlan({ locationLabel, measurement, familyPref }) {
  const aqi = measurement?.officialAqi ?? null;
  const pm25 = getPollutantMetric(measurement, 'PM2.5');
  const pm10 = getPollutantMetric(measurement, 'PM10');
  const highPollution =
    (aqi !== null && aqi > 200) || (aqi === null && ((pm25 && pm25.value >= 120) || (pm10 && pm10.value >= 250)));
  const moderatePollution =
    (aqi !== null && aqi > 100 && aqi <= 200) ||
    (aqi === null && !highPollution && ((pm25 && pm25.value >= 60) || (pm10 && pm10.value >= 100)));

  const evidenceWhy =
    aqi !== null
      ? `Based on observed Official AQI ${aqi} and diurnal dispersion patterns.`
      : pm25 || pm10
        ? `Based on observed ${pm25 ? `PM2.5 (${pm25.formatted})` : `PM10 (${pm10.formatted})`} at ${
            measurement?.stationName || locationLabel
          }; Official CPCB AQI unavailable from source.`
        : 'Conservative default when numeric readings are unavailable.';

  return {
    location: locationLabel,
    dataTimestamp: measurement?.measurementTime || null,
    freshness: measurement?.freshness || 'Unavailable',
    officialAqi: aqi,
    slots: [
      {
        period: 'Morning (6:00 AM – 10:00 AM)',
        outdoorGuidance: highPollution
          ? 'Avoid early-morning outdoor jogging; winter inversion can trap ground-level pollutants.'
          : 'Check live station freshness before morning walks; choose parks away from main roads.',
        indoorAlternative: 'Indoor mobility, yoga, or strength training with clean indoor ventilation.',
        commuteTip: 'Prefer metro/public rail or carpooling to reduce corridor emissions.',
        why: evidenceWhy,
      },
      {
        period: 'Afternoon (12:00 PM – 4:00 PM)',
        outdoorGuidance: highPollution
          ? 'Limit prolonged outdoor exposure; keep outdoor errands brief.'
          : moderatePollution
            ? 'Short outdoor errands are reasonable; sensitive family members should avoid strenuous exertion.'
            : 'Midday mixing often improves dispersion; verify current station timestamp before outdoor sports.',
        indoorAlternative: 'Ventilate rooms briefly only if outdoor readings are lower than indoor smoke/cooking buildup.',
        commuteTip: 'Combine errands into one trip to avoid extra vehicle cold-starts.',
        why: 'Afternoon boundary-layer mixing differs from morning/evening rush hours, and household sensitivity flags are applied.',
      },
      {
        period: 'Evening (5:00 PM – 9:00 PM)',
        outdoorGuidance: highPollution
          ? 'Keep windows closed during evening rush hour and avoid roadside exercise.'
          : 'Evening traffic spikes NO2 and PM2.5 near arterial roads; favor indoor family activities if levels rise.',
        indoorAlternative: 'Run kitchen exhaust while cooking dinner, damp-wipe surfaces, and use HEPA filtration in bedrooms if available.',
        commuteTip: 'Avoid idling in traffic; walk on low-traffic side streets when outdoor particulates are low.',
        why: familyPref?.childrenPresent || familyPref?.olderAdultsPresent
          ? 'Tailored for household members needing conservative evening protection.'
          : 'Tailored to evening rush-hour pollution patterns.',
      },
    ],
  };
}

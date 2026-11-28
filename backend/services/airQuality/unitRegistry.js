/**
 * Centralized Pollutant Metadata & Unit Validation Registry
 *
 * Strictly distinguishes verified source units from missing metadata.
 * Never guesses units from pollutant names or converts ppb/ppm to µg/m³
 * without explicit temperature/pressure assumptions.
 */

export const POLLUTANT_METADATA = {
  'PM2.5': {
    code: 'PM2.5',
    displayName: 'Fine Particulate Matter (PM2.5)',
    cpcbStandardUnit: 'µg/m³',
    cpcbAveragingWindow: '24-hour rolling average',
  },
  PM10: {
    code: 'PM10',
    displayName: 'Coarse Particulate Matter (PM10)',
    cpcbStandardUnit: 'µg/m³',
    cpcbAveragingWindow: '24-hour rolling average',
  },
  CO: {
    code: 'CO',
    displayName: 'Carbon Monoxide (CO)',
    cpcbStandardUnit: 'mg/m³',
    cpcbAveragingWindow: '8-hour rolling average',
  },
  NO2: {
    code: 'NO2',
    displayName: 'Nitrogen Dioxide (NO2)',
    cpcbStandardUnit: 'µg/m³',
    cpcbAveragingWindow: '24-hour rolling average',
  },
  SO2: {
    code: 'SO2',
    displayName: 'Sulphur Dioxide (SO2)',
    cpcbStandardUnit: 'µg/m³',
    cpcbAveragingWindow: '24-hour rolling average',
  },
  O3: {
    code: 'O3',
    displayName: 'Ground-Level Ozone (O3)',
    cpcbStandardUnit: 'µg/m³',
    cpcbAveragingWindow: '8-hour rolling average',
  },
  NH3: {
    code: 'NH3',
    displayName: 'Ammonia (NH3)',
    cpcbStandardUnit: 'µg/m³',
    cpcbAveragingWindow: '24-hour rolling average',
  },
  NO: {
    code: 'NO',
    displayName: 'Nitric Oxide (NO)',
    cpcbStandardUnit: 'µg/m³',
    cpcbAveragingWindow: 'Not in standard CPCB NAQI composite',
  },
  NOX: {
    code: 'NOX',
    displayName: 'Nitrogen Oxides (NOX)',
    cpcbStandardUnit: 'ppb / µg/m³',
    cpcbAveragingWindow: 'Not in standard CPCB NAQI composite',
  },
  PM1: {
    code: 'PM1',
    displayName: 'Ultrafine Particulate Matter (PM1)',
    cpcbStandardUnit: 'µg/m³',
    cpcbAveragingWindow: 'Not in standard CPCB NAQI composite',
  },
  UM003: {
    code: 'UM003',
    displayName: 'Particle Number Concentration (> 0.3 µm)',
    cpcbStandardUnit: 'particles/cm³',
    cpcbAveragingWindow: 'Not in standard CPCB NAQI composite',
  },
};

export function normalizePollutantCode(rawId) {
  const code = String(rawId || '').trim().toUpperCase();
  if (code === 'PM2.5' || code === 'PM25' || code === 'PM2_5') return 'PM2.5';
  if (code === 'PM10') return 'PM10';
  if (code === 'PM1') return 'PM1';
  if (code === 'UM003') return 'UM003';
  if (code === 'NO2' || code === 'NITROGEN_DIOXIDE') return 'NO2';
  if (code === 'SO2' || code === 'SULPHUR_DIOXIDE') return 'SO2';
  if (code === 'CO' || code === 'CARBON_MONOXIDE') return 'CO';
  if (code === 'OZONE' || code === 'O3') return 'O3';
  if (code === 'NH3') return 'NH3';
  if (code === 'NO') return 'NO';
  if (code === 'NOX') return 'NOX';
  return code || 'UNKNOWN';
}

export function isMicrogramPerCubicMeter(unit) {
  return /^[µμ]g\/m[³3]$/i.test(String(unit || '').trim());
}

export function isMilligramPerCubicMeter(unit) {
  return /^mg\/m[³3]$/i.test(String(unit || '').trim());
}

export function isMixingRatioUnit(unit) {
  return /^(ppb|ppm)$/i.test(String(unit || '').trim());
}

export function isParticleCountUnit(unit) {
  return /^particles\/cm[³3]$/i.test(String(unit || '').trim());
}

export function isUnitCompatibleWithCpcbNaqi(pollutant, unit) {
  const code = normalizePollutantCode(pollutant);
  if (code === 'CO') {
    return isMilligramPerCubicMeter(unit);
  }
  if (['PM2.5', 'PM10', 'NO2', 'SO2', 'O3', 'NH3'].includes(code)) {
    return isMicrogramPerCubicMeter(unit);
  }
  return false;
}

export function resolveUnitSourceLabel(provider, hasExplicitUnit) {
  if (!hasExplicitUnit) {
    if (provider === 'cpcb') {
      return 'Not provided in CPCB data.gov.in resource schema';
    }
    if (provider === 'openaq') {
      return 'Not provided in OpenAQ sensor parameter metadata';
    }
    return 'Not provided in upstream source metadata';
  }
  if (provider === 'cpcb') return 'CPCB API pollutant_unit metadata';
  if (provider === 'openaq') return 'OpenAQ v3 sensor.parameter.units metadata';
  if (provider === 'open-meteo') return 'Open-Meteo CAMS Global unit metadata';
  return 'Upstream source unit metadata';
}

/**
 * Validate and preserve pollutant measurement units strictly from verified metadata.
 */
export const MISSING_UNIT_LABEL = 'Unit not provided by source';

export function isMissingUnitLabel(unit) {
  const cleaned = String(unit || '').trim();
  return !cleaned || cleaned === MISSING_UNIT_LABEL || cleaned === 'Unit unavailable';
}

export function validateAndNormalizeUnit({
  provider = '',
  pollutant = '',
  sourceUnit = '',
  rawValue = null,
  hasTempPressure = false,
} = {}) {
  const code = normalizePollutantCode(pollutant);
  const cleanedUnit = isMissingUnitLabel(sourceUnit) ? '' : String(sourceUnit).trim();
  const unitVerified = Boolean(
    cleanedUnit &&
      (isMicrogramPerCubicMeter(cleanedUnit) ||
        isMilligramPerCubicMeter(cleanedUnit) ||
        isMixingRatioUnit(cleanedUnit) ||
        isParticleCountUnit(cleanedUnit))
  );

  const unitSource = resolveUnitSourceLabel(provider, Boolean(cleanedUnit));

  if (!cleanedUnit) {
    return {
      pollutant: code,
      unit: MISSING_UNIT_LABEL,
      originalUnit: MISSING_UNIT_LABEL,
      unitVerified: false,
      unitConverted: false,
      unitSource,
      conversionNote:
        provider === 'cpcb'
          ? `CPCB data.gov.in resource omits unit metadata; marked "${MISSING_UNIT_LABEL}" without guessing`
          : `Upstream unit metadata omitted; marked "${MISSING_UNIT_LABEL}" without guessing`,
      cpcbConcentrationCompatible: false,
      qualityFlag: MISSING_UNIT_LABEL,
    };
  }

  // Flag unverified ppb scale on OpenAQ CO / NOX without modifying value or relabeling unit
  const numVal = Number(rawValue);
  const isSuspiciousOpenAqScale =
    provider === 'openaq' &&
    cleanedUnit.toLowerCase() === 'ppb' &&
    Number.isFinite(numVal) &&
    ((code === 'CO' && numVal < 5) || (code === 'NOX' && numVal < 1));

  // Do NOT convert ppb/ppm to µg/m³ unless explicit T/P assumptions are verified
  if (isMixingRatioUnit(cleanedUnit) && !hasTempPressure) {
    return {
      pollutant: code,
      unit: cleanedUnit,
      originalUnit: cleanedUnit,
      unitVerified,
      unitConverted: false,
      unitSource,
      conversionNote: isSuspiciousOpenAqScale
        ? 'OpenAQ v3 reports "ppb"; upstream numeric scale unverified (original unit preserved without conversion)'
        : 'Reported directly in gas mixing ratio without unsupported mass conversion (requires temperature/pressure)',
      cpcbConcentrationCompatible: false,
      qualityFlag: isSuspiciousOpenAqScale ? 'Upstream unit scale unverified (OpenAQ reports ppb)' : '',
    };
  }

  return {
    pollutant: code,
    unit: cleanedUnit,
    originalUnit: cleanedUnit,
    unitVerified,
    unitConverted: false,
    unitSource,
    conversionNote:
      provider === 'open-meteo'
        ? 'Open-Meteo / CAMS Global direct unit'
        : `Reported directly by ${provider ? provider.toUpperCase() : 'source'} metadata without conversion`,
    cpcbConcentrationCompatible: isUnitCompatibleWithCpcbNaqi(code, cleanedUnit),
    qualityFlag: '',
  };
}

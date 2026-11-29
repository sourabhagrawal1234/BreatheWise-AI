import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  CPCB_CATEGORIES,
  POLLUTANT_CATALOG,
  formatAgeMinutes,
  formatConcentration,
  formatInrFromPaise,
  formatTimestamp,
  getActionableQualityFlags,
  getAqiCategoryStyle,
  getFreshnessBadgeClass,
  getSourceTypeDetails,
} from '../src/utils/aqiHelpers.js';

describe('Frontend AQI & Provenance Utilities', () => {
  it('maps CPCB categories and safely handles unavailable category', () => {
    assert.equal(CPCB_CATEGORIES.length, 6);
    assert.equal(getAqiCategoryStyle('Good').name, 'Good');
    assert.equal(getAqiCategoryStyle('Severe').range, '401 – 500');
    const unavailable = getAqiCategoryStyle('Unknown');
    assert.equal(unavailable.name, 'Official AQI unavailable');
    assert.equal(unavailable.range, 'N/A');
  });

  it('formats concentrations with precision preservation and safe fallbacks', () => {
    assert.equal(formatConcentration(null), '—');
    assert.equal(formatConcentration(undefined), '—');
    assert.equal(formatConcentration(''), '—');
    assert.equal(formatConcentration(0), '0');
    assert.equal(formatConcentration(42.567), '42.57');
    assert.equal(formatConcentration(1.2345), '1.234'); // IEEE 754: 1.2345.toFixed(3) === '1.234'
    assert.equal(formatConcentration(0.04567), '0.04567');
  });

  it('formats age minutes, INR currency, freshness classes, and IST timestamps cleanly', () => {
    assert.equal(formatAgeMinutes(null), 'Unknown age');
    assert.equal(formatAgeMinutes(45), '45 min ago');
    assert.equal(formatAgeMinutes(125), '2h 5m ago');
    assert.equal(formatAgeMinutes(-10), '10 min ahead');

    assert.match(getFreshnessBadgeClass('Fresh'), /emerald/);
    assert.match(getFreshnessBadgeClass('Delayed'), /amber/);
    assert.match(getFreshnessBadgeClass('Stale'), /orange/);
    assert.match(getFreshnessBadgeClass('Unavailable'), /slate/);

    assert.match(formatInrFromPaise(29900), /299\.00/);
    assert.equal(formatTimestamp(null), 'Unavailable');
    assert.equal(formatTimestamp('not-a-date'), 'Unavailable');
    assert.match(formatTimestamp('2026-11-28T10:30:00.000Z'), /IST$/);
  });

  it('keeps CPCB, OpenAQ, and Open-Meteo source provenance strictly separated', () => {
    const cpcb = getSourceTypeDetails({
      station: { provider: 'cpcb', spatialResolution: 'Fixed station' },
      latestMeasurement: { officialAqi: 142, measurementTime: '2026-11-28T06:00:00Z' },
    });
    assert.equal(cpcb.isModelled, false);
    assert.equal(cpcb.officialAqiStatus, 'Official CPCB AQI');

    const openaq = getSourceTypeDetails({
      station: { provider: 'openaq', locationId: '8118', stationOwnerName: 'DPCC' },
      latestMeasurement: { measurementTime: '2026-11-28T06:00:00Z' },
    });
    assert.equal(openaq.isModelled, false);
    assert.equal(openaq.locationId, '8118');
    assert.equal(openaq.officialAqiStatus, 'Official AQI unavailable');

    const cams = getSourceTypeDetails({
      station: { provider: 'open-meteo' },
      latestMeasurement: { forecastValidTime: '2026-11-28T06:00:00Z' },
    });
    assert.equal(cams.isModelled, true);
    assert.equal(cams.validTimestampLabel, 'Forecast Valid Timestamp');
    assert.equal(cams.officialAqiStatus, 'Official AQI unavailable');
  });

  it('filters routine schema notices from actionable quality flags and exports pollutant catalog', () => {
    const flags = getActionableQualityFlags([
      'Official AQI unavailable for this sensor',
      'Missing avg_value for NO',
      'Station offline for calibration maintenance',
    ]);
    assert.deepEqual(flags, ['Station offline for calibration maintenance']);
    assert.ok(POLLUTANT_CATALOG.some((p) => p.code === 'PM2.5'));
  });
});

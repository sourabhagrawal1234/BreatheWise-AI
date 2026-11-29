import React from 'react';
import { Link } from 'react-router-dom';
import { FreshnessBadge, MeasurementStatusBadge } from '../common/UI.jsx';
import {
  formatAgeMinutes,
  formatConcentration,
  formatTimestamp,
  getSourceTypeDetails,
} from '../../utils/aqiHelpers.js';

const GASEOUS_POLLUTANTS = ['CO', 'NO', 'NO2', 'NOX', 'SO2', 'O3'];

/**
 * Renders methodology summaries and non-averaged comparison tables across providers and point stations.
 */
export function SourceComparisonSection({ cpcbItems, openaqItems, openMeteoItems }) {
  const summaryRows = [
    {
      label: '1. CPCB / data.gov.in',
      category: 'Official Indian AQI Station',
      scale: 'Fixed regulatory station',
      entries: cpcbItems,
    },
    {
      label: '2. OpenAQ v3',
      category: 'Ground Monitoring Sensor Observation',
      scale: 'Point physical sensor',
      entries: openaqItems,
    },
    {
      label: '3. Open-Meteo / CAMS Global',
      category: 'Modelled Atmospheric Estimate',
      scale: 'Approximately 0.4° / 45 km grid',
      entries: openMeteoItems,
    },
  ];

  const groundStations = [...cpcbItems, ...openaqItems];

  return (
    <>
      <div className="bw-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-bold text-sm text-[#06382B]">Data Source Information</h3>
          <Link to="/data-sources" className="text-xs font-semibold text-[#0F8A7B] hover:underline">
            Full methodology →
          </Link>
        </div>
        <div className="grid md:grid-cols-3 gap-4 text-xs text-slate-600">
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5 space-y-1">
            <div className="font-bold text-[#06382B]">CPCB Ground Station</div>
            <p>
              Official regulatory monitoring stations integrated via data.gov.in. Provides 24h/8h
              station records (`min_value`, `avg_value`, `max_value`). Official AQI is displayed only
              when supplied or verified under CPCB NAQI methodology.
            </p>
          </div>
          <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-3.5 space-y-1">
            <div className="font-bold text-[#06382B]">OpenAQ Ground Sensor</div>
            <p>
              Physical open monitoring sensor streams preserving exact parameter units (`ppb`, `ppm`,
              `µg/m³`) and sensor IDs without combining disparate sensors or generating fake
              composite AQI values.
            </p>
          </div>
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-1">
            <div className="font-bold text-[#06382B]">CAMS Modelled Estimate</div>
            <p>
              Gridded atmospheric model estimates from Open-Meteo / ECMWF CAMS Global (~0.4° / 45 km
              spatial resolution). Never equated with ground station measurements or official CPCB AQI.
            </p>
          </div>
        </div>
      </div>

      <div className="bw-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 bg-[#F3FAF8] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-bold text-sm text-[#06382B]">
              Data Source Comparison (Never Merged or Averaged)
            </h3>
            <p className="text-[11px] text-slate-500">
              Regulatory CPCB AQI, ground monitoring sensors (OpenAQ), and modelled grid estimates
              (Open-Meteo / CAMS Global) measure different scopes and are presented separately.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[680px]">
            <thead className="bg-slate-50 text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-2.5">Source</th>
                <th className="px-4 py-2.5">Data Category</th>
                <th className="px-4 py-2.5">Spatial Scale</th>
                <th className="px-4 py-2.5">Official CPCB AQI</th>
                <th className="px-4 py-2.5">Sample Pollutant Range / Reading</th>
                <th className="px-4 py-2.5">Freshness / Model Recency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summaryRows.map((row) => {
                const first = row.entries[0] || null;
                const firstPm25 = first?.latestMeasurement?.pollutants?.find(
                  (p) => p.pollutant === 'PM2.5'
                );
                const firstAqi = first?.latestMeasurement?.officialAqi;
                return (
                  <tr key={row.label}>
                    <td className="px-4 py-3 font-bold text-[#06382B]">{row.label}</td>
                    <td className="px-4 py-3 text-slate-700">{row.category}</td>
                    <td className="px-4 py-3 text-slate-500">{row.scale}</td>
                    <td className="px-4 py-3 font-semibold">
                      {firstAqi !== null && firstAqi !== undefined
                        ? `AQI ${firstAqi}`
                        : 'Official AQI unavailable'}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      {firstPm25
                        ? `PM2.5: ${formatConcentration(firstPm25.value)} ${firstPm25.unit} (${row.entries.length} ${
                            row.entries.length === 1 ? 'source' : 'sources'
                          })`
                        : row.entries.length > 0
                          ? `${row.entries.length} source(s) active`
                          : 'Unavailable'}
                    </td>
                    <td className="px-4 py-3">
                      {first?.latestMeasurement ? (
                        <div className="flex flex-wrap gap-1.5">
                          <FreshnessBadge freshness={first.latestMeasurement.freshness} />
                          {row.label.startsWith('3.') && <MeasurementStatusBadge entry={first} />}
                        </div>
                      ) : (
                        <span className="text-slate-400">Unavailable</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {groundStations.length >= 2 && (
        <div className="bw-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 bg-sky-50/60 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm text-[#06382B]">
                Ground Station Comparison (Point Monitors — Not Citywide Average)
              </h3>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Side-by-side comparison of individual physical stations. Each station reflects
                localized conditions around that monitoring site only and does NOT represent the entire
                city or unmonitored neighborhoods. Readings are never averaged across stations.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[760px]">
              <thead className="bg-slate-50 text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Station</th>
                  <th className="px-4 py-2.5">Provider / Owner</th>
                  <th className="px-4 py-2.5">Observed At (IST)</th>
                  <th className="px-4 py-2.5">Freshness</th>
                  <th className="px-4 py-2.5">Official AQI</th>
                  <th className="px-4 py-2.5">PM2.5 & PM10</th>
                  <th className="px-4 py-2.5">Gaseous Sensors (Raw Units)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {groundStations.map((entry) => {
                  const { station, latestMeasurement } = entry;
                  const sMeta = getSourceTypeDetails(entry);
                  const pollMap = new Map(
                    (latestMeasurement?.pollutants || []).map((p) => [p.pollutant, p])
                  );
                  const pm25 = pollMap.get('PM2.5');
                  const pm10 = pollMap.get('PM10');
                  const gases = GASEOUS_POLLUTANTS.map((c) => pollMap.get(c)).filter(Boolean);
                  return (
                    <tr key={`compare-${station.stationKey}`} className="align-top hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-bold text-[#06382B]">{station.name}</div>
                        <div className="text-[11px] text-slate-500">
                          {sMeta.locationId ? `Location #${sMeta.locationId}` : station.city}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        <div className="font-semibold text-[#06382B]">{sMeta.dataProvider}</div>
                        <div className="text-[11px] text-slate-500">
                          {sMeta.stationOwnerName || sMeta.upstreamProviderName || 'Point station'}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700 tabular-nums">
                        <div>{formatTimestamp(sMeta.validTimestamp)}</div>
                        <div className="text-[11px] text-slate-400">
                          Fetched: {formatTimestamp(sMeta.fetchedTimestamp)}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <FreshnessBadge freshness={latestMeasurement?.freshness} />
                        {latestMeasurement?.freshnessDetails?.ageMinutes !== null &&
                          latestMeasurement?.freshnessDetails?.ageMinutes !== undefined && (
                            <div className="text-[11px] text-slate-500 mt-1">
                              {formatAgeMinutes(latestMeasurement.freshnessDetails.ageMinutes)}
                            </div>
                          )}
                      </td>
                      <td className="px-4 py-3 font-semibold text-slate-700">
                        {latestMeasurement?.officialAqi !== null &&
                        latestMeasurement?.officialAqi !== undefined
                          ? `AQI ${latestMeasurement.officialAqi}`
                          : 'Official AQI unavailable'}
                      </td>
                      <td className="px-4 py-3 text-slate-700 space-y-1">
                        <div>
                          PM2.5:{' '}
                          <strong>
                            {pm25 ? `${formatConcentration(pm25.value)} ${pm25.unit}` : 'Unavailable'}
                          </strong>
                        </div>
                        <div>
                          PM10:{' '}
                          <strong>
                            {pm10 ? `${formatConcentration(pm10.value)} ${pm10.unit}` : 'Unavailable'}
                          </strong>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {gases.length === 0 ? (
                          <span className="text-slate-400">Unavailable</span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {gases.map((g) => (
                              <span
                                key={g.pollutant}
                                className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-[#06382B]"
                              >
                                {g.pollutant}: <strong>{formatConcentration(g.value)}</strong> {g.unit}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}

import React, { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { LoadingSkeleton } from '../common/UI.jsx';
import { formatConcentration } from '../../utils/aqiHelpers.js';

const Pm25AreaTrendChart = lazy(() => import('../charts/Pm25AreaTrendChart.jsx'));

/**
 * Displays raw station pollutant readings beside the lazy-loaded PM2.5 trend panel.
 */
export function PollutantConcentrationTable({ entry, sourceDetails, trendData }) {
  const pollutants = entry?.latestMeasurement?.pollutants || [];

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      <div className="lg:col-span-7 bw-card-accent p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#06382B]">Pollutant concentrations</h2>
            <p className="text-[11px] text-slate-500">
              {sourceDetails?.isModelled
                ? 'Showing Modelled Atmospheric Estimates from Open-Meteo (not physical ground station observations).'
                : 'Preserved raw units from source observation.'}
            </p>
          </div>
          {entry && (
            <Link
              to={`/stations/${encodeURIComponent(entry.station.stationKey)}`}
              className="text-xs font-semibold text-[#0F8A7B] hover:underline"
            >
              Source details →
            </Link>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[600px]">
            <thead className="bg-[#F3FAF8] text-slate-500 uppercase">
              <tr>
                <th className="px-3 py-2.5 rounded-l-lg">Pollutant</th>
                <th className="px-3 py-2.5">Value (Avg)</th>
                <th className="px-3 py-2.5">Unit</th>
                <th className="px-3 py-2.5">Source</th>
                <th className="px-3 py-2.5">Min</th>
                <th className="px-3 py-2.5">Max</th>
                <th className="px-3 py-2.5 rounded-r-lg">Data Type</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pollutants.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                    No pollutant readings available for this selection.
                  </td>
                </tr>
              ) : (
                pollutants.map((p, idx) => (
                  <tr key={`${p.pollutant}-${p.unit}-${idx}`}>
                    <td className="px-3 py-3 font-bold text-[#06382B]">
                      {p.pollutant}
                      {p.sensorId && (
                        <span className="block text-[10px] font-normal text-slate-400">
                          Sensor #{p.sensorId}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 font-semibold tabular-nums">
                      {formatConcentration(p.avg ?? p.value)}
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {p.unit}
                      {p.conversionNote &&
                        /unverified|omitted|converted|omits/i.test(p.conversionNote) && (
                          <span className="block text-[10px] text-amber-700 font-normal">
                            {p.conversionNote}
                          </span>
                        )}
                    </td>
                    <td className="px-3 py-3 text-slate-600">
                      {sourceDetails?.sourceBadgeLabel || sourceDetails?.dataProvider}
                    </td>
                    <td className="px-3 py-3 text-slate-600 tabular-nums">
                      {p.min !== null && p.min !== undefined ? formatConcentration(p.min) : '—'}
                    </td>
                    <td className="px-3 py-3 text-slate-600 tabular-nums">
                      {p.max !== null && p.max !== undefined ? formatConcentration(p.max) : '—'}
                    </td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                          sourceDetails?.badgeClass || ''
                        }`}
                      >
                        {sourceDetails?.shortTag}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="lg:col-span-5 space-y-5">
        <div className="bw-card-accent p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#06382B]">
              {sourceDetails?.isModelled
                ? 'Modelled grid trend'
                : 'Historical & Measurement Trend'}
            </h2>
            <span className="text-[11px] text-slate-500">
              {sourceDetails?.isModelled ? 'Hourly model slots' : 'Recorded history'}
            </span>
          </div>
          {trendData.length > 1 ? (
            <Suspense fallback={<LoadingSkeleton rows={2} />}>
              <Pm25AreaTrendChart data={trendData} gradientId="bwTealGrad" heightClass="h-48" />
            </Suspense>
          ) : (
            <p className="text-xs text-slate-500 py-8 text-center">
              Time-series points build as repeated readings or hourly slots are recorded.
            </p>
          )}
        </div>

        <div className="bw-card-accent p-5 space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#06382B]">Data separation guarantee</h3>
            <Link to="/data-sources" className="text-xs font-semibold text-[#0F8A7B] hover:underline">
              Source details →
            </Link>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {entry?.station?.attribution}. Official CPCB AQI is reported strictly from
            CPCB/data.gov.in stations and is never generated from OpenAQ or Open-Meteo model
            pollutant concentrations.
          </p>
        </div>
      </div>
    </div>
  );
}

import React from 'react';
import { Link } from 'react-router-dom';
import {
  AqiBadge,
  FreshnessBadge,
  MeasurementStatusBadge,
  SourceLabelBadge,
  SourceTypeBadge,
} from '../common/UI.jsx';
import {
  formatAgeMinutes,
  formatConcentration,
  formatTimestamp,
  getActionableQualityFlags,
  getSourceTypeDetails,
} from '../../utils/aqiHelpers.js';

function StationTimestampGrid({ validLabel, validTimestamp, fetchedLabel, fetchedTimestamp }) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
      <div>
        <span className="text-[10px] uppercase font-bold text-slate-400 block">{validLabel}</span>
        <span className="font-semibold text-[#06382B] tabular-nums">{validTimestamp}</span>
      </div>
      <div>
        <span className="text-[10px] uppercase font-bold text-slate-400 block">{fetchedLabel}</span>
        <span className="font-semibold text-[#06382B] tabular-nums">
          {formatTimestamp(fetchedTimestamp)}
        </span>
      </div>
    </div>
  );
}

function CpcbStationCard({ entry }) {
  const { station, latestMeasurement } = entry;
  const sMeta = getSourceTypeDetails(entry);
  const cpcbPollutants = latestMeasurement?.pollutants || [];
  const actionableFlags = getActionableQualityFlags(latestMeasurement?.qualityFlags);
  const ageMinutes = latestMeasurement?.freshnessDetails?.ageMinutes;

  return (
    <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm flex flex-col justify-between space-y-3">
      <div className="space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h4 className="font-bold text-sm text-[#06382B] break-words">{station.name}</h4>
            <p className="text-[11px] text-slate-500">
              {station.city}
              {station.state ? `, ${station.state}` : ''}
              {Number.isFinite(station.coordinates?.latitude) &&
              Number.isFinite(station.coordinates?.longitude)
                ? ` · (${station.coordinates.latitude.toFixed(4)}, ${station.coordinates.longitude.toFixed(4)})`
                : ''}
            </p>
          </div>
          <AqiBadge
            aqi={latestMeasurement?.officialAqi}
            category={latestMeasurement?.aqiCategory}
            aqiResult={latestMeasurement?.aqiResult}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <SourceLabelBadge entry={entry} />
          <SourceTypeBadge entry={entry} />
          <FreshnessBadge freshness={latestMeasurement?.freshness} />
        </div>

        <StationTimestampGrid
          validLabel="Observed At"
          validTimestamp={latestMeasurement ? formatTimestamp(sMeta.validTimestamp) : 'No valid measurement'}
          fetchedLabel="Fetched At"
          fetchedTimestamp={sMeta.fetchedTimestamp}
        />

        {cpcbPollutants.length === 0 ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900">
            Station metadata received without valid pollutant readings.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[11px]">
              <thead className="text-slate-500 uppercase border-b border-slate-100">
                <tr>
                  <th className="py-1.5 pr-2">Pollutant</th>
                  <th className="py-1.5 px-1.5">Avg</th>
                  <th className="py-1.5 px-1.5">Min</th>
                  <th className="py-1.5 px-1.5">Max</th>
                  <th className="py-1.5 pl-1.5">Unit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cpcbPollutants.map((p) => (
                  <tr key={`${station.stationKey}-${p.pollutant}`}>
                    <td className="py-1.5 pr-2 font-bold text-[#06382B]">{p.pollutant}</td>
                    <td className="py-1.5 px-1.5 font-semibold text-[#06382B] tabular-nums">
                      {formatConcentration(p.avg ?? p.value)}
                    </td>
                    <td className="py-1.5 px-1.5 text-slate-600 tabular-nums">
                      {p.min !== null && p.min !== undefined ? formatConcentration(p.min) : '—'}
                    </td>
                    <td className="py-1.5 px-1.5 text-slate-600 tabular-nums">
                      {p.max !== null && p.max !== undefined ? formatConcentration(p.max) : '—'}
                    </td>
                    <td className="py-1.5 pl-1.5 text-slate-500">{p.unit}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {actionableFlags.length > 0 && (
          <div className="text-[10px] text-amber-800 bg-amber-50/80 border border-amber-200 rounded-lg px-2.5 py-1.5">
            <strong>Data Quality Notes:</strong> {actionableFlags.join(' · ')}
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-500">
          {ageMinutes !== null && ageMinutes !== undefined
            ? formatAgeMinutes(ageMinutes)
            : 'No measurement age'}
        </span>
        <Link
          to={`/stations/${encodeURIComponent(station.stationKey)}`}
          className="text-[#0F8A7B] font-semibold hover:underline"
        >
          Inspect station →
        </Link>
      </div>
    </div>
  );
}

function OpenAqStationCard({ entry }) {
  const { station, latestMeasurement } = entry;
  const sMeta = getSourceTypeDetails(entry);
  const sensors = latestMeasurement?.pollutants || [];
  const ageMinutes = latestMeasurement?.freshnessDetails?.ageMinutes;

  return (
    <div className="rounded-2xl border border-sky-200 bg-white p-4 shadow-sm flex flex-col justify-between space-y-3">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h4 className="font-bold text-sm text-[#06382B] break-words">{station.name}</h4>
            <p className="text-[11px] text-slate-500">
              {sMeta.locationId ? `Location #${sMeta.locationId}` : station.city}
              {sMeta.stationOwnerName ? ` · ${sMeta.stationOwnerName}` : ''}
            </p>
          </div>
          <FreshnessBadge freshness={latestMeasurement?.freshness} />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <SourceLabelBadge entry={entry} />
          <SourceTypeBadge entry={entry} />
          <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
            Official AQI unavailable
          </span>
        </div>

        <StationTimestampGrid
          validLabel="Observed At"
          validTimestamp={formatTimestamp(sMeta.validTimestamp)}
          fetchedLabel="Fetched At"
          fetchedTimestamp={sMeta.fetchedTimestamp}
        />

        {sensors.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
            No live sensor readings returned for this OpenAQ station.
          </div>
        ) : (
          <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 gap-2">
            {sensors.map((p, idx) => (
              <div
                key={`${station.stationKey}-oq-${p.pollutant}-${idx}`}
                className="rounded-xl border border-slate-200 bg-[#FAFDFC] px-2.5 py-2 text-[11px] min-w-0"
              >
                <div className="flex items-center justify-between gap-1 text-[10px] text-slate-400 font-bold min-w-0">
                  <span className="text-[#064E3B] shrink-0">{p.pollutant}</span>
                  {p.sensorId && <span className="truncate">Sensor #{p.sensorId}</span>}
                </div>
                <div className="mt-0.5 font-extrabold text-[#06382B] tabular-nums">
                  {formatConcentration(p.avg ?? p.value)}{' '}
                  <span className="text-[10px] font-medium text-slate-500">{p.unit}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-500">
          {ageMinutes !== null && ageMinutes !== undefined
            ? formatAgeMinutes(ageMinutes)
            : 'No measurement age'}
        </span>
        <Link
          to={`/stations/${encodeURIComponent(station.stationKey)}`}
          className="text-[#0F8A7B] font-semibold hover:underline"
        >
          Inspect station →
        </Link>
      </div>
    </div>
  );
}

function OpenMeteoModelCard({ entry }) {
  const { station, latestMeasurement } = entry;
  const sMeta = getSourceTypeDetails(entry);
  const modelledVars = latestMeasurement?.pollutants || [];

  return (
    <div className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-sm flex flex-col justify-between space-y-3">
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h4 className="font-bold text-sm text-[#06382B] break-words">{station.name}</h4>
            <p className="text-[11px] text-slate-500">
              {sMeta.modelType || 'ECMWF CAMS Global'} · {sMeta.spatialResolution}
            </p>
          </div>
          <MeasurementStatusBadge entry={entry} />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <SourceLabelBadge entry={entry} />
          <FreshnessBadge freshness={latestMeasurement?.freshness} />
          <span className="rounded-full bg-indigo-50 border border-indigo-200 px-2 py-0.5 text-[10px] font-semibold text-indigo-800">
            Official AQI unavailable
          </span>
        </div>

        <StationTimestampGrid
          validLabel="Forecast Valid Timestamp"
          validTimestamp={formatTimestamp(sMeta.validTimestamp)}
          fetchedLabel="Fetched Timestamp"
          fetchedTimestamp={sMeta.fetchedTimestamp}
        />

        {modelledVars.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {modelledVars.map((p, idx) => (
              <span
                key={`${station.stationKey}-cams-${p.pollutant}-${idx}`}
                className="rounded-lg border border-indigo-100 bg-indigo-50/50 px-2.5 py-1 text-[11px] text-[#06382B] tabular-nums"
              >
                {p.pollutant}: <strong>{formatConcentration(p.value)}</strong> {p.unit}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className="text-slate-500">{sMeta.temporalResolution}</span>
        <Link
          to={`/stations/${encodeURIComponent(station.stationKey)}`}
          className="text-[#0F8A7B] font-semibold hover:underline"
        >
          Inspect model slot →
        </Link>
      </div>
    </div>
  );
}

/**
 * Renders strictly separated provider station lists and tabular summaries (CPCB, OpenAQ, Open-Meteo).
 */
export function ProviderStationsSection({ sections }) {
  return (
    <div className="space-y-4">
      {sections.map((section) => (
        <div key={section.key} className="bw-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-[#F8FCFB]">
            <div>
              <h3 className="font-bold text-sm text-[#06382B]">
                {section.title} ({section.entries.length})
              </h3>
              <p className="text-[11px] text-slate-500">{section.subtitle}</p>
            </div>
          </div>

          {section.entries.length === 0 ? (
            <div className="px-5 py-4 text-xs text-slate-500">{section.emptyMsg}</div>
          ) : (
            <div className="space-y-4">
              {section.key === 'cpcb' && (
                <div className="p-4 sm:p-5 grid lg:grid-cols-3 gap-4 bg-[#F8FCFB] border-b border-slate-100">
                  {section.entries.map((entry) => (
                    <CpcbStationCard key={`cpcb-card-${entry.station.stationKey}`} entry={entry} />
                  ))}
                </div>
              )}

              {section.key === 'openaq' && (
                <div className="p-4 sm:p-5 grid md:grid-cols-2 gap-4 bg-[#F7FBFA] border-b border-slate-100">
                  {section.entries.map((entry) => (
                    <OpenAqStationCard key={`openaq-card-${entry.station.stationKey}`} entry={entry} />
                  ))}
                </div>
              )}

              {section.key === 'open-meteo' && (
                <div className="p-4 sm:p-5 grid md:grid-cols-2 gap-4 bg-[#F8FAFF] border-b border-indigo-100">
                  {section.entries.map((entry) => (
                    <OpenMeteoModelCard key={`cams-card-${entry.station.stationKey}`} entry={entry} />
                  ))}
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[680px]">
                  <thead className="bg-[#F3FAF8] text-slate-600 uppercase">
                    <tr>
                      <th className="px-4 py-3">Location / Grid</th>
                      <th className="px-4 py-3">Data Type</th>
                      <th className="px-4 py-3">Official AQI</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Freshness</th>
                      <th className="px-4 py-3">
                        {section.key === 'open-meteo' ? 'Forecast Valid' : 'Observed At'}
                      </th>
                      <th className="px-4 py-3">Fetched At</th>
                      <th className="px-4 py-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {section.entries.map((entry) => {
                      const { station, latestMeasurement } = entry;
                      const sMeta = getSourceTypeDetails(entry);
                      return (
                        <tr key={station.stationKey} className="hover:bg-teal-50/30">
                          <td className="px-4 py-3">
                            <div className="font-bold text-[#06382B]">{station.name}</div>
                            <div className="text-[11px] text-slate-500">
                              {station.city}
                              {station.state ? `, ${station.state}` : ''} · {sMeta.spatialResolution}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex flex-wrap gap-1">
                              <SourceLabelBadge entry={entry} />
                              <SourceTypeBadge entry={entry} />
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <AqiBadge
                              aqi={latestMeasurement?.officialAqi}
                              category={latestMeasurement?.aqiCategory}
                              aqiResult={latestMeasurement?.aqiResult}
                            />
                          </td>
                          <td className="px-4 py-3">
                            <MeasurementStatusBadge entry={entry} />
                          </td>
                          <td className="px-4 py-3">
                            <FreshnessBadge freshness={latestMeasurement?.freshness} />
                          </td>
                          <td className="px-4 py-3 text-slate-600 tabular-nums">
                            {formatTimestamp(sMeta.validTimestamp)}
                          </td>
                          <td className="px-4 py-3 text-slate-600 tabular-nums">
                            {formatTimestamp(sMeta.fetchedTimestamp)}
                          </td>
                          <td className="px-4 py-3">
                            <Link
                              to={`/stations/${encodeURIComponent(station.stationKey)}`}
                              className="text-[#0F8A7B] font-semibold hover:underline"
                            >
                              Details →
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

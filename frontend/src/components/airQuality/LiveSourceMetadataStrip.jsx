import React from 'react';
import {
  AqiBadge,
  FreshnessBadge,
  MeasurementStatusBadge,
  SourceLabelBadge,
  SourceTypeBadge,
} from '../common/UI.jsx';
import {
  formatAgeMinutes,
  formatTimestamp,
  getActionableQualityFlags,
} from '../../utils/aqiHelpers.js';

function resolveAqiStatusLabel(aqiSourceType) {
  if (aqiSourceType === 'official_cpcb') return 'A. Official CPCB AQI';
  if (aqiSourceType === 'calculated_cpcb_methodology') {
    return 'B. Calculated Indian AQI (CPCB methodology)';
  }
  return 'C. AQI unavailable – insufficient valid pollutant data';
}

/**
 * Displays data source badges, provenance timestamps, freshness evaluation, and AQI breakdown.
 */
export function LiveSourceMetadataStrip({ entry, sourceDetails }) {
  if (!entry || !sourceDetails) return null;

  const latest = entry.latestMeasurement;
  const actionableFlags = getActionableQualityFlags(latest?.qualityFlags);
  const aqiResult = latest?.aqiResult;

  return (
    <div className="bw-card-accent p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <SourceLabelBadge entry={entry} />
          <SourceTypeBadge entry={entry} />
          <MeasurementStatusBadge entry={entry} />
          <FreshnessBadge freshness={latest?.freshness} />
        </div>
        <AqiBadge
          aqi={latest?.officialAqi}
          category={latest?.aqiCategory}
          aqiResult={aqiResult}
        />
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs bg-[#F7FBFA] border border-teal-100 rounded-2xl p-3.5">
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-400">Data Provider</div>
          <div className="font-bold text-[#06382B] mt-0.5">{sourceDetails.dataProvider}</div>
          {sourceDetails.locationId && (
            <div className="text-[11px] text-slate-500 mt-0.5">
              Location #{sourceDetails.locationId}
              {sourceDetails.stationOwnerName ? ` · ${sourceDetails.stationOwnerName}` : ''}
            </div>
          )}
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-400">Data Type</div>
          <div className="font-bold text-[#06382B] mt-0.5">{sourceDetails.dataTypeLabel}</div>
          <div className="text-[11px] text-slate-500 mt-0.5">{sourceDetails.temporalResolution}</div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-400">
            {sourceDetails.modelType ? 'Model Type & Resolution' : 'Spatial Resolution'}
          </div>
          <div className="font-semibold text-[#06382B] mt-0.5">
            {sourceDetails.modelType
              ? `${sourceDetails.modelType} · ${sourceDetails.spatialResolution}`
              : sourceDetails.spatialResolution}
            {sourceDetails.elevationMeters !== null
              ? ` (${sourceDetails.elevationMeters}m elev.)`
              : ''}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-400">Fetched Timestamp</div>
          <div className="font-semibold text-[#06382B] mt-0.5 tabular-nums">
            {formatTimestamp(sourceDetails.fetchedTimestamp)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {sourceDetails.isModelled ? 'Model retrieval time' : 'API retrieval time'}
          </div>
        </div>
        <div>
          <div className="text-[10px] font-bold uppercase text-slate-400">
            {sourceDetails.validTimestampLabel}
          </div>
          <div className="font-semibold text-[#06382B] mt-0.5 tabular-nums">
            {formatTimestamp(sourceDetails.validTimestamp)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            {formatAgeMinutes(latest?.freshnessDetails?.ageMinutes)}
          </div>
        </div>
      </div>

      {latest?.freshnessDetails?.reason && (
        <div className="text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2 px-1">
          <span>
            <strong>Freshness Evaluation:</strong> {latest.freshnessDetails.reason}
          </span>
          <span className="text-slate-400">
            Thresholds: Fresh ≤ {latest.freshnessDetails.thresholds?.freshMinutes ?? 90}m · Delayed ≤{' '}
            {latest.freshnessDetails.thresholds?.delayedMinutes ?? 360}m
          </span>
        </div>
      )}

      {actionableFlags.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-[11px] text-amber-950 space-y-1">
          <div className="font-bold">Data Quality Notes (Preserved Raw Data — Not Modified)</div>
          <ul className="list-disc pl-4 space-y-0.5">
            {actionableFlags.map((flag) => (
              <li key={flag}>{flag}</li>
            ))}
          </ul>
        </div>
      )}

      {aqiResult && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[#06382B]">
              AQI Status: {resolveAqiStatusLabel(aqiResult.aqiSourceType)}
            </span>
            <span className="text-[11px] text-slate-500">Method: {aqiResult.calculationMethod}</span>
          </div>
          <div className="flex flex-wrap gap-4 text-[11px] text-slate-600">
            <span>
              <strong>Value:</strong> {aqiResult.aqiValue ?? 'Unavailable'}
            </span>
            <span>
              <strong>Category:</strong> {aqiResult.aqiCategory}
            </span>
            {aqiResult.dominantPollutant && (
              <span>
                <strong>Dominant Pollutant:</strong> {aqiResult.dominantPollutant}
              </span>
            )}
            <span>
              <strong>Observation Time:</strong> {formatTimestamp(sourceDetails.validTimestamp)}
            </span>
            <span>
              <strong>Source:</strong> {sourceDetails.sourceBadgeLabel}
            </span>
          </div>
          {aqiResult.sufficiencyReason && (
            <div className="text-[11px] text-slate-500">{aqiResult.sufficiencyReason}</div>
          )}
          {(aqiResult.subIndices || []).length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {aqiResult.subIndices.map((s) => (
                <span
                  key={s.pollutant}
                  className="rounded-md border border-teal-200 bg-white px-2 py-0.5 text-[11px] text-[#06382B]"
                >
                  {s.pollutant} Sub-Index: <strong>{s.subIndex}</strong> ({s.category})
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

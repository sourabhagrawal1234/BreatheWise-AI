import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Bot,
  Calculator,
  CalendarClock,
  CheckCircle2,
  Clock,
  HeartPulse,
  Home,
  Info,
  Leaf,
  MapPin,
  Moon,
  RefreshCw,
  Route,
  Send,
  ShieldAlert,
  Sparkles,
  Sun,
  Sunrise,
  Trees,
  Users,
  Wind,
} from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import {
  AqiBadge,
  FreshnessBadge,
  MeasurementStatusBadge,
  SourceLabelBadge,
  SourceTypeBadge,
} from '../common/UI.jsx';
import {
  CPCB_CATEGORIES,
  formatAgeMinutes,
  formatConcentration,
  formatTimestamp,
  getAqiCategoryStyle,
  getSourceTypeDetails,
} from '../../utils/aqiHelpers.js';

const PRIORITY_POLLUTANTS = [
  { code: 'PM2.5', title: 'Fine Particulate Matter', thresholdNote: 'CPCB 24h ref: 60 µg/m³' },
  { code: 'PM10', title: 'Coarse Particulate Matter', thresholdNote: 'CPCB 24h ref: 100 µg/m³' },
  { code: 'NO2', title: 'Nitrogen Dioxide', thresholdNote: 'Combustion & traffic tracer' },
  { code: 'SO2', title: 'Sulphur Dioxide', thresholdNote: 'Industrial & fuel emissions' },
  { code: 'CO', title: 'Carbon Monoxide', thresholdNote: 'Check source unit strictly' },
  { code: 'O3', title: 'Ground-Level Ozone', thresholdNote: 'Afternoon photochemical gas' },
];

/**
 * Compute CPCB 0-500 scale marker percentage accurately for the spectrum indicator bar.
 */
function computeScaleMarkerPct(aqiValue) {
  if (aqiValue === null || aqiValue === undefined || Number.isNaN(Number(aqiValue))) {
    return null;
  }
  const num = Math.max(0, Math.min(500, Number(aqiValue)));
  return Math.max(2, Math.min(98, (num / 500) * 100));
}

export function HeroAqiBannerPanel({ entry, loading, onRefresh }) {
  const station = entry?.station;
  const latest = entry?.latestMeasurement;
  const sMeta = entry ? getSourceTypeDetails(entry) : null;
  const aqiResult = latest?.aqiResult;
  const officialAqi = latest?.officialAqi ?? null;
  const effectiveAqi = officialAqi ?? aqiResult?.aqiValue ?? null;
  const hasAqi = effectiveAqi !== null && effectiveAqi !== undefined && !Number.isNaN(Number(effectiveAqi));
  const isCalculated = officialAqi === null && aqiResult?.aqiSourceType === 'calculated_cpcb_methodology';
  const aqiStyle = getAqiCategoryStyle(hasAqi ? aqiResult?.aqiCategory || latest?.aqiCategory : 'Unavailable');
  const markerPct = computeScaleMarkerPct(effectiveAqi);
  const primaryReading =
    latest?.pollutants?.find((p) => p.pollutant === 'PM2.5') ||
    latest?.pollutants?.find((p) => p.pollutant === 'PM10') ||
    latest?.pollutants?.find((p) => p.pollutant === 'O3') ||
    latest?.pollutants?.[0] ||
    null;
  const primaryValue =
    primaryReading && (primaryReading.avg ?? primaryReading.value) !== null && (primaryReading.avg ?? primaryReading.value) !== undefined
      ? formatConcentration(primaryReading.avg ?? primaryReading.value)
      : null;
  const primaryUnit =
    primaryReading?.unit && !/unit not provided/i.test(primaryReading.unit) ? primaryReading.unit : '';

  return (
    <div className="h-full relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#06382B] via-[#0A5745] to-[#0D9488] text-white p-5 sm:p-6 shadow-[0_18px_42px_rgba(6,78,59,0.22)] flex flex-col justify-between gap-4">
      {/* Subtle ambient glow accents */}
      <div
        className="pointer-events-none absolute -right-12 -top-12 h-52 w-52 rounded-full bg-emerald-300/15 blur-2xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -left-10 bottom-0 h-36 w-36 rounded-full bg-teal-300/10 blur-2xl"
        aria-hidden="true"
      />

      {/* Top location header & main figure (never wraps right figure down on long station names on sm+ viewports) */}
      <div className="relative flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="space-y-2 flex-1 min-w-0">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-100">
            <span
              className={`h-2 w-2 rounded-full ${
                entry?.dataOrigin === 'live_api' ? 'bg-emerald-300' : 'bg-amber-300'
              }`}
            />
            {entry?.dataOrigin === 'live_api' ? 'Live Environmental Stream' : 'Cached Station Snapshot'}
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
            Current Air Quality
          </h2>
          <p className="text-xs sm:text-sm text-emerald-100/90 flex items-start gap-1.5 break-words">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-200 mt-0.5" />
            {station ? (
              <span className="min-w-0 break-words">
                {station.name} · {station.city}
                {station.state ? `, ${station.state}` : ''}
              </span>
            ) : (
              'Select a monitoring city to view live station status'
            )}
          </p>
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {sMeta?.sourceBadgeLabel && (
              <span className="rounded-full bg-white/15 border border-white/20 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                {sMeta.sourceBadgeLabel}
              </span>
            )}
            <span className="rounded-full bg-black/20 border border-white/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-100">
              Freshness: {latest?.freshness || 'Unavailable'}
            </span>
          </div>
        </div>

        <div className="text-left sm:text-right space-y-1.5 shrink-0 sm:w-[215px] md:w-[225px]">
          {!hasAqi && primaryValue !== null && (
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
              Live {primaryReading.pollutant} Reading
            </div>
          )}
          <div className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight tabular-nums leading-none flex items-baseline sm:justify-end gap-1.5">
            {hasAqi ? (
              effectiveAqi
            ) : primaryValue !== null ? (
              <>
                <span>{primaryValue}</span>
                {primaryUnit && (
                  <span className="text-base sm:text-lg font-bold text-emerald-100">{primaryUnit}</span>
                )}
              </>
            ) : (
              <span className="text-2xl sm:text-3xl font-bold">Unavailable</span>
            )}
          </div>
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur-sm border border-white/25 px-3.5 py-1 text-xs font-bold text-white">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: hasAqi ? aqiStyle.color : primaryValue !== null ? '#34D399' : '#CBD5E1' }}
              />
              {hasAqi
                ? `${isCalculated ? 'Calculated Indian AQI' : 'Official CPCB AQI'} · ${aqiStyle.name}`
                : 'Official AQI unavailable'}
            </span>
          </div>
          {!hasAqi && (
            <p className="text-[11px] text-emerald-100/80 w-full sm:max-w-[260px] sm:ml-auto leading-snug">
              {primaryValue !== null
                ? `Live ${primaryReading.pollutant} reading from API; data.gov.in supplies raw pollutants without a composite AQI field.`
                : 'Composite AQI not supplied by source. Inspect verified pollutant cards below.'}
            </p>
          )}
        </div>
      </div>

      {/* Indian CPCB 0-500 Scale Spectrum Bar when Official/Calculated AQI exists; otherwise compact Measured Pollutant Strip */}
      {hasAqi ? (
        <div className="relative space-y-2">
          <div className="flex items-center justify-between text-[9px] sm:text-[10px] font-semibold text-emerald-100/90">
            {CPCB_CATEGORIES.map((band) => (
              <span key={band.name} className="truncate px-0.5">
                {band.name}
              </span>
            ))}
          </div>
          <div className="relative h-3 rounded-full bg-white/15 p-0.5 border border-white/20">
            <div
              className="h-full w-full rounded-full opacity-90"
              style={{
                background:
                  'linear-gradient(90deg, #10B981 0%, #84CC16 15%, #EAB308 35%, #F97316 55%, #EF4444 75%, #7F1D1D 100%)',
              }}
            />
            {markerPct !== null && (
              <div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 h-5 w-2.5 rounded-full bg-white border-2 border-[#06382B] shadow-md"
                style={{ left: `${markerPct}%` }}
                title={`CPCB AQI: ${effectiveAqi}`}
              />
            )}
          </div>
          <div className="flex items-center justify-between text-[10px] font-mono text-emerald-100/80">
            <span>0</span>
            <span>50</span>
            <span>100</span>
            <span>200</span>
            <span>300</span>
            <span>500</span>
          </div>
        </div>
      ) : (
        (latest?.pollutants || []).length > 0 && (
          <div className="relative rounded-2xl bg-black/15 border border-white/15 px-3.5 py-2.5 flex flex-wrap items-center gap-2">
            {(latest.pollutants || []).slice(0, 6).map((p, idx) => (
              <span
                key={`hero-p-${p.pollutant}-${idx}`}
                className="inline-flex items-center gap-1 rounded-lg bg-white/10 border border-white/15 px-2 py-0.5 text-[11px] text-emerald-50 tabular-nums"
              >
                <span className="font-bold text-emerald-200">{p.pollutant}:</span>
                <strong className="text-white">{formatConcentration(p.avg ?? p.value)}</strong>
                {p.unit && !/unit not provided/i.test(p.unit) && (
                  <span className="text-[10px] text-emerald-100/80">{p.unit}</span>
                )}
              </span>
            ))}
          </div>
        )
      )}

      {/* Bottom Timestamp & Action Bar */}
      <div className="relative pt-3 border-t border-white/15 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="space-y-0.5 text-emerald-100/90">
          <div className="inline-flex items-center gap-1.5 font-medium">
            <Clock className="h-3.5 w-3.5 text-emerald-200 shrink-0" />
            <span>
              {sMeta?.validTimestampLabel || 'Observation Time'}:{' '}
              <strong className="text-white">{formatTimestamp(sMeta?.validTimestamp)}</strong>
            </span>
          </div>
          <div className="text-[11px] text-emerald-100/75 pl-5">
            Fetched: {formatTimestamp(sMeta?.fetchedTimestamp)} ·{' '}
            {formatAgeMinutes(latest?.freshnessDetails?.ageMinutes)}
          </div>
        </div>
        {onRefresh && (
          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/30 px-4 py-2 text-xs font-bold text-white transition disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Refreshing...' : 'Refresh Data'}
          </button>
        )}
      </div>
    </div>
  );
}

export function ExposureImpactAnalysisCard({ entry, familyPref }) {
  const latest = entry?.latestMeasurement;
  const sMeta = entry ? getSourceTypeDetails(entry) : null;
  const pollutants = latest?.pollutants || [];
  const pm25 = pollutants.find((p) => p.pollutant === 'PM2.5');
  const pm10 = pollutants.find((p) => p.pollutant === 'PM10');
  const o3 = pollutants.find((p) => p.pollutant === 'O3');
  const primaryDriver = pm25 || pm10 || o3 || pollutants[0] || null;
  const effectiveAqi = latest?.officialAqi ?? latest?.aqiResult?.aqiValue ?? null;
  const aqiStyle = getAqiCategoryStyle(
    effectiveAqi !== null ? latest?.aqiResult?.aqiCategory || latest?.aqiCategory : 'Unavailable'
  );

  const hasSensitiveFamily = Boolean(
    familyPref?.childrenPresent || familyPref?.olderAdultsPresent || familyPref?.sensitiveGroupPrecautions
  );

  return (
    <div className="bw-card h-full p-5 flex flex-col justify-between gap-3 bg-white">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-emerald-50 border border-emerald-200/80 text-[#064E3B] flex items-center justify-center shrink-0">
              <HeartPulse className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-[#06382B] leading-tight">Health & Exposure Analysis</h3>
              <p className="text-[11px] text-slate-500 truncate">Verified station assessment</p>
            </div>
          </div>
          {latest && <FreshnessBadge freshness={latest.freshness} />}
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-[#F8FAFB] p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Primary Signal
            </span>
            <span className="text-[11px] font-semibold text-[#0F8A7B]">
              {sMeta?.sourceBadgeLabel || 'No active source'}
            </span>
          </div>

          {primaryDriver ? (
            <div className="space-y-0.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-base font-extrabold text-[#06382B] tabular-nums">
                  {primaryDriver.pollutant}: {formatConcentration(primaryDriver.avg ?? primaryDriver.value)}
                </div>
                <span className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 text-[10px] font-bold text-[#064E3B] shrink-0">
                  {effectiveAqi !== null ? `${aqiStyle.name} AQI` : 'Raw reading'}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2">
                <span>{primaryDriver.unit}</span>
                {primaryDriver.min !== null && primaryDriver.min !== undefined && (
                  <span className="tabular-nums">
                    · Range: {formatConcentration(primaryDriver.min)} – {formatConcentration(primaryDriver.max)}
                  </span>
                )}
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-500">
              No verified pollutant concentrations available in this observation.
            </div>
          )}

          <p className="text-[11px] text-slate-600 leading-relaxed pt-1.5 border-t border-slate-200/70">
            {effectiveAqi !== null
              ? aqiStyle.guidance
              : 'Official CPCB composite AQI is unavailable for this source. Review individual pollutant concentrations and limit congested exposure if levels are elevated.'}
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-2.5 text-[11px] text-[#064E3B] flex items-start gap-2">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#0F8A7B] mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-bold">
              {hasSensitiveFamily
                ? 'Sensitive Household Precautions Active'
                : 'General Environmental Guidance'}
            </div>
            <p className="text-[11px] text-slate-600 leading-snug">
              {hasSensitiveFamily
                ? 'Household includes sensitive members — prefer low-traffic hours and ventilated indoor spaces.'
                : sMeta?.isModelled
                  ? 'Inspecting Open-Meteo CAMS modelled estimates (~45 km grid), not ground truth.'
                  : 'Educational context only; no medical diagnosis or synthetic equivalence claims.'}
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs">
        <Link to="/dashboard/assistant" className="font-bold text-[#0F8A7B] hover:underline">
          Ask Gemini Copilot →
        </Link>
        <Link to="/dashboard/family" className="text-slate-500 font-semibold hover:text-[#064E3B]">
          Household Profile
        </Link>
      </div>
    </div>
  );
}

export function PriorityPollutantCards({ entry }) {
  const latest = entry?.latestMeasurement;
  const sMeta = entry ? getSourceTypeDetails(entry) : null;
  const pollutantMap = new Map(
    (latest?.pollutants || []).map((p) => [p.pollutant, p])
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-lg font-extrabold text-[#06382B]">
            Key Pollutants Snapshot (PM2.5, PM10, NO2, SO2, CO, O3)
          </h2>
          <p className="text-xs text-slate-500">
            Selected station: <strong>{entry?.station?.name || 'None'}</strong> · Source:{' '}
            <strong>{sMeta?.sourceBadgeLabel || 'Unavailable'}</strong>
          </p>
        </div>
        {entry && <SourceLabelBadge entry={entry} />}
      </div>

      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
        {PRIORITY_POLLUTANTS.map((spec) => {
          const reading = pollutantMap.get(spec.code);
          return (
            <div
              key={spec.code}
              className="bw-card p-4 flex flex-col justify-between gap-2 min-w-0 hover:border-teal-300 transition"
            >
              <div className="flex items-start justify-between gap-1 min-w-0">
                <span className="text-xs font-extrabold text-[#064E3B] shrink-0">{spec.code}</span>
                {reading?.sensorId ? (
                  <span className="text-[10px] font-mono text-slate-400 truncate">#{reading.sensorId}</span>
                ) : (
                  <span className="text-[10px] font-semibold text-slate-400 truncate">
                    {reading ? sMeta?.shortTag?.split(' ')[0] : 'Unavailable'}
                  </span>
                )}
              </div>

              <div>
                <div className="text-2xl font-extrabold text-[#0D2821] tabular-nums">
                  {reading ? formatConcentration(reading.avg ?? reading.value) : '—'}
                </div>
                <div className="text-[11px] font-semibold text-[#0F8A7B] leading-tight mt-0.5">
                  {reading ? reading.unit : 'Unavailable in stream'}
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 text-[10px] text-slate-500 space-y-0.5">
                <div className="truncate font-medium">{spec.title}</div>
                {reading && reading.min !== null && reading.min !== undefined ? (
                  <div>
                    Range: {formatConcentration(reading.min)} – {formatConcentration(reading.max)}
                  </div>
                ) : (
                  <div className="truncate">{spec.thresholdNote}</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function EmbeddedMonitoringMap({ entries = [], selectedKey = '', onSelectStation }) {
  const geocoded = useMemo(
    () =>
      entries.filter(
        (e) =>
          Number.isFinite(e.station?.coordinates?.latitude) &&
          Number.isFinite(e.station?.coordinates?.longitude)
      ),
    [entries]
  );

  const center = useMemo(() => {
    const picked = geocoded.find((e) => e.station.stationKey === selectedKey) || geocoded[0];
    if (picked) {
      return [picked.station.coordinates.latitude, picked.station.coordinates.longitude];
    }
    return [23.2599, 77.4126];
  }, [geocoded, selectedKey]);

  return (
    <div className="bw-card overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-100 bg-[#F8FAFB] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-[#06382B]">
            5. Interactive Monitoring Station Map
          </h3>
          <p className="text-[11px] text-slate-500">
            Separate pins for CPCB stations, OpenAQ physical sensors, and CAMS atmospheric grid centroids.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-[#064E3B]">{geocoded.length} geocoded location(s)</span>
          <Link to="/map" className="font-bold text-[#0F8A7B] hover:underline">
            Full Map →
          </Link>
        </div>
      </div>

      {geocoded.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500">
          No geocoded coordinates available in the current station list.
        </div>
      ) : (
        <div className="h-[260px] sm:h-[340px] w-full relative">
          <MapContainer
            key={`${center[0]}-${center[1]}-${geocoded.length}`}
            center={center}
            zoom={11}
            className="h-full w-full"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {geocoded.map((entry) => {
              const { station, latestMeasurement } = entry;
              const sMeta = getSourceTypeDetails(entry);
              return (
                <Marker
                  key={station.stationKey}
                  position={[station.coordinates.latitude, station.coordinates.longitude]}
                >
                  <Popup>
                    <div className="space-y-1.5 text-xs min-w-[175px] max-w-[230px]">
                      <div className="font-bold text-[#06382B]">{station.name}</div>
                      <div className="text-[11px] font-semibold text-[#0F8A7B]">
                        {sMeta.sourceBadgeLabel}
                      </div>
                      <AqiBadge
                        aqi={latestMeasurement?.officialAqi}
                        category={latestMeasurement?.aqiCategory}
                        aqiResult={latestMeasurement?.aqiResult}
                      />
                      <div className="text-[11px] text-slate-500">
                        {sMeta.validTimestampLabel}: {formatTimestamp(sMeta.validTimestamp)}
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        {onSelectStation && (
                          <button
                            type="button"
                            onClick={() => onSelectStation(station.stationKey)}
                            className="font-bold text-[#064E3B] hover:underline"
                          >
                            Focus Here
                          </button>
                        )}
                        <Link
                          to={`/stations/${encodeURIComponent(station.stationKey)}`}
                          className="font-semibold text-[#0F8A7B] hover:underline"
                        >
                          Details →
                        </Link>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>
      )}
    </div>
  );
}

export function PersonalizedAiAndLifestyleHub({ city, entry }) {
  const { user } = useAuth();
  const [question, setQuestion] = useState('Is outdoor exercise safe here today?');
  const [aiResponse, setAiResponse] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const [familyPref, setFamilyPref] = useState(null);
  const [routine, setRoutine] = useState(null);
  const [routineLoading, setRoutineLoading] = useState(false);

  const [impactForm, setImpactForm] = useState({
    distanceKm: 12,
    currentMode: 'petrol_car_solo',
    alternativeMode: 'metro_rail',
    tripsPerWeek: 10,
  });
  const [impactRes, setImpactRes] = useState(null);
  const [impactLoading, setImpactLoading] = useState(false);

  useEffect(() => {
    if (!user) return;
    api
      .get('/profile/family-preferences')
      .then((res) => setFamilyPref(res.data?.data?.familyPreferences || null))
      .catch(() => setFamilyPref(null));
  }, [user]);

  const askCopilot = async (e) => {
    if (e) e.preventDefault();
    if (!question.trim() || !user) return;
    setAiLoading(true);
    setAiError('');
    try {
      const res = await api.post('/assistant/chat', {
        message: question.trim(),
        city: entry?.station?.city || city || 'Bhopal',
        stationId: entry?.station?.stationKey || undefined,
      });
      setAiResponse(res.data?.data?.assistantMessage || null);
    } catch (err) {
      setAiError(getApiErrorMessage(err));
    } finally {
      setAiLoading(false);
    }
  };

  const loadRoutine = async () => {
    if (!user) return;
    setRoutineLoading(true);
    try {
      const res = await api.post('/routine/generate', {
        city: entry?.station?.city || city || 'Bhopal',
      });
      setRoutine(res.data?.data?.routine || null);
    } catch {
      setRoutine(null);
    } finally {
      setRoutineLoading(false);
    }
  };

  const runImpactCalc = async (e) => {
    if (e) e.preventDefault();
    if (!user) return;
    setImpactLoading(true);
    try {
      const res = await api.post('/impact/calculate', impactForm);
      setImpactRes(res.data?.data || null);
    } catch {
      setImpactRes(null);
    } finally {
      setImpactLoading(false);
    }
  };

  const slotIcons = [Sunrise, Sun, Moon];
  const targetCityLabel = entry?.station?.city || city || 'Selected City';

  return (
    <div className="space-y-6">
      {/* Section 10: Gemini AI Personalized Guidance */}
      <div className="bw-card p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-200 text-[#064E3B] flex items-center justify-center shrink-0">
              <Bot className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-[#06382B]">
                10. Gemini AI Personalized Health & Outdoor Recommendations
              </h3>
              <p className="text-xs text-slate-500">
                Strictly grounded in verified CPCB, OpenAQ, and CAMS observations without inventing missing AQI.
              </p>
            </div>
          </div>
          <Link to="/dashboard/assistant" className="text-xs font-bold text-[#0F8A7B] hover:underline shrink-0">
            Open Full Copilot →
          </Link>
        </div>

        {user ? (
          <div className="space-y-4">
            <form onSubmit={askCopilot} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={`Ask Gemini Copilot about ${targetCityLabel}...`}
                className="bw-input w-full sm:flex-1 rounded-full"
              />
              <button type="submit" disabled={aiLoading} className="bw-btn-primary w-full sm:w-auto text-xs shrink-0">
                <Send className="h-3.5 w-3.5" />
                {aiLoading ? 'Analyzing...' : 'Get AI Guidance'}
              </button>
            </form>

            {aiError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-800">
                {aiError}
              </div>
            )}

            {aiResponse?.structuredOutput && (
              <div className="rounded-2xl border border-emerald-200/80 bg-[#F8FCFA] p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#06382B]">
                    Model: {aiResponse.aiMeta?.model || 'Verified'} · {aiResponse.structuredOutput.location}
                  </span>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    Observed: {formatTimestamp(aiResponse.structuredOutput.dataTimestamp)}
                  </span>
                </div>
                <p className="text-sm text-[#0D2821] leading-relaxed">{aiResponse.content}</p>
                {aiResponse.structuredOutput.recommendations?.length > 0 && (
                  <ul className="list-disc pl-5 space-y-1 text-slate-700">
                    {aiResponse.structuredOutput.recommendations.map((rec) => (
                      <li key={rec}>{rec}</li>
                    ))}
                  </ul>
                )}
                {aiResponse.structuredOutput.dataLimitations?.length > 0 && (
                  <details className="rounded-xl bg-white border border-slate-200 px-3 py-2 text-[11px] text-slate-600">
                    <summary className="cursor-pointer font-semibold text-[#064E3B]">
                      Source context & data limitations
                    </summary>
                    <p className="mt-1.5 leading-relaxed">
                      {aiResponse.structuredOutput.dataLimitations.join(' ')}
                    </p>
                  </details>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-[#F8FAFB] p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="space-y-1 max-w-2xl">
              <div className="font-bold text-[#06382B]">
                Sign in to query live Gemini Copilot guidance for {targetCityLabel}
              </div>
              <p className="text-slate-600">
                Authenticated members can ask live questions tailored to household sensitivity, station timestamps,
                and indoor/outdoor plans while preserving full source transparency.
              </p>
            </div>
            <div className="flex gap-2 shrink-0">
              <Link to="/login" className="bw-btn-secondary py-2 px-4 text-xs">
                Login
              </Link>
              <Link to="/register" className="bw-btn-primary py-2 px-4 text-xs">
                Register Free
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Sections 11 & 12: Family Safety + Daily Routine AND Environmental Impact */}
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Section 11: Family Safety & Daily Routine */}
        <div className="lg:col-span-7 bw-card p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-teal-50 border border-teal-200 text-[#0F8A7B] flex items-center justify-center shrink-0">
                <Users className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-[#06382B]">
                  11. Family Safety & Daily Routine Planner
                </h3>
                <p className="text-xs text-slate-500">
                  Adaptive outdoor windows grounded in your saved household profile.
                </p>
              </div>
            </div>
            {user && (
              <button
                type="button"
                disabled={routineLoading}
                onClick={loadRoutine}
                className="bw-btn-secondary py-1.5 px-3.5 text-xs"
              >
                <CalendarClock className="h-3.5 w-3.5 text-[#0F8A7B]" />
                {routineLoading ? 'Generating...' : 'Generate Routine'}
              </button>
            )}
          </div>

          {user ? (
            <>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 font-semibold text-[#064E3B]">
                  Household Size: {familyPref?.householdSize || 1}
                </span>
                {familyPref?.childrenPresent && (
                  <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1 font-semibold text-amber-900">
                    Children Safeguard
                  </span>
                )}
                {familyPref?.olderAdultsPresent && (
                  <span className="rounded-full bg-amber-50 border border-amber-200 px-3 py-1 font-semibold text-amber-900">
                    Older Adults Safeguard
                  </span>
                )}
                {familyPref?.outdoorWorkerPreference && (
                  <span className="rounded-full bg-sky-50 border border-sky-200 px-3 py-1 font-semibold text-sky-900">
                    Outdoor Commute/Work
                  </span>
                )}
              </div>

              {routine?.slots?.length > 0 ? (
                <div className="grid sm:grid-cols-3 gap-3">
                  {routine.slots.map((slot, idx) => {
                    const Icon = slotIcons[idx % slotIcons.length];
                    return (
                      <div key={slot.period} className="rounded-2xl border border-slate-200 bg-[#F8FAFB] p-3.5 space-y-1.5 text-xs">
                        <div className="flex items-center gap-1.5 font-bold text-[#0F8A7B] uppercase text-[10px]">
                          <Icon className="h-3.5 w-3.5" />
                          {slot.period}
                        </div>
                        <div className="font-bold text-[#06382B]">{slot.outdoorGuidance}</div>
                        <p className="text-[11px] text-slate-600">{slot.indoorAlternative}</p>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-600">
                  Click <strong>Generate Routine</strong> to compute today&apos;s morning/afternoon/evening plan
                  using verified {targetCityLabel} readings and your household profile.
                </p>
              )}

              <div className="flex gap-4 pt-2 border-t border-slate-100 text-xs">
                <Link to="/dashboard/family" className="font-bold text-[#0F8A7B] hover:underline">
                  Edit Family Profile →
                </Link>
                <Link to="/dashboard/daily-routine" className="font-semibold text-slate-600 hover:text-[#06382B]">
                  Full Planner →
                </Link>
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-[#F8FAFB] p-4 space-y-2 text-xs text-slate-600">
              <div className="font-bold text-[#06382B]">Personalize Household Protection</div>
              <p>
                Configure children, older adults, outdoor worker schedules, and indoor ventilation habits inside your
                account to receive tailored daily windows.
              </p>
              <Link to="/healthy-living" className="inline-block font-bold text-[#0F8A7B] hover:underline">
                View Healthy Daily Lifestyle Guide →
              </Link>
            </div>
          )}
        </div>

        {/* Section 12: Environmental Impact & Sustainable Lifestyle */}
        <div className="lg:col-span-5 bw-card p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="h-10 w-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center justify-center shrink-0">
                <Trees className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-[#06382B]">
                  12. Environmental Impact & Sustainability
                </h3>
                <p className="text-xs text-slate-500">Reproducible commute CO₂e benchmark</p>
              </div>
            </div>
            <Link to="/sustainable-living" className="text-xs font-bold text-[#0F8A7B] hover:underline shrink-0">
              Guide →
            </Link>
          </div>

          {user ? (
            <form onSubmit={runImpactCalc} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="bw-label">Km / trip</label>
                  <input
                    type="number"
                    min={1}
                    value={impactForm.distanceKm}
                    onChange={(e) => setImpactForm({ ...impactForm, distanceKm: Number(e.target.value) })}
                    className="bw-input py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="bw-label">Current</label>
                  <select
                    value={impactForm.currentMode}
                    onChange={(e) => setImpactForm({ ...impactForm, currentMode: e.target.value })}
                    className="bw-input py-1.5 text-xs"
                  >
                    <option value="petrol_car_solo">Petrol Car</option>
                    <option value="diesel_car_solo">Diesel Car</option>
                    <option value="two_wheeler">Two-Wheeler</option>
                  </select>
                </div>
                <div>
                  <label className="bw-label">Switch To</label>
                  <select
                    value={impactForm.alternativeMode}
                    onChange={(e) => setImpactForm({ ...impactForm, alternativeMode: e.target.value })}
                    className="bw-input py-1.5 text-xs"
                  >
                    <option value="metro_rail">Metro Rail</option>
                    <option value="city_bus">City Bus</option>
                    <option value="bicycle">Bicycle</option>
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button type="submit" disabled={impactLoading} className="w-full sm:w-auto bw-btn-primary py-1.5 px-4 text-xs">
                  <Calculator className="h-3.5 w-3.5" />
                  {impactLoading ? 'Calculating...' : 'Calculate CO₂e Savings'}
                </button>
                <Link to="/dashboard/impact" className="font-semibold text-[#0F8A7B] hover:underline">
                  Full Calculator →
                </Link>
              </div>
              {impactRes && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between">
                  <span className="text-emerald-900 font-semibold">Estimated Monthly Savings</span>
                  <strong className="text-base text-[#064E3B] tabular-nums">
                    {impactRes.savedMonthlyKg} kg CO₂e
                  </strong>
                </div>
              )}
            </form>
          ) : (
            <div className="space-y-3 text-xs text-slate-600">
              <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 space-y-1.5">
                <div className="font-bold text-[#064E3B] flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-[#0F8A7B]" />
                  Lower-Emission Commute & Clean Air Habits
                </div>
                <p>
                  Compare solo driving against metro rail, bus, or active commuting using transparent DEFRA / India
                  emission factors, plus indoor kitchen exhaust & HEPA practices.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to="/sustainable-living" className="bw-btn-secondary py-1.5 px-3.5 text-xs">
                  Sustainable Living
                </Link>
                <Link to="/indoor-air" className="bw-btn-secondary py-1.5 px-3.5 text-xs">
                  Indoor Air Guide
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

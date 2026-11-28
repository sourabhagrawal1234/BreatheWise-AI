import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  RefreshCw,
  Search,
  MapPin,
  Clock,
  Navigation,
  Info,
  Thermometer,
  Activity,
  Compass,
  Wind,
  Building2,
  Map as MapIcon,
} from 'lucide-react';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import L from 'leaflet';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { LocationAutocomplete } from '../../components/common/LocationAutocomplete.jsx';
import {
  HeroAqiBannerPanel,
  ExposureImpactAnalysisCard,
  PriorityPollutantCards,
  EmbeddedMonitoringMap,
  PersonalizedAiAndLifestyleHub,
} from '../../components/dashboard/EnvironmentalDashboardPanels.jsx';
import {
  usePageTitle,
  PageBanner,
  StatTile,
  Breadcrumbs,
  AqiBadge,
  FreshnessBadge,
  SourceTypeBadge,
  SourceLabelBadge,
  MeasurementStatusBadge,
  StatusBadge,
  LoadingSkeleton,
  ErrorBanner,
  EmptyState,
} from '../../components/common/UI.jsx';
import {
  formatTimestamp,
  formatConcentration,
  formatAgeMinutes,
  getActionableQualityFlags,
  getSourceTypeDetails,
} from '../../utils/aqiHelpers.js';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const QUICK_CITIES = ['Bhopal', 'Indore', 'Gwalior', 'Delhi', 'Mumbai', 'Bengaluru'];

// PAGE 2 — Live Air Quality (/air-quality)
export function LiveAirQualityPage() {
  usePageTitle('Live Air Quality');
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [city, setCity] = useState(searchParams.get('city') || '');
  const [stateFilter, setStateFilter] = useState(searchParams.get('state') || '');
  const [provider, setProvider] = useState(searchParams.get('provider') || 'all');
  const [selectedStationKey, setSelectedStationKey] = useState('');
  const [data, setData] = useState({ items: [], providerNotices: [] });
  const [stationHistory, setStationHistory] = useState([]);
  const [familyPref, setFamilyPref] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchReadings = async (refresh = false, overrides = null) => {
    const queryCity = overrides?.city !== undefined ? overrides.city : city;
    const queryState = overrides?.state !== undefined ? overrides.state : stateFilter;
    const queryProvider = overrides?.provider !== undefined ? overrides.provider : provider;
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/air-quality/search', {
        params: {
          city: queryCity,
          state: queryState,
          provider: queryProvider,
          refresh: String(refresh),
        },
      });
      const payload = res.data.data || { items: [], providerNotices: [] };
      setData(payload);
      setSelectedStationKey((prev) => {
        if (prev && payload.items?.some((i) => i.station?.stationKey === prev)) return prev;
        return (
          payload.items?.find((i) => i.latestMeasurement?.pollutants?.some((p) => p.pollutant === 'PM2.5'))?.station
            ?.stationKey ||
          payload.items?.find((i) => i.latestMeasurement?.pollutants?.length > 0)?.station?.stationKey ||
          payload.items?.[0]?.station?.stationKey ||
          ''
        );
      });
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const nextCity = searchParams.get('city') || '';
    const nextState = searchParams.get('state') || '';
    const nextProvider = searchParams.get('provider') || 'all';
    setCity(nextCity);
    setStateFilter(nextState);
    setProvider(nextProvider);
    fetchReadings(Boolean(nextCity), {
      city: nextCity,
      state: nextState,
      provider: nextProvider,
    });
  }, [searchParams.toString()]);

  useEffect(() => {
    if (!user) {
      setFamilyPref(null);
      return;
    }
    api
      .get('/profile/family-preferences')
      .then((res) => setFamilyPref(res.data?.data?.familyPreferences || res.data?.data || null))
      .catch(() => setFamilyPref(null));
  }, [user]);

  const selectedEntry =
    data.items.find((i) => i.station.stationKey === selectedStationKey) || data.items[0];
  const selectedSourceDetails = selectedEntry ? getSourceTypeDetails(selectedEntry) : null;

  const cpcbItems =
    data.separatedByProvider?.cpcb || data.items.filter((i) => i.station.provider === 'cpcb');
  const openaqItems =
    data.separatedByProvider?.openaq || data.items.filter((i) => i.station.provider === 'openaq');
  const openMeteoItems =
    data.separatedByProvider?.openMeteo ||
    data.items.filter((i) => i.station.provider === 'open-meteo');

  useEffect(() => {
    const key = selectedEntry?.station?.stationKey;
    if (!key) {
      setStationHistory([]);
      return;
    }
    api
      .get(`/air-quality/stations/${encodeURIComponent(key)}/history`, { params: { days: 2 } })
      .then((res) => setStationHistory(res.data.data?.history || []))
      .catch(() => setStationHistory([]));
  }, [selectedEntry?.station?.stationKey]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const params = {};
    if (city) params.city = city;
    if (stateFilter) params.state = stateFilter;
    if (provider !== 'all') params.provider = provider;
    if (params.city === (searchParams.get('city') || '') &&
        (params.state || '') === (searchParams.get('state') || '') &&
        (params.provider || 'all') === (searchParams.get('provider') || 'all')) {
      fetchReadings(true);
    } else {
      setSearchParams(params);
    }
  };

  const handleQuickCity = (targetCity) => {
    const params = { city: targetCity };
    if (provider !== 'all') params.provider = provider;
    setSearchParams(params);
  };

  const pm25Reading = selectedEntry?.latestMeasurement?.pollutants?.find(
    (p) => p.pollutant === 'PM2.5'
  );
  const pm10Reading = selectedEntry?.latestMeasurement?.pollutants?.find(
    (p) => p.pollutant === 'PM10'
  );

  const trendData = stationHistory.map((h) => ({
    time: new Date(h.measurementTime).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    }),
    pm25: h.pollutants?.find((p) => p.pollutant === 'PM2.5')?.value ?? null,
    pm10: h.pollutants?.find((p) => p.pollutant === 'PM10')?.value ?? null,
  }));

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / PUBLIC WEBSITE"
        badgeText={
          selectedEntry
            ? `${selectedEntry.station.city}${
                selectedEntry.station.state ? `, ${selectedEntry.station.state}` : ''
              }`
            : 'Real-time source-labelled monitoring'
        }
        title="Live Air Quality"
        subtitle="Explore source-labelled readings and understand what is available right now."
        icon={Activity}
      />

      {/* Quick City Pills + Location Overview Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mr-1">
            Quick Cities:
          </span>
          {QUICK_CITIES.map((qc) => {
            const active = (city || '').toLowerCase() === qc.toLowerCase();
            return (
              <button
                key={qc}
                type="button"
                onClick={() => handleQuickCity(qc)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition border ${
                  active
                    ? 'bg-[#064E3B] text-white border-[#064E3B] shadow-sm'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-teal-300 hover:text-[#064E3B]'
                }`}
              >
                {qc}
              </button>
            );
          })}
        </div>

        {selectedEntry && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-slate-200 px-3 py-1 font-medium">
              <MapPin className="h-3.5 w-3.5 text-[#0F8A7B]" />
              <strong className="text-[#06382B]">{selectedEntry.station.city}</strong>
              {selectedEntry.station.state ? `, ${selectedEntry.station.state}` : ''}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-slate-200 px-3 py-1 tabular-nums">
              <Clock className="h-3.5 w-3.5 text-[#0F8A7B]" />
              Updated {formatTimestamp(selectedSourceDetails?.validTimestamp)}
            </span>
          </div>
        )}
      </div>

      {/* Search & Filter Bar */}
      <form onSubmit={handleSubmit} className="bw-card p-4 grid sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <LocationAutocomplete
          mode="city"
          value={city}
          onChange={setCity}
          stateFilter={stateFilter}
          showIcon
          placeholder="City (e.g., Gwalior, Indore)"
        />
        <LocationAutocomplete
          mode="state"
          value={stateFilter}
          onChange={setStateFilter}
          placeholder="State (e.g., Madhya Pradesh)"
        />
        <select value={provider} onChange={(e) => setProvider(e.target.value)} className="bw-input">
          <option value="all">All Sources</option>
          <option value="cpcb">CPCB / data.gov.in</option>
          <option value="openaq">OpenAQ v3</option>
          <option value="open-meteo">Open-Meteo (Atmospheric)</option>
        </select>
        <select
          value={selectedStationKey}
          onChange={(e) => setSelectedStationKey(e.target.value)}
          className="bw-input"
        >
          <option value="">Select Station ({data.items.length})</option>
          {data.items.map((item) => (
            <option key={item.station.stationKey} value={item.station.stationKey}>
              {item.station.name} ({item.station.provider.toUpperCase()})
            </option>
          ))}
        </select>
        <button type="submit" disabled={loading} className="bw-btn-primary">
          <Search className="h-4 w-4" />
          {loading ? 'Searching...' : 'Search Live'}
        </button>
        <button
          type="button"
          onClick={() => fetchReadings(true)}
          disabled={loading}
          className="bw-btn-secondary"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </form>

      {data.providerNotices?.some((n) => n.status !== 'ok') && (
        <div className="rounded-2xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs text-teal-950 flex flex-wrap gap-3">
          <strong className="inline-flex items-center gap-1.5">
            <Info className="h-4 w-4 text-teal-700" />
            Provider Notes:
          </strong>
          {data.providerNotices
            .filter((n) => n.status !== 'ok')
            .map((n) => (
              <span key={n.provider}>
                <strong className="uppercase">{n.provider}:</strong> {n.message}
              </span>
            ))}
        </div>
      )}

      {data.syncMetadata && data.syncMetadata.cachedStationsCount > 0 && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-2.5 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Cache Notice:</strong>{' '}
            {data.syncMetadata.liveStationsCount > 0
              ? `${data.syncMetadata.cachedStationsCount} fallback entry(ies) shown from prior database cache because live source data was unavailable; clearly separated from live readings.`
              : 'Showing previously stored database cache (not a fresh live measurement). Click Refresh or Search Live to request upstream providers.'}
          </span>
        </div>
      )}

      <ErrorBanner message={error} onRetry={() => fetchReadings(true)} />

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No atmospheric estimates or monitoring observations available"
          description="Try searching another city (for example Bhopal, Gwalior, or Indore) or click Refresh to query configured providers."
        />
      ) : (
        <>
          {/* Stale / Delayed / Unavailable Warning */}
          {selectedEntry?.latestMeasurement &&
            ['Stale', 'Delayed', 'Unavailable'].includes(selectedEntry.latestMeasurement.freshness) && (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong>
                    {selectedSourceDetails?.isModelled
                      ? `Model Output Recency Notice (${selectedEntry.latestMeasurement.freshness})`
                      : `Ground Freshness Notice (${selectedEntry.latestMeasurement.freshness})`}
                    :
                  </strong>{' '}
                  {selectedEntry.latestMeasurement.freshnessDetails?.reason ||
                    `${selectedSourceDetails?.validTimestampLabel} is ${formatTimestamp(
                      selectedSourceDetails?.validTimestamp
                    )}.`}
                </span>
                <FreshnessBadge freshness={selectedEntry.latestMeasurement.freshness} />
              </div>
            )}

          {/* Section 3: Main Hero AQI Banner + Exposure Impact Analysis */}
          <div className="grid lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-8">
              <HeroAqiBannerPanel
                entry={selectedEntry}
                loading={loading}
                onRefresh={() => fetchReadings(true)}
              />
            </div>
            <div className="lg:col-span-4">
              <ExposureImpactAnalysisCard entry={selectedEntry} familyPref={familyPref} />
            </div>
          </div>

          {/* Section 4: Priority Pollutant Cards (PM2.5, PM10, NO2, SO2, CO, O3) */}
          <PriorityPollutantCards entry={selectedEntry} />

          {/* Section 5: Interactive Monitoring Station Map */}
          <EmbeddedMonitoringMap
            entries={data.items}
            selectedKey={selectedEntry?.station?.stationKey || ''}
            onSelectStation={(key) => setSelectedStationKey(key)}
          />

          {/* 4 KPI Stat Tiles */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatTile
              icon={Activity}
              iconBg="bg-amber-50 text-amber-600"
              topNote={
                selectedEntry?.latestMeasurement?.officialAqi !== null &&
                selectedEntry?.latestMeasurement?.officialAqi !== undefined
                  ? `Official CPCB · ${selectedEntry.latestMeasurement.aqiCategory}`
                  : 'Official AQI unavailable'
              }
              value={
                selectedEntry?.latestMeasurement?.officialAqi ??
                (pm25Reading
                  ? formatConcentration(pm25Reading.avg ?? pm25Reading.value)
                  : pm10Reading
                    ? formatConcentration(pm10Reading.avg ?? pm10Reading.value)
                    : 'Unavailable')
              }
              label={
                selectedEntry?.latestMeasurement?.officialAqi !== null &&
                selectedEntry?.latestMeasurement?.officialAqi !== undefined
                  ? `Official CPCB AQI · ${selectedEntry.latestMeasurement.aqiCategory}`
                  : pm25Reading || pm10Reading
                    ? `${(pm25Reading || pm10Reading).pollutant} Reading · Official AQI unavailable`
                    : 'Official AQI unavailable (No fabricated AQI)'
              }
            />
            <StatTile
              icon={Wind}
              iconBg="bg-emerald-50 text-[#064E3B]"
              topNote={`${selectedSourceDetails?.dataProvider || '—'} · ${selectedSourceDetails?.shortTag || ''}`}
              value={
                pm25Reading ? `${formatConcentration(pm25Reading.value)} ${pm25Reading.unit}` : 'Unavailable'
              }
              label="PM2.5 Fine Particulates"
            />
            <StatTile
              icon={Compass}
              iconBg="bg-teal-50 text-[#0F8A7B]"
              topNote={`Freshness: ${selectedEntry?.latestMeasurement?.freshness || 'Unavailable'}`}
              value={
                pm10Reading ? `${formatConcentration(pm10Reading.value)} ${pm10Reading.unit}` : 'Unavailable'
              }
              label="PM10 Coarse Particulates"
            />
            <StatTile
              icon={MapPin}
              iconBg="bg-emerald-50 text-emerald-700"
              topNote={selectedSourceDetails?.measurementStatusLabel || 'Unavailable'}
              value={`${cpcbItems.length + openaqItems.length} Ground · ${openMeteoItems.length} Grid`}
              label="Separated sources active"
            />
          </div>

          {/* Dedicated Source, Model & Timestamp Metadata Strip */}
          {selectedEntry && selectedSourceDetails && (
            <div className="bw-card-accent p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <SourceLabelBadge entry={selectedEntry} />
                  <SourceTypeBadge entry={selectedEntry} />
                  <MeasurementStatusBadge entry={selectedEntry} />
                  <FreshnessBadge freshness={selectedEntry.latestMeasurement?.freshness} />
                </div>
                <AqiBadge
                  aqi={selectedEntry.latestMeasurement?.officialAqi}
                  category={selectedEntry.latestMeasurement?.aqiCategory}
                  aqiResult={selectedEntry.latestMeasurement?.aqiResult}
                />
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs bg-[#F7FBFA] border border-teal-100 rounded-2xl p-3.5">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Data Provider</div>
                  <div className="font-bold text-[#06382B] mt-0.5">{selectedSourceDetails.dataProvider}</div>
                  {selectedSourceDetails.locationId && (
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Location #{selectedSourceDetails.locationId}
                      {selectedSourceDetails.stationOwnerName
                        ? ` · ${selectedSourceDetails.stationOwnerName}`
                        : ''}
                    </div>
                  )}
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Data Type</div>
                  <div className="font-bold text-[#06382B] mt-0.5">{selectedSourceDetails.dataTypeLabel}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {selectedSourceDetails.temporalResolution}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">
                    {selectedSourceDetails.modelType ? 'Model Type & Resolution' : 'Spatial Resolution'}
                  </div>
                  <div className="font-semibold text-[#06382B] mt-0.5">
                    {selectedSourceDetails.modelType
                      ? `${selectedSourceDetails.modelType} · ${selectedSourceDetails.spatialResolution}`
                      : selectedSourceDetails.spatialResolution}
                    {selectedSourceDetails.elevationMeters !== null
                      ? ` (${selectedSourceDetails.elevationMeters}m elev.)`
                      : ''}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">Fetched Timestamp</div>
                  <div className="font-semibold text-[#06382B] mt-0.5 tabular-nums">
                    {formatTimestamp(selectedSourceDetails.fetchedTimestamp)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {selectedSourceDetails.isModelled ? 'Model retrieval time' : 'API retrieval time'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-400">
                    {selectedSourceDetails.validTimestampLabel}
                  </div>
                  <div className="font-semibold text-[#06382B] mt-0.5 tabular-nums">
                    {formatTimestamp(selectedSourceDetails.validTimestamp)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {formatAgeMinutes(selectedEntry.latestMeasurement?.freshnessDetails?.ageMinutes)}
                  </div>
                </div>
              </div>

              {selectedEntry.latestMeasurement?.freshnessDetails?.reason && (
                <div className="text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2 px-1">
                  <span>
                    <strong>Freshness Evaluation:</strong>{' '}
                    {selectedEntry.latestMeasurement.freshnessDetails.reason}
                  </span>
                  <span className="text-slate-400">
                    Thresholds: Fresh ≤{' '}
                    {selectedEntry.latestMeasurement.freshnessDetails.thresholds?.freshMinutes ?? 90}m ·
                    Delayed ≤{' '}
                    {selectedEntry.latestMeasurement.freshnessDetails.thresholds?.delayedMinutes ?? 360}m
                  </span>
                </div>
              )}

              {(() => {
                const actionableFlags = getActionableQualityFlags(selectedEntry.latestMeasurement?.qualityFlags);
                return actionableFlags.length > 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-[11px] text-amber-950 space-y-1">
                    <div className="font-bold">Data Quality Notes (Preserved Raw Data — Not Modified)</div>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {actionableFlags.map((flag) => (
                        <li key={flag}>{flag}</li>
                      ))}
                    </ul>
                  </div>
                ) : null;
              })()}

              {/* AQI Source & Sufficiency Breakdown (Official vs Calculated vs Unavailable) */}
              {selectedEntry.latestMeasurement?.aqiResult && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#06382B]">
                      AQI Status:{' '}
                      {selectedEntry.latestMeasurement.aqiResult.aqiSourceType === 'official_cpcb'
                        ? 'A. Official CPCB AQI'
                        : selectedEntry.latestMeasurement.aqiResult.aqiSourceType === 'calculated_cpcb_methodology'
                          ? 'B. Calculated Indian AQI (CPCB methodology)'
                          : 'C. AQI unavailable – insufficient valid pollutant data'}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Method: {selectedEntry.latestMeasurement.aqiResult.calculationMethod}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-4 text-[11px] text-slate-600">
                    <span>
                      <strong>Value:</strong>{' '}
                      {selectedEntry.latestMeasurement.aqiResult.aqiValue ?? 'Unavailable'}
                    </span>
                    <span>
                      <strong>Category:</strong> {selectedEntry.latestMeasurement.aqiResult.aqiCategory}
                    </span>
                    {selectedEntry.latestMeasurement.aqiResult.dominantPollutant && (
                      <span>
                        <strong>Dominant Pollutant:</strong>{' '}
                        {selectedEntry.latestMeasurement.aqiResult.dominantPollutant}
                      </span>
                    )}
                    <span>
                      <strong>Observation Time:</strong> {formatTimestamp(selectedSourceDetails.validTimestamp)}
                    </span>
                    <span>
                      <strong>Source:</strong> {selectedSourceDetails.sourceBadgeLabel}
                    </span>
                  </div>
                  {selectedEntry.latestMeasurement.aqiResult.sufficiencyReason && (
                    <div className="text-[11px] text-slate-500">
                      {selectedEntry.latestMeasurement.aqiResult.sufficiencyReason}
                    </div>
                  )}
                  {(selectedEntry.latestMeasurement.aqiResult.subIndices || []).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {selectedEntry.latestMeasurement.aqiResult.subIndices.map((s) => (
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
          )}

          {/* Pollutant Overview Table + Measurement Trend AreaChart */}
          <div className="grid lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bw-card-accent p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#06382B]">Pollutant concentrations</h2>
                  <p className="text-[11px] text-slate-500">
                    {selectedSourceDetails?.isModelled
                      ? 'Showing Modelled Atmospheric Estimates from Open-Meteo (not physical ground station observations).'
                      : 'Preserved raw units from source observation.'}
                  </p>
                </div>
                {selectedEntry && (
                  <Link
                    to={`/stations/${encodeURIComponent(selectedEntry.station.stationKey)}`}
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
                    {(selectedEntry?.latestMeasurement?.pollutants || []).length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-3 py-6 text-center text-slate-500">
                          No pollutant readings available for this selection.
                        </td>
                      </tr>
                    ) : (
                      (selectedEntry?.latestMeasurement?.pollutants || []).map((p, idx) => (
                        <tr key={`${p.pollutant}-${p.unit}-${idx}`}>
                          <td className="px-3 py-3 font-bold text-[#06382B]">
                            {p.pollutant}
                            {p.sensorId && (
                              <span className="block text-[10px] font-normal text-slate-400">
                                Sensor #{p.sensorId}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 font-semibold tabular-nums">{formatConcentration(p.avg ?? p.value)}</td>
                          <td className="px-3 py-3 text-slate-600">
                            {p.unit}
                            {p.conversionNote && /unverified|omitted|converted|omits/i.test(p.conversionNote) && (
                              <span className="block text-[10px] text-amber-700 font-normal">
                                {p.conversionNote}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-3 text-slate-600">
                            {selectedSourceDetails?.sourceBadgeLabel || selectedSourceDetails?.dataProvider}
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
                                selectedSourceDetails?.badgeClass || ''
                              }`}
                            >
                              {selectedSourceDetails?.shortTag}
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
                    {selectedSourceDetails?.isModelled ? 'Modelled grid trend' : 'Historical & Measurement Trend'}
                  </h2>
                  <span className="text-[11px] text-slate-500">
                    {selectedSourceDetails?.isModelled ? 'Hourly model slots' : 'Recorded history'}
                  </span>
                </div>
                {trendData.length > 1 ? (
                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={trendData}>
                        <defs>
                          <linearGradient id="bwTealGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#064E3B" stopOpacity={0.32} />
                            <stop offset="95%" stopColor="#0F8A7B" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                        <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} />
                        <Tooltip />
                        <Area
                          type="monotone"
                          dataKey="pm25"
                          name="PM2.5 (µg/m³)"
                          stroke="#064E3B"
                          strokeWidth={2.5}
                          fill="url(#bwTealGrad)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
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
                  {selectedEntry?.station?.attribution}. Official CPCB AQI is reported strictly from
                  CPCB/data.gov.in stations and is never generated from OpenAQ or Open-Meteo model
                  pollutant concentrations.
                </p>
              </div>
            </div>
          </div>

          {/* Data Source Information Panel */}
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
                  Official regulatory monitoring stations integrated via data.gov.in. Provides 24h/8h station
                  records (`min_value`, `avg_value`, `max_value`). Official AQI is displayed only when supplied
                  or verified under CPCB NAQI methodology.
                </p>
              </div>
              <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-3.5 space-y-1">
                <div className="font-bold text-[#06382B]">OpenAQ Ground Sensor</div>
                <p>
                  Physical open monitoring sensor streams preserving exact parameter units (`ppb`, `ppm`, `µg/m³`)
                  and sensor IDs without combining disparate sensors or generating fake composite AQI values.
                </p>
              </div>
              <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-1">
                <div className="font-bold text-[#06382B]">CAMS Modelled Estimate</div>
                <p>
                  Gridded atmospheric model estimates from Open-Meteo / ECMWF CAMS Global (~0.4° / 45 km spatial
                  resolution). Never equated with ground station measurements or official CPCB AQI.
                </p>
              </div>
            </div>
          </div>

          {/* Data Source Comparison (Strictly Non-Averaged) */}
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
                  {[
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
                  ].map((row) => {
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
                              {row.label.startsWith('3.') && (
                                <MeasurementStatusBadge entry={first} />
                              )}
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

          {/* Ground Station-to-Station Comparison (Point Monitors Only — Never Citywide Averages) */}
          {cpcbItems.length + openaqItems.length >= 2 && (
            <div className="bw-card overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 bg-sky-50/60 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-sm text-[#06382B]">
                    Ground Station Comparison (Point Monitors — Not Citywide Average)
                  </h3>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    Side-by-side comparison of individual physical stations. Each station reflects localized
                    conditions around that monitoring site only and does NOT represent the entire city or
                    unmonitored neighborhoods. Readings are never averaged across stations.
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
                    {[...cpcbItems, ...openaqItems].map((entry) => {
                      const { station, latestMeasurement } = entry;
                      const sMeta = getSourceTypeDetails(entry);
                      const pollMap = new Map(
                        (latestMeasurement?.pollutants || []).map((p) => [p.pollutant, p])
                      );
                      const pm25 = pollMap.get('PM2.5');
                      const pm10 = pollMap.get('PM10');
                      const gasCodes = ['CO', 'NO', 'NO2', 'NOX', 'SO2', 'O3'];
                      const gases = gasCodes.map((c) => pollMap.get(c)).filter(Boolean);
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

          {/* Strictly Separated Provider Sections: CPCB / OpenAQ / Open-Meteo */}
          <div className="space-y-4">
            {[
              {
                key: 'cpcb',
                title: '1. Official Indian AQI Stations (CPCB / data.gov.in)',
                subtitle: 'Official regulatory ground monitoring stations providing Indian National AQI.',
                entries: cpcbItems,
                emptyMsg: data.providers?.cpcb?.configured
                  ? 'No CPCB official station records matched this city filter.'
                  : 'Official CPCB AQI unavailable: DATA_GOV_IN_API_KEY is not configured on the server.',
              },
              {
                key: 'openaq',
                title: '2. Ground Monitoring Station Observations (OpenAQ v3)',
                subtitle: 'Physical ground sensor pollutant concentrations (official CPCB AQI unavailable).',
                entries: openaqItems,
                emptyMsg: data.providers?.openaq?.configured
                  ? 'No OpenAQ ground sensor stations matched this city filter.'
                  : 'Ground monitoring station observations unavailable: OPENAQ_API_KEY is not configured on the server.',
              },
              {
                key: 'open-meteo',
                title: '3. Modelled Atmospheric Estimates (Open-Meteo / ECMWF CAMS)',
                subtitle:
                  'Gridded atmospheric model estimates — NOT ground monitoring station observations; official AQI unavailable.',
                entries: openMeteoItems,
                emptyMsg: 'No Open-Meteo modelled atmospheric estimates available for this query.',
              },
            ].map((section) => (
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
                        {section.entries.map((entry) => {
                          const { station, latestMeasurement } = entry;
                          const sMeta = getSourceTypeDetails(entry);
                          const cpcbPollutants = latestMeasurement?.pollutants || [];
                          return (
                            <div
                              key={`cpcb-card-${station.stationKey}`}
                              className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm flex flex-col justify-between space-y-3"
                            >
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

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                                  <div>
                                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                                      Observed At
                                    </span>
                                    <span className="font-semibold text-[#06382B] tabular-nums">
                                      {latestMeasurement
                                        ? formatTimestamp(sMeta.validTimestamp)
                                        : 'No valid measurement'}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                                      Fetched At
                                    </span>
                                    <span className="font-semibold text-[#06382B] tabular-nums">
                                      {formatTimestamp(sMeta.fetchedTimestamp)}
                                    </span>
                                  </div>
                                </div>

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
                                              {p.min !== null && p.min !== undefined
                                                ? formatConcentration(p.min)
                                                : '—'}
                                            </td>
                                            <td className="py-1.5 px-1.5 text-slate-600 tabular-nums">
                                              {p.max !== null && p.max !== undefined
                                                ? formatConcentration(p.max)
                                                : '—'}
                                            </td>
                                            <td className="py-1.5 pl-1.5 text-slate-500">{p.unit}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                                {(() => {
                                  const actionableFlags = getActionableQualityFlags(latestMeasurement?.qualityFlags);
                                  return actionableFlags.length > 0 ? (
                                    <div className="text-[10px] text-amber-800 bg-amber-50/80 border border-amber-200 rounded-lg px-2.5 py-1.5">
                                      <strong>Data Quality Notes:</strong>{' '}
                                      {actionableFlags.join(' · ')}
                                    </div>
                                  ) : null;
                                })()}
                              </div>

                              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <span className="text-slate-500">
                                  {latestMeasurement?.freshnessDetails?.ageMinutes !== null &&
                                  latestMeasurement?.freshnessDetails?.ageMinutes !== undefined
                                    ? formatAgeMinutes(latestMeasurement.freshnessDetails.ageMinutes)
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
                        })}
                      </div>
                    )}

                    {section.key === 'openaq' && (
                      <div className="p-4 sm:p-5 grid md:grid-cols-2 gap-4 bg-[#F7FBFA] border-b border-slate-100">
                        {section.entries.map((entry) => {
                          const { station, latestMeasurement } = entry;
                          const sMeta = getSourceTypeDetails(entry);
                          const sensors = latestMeasurement?.pollutants || [];
                          return (
                            <div
                              key={`openaq-card-${station.stationKey}`}
                              className="rounded-2xl border border-sky-200 bg-white p-4 shadow-sm flex flex-col justify-between space-y-3"
                            >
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

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                                  <div>
                                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                                      Observed At
                                    </span>
                                    <span className="font-semibold text-[#06382B] tabular-nums">
                                      {formatTimestamp(sMeta.validTimestamp)}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                                      Fetched At
                                    </span>
                                    <span className="font-semibold text-[#06382B] tabular-nums">
                                      {formatTimestamp(sMeta.fetchedTimestamp)}
                                    </span>
                                  </div>
                                </div>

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
                                          <span className="text-[10px] font-medium text-slate-500">
                                            {p.unit}
                                          </span>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>

                              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                <span className="text-slate-500">
                                  {latestMeasurement?.freshnessDetails?.ageMinutes !== null &&
                                  latestMeasurement?.freshnessDetails?.ageMinutes !== undefined
                                    ? formatAgeMinutes(latestMeasurement.freshnessDetails.ageMinutes)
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
                        })}
                      </div>
                    )}

                    {section.key === 'open-meteo' && (
                      <div className="p-4 sm:p-5 grid md:grid-cols-2 gap-4 bg-[#F8FAFF] border-b border-indigo-100">
                        {section.entries.map((entry) => {
                          const { station, latestMeasurement } = entry;
                          const sMeta = getSourceTypeDetails(entry);
                          const modelledVars = latestMeasurement?.pollutants || [];
                          return (
                            <div
                              key={`cams-card-${station.stationKey}`}
                              className="rounded-2xl border border-indigo-200 bg-white p-4 shadow-sm flex flex-col justify-between space-y-3"
                            >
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

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                                  <div>
                                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                                      Forecast Valid Timestamp
                                    </span>
                                    <span className="font-semibold text-[#06382B] tabular-nums">
                                      {formatTimestamp(sMeta.validTimestamp)}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-[10px] uppercase font-bold text-slate-400 block">
                                      Fetched Timestamp
                                    </span>
                                    <span className="font-semibold text-[#06382B] tabular-nums">
                                      {formatTimestamp(sMeta.fetchedTimestamp)}
                                    </span>
                                  </div>
                                </div>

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
                        })}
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

          {/* Sections 10, 11 & 12: Gemini AI Advisor, Family Routine Planner & Sustainability Impact */}
          <PersonalizedAiAndLifestyleHub
            city={city || selectedEntry?.station?.city || 'Bhopal'}
            entry={selectedEntry}
          />
        </>
      )}
    </div>
  );
}

// PAGE 3 — City Explorer (/explore-cities)
export function CityExplorerPage() {
  usePageTitle('City Explorer');
  const [search, setSearch] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [provider, setProvider] = useState('all');
  const [cities, setCities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadCities = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/air-quality/locations', {
        params: { search, state: stateFilter, provider },
      });
      setCities(res.data.data?.cities || []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCities();
  }, []);

  const pastelTints = [
    'bg-[#E6F7EE] text-[#0F8A7B]',
    'bg-[#EBF2FF] text-[#2563EB]',
    'bg-[#EEF2FF] text-[#4F46E5]',
    'bg-[#FEF3E2] text-[#D97706]',
    'bg-[#F3E8FF] text-[#7C3AED]',
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / PUBLIC WEBSITE"
        badgeText="Discover monitored locations"
        title="City Explorer"
        subtitle="Discover monitoring coverage and available stations across India."
        icon={Building2}
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          loadCities();
        }}
        className="bw-card p-3 sm:p-4 flex flex-wrap items-center gap-3"
      >
        <LocationAutocomplete
          mode="city"
          value={search}
          onChange={setSearch}
          stateFilter={stateFilter}
          leftIcon={Search}
          showIcon
          placeholder="Search city (e.g., Gwalior, Indore, Morena)"
          className="flex-1 min-w-[220px]"
          inputClassName="bw-input rounded-full"
        />
        <LocationAutocomplete
          mode="state"
          value={stateFilter}
          onChange={setStateFilter}
          placeholder="State (e.g., Madhya Pradesh)"
          className="w-full sm:w-48"
          inputClassName="bw-input rounded-full"
        />
        <select
          value={provider}
          onChange={(e) => setProvider(e.target.value)}
          className="bw-input w-full sm:w-44 rounded-full"
        >
          <option value="all">All sources</option>
          <option value="cpcb">CPCB</option>
          <option value="openaq">OpenAQ v3</option>
          <option value="open-meteo">Open-Meteo</option>
        </select>
        <button type="submit" className="w-full sm:w-auto bw-btn-primary py-2.5 px-5 text-xs sm:text-sm">
          Apply Filters
        </button>
      </form>

      <ErrorBanner message={error} onRetry={loadCities} />

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : cities.length === 0 ? (
        <EmptyState
          title="No cities currently cached"
          description="Search a city on the Live Air Quality page to retrieve stations from configured providers."
          action={
            <Link to="/air-quality" className="bw-btn-primary">
              Go to Live Air Quality
            </Link>
          }
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {cities.map((c, idx) => (
            <Link
              key={c.citySlug}
              to={`/cities/${encodeURIComponent(c.citySlug)}`}
              className="bw-card overflow-hidden flex hover:border-teal-400 hover:shadow-md transition"
            >
              <div
                className={`w-16 sm:w-24 shrink-0 flex items-center justify-center ${
                  pastelTints[idx % pastelTints.length]
                }`}
              >
                <Building2 className="h-8 w-8 sm:h-9 sm:w-9 opacity-85" />
              </div>
              <div className="flex-1 min-w-0 p-4 flex flex-col justify-between space-y-3">
                <div>
                  <h2 className="text-base font-extrabold text-[#0F2942]">{c.city}</h2>
                  <p className="text-xs text-slate-500">
                    {c.state || 'India'} · {c.stationCount} available{' '}
                    {c.stationCount === 1 ? 'station' : 'stations'}
                  </p>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="rounded-full bg-[#E2F7EC] text-[#15803D] px-2.5 py-0.5 font-semibold">
                    Coverage available
                  </span>
                  <span className="font-bold text-[#0F8A7B]">Explore →</span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

// PAGE 4 — City Details (/cities/:citySlug)
export function CityDetailsPage() {
  const { citySlug } = useParams();
  usePageTitle(`City Air Quality — ${citySlug}`);
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get(`/air-quality/cities/${encodeURIComponent(citySlug)}`)
      .then((res) => {
        if (active) setDetails(res.data.data);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [citySlug]);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <Breadcrumbs
        items={[
          { label: 'Cities', to: '/explore-cities' },
          { label: details?.city || citySlug },
        ]}
      />
      <ErrorBanner message={error} />
      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : details ? (
        <>
          <PageBanner
            eyebrow="BREATHEWISE AI / CITY DETAILS"
            badgeText={`${details.state || 'India'} · ${details.stationCount} monitoring stations`}
            title={details.city}
            subtitle={details.aqiCategory?.guidance}
            icon={Building2}
          />

          <div className="bw-card p-5 flex flex-wrap items-center justify-between gap-4">
            <AqiBadge aqi={details.officialAqi} category={details.aqiCategory?.name} />
            {details.weather && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-3.5 py-1 text-xs font-semibold text-teal-900">
                <Thermometer className="h-3.5 w-3.5 text-[#0F8A7B]" />
                {details.weather.temperatureC}°C · RH {details.weather.humidityPercent}% · Wind{' '}
                {details.weather.windSpeedKmh} km/h ({details.weather.provider})
              </span>
            )}
          </div>

          <div className="grid md:grid-cols-2 gap-4">
            {details.stations.map((entry) => {
              const { station, latestMeasurement } = entry;
              const sMeta = getSourceTypeDetails(entry);
              return (
                <Link
                  key={station.stationKey}
                  to={`/stations/${encodeURIComponent(station.stationKey)}`}
                  className="bw-card-accent p-5 hover:border-teal-400 transition space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-[#0F2942]">{station.name}</h3>
                      <p className="text-xs text-slate-500">
                        {sMeta.dataProvider} · {sMeta.spatialResolution}
                      </p>
                    </div>
                    <AqiBadge
                      aqi={latestMeasurement?.officialAqi}
                      category={latestMeasurement?.aqiCategory}
                      aqiResult={latestMeasurement?.aqiResult}
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <SourceTypeBadge entry={entry} />
                    <MeasurementStatusBadge entry={entry} />
                    <FreshnessBadge freshness={latestMeasurement?.freshness} />
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs">
                    {(latestMeasurement?.pollutants || []).map((p, idx) => (
                      <span
                        key={`${p.pollutant}-${p.unit}-${idx}`}
                        className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1 font-medium text-slate-700"
                      >
                        {p.pollutant}: <strong>{formatConcentration(p.avg ?? p.value)}</strong> {p.unit}
                        {(p.min !== null && p.min !== undefined) || (p.max !== null && p.max !== undefined)
                          ? ` (Min ${p.min ?? '—'} · Max ${p.max ?? '—'})`
                          : ''}
                      </span>
                    ))}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
                    <span>
                      {sMeta.validTimestampLabel}: {formatTimestamp(sMeta.validTimestamp)}
                    </span>
                    <span>Fetched: {formatTimestamp(sMeta.fetchedTimestamp)}</span>
                  </div>
                </Link>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );
}

// PAGE 5 — Air Quality Map (/map)
export function AirQualityMapPage() {
  usePageTitle('Interactive Air Quality Map');
  const [citySearch, setCitySearch] = useState('');
  const [provider, setProvider] = useState('all');
  const [stations, setStations] = useState([]);
  const [center, setCenter] = useState([22.9734, 78.6569]);
  const [zoom, setZoom] = useState(5);
  const [loading, setLoading] = useState(true);
  const [locNotice, setLocNotice] = useState('');

  const loadStations = async () => {
    setLoading(true);
    try {
      const res = await api.get('/air-quality/search', {
        params: { city: citySearch, provider },
      });
      const items = (res.data.data?.items || []).filter(
        (i) =>
          Number.isFinite(i.station.coordinates?.latitude) &&
          Number.isFinite(i.station.coordinates?.longitude)
      );
      setStations(items);
      if (items.length > 0 && citySearch) {
        setCenter([items[0].station.coordinates.latitude, items[0].station.coordinates.longitude]);
        setZoom(10);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStations();
  }, []);

  const requestLocation = () => {
    if (!navigator.geolocation) {
      setLocNotice('Browser geolocation is unavailable; please use manual city search.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCenter([pos.coords.latitude, pos.coords.longitude]);
        setZoom(11);
        setLocNotice('');
      },
      () => {
        setLocNotice('Location permission declined. Use manual city search to focus the map.');
      }
    );
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / PUBLIC WEBSITE"
        badgeText="Find monitoring stations around you"
        title="Air Quality Map"
        subtitle="Select a station to inspect the provider, sensors and latest observation."
        icon={MapIcon}
      />

      {locNotice && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-2.5 text-xs text-amber-900">
          {locNotice}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left Filter Sidebar */}
        <div className="lg:col-span-3 bw-card p-5 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadStations();
            }}
            className="space-y-4"
          >
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={citySearch}
                onChange={(e) => setCitySearch(e.target.value)}
                placeholder="Search location"
                className="bw-input pl-9 rounded-full"
              />
            </div>

            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Map Filters
            </div>

            <div>
              <label className="bw-label">Provider</label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className="bw-input"
              >
                <option value="all">All providers</option>
                <option value="cpcb">CPCB</option>
                <option value="openaq">OpenAQ v3</option>
                <option value="open-meteo">Open-Meteo</option>
              </select>
            </div>

            <button type="submit" className="bw-btn-primary w-full text-xs">
              Apply Map Filters
            </button>
            <button
              type="button"
              onClick={requestLocation}
              className="bw-btn-secondary w-full text-xs"
            >
              <Navigation className="h-3.5 w-3.5 text-[#0F8A7B]" />
              Center Near Me
            </button>
          </form>

          <div className="pt-3 border-t border-slate-100 space-y-3 text-xs">
            <div className="flex items-start gap-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#0F8A7B] mt-1 shrink-0" />
              <div>
                <div className="font-bold text-[#0F2942]">Station coverage</div>
                <div className="text-slate-500">Available geocoded stations ({stations.length})</div>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500 mt-1 shrink-0" />
              <div>
                <div className="font-bold text-[#0F2942]">Delayed observations</div>
                <div className="text-slate-500">Timestamp shown on every popup</div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Interactive Leaflet Map */}
        <div className="lg:col-span-9 bw-card overflow-hidden">
          <div className="px-5 py-3 bg-[#F3FAF8] border-b border-teal-100 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-teal-800">
            <span>INDIA · MONITORING NETWORK</span>
            <span>{loading ? 'Refreshing...' : `${stations.length} stations`}</span>
          </div>
          <div className="h-[340px] sm:h-[440px] lg:h-[520px] w-full relative">
            <MapContainer
              key={`${center[0]}-${center[1]}-${zoom}`}
              center={center}
              zoom={zoom}
              className="h-full w-full"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {stations.map(({ station, latestMeasurement }) => (
                <Marker
                  key={station.stationKey}
                  position={[station.coordinates.latitude, station.coordinates.longitude]}
                >
                  <Popup>
                    <div className="space-y-1.5 text-xs min-w-[190px]">
                      <div className="font-bold text-slate-900">{station.name}</div>
                      <div className="text-slate-600">
                        {station.city} · {station.provider.toUpperCase()}
                      </div>
                      <div>
                        <AqiBadge
                          aqi={latestMeasurement?.officialAqi}
                          category={latestMeasurement?.aqiCategory}
                          aqiResult={latestMeasurement?.aqiResult}
                        />
                      </div>
                      <div className="text-slate-500">
                        {formatTimestamp(latestMeasurement?.measurementTime)}
                      </div>
                      <Link
                        to={`/stations/${encodeURIComponent(station.stationKey)}`}
                        className="inline-block font-semibold text-[#0F8A7B] hover:underline pt-1"
                      >
                        Station Details →
                      </Link>
                    </div>
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          </div>
        </div>
      </div>
    </div>
  );
}

// PAGE 6 — Monitoring Station Details (/stations/:stationId)
export function StationDetailsPage() {
  const { stationId } = useParams();
  usePageTitle('Monitoring Station Details');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .get(`/air-quality/stations/${encodeURIComponent(stationId)}`)
      .then((res) => {
        if (active) setData(res.data.data);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [stationId]);

  const chartData = (data?.history || [])
    .slice()
    .reverse()
    .map((m) => ({
      time: new Date(m.measurementTime).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      aqi: m.officialAqi,
      pm25: m.pollutants?.find((p) => p.pollutant === 'PM2.5')?.value ?? null,
    }));

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <Breadcrumbs
        items={[
          { label: 'Live Air Quality', to: '/air-quality' },
          { label: data?.station?.name || 'Station Details' },
        ]}
      />
      <ErrorBanner message={error} />
      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : data ? (
        <>
          <PageBanner
            eyebrow={`STATION / ${data.station.provider.toUpperCase()}`}
            badgeText={`${data.station.city}${data.station.state ? `, ${data.station.state}` : ''}`}
            title={data.station.name}
            subtitle={data.station.attribution}
            icon={MapPin}
          />

          <div className="bw-card p-6 space-y-4">
            {(() => {
              const sMeta = getSourceTypeDetails(data);
              return (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap gap-2">
                      <SourceTypeBadge entry={data} />
                      <AqiBadge
                        aqi={data.latestMeasurement?.officialAqi}
                        category={data.latestMeasurement?.aqiCategory}
                        aqiResult={data.latestMeasurement?.aqiResult}
                      />
                      <MeasurementStatusBadge entry={data} />
                      <FreshnessBadge freshness={data.latestMeasurement?.freshness} />
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs bg-[#F7FBFA] border border-teal-100 rounded-xl p-3">
                    <div>
                      <span className="text-slate-400 font-semibold block">Data Provider</span>
                      <strong className="text-[#0F2942]">{sMeta.dataProvider}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 font-semibold block">
                        {sMeta.modelType ? 'Model & Resolution' : 'Spatial Resolution'}
                      </span>
                      <strong className="text-[#0F2942]">
                        {sMeta.modelType ? `${sMeta.modelType} · ${sMeta.spatialResolution}` : sMeta.spatialResolution}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-400 font-semibold block">Fetched Timestamp</span>
                      <strong className="text-[#0F2942]">{formatTimestamp(sMeta.fetchedTimestamp)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-400 font-semibold block">{sMeta.validTimestampLabel}</span>
                      <strong className="text-[#0F2942]">{formatTimestamp(sMeta.validTimestamp)}</strong>
                    </div>
                  </div>
                </>
              );
            })()}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(data.latestMeasurement?.pollutants || []).map((p) => (
                <div key={p.pollutant} className="rounded-xl border border-teal-100 p-3.5 bg-[#F7FBFA]">
                  <div className="text-xs font-bold text-slate-500">{p.pollutant}</div>
                  <div className="text-xl font-extrabold text-[#0F2942] mt-0.5">
                    {formatConcentration(p.avg ?? p.value)}{' '}
                    <span className="text-xs font-normal text-slate-500">{p.unit}</span>
                  </div>
                  {(p.min !== null && p.min !== undefined) || (p.max !== null && p.max !== undefined) ? (
                    <div className="text-[11px] text-slate-500 mt-1">
                      Min: <strong>{p.min ?? '—'}</strong> · Max: <strong>{p.max ?? '—'}</strong>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          </div>

          <div className="bw-card-accent p-6">
            <h2 className="text-base font-bold text-[#0F2942] mb-4">Recent Available Observations</h2>
            {chartData.length > 0 ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="aqi" name="Official AQI" stroke="#0F8A7B" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="pm25" name="PM2.5 (µg/m³)" stroke="#F97316" strokeWidth={2.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-sm text-slate-500">
                Historical time-series observations are not yet available for this station.
              </p>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

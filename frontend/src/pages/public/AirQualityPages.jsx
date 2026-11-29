import React, { lazy, Suspense, useEffect, useState } from 'react';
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
import { LiveSourceMetadataStrip } from '../../components/airQuality/LiveSourceMetadataStrip.jsx';
import { PollutantConcentrationTable } from '../../components/airQuality/PollutantConcentrationTable.jsx';
import { SourceComparisonSection } from '../../components/airQuality/SourceComparisonSection.jsx';
import { ProviderStationsSection } from '../../components/airQuality/ProviderStationsSection.jsx';
import {
  usePageTitle,
  PageBanner,
  StatTile,
  Breadcrumbs,
  AqiBadge,
  FreshnessBadge,
  SourceTypeBadge,
  LoadingSkeleton,
  ErrorBanner,
  EmptyState,
} from '../../components/common/UI.jsx';
import {
  formatTimestamp,
  formatConcentration,
  getSourceTypeDetails,
} from '../../utils/aqiHelpers.js';

const AirQualityNetworkMap = lazy(() => import('../../components/maps/AirQualityNetworkMap.jsx'));
const StationHistoryLineChart = lazy(() => import('../../components/charts/StationHistoryLineChart.jsx'));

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
          id="live-aqi-city-input"
          ariaLabel="Search city"
          mode="city"
          value={city}
          onChange={setCity}
          stateFilter={stateFilter}
          showIcon
          placeholder="City (e.g., Gwalior, Indore)"
        />
        <LocationAutocomplete
          id="live-aqi-state-input"
          ariaLabel="Filter by state"
          mode="state"
          value={stateFilter}
          onChange={setStateFilter}
          placeholder="State (e.g., Madhya Pradesh)"
        />
        <select
          aria-label="Filter data source"
          value={provider}
          onChange={(e) => setProvider(e.target.value)}
          className="bw-input"
        >
          <option value="all">All Sources</option>
          <option value="cpcb">CPCB / data.gov.in</option>
          <option value="openaq">OpenAQ v3</option>
          <option value="open-meteo">Open-Meteo (Atmospheric)</option>
        </select>
        <select
          aria-label="Select monitoring station"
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
          <LiveSourceMetadataStrip entry={selectedEntry} sourceDetails={selectedSourceDetails} />

          {/* Pollutant Overview Table + Measurement Trend AreaChart */}
          <PollutantConcentrationTable
            entry={selectedEntry}
            sourceDetails={selectedSourceDetails}
            trendData={trendData}
          />

          {/* Data Source Information & Non-Averaged Comparisons */}
          <SourceComparisonSection
            cpcbItems={cpcbItems}
            openaqItems={openaqItems}
            openMeteoItems={openMeteoItems}
          />

          {/* Strictly Separated Provider Sections: CPCB / OpenAQ / Open-Meteo */}
          <ProviderStationsSection
            sections={[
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
            ]}
          />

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
              <label htmlFor="map-provider-filter" className="bw-label">Provider</label>
              <select
                id="map-provider-filter"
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
            <Suspense fallback={<div className="p-6"><LoadingSkeleton rows={3} /></div>}>
              <AirQualityNetworkMap center={center} zoom={zoom} stations={stations} />
            </Suspense>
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
              <Suspense fallback={<LoadingSkeleton rows={2} />}>
                <StationHistoryLineChart data={chartData} />
              </Suspense>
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

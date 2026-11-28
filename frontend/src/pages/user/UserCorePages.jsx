import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bot,
  MapPin,
  Users,
  CalendarClock,
  Sparkles,
  Trash2,
  Star,
  Plus,
  RefreshCw,
  Activity,
  Megaphone,
  FileText,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { api, getApiErrorMessage } from '../../services/api.js';
import { LocationAutocomplete } from '../../components/common/LocationAutocomplete.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  usePageTitle,
  PortalWelcomeBanner,
  StatTile,
  AqiBadge,
  FreshnessBadge,
  SourceTypeBadge,
  SourceLabelBadge,
  MeasurementStatusBadge,
  LoadingSkeleton,
  ErrorBanner,
  EmptyState,
} from '../../components/common/UI.jsx';
import {
  formatTimestamp,
  formatConcentration,
  getActionableQualityFlags,
  getSourceTypeDetails,
} from '../../utils/aqiHelpers.js';
import {
  HeroAqiBannerPanel,
  ExposureImpactAnalysisCard,
  PriorityPollutantCards,
  EmbeddedMonitoringMap,
} from '../../components/dashboard/EnvironmentalDashboardPanels.jsx';

const DASHBOARD_CITY_STORAGE_PREFIX = 'bw_dashboard_city_v1:';
const dashboardSnapshotCache = new Map();

function isAbortError(err) {
  return err?.code === 'ERR_CANCELED' || err?.name === 'CanceledError' || err?.name === 'AbortError';
}

function readUserCityHint(userId) {
  if (!userId) return '';
  try {
    return String(sessionStorage.getItem(`${DASHBOARD_CITY_STORAGE_PREFIX}${userId}`) || '').trim();
  } catch {
    return '';
  }
}

function writeUserCityHint(userId, city) {
  if (!userId) return;
  try {
    const clean = String(city || '').trim();
    if (clean) {
      sessionStorage.setItem(`${DASHBOARD_CITY_STORAGE_PREFIX}${userId}`, clean);
    } else {
      sessionStorage.removeItem(`${DASHBOARD_CITY_STORAGE_PREFIX}${userId}`);
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }
}

function getReusableDashboardSnapshot(userId) {
  if (!userId) return null;
  return dashboardSnapshotCache.get(userId) || null;
}

function selectPreferredStation(items = []) {
  return items.find((i) => i.latestMeasurement?.pollutants?.length > 0) || items[0] || null;
}

// PAGE 26 — User Dashboard (/dashboard)
export function UserDashboardPage() {
  usePageTitle('User Dashboard');
  const { user, profile: authProfile, entitlements } = useAuth();
  const userId = String(user?.id || user?._id || '');
  const initialSnapshot = getReusableDashboardSnapshot(userId);

  const [locations, setLocations] = useState(initialSnapshot?.locations || []);
  const [family, setFamily] = useState(initialSnapshot?.family || null);
  const [preferredCity, setPreferredCity] = useState(initialSnapshot?.preferredCity || '');
  const [recommendations, setRecommendations] = useState(initialSnapshot?.recommendations || []);
  const [advisories, setAdvisories] = useState(initialSnapshot?.advisories || []);
  const [airData, setAirData] = useState(initialSnapshot?.airData || null);
  const [history, setHistory] = useState(initialSnapshot?.history || []);
  const [isSessionSnapshot, setIsSessionSnapshot] = useState(Boolean(initialSnapshot?.airData));

  const [summaryLoading, setSummaryLoading] = useState(!initialSnapshot);
  const [aqiLoading, setAqiLoading] = useState(true);
  const [historyLoading, setHistoryLoading] = useState(!initialSnapshot?.history?.length);
  const [recsLoading, setRecsLoading] = useState(!initialSnapshot);
  const [advisoriesLoading, setAdvisoriesLoading] = useState(!initialSnapshot);

  const [summaryError, setSummaryError] = useState('');
  const [aqiError, setAqiError] = useState('');
  const [metaError, setMetaError] = useState('');

  const abortRef = useRef(null);
  const specAbortRef = useRef(null);
  const requestSeqRef = useRef(0);
  const authPreferredCityRef = useRef(authProfile?.preferredCity || '');
  useEffect(() => {
    authPreferredCityRef.current = authProfile?.preferredCity || '';
  }, [authProfile?.preferredCity]);
  const dataRef = useRef({
    locations: initialSnapshot?.locations || [],
    family: initialSnapshot?.family || null,
    preferredCity: initialSnapshot?.preferredCity || '',
    recommendations: initialSnapshot?.recommendations || [],
    advisories: initialSnapshot?.advisories || [],
    airData: initialSnapshot?.airData || null,
    history: initialSnapshot?.history || [],
    hasSummary: Boolean(initialSnapshot),
  });

  const persistSnapshot = useCallback(
    (targetUserId) => {
      if (!targetUserId || !dataRef.current.hasSummary) return;
      dashboardSnapshotCache.set(targetUserId, {
        locations: dataRef.current.locations,
        family: dataRef.current.family,
        preferredCity: dataRef.current.preferredCity,
        recommendations: dataRef.current.recommendations,
        advisories: dataRef.current.advisories,
        airData: dataRef.current.airData,
        history: dataRef.current.history,
      });
    },
    []
  );

  const loadDashboard = useCallback(
    async (forceRefresh = false) => {
      requestSeqRef.current += 1;
      const seq = requestSeqRef.current;

      abortRef.current?.abort();
      specAbortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const { signal } = controller;

      setSummaryError('');
      setAqiError('');
      setMetaError('');
      if (!dataRef.current.hasSummary) {
        setSummaryLoading(true);
      }
      setAqiLoading(true);
      if (dataRef.current.history.length === 0) {
        setHistoryLoading(true);
      }
      if (!dataRef.current.recommendations.length && !forceRefresh) {
        setRecsLoading(true);
      }
      if (!dataRef.current.advisories.length && !forceRefresh) {
        setAdvisoriesLoading(true);
      }

      // Independent non-blocking recommendations fetch
      api
        .get('/recommendations', { signal })
        .then((recRes) => {
          if (signal.aborted || seq !== requestSeqRef.current) return;
          const recs = recRes.data.data?.recommendations || [];
          dataRef.current.recommendations = recs;
          setRecommendations(recs);
          setRecsLoading(false);
          persistSnapshot(userId);
        })
        .catch((err) => {
          if (isAbortError(err) || seq !== requestSeqRef.current) return;
          setRecsLoading(false);
          setMetaError((prev) => prev || getApiErrorMessage(err));
        });

      // Independent non-blocking advisories fetch
      api
        .get('/air-quality/advisories', { signal })
        .then((advRes) => {
          if (signal.aborted || seq !== requestSeqRef.current) return;
          const advs = advRes.data.data?.advisories || [];
          dataRef.current.advisories = advs;
          setAdvisories(advs);
          setAdvisoriesLoading(false);
          persistSnapshot(userId);
        })
        .catch((err) => {
          if (isAbortError(err) || seq !== requestSeqRef.current) return;
          setAdvisoriesLoading(false);
          setMetaError((prev) => prev || getApiErrorMessage(err));
        });

      // Only launch parallel AQI lookup if we have a confirmed user-scoped hint (never guess an unverified city)
      const hintedCity = String(
        dataRef.current.preferredCity || authPreferredCityRef.current || readUserCityHint(userId) || ''
      ).trim();
      let specController = null;
      let specPromise = null;
      if (hintedCity) {
        specController = new AbortController();
        specAbortRef.current = specController;
        const onParentAbort = () => specController.abort();
        signal.addEventListener('abort', onParentAbort, { once: true });
        specPromise = api
          .get('/air-quality/search', {
            params: { city: hintedCity, refresh: String(forceRefresh) },
            signal: specController.signal,
          })
          .then((res) => ({ res }))
          .catch((err) => ({ err }))
          .finally(() => {
            signal.removeEventListener('abort', onParentAbort);
          });
      }

      let resolvedCity = '';
      try {
        const [profileRes, locRes] = await Promise.all([
          api.get('/profile', { signal }),
          api.get('/locations', { signal }),
        ]);
        if (signal.aborted || seq !== requestSeqRef.current) return;

        const locs = locRes.data.data?.locations || [];
        const fam = profileRes.data.data?.familyPreferences || null;
        const defaultLoc =
          locs.find((l) => l.isDefault) ||
          locs[0] || {
            city: profileRes.data.data?.profile?.preferredCity || 'Delhi',
          };
        resolvedCity = String(defaultLoc?.city || '').trim();
        const prevCity = dataRef.current.preferredCity;

        dataRef.current.locations = locs;
        dataRef.current.family = fam;
        dataRef.current.preferredCity = resolvedCity;
        dataRef.current.hasSummary = true;
        writeUserCityHint(userId, resolvedCity);

        setLocations(locs);
        setFamily(fam);
        setPreferredCity(resolvedCity);
        setSummaryLoading(false);

        if (prevCity && resolvedCity && prevCity.toLowerCase() !== resolvedCity.toLowerCase()) {
          dataRef.current.airData = null;
          dataRef.current.history = [];
          setAirData(null);
          setIsSessionSnapshot(false);
          setHistory([]);
          setHistoryLoading(Boolean(resolvedCity));
        }
        persistSnapshot(userId);
      } catch (err) {
        specController?.abort();
        if (isAbortError(err) || seq !== requestSeqRef.current) return;
        setSummaryLoading(false);
        setAqiLoading(false);
        setHistoryLoading(false);
        setSummaryError(getApiErrorMessage(err));
        return;
      }

      if (!resolvedCity) {
        specController?.abort();
        dataRef.current.airData = null;
        dataRef.current.history = [];
        setAirData(null);
        setIsSessionSnapshot(false);
        setHistory([]);
        setAqiLoading(false);
        setHistoryLoading(false);
        persistSnapshot(userId);
        return;
      }

      let nextAirData = null;
      try {
        let aqRes;
        if (specPromise && hintedCity.toLowerCase() === resolvedCity.toLowerCase()) {
          const specResult = await specPromise;
          if (specResult.err) throw specResult.err;
          aqRes = specResult.res;
        } else {
          specController?.abort();
          aqRes = await api.get('/air-quality/search', {
            params: { city: resolvedCity, refresh: String(forceRefresh) },
            signal,
          });
        }
        if (signal.aborted || seq !== requestSeqRef.current) return;

        let items = aqRes.data.data?.items || [];
        const searchMode = aqRes.data.data?.syncMetadata?.mode;
        if (!forceRefresh && items.length === 0 && searchMode === 'cached_lookup') {
          const retryRes = await api.get('/air-quality/search', {
            params: { city: resolvedCity, refresh: 'true' },
            signal,
          });
          if (signal.aborted || seq !== requestSeqRef.current) return;
          items = retryRes.data.data?.items || [];
        }

        nextAirData = selectPreferredStation(items);
        const prevStationKey = dataRef.current.airData?.station?.stationKey || '';
        const nextStationKey = nextAirData?.station?.stationKey || '';

        dataRef.current.airData = nextAirData;
        setAirData(nextAirData);
        setIsSessionSnapshot(false);
        setAqiLoading(false);
        persistSnapshot(userId);

        if (!nextStationKey) {
          dataRef.current.history = [];
          setHistory([]);
          setHistoryLoading(false);
          persistSnapshot(userId);
          return;
        }

        if (prevStationKey !== nextStationKey || dataRef.current.history.length === 0) {
          if (prevStationKey !== nextStationKey) {
            dataRef.current.history = [];
            setHistory([]);
          }
          setHistoryLoading(true);
        }

        const hRes = await api.get(
          `/air-quality/stations/${encodeURIComponent(nextStationKey)}/history`,
          { params: { days: 2 }, signal }
        );
        if (signal.aborted || seq !== requestSeqRef.current) return;
        const nextHistory = hRes.data.data?.history || [];
        dataRef.current.history = nextHistory;
        setHistory(nextHistory);
        setHistoryLoading(false);
        persistSnapshot(userId);
      } catch (err) {
        if (isAbortError(err) || seq !== requestSeqRef.current) return;
        setAqiLoading(false);
        setHistoryLoading(false);
        setAqiError(getApiErrorMessage(err));
      }
    },
    [persistSnapshot, userId]
  );

  useEffect(() => {
    const reusable = getReusableDashboardSnapshot(userId);
    dataRef.current = {
      locations: reusable?.locations || [],
      family: reusable?.family || null,
      preferredCity: reusable?.preferredCity || '',
      recommendations: reusable?.recommendations || [],
      advisories: reusable?.advisories || [],
      airData: reusable?.airData || null,
      history: reusable?.history || [],
      hasSummary: Boolean(reusable),
    };
    setLocations(reusable?.locations || []);
    setFamily(reusable?.family || null);
    setPreferredCity(reusable?.preferredCity || '');
    setRecommendations(reusable?.recommendations || []);
    setAdvisories(reusable?.advisories || []);
    setAirData(reusable?.airData || null);
    setIsSessionSnapshot(Boolean(reusable?.airData));
    setHistory(reusable?.history || []);
    setSummaryLoading(!reusable);
    setHistoryLoading(!reusable?.history?.length);
    setRecsLoading(!reusable);
    setAdvisoriesLoading(!reusable);

    loadDashboard(false);
    return () => {
      abortRef.current?.abort();
      specAbortRef.current?.abort();
    };
  }, [loadDashboard, userId]);

  if (summaryLoading) return <LoadingSkeleton rows={4} />;

  const latest = airData?.latestMeasurement;
  const station = airData?.station;
  const latestAqi = latest?.officialAqi ?? latest?.aqiResult?.aqiValue ?? null;
  const hasOfficialAqi = latest?.officialAqi !== null && latest?.officialAqi !== undefined;
  const combinedError = summaryError || aqiError || metaError;

  const chartData = history.map((h) => ({
    time: new Date(h.measurementTime).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
    }),
    pm25: h.pollutants?.find((p) => p.pollutant === 'PM2.5')?.value ?? null,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F8A7B]">
            USER WORKSPACE / USER DASHBOARD
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#06382B]">User Dashboard</h1>
          <p className="text-xs sm:text-sm text-slate-600">
            A personalized summary of your saved location, recent measurements and practical guidance.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-[#E2F7EC] text-[#064E3B] px-3 py-1 text-[11px] font-bold">
            {entitlements?.planName || 'Free Plan'}
          </span>
          <button
            type="button"
            disabled={aqiLoading || summaryLoading}
            onClick={() => loadDashboard(true)}
            className="bw-btn-secondary py-1.5 px-3.5 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${aqiLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      <ErrorBanner message={combinedError} onRetry={() => loadDashboard(true)} />

      <PortalWelcomeBanner
        eyebrow="YOUR DAILY OVERVIEW"
        title={`Good day, ${user?.name || 'Member'}`}
        subtitle="Here's what's happening with the air around your saved location."
        rightBadge="YOUR LOCATION"
        rightTitle={preferredCity || 'No saved location'}
        rightSubtitle={
          station
            ? `${station.provider.toUpperCase()} · ${latest?.freshness || 'Unavailable'} · ${
                isSessionSnapshot
                  ? 'Session Snapshot'
                  : airData?.dataOrigin === 'live_api'
                    ? 'Live Sync'
                    : 'Cached DB'
              }`
            : aqiLoading
              ? 'Loading station readings...'
              : 'Add a saved location'
        }
      />

      <div className="grid lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8">
          {aqiLoading && !airData ? (
            <div className="bw-card h-full p-5 sm:p-6">
              <LoadingSkeleton rows={3} />
            </div>
          ) : (
            <HeroAqiBannerPanel
              entry={airData}
              loading={aqiLoading}
              onRefresh={() => loadDashboard(true)}
            />
          )}
        </div>
        <div className="lg:col-span-4">
          {aqiLoading && !airData ? (
            <div className="bw-card h-full p-5">
              <LoadingSkeleton rows={3} />
            </div>
          ) : (
            <ExposureImpactAnalysisCard entry={airData} familyPref={family} />
          )}
        </div>
      </div>

      {aqiLoading && !airData ? (
        <div className="bw-card p-5">
          <LoadingSkeleton rows={2} />
        </div>
      ) : (
        <PriorityPollutantCards entry={airData} />
      )}

      {/* 4 KPI Stat Tiles */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {(() => {
          const pm25Tile = latest?.pollutants?.find((p) => p.pollutant === 'PM2.5') || latest?.pollutants?.[0] || null;
          return (
            <StatTile
              icon={Activity}
              iconBg="bg-emerald-50 text-[#064E3B]"
              topNote={
                aqiLoading && !airData
                  ? 'Fetching live/cached station...'
                  : hasOfficialAqi
                    ? `Official CPCB · ${latest.aqiCategory}`
                    : latestAqi !== null
                      ? `Calculated Indian AQI (${latest?.aqiResult?.aqiCategory || ''})`
                      : 'Official AQI unavailable'
              }
              value={
                aqiLoading && !airData
                  ? '...'
                  : latestAqi ??
                    (pm25Tile ? formatConcentration(pm25Tile.avg ?? pm25Tile.value) : 'Unavailable')
              }
              label={
                aqiLoading && !airData
                  ? 'Loading latest reading'
                  : hasOfficialAqi
                    ? 'Latest official CPCB AQI'
                    : latestAqi !== null
                      ? 'Calculated Indian AQI (CPCB methodology)'
                      : pm25Tile
                        ? `${pm25Tile.pollutant} Reading · Official AQI unavailable`
                        : 'Official AQI unavailable'
              }
            />
          );
        })()}
        <StatTile
          icon={MapPin}
          iconBg="bg-teal-50 text-[#0F8A7B]"
          topNote={locations.map((l) => l.city).slice(0, 2).join(' · ') || 'None'}
          value={locations.length}
          label="Saved locations"
        />
        <StatTile
          icon={Megaphone}
          iconBg="bg-amber-50 text-amber-600"
          topNote="Review relevance"
          value={advisoriesLoading ? '...' : advisories.length}
          label="Active advisories"
        />
        <StatTile
          icon={Sparkles}
          iconBg="bg-emerald-50 text-emerald-700"
          topNote="Recent activity"
          value={recsLoading ? '...' : recommendations.length}
          label="Saved recommendations"
        />
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Area Trend Chart */}
        <div className="lg:col-span-7 bw-card-accent p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-base text-[#06382B]">Air around your location</h3>
            <Link to="/dashboard/air-quality" className="text-xs font-semibold text-[#0F8A7B] hover:underline">
              View air quality →
            </Link>
          </div>
          {(aqiLoading && !airData) || (historyLoading && chartData.length === 0) ? (
            <LoadingSkeleton rows={2} />
          ) : chartData.length > 1 ? (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="dashTealGrad" x1="0" y1="0" x2="0" y2="1">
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
                    fill="url(#dashTealGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-slate-500 py-10 text-center">
              Trend points appear as readings accumulate for {preferredCity || 'your location'}.
            </p>
          )}
        </div>

        {/* Guidance + Quick Actions */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bw-card-accent p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-[#06382B]">Your guidance today</h3>
              <Link to="/dashboard/daily-routine" className="text-xs font-semibold text-[#0F8A7B] hover:underline">
                Open daily planner →
              </Link>
            </div>
            <div className="space-y-2 text-xs">
              <div className="rounded-xl bg-[#F4F9F7] border border-emerald-100 p-3 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="font-bold text-[#06382B]">Check local conditions first</div>
                  {airData && <FreshnessBadge freshness={latest?.freshness} />}
                </div>
                {airData && (
                  <div className="flex flex-wrap gap-1.5">
                    <SourceLabelBadge entry={airData} />
                    <SourceTypeBadge entry={airData} />
                  </div>
                )}
                <p className="text-slate-600 mt-0.5 tabular-nums">
                  Observed Timestamp: {formatTimestamp(latest?.observedAt || latest?.measurementTime)} · Fetched:{' '}
                  {formatTimestamp(latest?.fetchedAt || latest?.fetchTime)}
                </p>
              </div>
              <div className="rounded-xl bg-[#F4F9F7] border border-emerald-100 p-3">
                <div className="font-bold text-[#06382B]">Family safety profile</div>
                <p className="text-slate-600 mt-0.5">
                  Household size {family?.householdSize || 1} ·{' '}
                  {family?.childrenPresent ? 'Children precautions active' : 'Standard profile'}
                </p>
              </div>
            </div>
          </div>

          <div className="bw-card-accent p-5 space-y-3">
            <h3 className="font-bold text-sm text-[#06382B]">Quick actions</h3>
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5 text-xs">
              {[
                { icon: Bot, title: 'Ask AI', sub: 'Understand a reading', to: '/dashboard/assistant' },
                { icon: CalendarClock, title: 'Daily plan', sub: 'Review routines', to: '/dashboard/daily-routine' },
                { icon: Users, title: 'Family', sub: 'Manage preferences', to: '/dashboard/family' },
                { icon: FileText, title: 'Reports', sub: 'View saved reports', to: '/dashboard/reports' },
              ].map((qa) => {
                const Icon = qa.icon;
                return (
                  <Link
                    key={qa.title}
                    to={qa.to}
                    className="rounded-xl border border-slate-200 p-3 hover:border-[#0F8A7B] hover:bg-[#F4F9F7] transition"
                  >
                    <Icon className="h-4 w-4 text-[#0F8A7B] mb-1.5" />
                    <div className="font-bold text-[#06382B]">{qa.title}</div>
                    <div className="text-[11px] text-slate-500">{qa.sub}</div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Saved Places */}
      <div className="bw-card-accent p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-base text-[#06382B]">Your saved places</h3>
          <Link to="/dashboard/locations" className="text-xs font-semibold text-[#0F8A7B] hover:underline">
            Manage locations →
          </Link>
        </div>
        {locations.length === 0 ? (
          <p className="text-xs text-slate-500">No saved locations yet.</p>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {locations.map((loc) => (
              <Link
                key={loc._id}
                to={`/air-quality?city=${encodeURIComponent(loc.city)}`}
                className="rounded-xl border border-slate-200 p-3.5 flex items-center justify-between gap-2 hover:border-[#0F8A7B]"
              >
                <div className="min-w-0">
                  <div className="font-bold text-sm text-[#06382B] truncate">{loc.label}</div>
                  <div className="text-xs text-slate-500 truncate">
                    {loc.city}{loc.isDefault ? ' · Default location' : ''}
                  </div>
                </div>
                <span className="text-xs font-semibold text-[#0F8A7B] shrink-0">View →</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// PAGE 27 — My Air Quality (/dashboard/air-quality)
export function MyAirQualityPage() {
  usePageTitle('My Air Quality');
  const [city, setCity] = useState('New Delhi');
  const [selectedStationKey, setSelectedStationKey] = useState('');
  const [familyPref, setFamilyPref] = useState(null);
  const [payload, setPayload] = useState({
    items: [],
    separatedByProvider: { cpcb: [], openaq: [], openMeteo: [] },
    providerNotices: [],
    syncMetadata: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async (refresh = false, cityOverride = null) => {
    const targetCity = cityOverride !== null ? cityOverride : city;
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/air-quality/search', {
        params: { city: targetCity, refresh: String(refresh) },
      });
      const d = res.data.data || {};
      const nextItems = d.items || [];
      setPayload({
        items: nextItems,
        separatedByProvider: d.separatedByProvider || {
          cpcb: nextItems.filter((i) => i.station?.provider === 'cpcb'),
          openaq: nextItems.filter((i) => i.station?.provider === 'openaq'),
          openMeteo: nextItems.filter((i) => i.station?.provider === 'open-meteo'),
        },
        providerNotices: d.providerNotices || [],
        syncMetadata: d.syncMetadata || null,
      });
      setSelectedStationKey((prev) => {
        if (prev && nextItems.some((i) => i.station?.stationKey === prev)) return prev;
        return (
          nextItems.find((i) => i.latestMeasurement?.pollutants?.some((p) => p.pollutant === 'PM2.5'))?.station
            ?.stationKey ||
          nextItems.find((i) => i.latestMeasurement?.pollutants?.length > 0)?.station?.stationKey ||
          nextItems[0]?.station?.stationKey ||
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
    let mounted = true;
    (async () => {
      let initialCity = 'Delhi';
      try {
        const [locRes, profRes, famRes] = await Promise.all([
          api.get('/locations'),
          api.get('/profile'),
          api.get('/profile/family-preferences'),
        ]);
        if (mounted) setFamilyPref(famRes.data?.data?.familyPreferences || famRes.data?.data || null);
        const locs = locRes.data?.data?.locations || [];
        const defLoc = locs.find((l) => l.isDefault) || locs[0];
        if (defLoc?.city) initialCity = defLoc.city;
        else if (profRes.data?.data?.profile?.preferredCity) {
          initialCity = profRes.data.data.profile.preferredCity;
        }
      } catch {
        // Fallback to Delhi
      }
      if (!mounted) return;
      setCity(initialCity);
      load(false, initialCity);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const focusedEntry =
    payload.items.find((i) => i.station?.stationKey === selectedStationKey) || payload.items[0] || null;

  const sections = [
    {
      key: 'cpcb',
      title: '1. Official Indian Stations (CPCB / data.gov.in)',
      subtitle: 'Regulatory monitoring stations; official AQI shown only when provided or verified.',
      entries: payload.separatedByProvider.cpcb || [],
      notice: payload.providerNotices.find((n) => n.provider === 'cpcb'),
    },
    {
      key: 'openaq',
      title: '2. Ground Monitoring Sensor Observations (OpenAQ v3)',
      subtitle: 'Physical ground sensor measurements preserving exact parameter units (official CPCB AQI unavailable).',
      entries: payload.separatedByProvider.openaq || [],
      notice: payload.providerNotices.find((n) => n.provider === 'openaq'),
    },
    {
      key: 'open-meteo',
      title: '3. Modelled Atmospheric Estimates (Open-Meteo / ECMWF CAMS)',
      subtitle: 'Gridded ~0.4° / 45 km model estimates — kept strictly separate from ground stations.',
      entries: payload.separatedByProvider.openMeteo || [],
      notice: payload.providerNotices.find((n) => n.provider === 'open-meteo'),
    },
  ];

  return (
    <div className="space-y-5">
      {/* Compact Header + Inline Search Bar so AQI Cards stay immediately visible above the fold */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F8A7B]">
            AIR QUALITY WORKSPACE
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#06382B]">
            My Air Quality Details · <span className="text-[#0F8A7B]">{city || 'All locations'}</span>
          </h1>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            load(true);
          }}
          className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 w-full lg:w-auto sm:min-w-[360px]"
        >
          <LocationAutocomplete
            mode="city"
            value={city}
            onChange={setCity}
            showIcon
            placeholder="City (e.g., Bhopal, Delhi)..."
            className="w-full sm:flex-1 sm:min-w-[180px]"
            inputClassName="bw-input rounded-full py-2 text-xs"
          />
          <button type="submit" disabled={loading} className="bw-btn-primary w-full sm:w-auto py-2 px-4 text-xs shrink-0">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Loading...' : 'Load Live Readings'}
          </button>
        </form>
      </div>

      {payload.providerNotices?.length > 0 && (
        <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-3.5 py-2 text-[11px] text-teal-950 flex flex-wrap items-center gap-2">
          <strong className="uppercase tracking-wide text-[10px] text-[#0F8A7B]">Source Status:</strong>
          {payload.providerNotices.map((n) => (
            <span
              key={n.provider}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 border font-semibold ${
                n.status === 'ok'
                  ? 'border-emerald-200 bg-white text-emerald-800'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              <span className="uppercase">{n.provider}:</span>
              {n.status === 'ok' ? `${n.count ?? 0} synced` : n.message}
            </span>
          ))}
        </div>
      )}

      {payload.syncMetadata && payload.syncMetadata.cachedStationsCount > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2 text-[11px] text-amber-950">
          <strong>Cache Notice:</strong>{' '}
          {payload.syncMetadata.liveStationsCount > 0
            ? `${payload.syncMetadata.cachedStationsCount} cached database fallback record(s) displayed where live upstream data was unavailable.`
            : 'Showing stored cache — click Load Live Readings to refresh.'}
        </div>
      )}

      <ErrorBanner message={error} onRetry={() => load(true)} />
      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : payload.items.length === 0 ? (
        <EmptyState
          title="No readings found for this city"
          description="Verify provider configuration, enter a valid Indian city (e.g., Bhopal, Gwalior, Indore), and click Load Live Readings."
        />
      ) : (
        <div className="space-y-5">
          {focusedEntry && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-600 min-w-0">
                  Focused Station: <strong className="text-[#06382B] break-words">{focusedEntry.station?.name}</strong>
                </div>
                <select
                  value={focusedEntry.station?.stationKey || ''}
                  onChange={(e) => setSelectedStationKey(e.target.value)}
                  className="bw-input w-full sm:w-auto sm:max-w-xs text-xs py-1.5"
                >
                  {payload.items.map((item) => (
                    <option key={item.station.stationKey} value={item.station.stationKey}>
                      {item.station.name} ({item.station.provider.toUpperCase()})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid lg:grid-cols-12 gap-5 items-stretch">
                <div className="lg:col-span-8">
                  <HeroAqiBannerPanel
                    entry={focusedEntry}
                    loading={loading}
                    onRefresh={() => load(true)}
                  />
                </div>
                <div className="lg:col-span-4">
                  <ExposureImpactAnalysisCard entry={focusedEntry} familyPref={familyPref} />
                </div>
              </div>

              <PriorityPollutantCards entry={focusedEntry} />

              <EmbeddedMonitoringMap
                entries={payload.items}
                selectedKey={focusedEntry.station?.stationKey || ''}
                onSelectStation={(key) => setSelectedStationKey(key)}
              />
            </>
          )}

          {sections.map((section) => (
            <div key={section.key} className="space-y-3">
              <div>
                <h2 className="text-sm font-extrabold text-[#06382B]">
                  {section.title} ({section.entries.length})
                </h2>
                <p className="text-[11px] text-slate-500">{section.subtitle}</p>
              </div>
              {section.entries.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-xs text-slate-600">
                  {section.notice && section.notice.status !== 'ok'
                    ? `${section.notice.provider.toUpperCase()} unavailable: ${section.notice.message}`
                    : `No ${section.key.toUpperCase()} observations returned for ${city || 'this filter'}.`}
                </div>
              ) : (
                <div className="grid md:grid-cols-2 gap-4">
                  {section.entries.map((entry) => {
                    const { station, latestMeasurement } = entry;
                    const sMeta = getSourceTypeDetails(entry);
                    const pollutants = latestMeasurement?.pollutants || [];
                    return (
                      <div key={station.stationKey} className="bw-card-accent p-4 sm:p-5 space-y-3 min-w-0">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-bold text-[#0F8A7B]">
                              {sMeta.dataProvider} · {sMeta.spatialResolution}
                            </div>
                            <h3 className="font-bold text-[#06382B] break-words">{station.name}</h3>
                            <p className="text-xs text-slate-500">
                              {station.city}
                              {station.state ? `, ${station.state}` : ''}
                              {sMeta.modelType ? ` · ${sMeta.modelType}` : ''}
                            </p>
                          </div>
                          <AqiBadge
                            aqi={latestMeasurement?.officialAqi}
                            category={latestMeasurement?.aqiCategory}
                            aqiResult={latestMeasurement?.aqiResult}
                          />
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <SourceLabelBadge entry={entry} />
                          <SourceTypeBadge entry={entry} />
                          <MeasurementStatusBadge entry={entry} />
                          <FreshnessBadge freshness={latestMeasurement?.freshness} />
                          <span
                            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                              entry.dataOrigin === 'live_api'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-slate-200 bg-slate-100 text-slate-600'
                            }`}
                          >
                            {entry.dataOrigin === 'live_api' ? 'Live sync' : 'Cached record'}
                          </span>
                        </div>
                        {pollutants.length === 0 ? (
                          <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900">
                            No pollutant measurements available for this observation cycle.
                          </div>
                        ) : (
                          <div className="flex flex-wrap gap-2 text-xs">
                            {pollutants.map((p, idx) => (
                              <span
                                key={`${p.pollutant}-${p.sensorId || idx}`}
                                className="rounded-lg bg-[#F4F9F7] border border-emerald-100 px-2.5 py-1 tabular-nums"
                              >
                                {p.pollutant}: <strong>{formatConcentration(p.avg ?? p.value)}</strong> {p.unit}
                                {(p.min !== null && p.min !== undefined) ||
                                (p.max !== null && p.max !== undefined)
                                  ? ` (${p.min ?? '—'}–${p.max ?? '—'})`
                                  : ''}
                              </span>
                            ))}
                          </div>
                        )}
                        {(() => {
                          const actionableFlags = getActionableQualityFlags(latestMeasurement?.qualityFlags);
                          return actionableFlags.length > 0 ? (
                            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-1.5 text-[11px] text-amber-900">
                              <strong>Data Notes:</strong> {actionableFlags.join(' · ')}
                            </div>
                          ) : null;
                        })()}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100 tabular-nums">
                          <span>
                            {sMeta.validTimestampLabel}: {formatTimestamp(sMeta.validTimestamp)}
                          </span>
                          <span>Fetched: {formatTimestamp(sMeta.fetchedTimestamp)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// PAGE 28 — My Locations (/dashboard/locations)
export function MyLocationsPage() {
  usePageTitle('My Locations');
  const { addToast } = useToast();
  const [locations, setLocations] = useState([]);
  const [maxAllowed, setMaxAllowed] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ label: '', city: '', state: '', isDefault: false });

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get('/locations');
      setLocations(res.data.data.locations || []);
      setMaxAllowed(res.data.data.maxAllowed || 1);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/locations', form);
      setForm({ label: '', city: '', state: '', isDefault: false });
      addToast('Location saved', 'success');
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const setDefault = async (loc) => {
    try {
      await api.put(`/locations/${loc._id}`, {
        label: loc.label,
        city: loc.city,
        state: loc.state || '',
        isDefault: true,
      });
      addToast(`${loc.label} set as default`, 'success');
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const remove = async (id) => {
    try {
      await api.delete(`/locations/${id}`);
      addToast('Location removed', 'info');
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const tints = ['bg-[#E6F7EE] text-[#0F8A7B]', 'bg-[#EBF2FF] text-[#2563EB]', 'bg-[#F3E8FF] text-[#7C3AED]'];

  return (
    <div className="space-y-6">
      <PortalWelcomeBanner
        eyebrow="LOCATION WORKSPACE"
        title="Your places, all in one view"
        subtitle="Keep the cities and stations that matter close at hand."
        rightBadge={`${locations.length} / ${maxAllowed} used`}
        rightTitle="Saved Locations"
        tags={['Default location', 'Quick AQI view']}
      />

      {locations.length >= maxAllowed && (
        <div className="flex justify-end">
          <Link to="/pricing" className="bw-btn-secondary text-xs">
            Upgrade for More Locations →
          </Link>
        </div>
      )}

      <ErrorBanner message={error} />

      <form onSubmit={handleAdd} className="bw-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
        <div>
          <label className="bw-label">Label</label>
          <input
            type="text"
            required
            value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })}
            placeholder="Home / School / Office"
            className="bw-input rounded-full"
          />
        </div>
        <div>
          <label className="bw-label">City</label>
          <LocationAutocomplete
            mode="city"
            required
            value={form.city}
            onChange={(val) => setForm({ ...form, city: val })}
            onSelectOption={(opt) =>
              setForm((prev) => ({
                ...prev,
                city: opt.city,
                state: opt.state || prev.state,
              }))
            }
            showIcon
            placeholder="Gwalior / Indore / New Delhi"
            inputClassName="bw-input rounded-full"
          />
        </div>
        <div>
          <label className="bw-label">State</label>
          <LocationAutocomplete
            mode="state"
            value={form.state}
            onChange={(val) => setForm({ ...form, state: val })}
            placeholder="Madhya Pradesh"
            inputClassName="bw-input rounded-full"
          />
        </div>
        <button type="submit" className="bw-btn-primary">
          <Plus className="h-4 w-4" />
          Add location
        </button>
      </form>

      {loading ? (
        <LoadingSkeleton rows={2} />
      ) : locations.length === 0 ? (
        <EmptyState
          title="No saved locations yet"
          description="Save your primary city to receive tailored dashboard readings and AI context."
        />
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {locations.map((loc, i) => (
            <div key={loc._id} className="bw-card overflow-hidden flex">
              <div className={`w-16 sm:w-20 shrink-0 flex items-center justify-center ${tints[i % tints.length]}`}>
                <MapPin className="h-6 w-6 sm:h-7 sm:w-7" />
              </div>
              <div className="flex-1 min-w-0 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-[#0F2942]">{loc.label}</h3>
                    <p className="text-xs text-slate-500">
                      {loc.city}{loc.state ? `, ${loc.state}` : ''}
                    </p>
                  </div>
                  {loc.isDefault && (
                    <span className="rounded-full bg-[#E2F7EC] px-2.5 py-0.5 text-[10px] font-bold text-[#15803D]">
                      Default
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 pt-2 border-t border-slate-100 text-xs">
                  {!loc.isDefault && (
                    <button
                      type="button"
                      onClick={() => setDefault(loc)}
                      className="text-slate-600 font-semibold hover:text-[#0F8A7B] inline-flex items-center gap-1"
                    >
                      <Star className="h-3.5 w-3.5" />
                      Default
                    </button>
                  )}
                  <Link
                    to={`/air-quality?city=${encodeURIComponent(loc.city)}`}
                    className="font-bold text-[#0F8A7B] hover:underline"
                  >
                    Open →
                  </Link>
                  <button
                    type="button"
                    onClick={() => remove(loc._id)}
                    className="ml-auto text-rose-600 hover:bg-rose-50 p-1 rounded-lg"
                    aria-label="Remove location"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// PAGE 29 — Family Profile (/dashboard/family)
export function FamilyProfilePage() {
  usePageTitle('Family Profile');
  const { addToast } = useToast();
  const [form, setForm] = useState({
    householdSize: 2,
    childrenPresent: false,
    olderAdultsPresent: false,
    sensitiveGroupPrecautions: false,
    outdoorWorkerPreference: false,
    generalRequirements: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/profile/family-preferences')
      .then((res) => {
        if (res.data.data?.familyPreferences) {
          const p = res.data.data.familyPreferences;
          setForm({
            householdSize: p.householdSize || 1,
            childrenPresent: Boolean(p.childrenPresent),
            olderAdultsPresent: Boolean(p.olderAdultsPresent),
            sensitiveGroupPrecautions: Boolean(p.sensitiveGroupPrecautions),
            outdoorWorkerPreference: Boolean(p.outdoorWorkerPreference),
            generalRequirements: p.generalRequirements || '',
          });
        }
      })
      .catch((err) => setError(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.put('/profile/family-preferences', {
        ...form,
        householdSize: Number(form.householdSize),
      });
      addToast('Family safety preferences saved', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    try {
      await api.delete('/profile/family-preferences');
      setForm({
        householdSize: 1,
        childrenPresent: false,
        olderAdultsPresent: false,
        sensitiveGroupPrecautions: false,
        outdoorWorkerPreference: false,
        generalRequirements: '',
      });
      addToast('Family preferences cleared', 'info');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  if (loading) return <LoadingSkeleton rows={3} />;

  return (
    <div className="max-w-4xl space-y-6">
      <PortalWelcomeBanner
        eyebrow="HOUSEHOLD WELLBEING"
        title="Family Safety Preferences"
        subtitle="Tailor daily guidance without entering medical diagnosis or clinical records."
        rightBadge="PRIVACY FIRST"
        rightTitle={`${form.householdSize} Household Members`}
      />
      <ErrorBanner message={error} />
      <form onSubmit={handleSave} className="bw-card-accent p-6 space-y-4">
        <div>
          <label className="bw-label">Household Size</label>
          <input
            type="number"
            min={1}
            max={25}
            value={form.householdSize}
            onChange={(e) => setForm({ ...form, householdSize: e.target.value })}
            className="bw-input max-w-[140px]"
          />
        </div>
        <div className="grid sm:grid-cols-2 gap-3 text-sm">
          {[
            { key: 'childrenPresent', label: 'Children present in household' },
            { key: 'olderAdultsPresent', label: 'Older adults present in household' },
            { key: 'sensitiveGroupPrecautions', label: 'Apply sensitive-group precautions' },
            { key: 'outdoorWorkerPreference', label: 'Daily outdoor worker / long commute' },
          ].map((item) => (
            <label
              key={item.key}
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 p-3.5 cursor-pointer hover:bg-[#F4FBFB]"
            >
              <input
                type="checkbox"
                checked={form[item.key]}
                onChange={(e) => setForm({ ...form, [item.key]: e.target.checked })}
                className="rounded border-slate-300"
              />
              <span>{item.label}</span>
            </label>
          ))}
        </div>
        <div>
          <label className="bw-label">General Household Requirements (Optional)</label>
          <textarea
            rows={3}
            value={form.generalRequirements}
            onChange={(e) => setForm({ ...form, generalRequirements: e.target.value })}
            placeholder="e.g., Morning school walk at 7:30 AM; prefer indoor evening play ideas."
            className="bw-input"
          />
        </div>
        <div className="flex flex-wrap justify-between gap-3 pt-2">
          <button type="submit" disabled={saving} className="bw-btn-primary">
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
          <button type="button" onClick={handleDelete} className="bw-btn-secondary text-rose-700">
            Delete Preferences
          </button>
        </div>
      </form>
    </div>
  );
}

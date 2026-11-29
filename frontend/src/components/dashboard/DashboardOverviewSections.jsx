import React, { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Bot, CalendarClock, FileText, MapPin, Megaphone, Sparkles, Users } from 'lucide-react';
import {
  FreshnessBadge,
  LoadingSkeleton,
  SourceLabelBadge,
  SourceTypeBadge,
  StatTile,
} from '../common/UI.jsx';
import { formatConcentration, formatTimestamp } from '../../utils/aqiHelpers.js';

const Pm25AreaTrendChart = lazy(() => import('../charts/Pm25AreaTrendChart.jsx'));

const QUICK_ACTIONS = [
  { icon: Bot, title: 'Ask AI', sub: 'Understand a reading', to: '/dashboard/assistant' },
  { icon: CalendarClock, title: 'Daily plan', sub: 'Review routines', to: '/dashboard/daily-routine' },
  { icon: Users, title: 'Family', sub: 'Manage preferences', to: '/dashboard/family' },
  { icon: FileText, title: 'Reports', sub: 'View saved reports', to: '/dashboard/reports' },
];

/**
 * Displays top-level KPI stat tiles on the user dashboard while preserving honest loading states.
 */
export function DashboardKpiGrid({
  airData,
  aqiLoading,
  hasOfficialAqi,
  latest,
  latestAqi,
  locations,
  advisories,
  advisoriesLoading,
  recommendations,
  recsLoading,
}) {
  const pm25Tile =
    latest?.pollutants?.find((p) => p.pollutant === 'PM2.5') || latest?.pollutants?.[0] || null;

  const topNote =
    aqiLoading && !airData
      ? 'Fetching live/cached station...'
      : hasOfficialAqi
        ? `Official CPCB · ${latest.aqiCategory}`
        : latestAqi !== null
          ? `Calculated Indian AQI (${latest?.aqiResult?.aqiCategory || ''})`
          : 'Official AQI unavailable';

  const value =
    aqiLoading && !airData
      ? '...'
      : latestAqi ?? (pm25Tile ? formatConcentration(pm25Tile.avg ?? pm25Tile.value) : 'Unavailable');

  const label =
    aqiLoading && !airData
      ? 'Loading latest reading'
      : hasOfficialAqi
        ? 'Latest official CPCB AQI'
        : latestAqi !== null
          ? 'Calculated Indian AQI (CPCB methodology)'
          : pm25Tile
            ? `${pm25Tile.pollutant} Reading · Official AQI unavailable`
            : 'Official AQI unavailable';

  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <StatTile icon={Activity} iconBg="bg-emerald-50 text-[#064E3B]" topNote={topNote} value={value} label={label} />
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
  );
}

/**
 * Displays the PM2.5 trend chart alongside daily guidance timestamps and quick action shortcuts.
 */
export function DashboardTrendAndActions({
  airData,
  aqiLoading,
  historyLoading,
  chartData,
  preferredCity,
  latest,
  family,
}) {
  return (
    <div className="grid lg:grid-cols-12 gap-6">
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
          <Suspense fallback={<LoadingSkeleton rows={2} />}>
            <Pm25AreaTrendChart data={chartData} gradientId="dashTealGrad" heightClass="h-56" />
          </Suspense>
        ) : (
          <p className="text-xs text-slate-500 py-10 text-center">
            Trend points appear as readings accumulate for {preferredCity || 'your location'}.
          </p>
        )}
      </div>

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
            {QUICK_ACTIONS.map((qa) => {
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
  );
}

/**
 * Displays the user's saved monitoring places with direct shortcuts to live AQI.
 */
export function DashboardSavedPlacesCard({ locations }) {
  return (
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
                  {loc.city}
                  {loc.isDefault ? ' · Default location' : ''}
                </div>
              </div>
              <span className="text-xs font-semibold text-[#0F8A7B] shrink-0">View →</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

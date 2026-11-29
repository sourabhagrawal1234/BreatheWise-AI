import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ChevronRight, Inbox, Leaf } from 'lucide-react';
import {
  formatConcentration,
  getAqiCategoryStyle,
  getFreshnessBadgeClass,
  getSourceTypeDetails,
} from '../../utils/aqiHelpers.js';

export function usePageTitle(title) {
  useEffect(() => {
    document.title = title ? `${title} | BreatheWise AI` : 'BreatheWise AI';
  }, [title]);
}

export function PageBanner({
  eyebrow = 'BREATHEWISE AI / PUBLIC WEBSITE',
  badgeText = 'Source-aware environmental guidance',
  title,
  subtitle,
  icon: Icon = Leaf,
}) {
  return (
    <div className="relative overflow-hidden rounded-3xl border border-teal-100 bg-white shadow-[0_8px_28px_rgba(15,41,66,0.05)]">
      <img
        src="/assets/city-family-lake.webp"
        alt=""
        className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-[#F4FBFB] via-[#F4FBFB]/92 to-[#E5F7F3]/55" />
      <div className="relative px-4 py-5 sm:px-8 sm:py-8 flex flex-wrap items-center justify-between gap-4 sm:gap-6">
        <div className="max-w-2xl min-w-0 space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            {eyebrow}
          </div>
          {badgeText && (
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              {badgeText}
            </div>
          )}
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#06382B]">
            {title}
          </h1>
          {subtitle && <p className="text-sm text-slate-600 leading-relaxed">{subtitle}</p>}
        </div>

        <div className="hidden md:flex flex-col items-end gap-2">
          <span className="rounded-full bg-emerald-50/95 border border-emerald-200 px-3 py-0.5 text-[10px] font-bold tracking-wider text-emerald-900 shadow-sm">
            SOURCE AWARE
          </span>
          <div className="h-16 w-16 rounded-2xl bg-white/90 backdrop-blur border border-emerald-100 shadow-md flex items-center justify-center text-[#064E3B]">
            <Icon className="h-7 w-7" />
          </div>
          <span className="rounded-full bg-white/95 border border-slate-200 px-3 py-0.5 text-[10px] font-bold tracking-wider text-[#06382B] shadow-sm">
            CLEAR GUIDANCE
          </span>
        </div>
      </div>
    </div>
  );
}

export function PortalWelcomeBanner({
  eyebrow = 'YOUR DAILY OVERVIEW',
  title,
  subtitle,
  rightTitle,
  rightSubtitle,
  rightBadge,
  tags = [],
  variant = 'user',
  headingAs = 'h1',
}) {
  const Heading = headingAs;
  const gradClass =
    variant === 'admin'
      ? 'from-[#06382B] via-[#075148] to-[#0B6F74]'
      : variant === 'staff'
        ? 'from-[#064E3B] via-[#096456] to-[#0D7D78]'
        : 'from-[#064E3B] via-[#0B6B56] to-[#0F8A7B]';

  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-gradient-to-r ${gradClass} text-white shadow-md`}
    >
      <img
        src="/assets/city-family-lake.webp"
        alt=""
        className="absolute inset-0 h-full w-full object-cover opacity-20 mix-blend-luminosity"
      />
      <div className="relative px-4 py-5 sm:px-7 sm:py-6 flex flex-wrap items-center justify-between gap-4 sm:gap-5">
        <div className="space-y-1.5 max-w-xl min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wider text-teal-100/90">
            {eyebrow}
          </div>
          <Heading className="text-xl sm:text-2xl font-extrabold tracking-tight">{title}</Heading>
          {subtitle && <p className="text-xs sm:text-sm text-teal-50/90">{subtitle}</p>}
        </div>

        {(rightTitle || rightBadge) && (
          <div className="w-full sm:w-auto sm:min-w-[210px] rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 px-4 py-3 text-xs space-y-1">
            {rightBadge && (
              <span className="inline-block rounded-full bg-white text-[#064E49] px-2.5 py-0.5 text-[11px] font-bold">
                {rightBadge}
              </span>
            )}
            {rightTitle && <div className="font-bold text-sm text-white">{rightTitle}</div>}
            {rightSubtitle && <div className="text-[11px] text-teal-50/90">{rightSubtitle}</div>}
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {tags.map((t) => (
                  <span
                    key={t}
                    className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-medium"
                  >
                    {t}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function StatTile({
  icon: Icon,
  iconBg = 'bg-emerald-50 text-[#064E3B]',
  topNote,
  value,
  label,
}) {
  return (
    <div className="bw-card p-5 relative overflow-hidden">
      <div
        className="absolute -right-5 -bottom-5 h-20 w-20 rounded-full bg-emerald-50/75 pointer-events-none"
        aria-hidden="true"
      />
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${iconBg}`}>
          {Icon && <Icon className="h-5 w-5" />}
        </div>
        {topNote && (
          <span className="text-[11px] font-semibold text-teal-700 text-right break-words min-w-0">
            {topNote}
          </span>
        )}
      </div>
      <div className="mt-4 text-2xl font-extrabold text-[#06382B] tabular-nums">{value}</div>
      <div className="mt-0.5 text-xs text-slate-500">{label}</div>
    </div>
  );
}

export function AqiRingGauge({ aqi, category, primaryPollutant = null }) {
  const hasAqi = aqi !== null && aqi !== undefined && !Number.isNaN(Number(aqi));
  const rawPrimary = primaryPollutant ? primaryPollutant.avg ?? primaryPollutant.value : null;
  const hasPrimary = rawPrimary !== null && rawPrimary !== undefined && !Number.isNaN(Number(rawPrimary));
  const style = getAqiCategoryStyle(category);
  const strokeColor = hasAqi ? style.color : '#0F8A7B';
  const pct = hasAqi
    ? Math.min(100, Math.max(8, (Number(aqi) / 400) * 100))
    : hasPrimary
      ? Math.min(100, Math.max(12, (Number(rawPrimary) / 250) * 100))
      : 35;
  const r = 46;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ - (pct / 100) * circ;

  return (
    <div className="relative h-28 w-28 flex items-center justify-center shrink-0">
      <svg
        className="h-28 w-28 -rotate-90"
        viewBox="0 0 112 112"
        role="img"
        aria-label={
          hasAqi
            ? `CPCB AQI ${aqi}, category ${category || 'Unavailable'}`
            : hasPrimary
              ? `${primaryPollutant.pollutant} reading ${formatConcentration(rawPrimary)}`
              : 'Official AQI unavailable'
        }
      >
        <circle cx="56" cy="56" r={r} fill="none" stroke="#E2E8F0" strokeWidth="10" />
        <circle
          cx="56"
          cy="56"
          r={r}
          fill="none"
          stroke={strokeColor}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={dashOffset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
        <span className="text-xl font-extrabold text-[#06382B] leading-none tabular-nums">
          {hasAqi ? aqi : hasPrimary ? formatConcentration(rawPrimary) : '—'}
        </span>
        <span className="text-[9px] font-bold uppercase tracking-wide text-slate-500 mt-1 leading-tight">
          {hasAqi
            ? 'CPCB AQI'
            : hasPrimary
              ? `${primaryPollutant.pollutant} LIVE`
              : 'Official AQI unavailable'}
        </span>
      </div>
    </div>
  );
}

export function Breadcrumbs({ items = [] }) {
  if (!items.length) return null;
  return (
    <nav className="flex items-center gap-1.5 text-xs text-slate-500 mb-3" aria-label="Breadcrumb">
      <Link to="/" className="hover:text-teal-700 font-medium">
        Home
      </Link>
      {items.map((item, idx) => (
        <React.Fragment key={item.label}>
          <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          {item.to && idx < items.length - 1 ? (
            <Link to={item.to} className="hover:text-teal-700 font-medium">
              {item.label}
            </Link>
          ) : (
            <span className="font-semibold text-[#06382B]">{item.label}</span>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}

export function AqiBadge({ aqi, category, aqiResult }) {
  const effectiveAqi =
    aqi !== null && aqi !== undefined && !Number.isNaN(Number(aqi))
      ? Number(aqi)
      : aqiResult?.aqiValue !== null && aqiResult?.aqiValue !== undefined
        ? Number(aqiResult.aqiValue)
        : null;
  const isCalculated =
    (aqi === null || aqi === undefined) && aqiResult?.aqiSourceType === 'calculated_cpcb_methodology';
  const hasAqi = effectiveAqi !== null && !Number.isNaN(effectiveAqi);
  const style = getAqiCategoryStyle(hasAqi ? aqiResult?.aqiCategory || category : 'Unavailable');
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.badgeClass}`}
    >
      <span
        className="h-2 w-2 rounded-full"
        style={{ backgroundColor: style.color }}
        aria-hidden="true"
      />
      {hasAqi
        ? `${isCalculated ? 'Calculated AQI' : 'Official AQI'} ${effectiveAqi} · ${style.name}`
        : 'Official AQI unavailable'}
    </span>
  );
}

export function SourceLabelBadge({ entry }) {
  const details = getSourceTypeDetails(entry);
  if (!details.sourceBadgeLabel) return null;
  return (
    <span className="inline-flex items-center rounded-full border border-slate-300 bg-white px-2.5 py-0.5 text-xs font-bold text-[#0F2942]">
      {details.sourceBadgeLabel}
    </span>
  );
}

export function FreshnessBadge({ freshness }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${getFreshnessBadgeClass(
        freshness
      )}`}
    >
      Freshness: {freshness || 'Unavailable'}
    </span>
  );
}

export function SourceTypeBadge({ entry }) {
  const details = getSourceTypeDetails(entry);
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${details.badgeClass}`}
    >
      {details.dataTypeLabel}
    </span>
  );
}

export function MeasurementStatusBadge({ entry }) {
  const details = getSourceTypeDetails(entry);
  const cls = details.isModelled
    ? 'bg-violet-50 text-violet-800 border-violet-200'
    : details.measurementStatusLabel === 'Unavailable'
      ? 'bg-slate-100 text-slate-600 border-slate-200'
      : 'bg-teal-50 text-teal-800 border-teal-200';
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${cls}`}>
      {details.measurementStatusLabel}
    </span>
  );
}

export function StatusBadge({ status }) {
  const normalized = String(status || '').toLowerCase();
  const cls =
    normalized === 'active' ||
    normalized === 'live' ||
    normalized === 'live_mode' ||
    normalized === 'paid' ||
    normalized === 'captured' ||
    normalized === 'approved' ||
    normalized === 'processed' ||
    normalized === 'resolved' ||
    normalized === 'published' ||
    normalized === 'connected' ||
    normalized === 'logged'
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : normalized === 'failed' || normalized === 'rejected' || normalized === 'disabled'
        ? 'bg-rose-50 text-rose-800 border-rose-200'
        : normalized === 'cancelled' || normalized === 'expired'
          ? 'bg-slate-100 text-slate-700 border-slate-200'
          : 'bg-amber-50 text-amber-800 border-amber-200';
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${cls}`}
    >
      {String(status || 'unknown').replace(/_/g, ' ')}
    </span>
  );
}

export function LoadingSkeleton({ rows = 3 }) {
  return (
    <div className="space-y-3 animate-pulse" aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-20 rounded-2xl bg-teal-100/50" />
      ))}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      aria-live="assertive"
      className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 flex flex-wrap items-center justify-between gap-3"
    >
      <div className="flex items-center gap-2.5">
        <AlertCircle className="h-5 w-5 text-rose-600 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="bw-btn-secondary py-1.5 px-3.5 text-xs">
          Retry
        </button>
      )}
    </div>
  );
}

export function EmptyState({ title, description, action }) {
  return (
    <div className="bw-card p-8 text-center">
      <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-teal-50 text-teal-700">
        <Inbox className="h-5 w-5" />
      </div>
      <h3 className="text-base font-bold text-[#0F2942]">{title}</h3>
      <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

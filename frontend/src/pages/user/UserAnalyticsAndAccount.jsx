import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Sparkles, Trash2, Download, Bell, Check, FileText, Lock, Shield } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { LocationAutocomplete } from '../../components/common/LocationAutocomplete.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  usePageTitle,
  PortalWelcomeBanner,
  LoadingSkeleton,
  ErrorBanner,
  EmptyState,
  StatusBadge,
} from '../../components/common/UI.jsx';
import { formatTimestamp } from '../../utils/aqiHelpers.js';

// PAGE 35 — My Recommendations (/dashboard/recommendations)
export function RecommendationsPage() {
  usePageTitle('My Recommendations');
  const { addToast } = useToast();
  const [items, setItems] = useState([]);
  const [city, setCity] = useState('Delhi');
  const [filterCat, setFilterCat] = useState('all');
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  const loadList = async (autoSeedIfEmpty = false, targetCity = city) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/recommendations');
      let list = res.data.data?.recommendations || [];
      if (autoSeedIfEmpty && list.length === 0) {
        await api.post('/recommendations/generate', { city: targetCity });
        const refreshed = await api.get('/recommendations');
        list = refreshed.data.data?.recommendations || [];
      }
      setItems(list);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      let resolvedCity = 'Delhi';
      try {
        const locRes = await api.get('/locations');
        const locs = locRes.data?.data?.locations || [];
        const defLoc = locs.find((l) => l.isDefault) || locs[0];
        if (defLoc?.city) resolvedCity = defLoc.city;
      } catch {
        // Keep default Delhi
      }
      if (!mounted) return;
      setCity(resolvedCity);
      loadList(true, resolvedCity);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const generate = async (e) => {
    if (e) e.preventDefault();
    setGenerating(true);
    setError('');
    try {
      await api.post('/recommendations/generate', { city });
      addToast(`Generated personalized recommendations for ${city}`, 'success');
      await loadList(false, city);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const toggleSave = async (rec) => {
    try {
      const nextStatus = rec.status === 'saved' ? 'active' : 'saved';
      await api.patch(`/recommendations/${rec._id}`, { status: nextStatus });
      addToast(nextStatus === 'saved' ? 'Recommendation bookmarked' : 'Removed from Saved', 'info');
      await loadList(false, city);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const remove = async (id) => {
    try {
      await api.delete(`/recommendations/${id}`);
      addToast('Recommendation deleted', 'info');
      await loadList(false, city);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const visibleItems = items.filter((r) => {
    if (filterCat === 'all') return true;
    if (filterCat === 'saved') return r.status === 'saved';
    return r.category === filterCat;
  });

  return (
    <div className="space-y-6">
      <PortalWelcomeBanner
        eyebrow="YOUR WELLBEING"
        title="My Recommendations"
        subtitle="Explainable guidance linked to available station measurements and family preferences."
        rightBadge="PERSONALIZED"
        rightTitle={`${items.length} Recommendations`}
      />
      <form
        onSubmit={generate}
        className="bw-card p-4 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="text-sm font-bold text-[#0F2942]">Generate new guidance for a city</div>
        <div className="flex flex-col sm:flex-row flex-wrap gap-2 w-full sm:w-auto items-stretch sm:items-center">
          <LocationAutocomplete
            mode="city"
            value={city}
            onChange={setCity}
            showIcon
            placeholder="City (e.g., Gwalior, Indore)..."
            className="w-full sm:w-52"
            inputClassName="bw-input py-2 text-xs rounded-full"
          />
          <button type="submit" disabled={generating} className="w-full sm:w-auto bw-btn-primary text-xs">
            <Sparkles className="h-4 w-4" />
            {generating ? 'Generating...' : 'Generate New'}
          </button>
        </div>
      </form>

      {items.length > 0 && (
        <div className="flex flex-wrap gap-1.5 text-xs">
          {[
            { id: 'all', label: `All (${items.length})` },
            { id: 'saved', label: `Saved (${items.filter((i) => i.status === 'saved').length})` },
            { id: 'outdoor_activity', label: 'Outdoor' },
            { id: 'commute', label: 'Commute' },
            { id: 'indoor_air', label: 'Indoor Air' },
            { id: 'family_safety', label: 'Family' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterCat(tab.id)}
              className={`rounded-full px-3 py-1 font-semibold border transition ${
                filterCat === tab.id
                  ? 'bg-[#064E3B] text-white border-[#064E3B]'
                  : 'bg-white text-slate-600 border-slate-200 hover:border-teal-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      <ErrorBanner message={error} onRetry={() => loadList(false, city)} />
      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : visibleItems.length === 0 ? (
        <EmptyState
          title="No recommendations match this view"
          description="Click Generate New to create explainable guidance from available station data."
        />
      ) : (
        <div className="space-y-3">
          {visibleItems.map((r) => (
            <div key={r._id} className="bw-card-accent p-5 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-bold uppercase text-[#0F8A7B]">
                    {r.category.replace(/_/g, ' ')} · {r.location}
                  </span>
                  <h2 className="font-bold text-[#0F2942] break-words">{r.title}</h2>
                </div>
                <StatusBadge status={r.status} />
              </div>
              <p className="text-sm text-slate-700 leading-relaxed">{r.reason}</p>
              {r.supportingData && (
                <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-600 tabular-nums">
                  {r.supportingData.station && (
                    <span className="rounded-md bg-slate-50 border border-slate-200 px-2 py-0.5">
                      Station: <strong>{r.supportingData.station}</strong>
                    </span>
                  )}
                  {r.supportingData.pm25 !== null && r.supportingData.pm25 !== undefined && (
                    <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[#064E3B]">
                      PM2.5: <strong>{r.supportingData.pm25}</strong>
                    </span>
                  )}
                  <span className="rounded-md bg-slate-50 border border-slate-200 px-2 py-0.5">
                    Official AQI: <strong>{r.supportingData.officialAqi ?? 'Unavailable'}</strong>
                  </span>
                  {r.supportingData.freshness && (
                    <span className="rounded-md bg-slate-50 border border-slate-200 px-2 py-0.5">
                      Freshness: <strong>{r.supportingData.freshness}</strong>
                    </span>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
                <span>
                  Source: {r.source} · {formatTimestamp(r.measurementTimestamp || r.createdAt)}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => toggleSave(r)}
                    className="bw-btn-secondary py-1 px-3 text-xs"
                  >
                    {r.status === 'saved' ? 'Saved' : 'Save'}
                  </button>
                  <button
                    type="button"
                    onClick={() => remove(r._id)}
                    className="text-rose-600 p-1 hover:bg-rose-50 rounded-lg"
                    aria-label="Delete recommendation"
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

// PAGE 36 — Historical Analytics (/dashboard/history)
export function HistoricalAnalyticsPage() {
  usePageTitle('Historical Analytics');
  const { entitlements } = useAuth();
  const [stations, setStations] = useState([]);
  const [stationId, setStationId] = useState('');
  const [days, setDays] = useState(7);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/air-quality/stations')
      .then((res) => {
        const list = res.data.data?.stations || [];
        setStations(list);
        if (list[0]) setStationId(list[0].stationKey);
      })
      .catch((err) => setError(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!stationId) return;
    api
      .get(`/air-quality/stations/${encodeURIComponent(stationId)}/history`, { params: { days } })
      .then((res) => setHistory(res.data.data?.history || []))
      .catch((err) => setError(getApiErrorMessage(err)));
  }, [stationId, days]);

  const chartData = history.map((h) => ({
    time: new Date(h.measurementTime).toLocaleDateString('en-IN', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
    }),
    aqi: h.officialAqi,
    pm25: h.pollutants?.find((p) => p.pollutant === 'PM2.5')?.value ?? null,
    pm10: h.pollutants?.find((p) => p.pollutant === 'PM10')?.value ?? null,
  }));

  return (
    <div className="space-y-6">
      <PortalWelcomeBanner
        eyebrow="ANALYTICS"
        title="Historical Pollutant Analytics"
        subtitle={`Your ${entitlements?.planName || 'Free Plan'} allows up to ${
          entitlements?.limits?.extendedHistoryDays || 7
        } days of historical observations.`}
        rightBadge="TIME SERIES"
        rightTitle={`${stations.length} Stations`}
      />
      <ErrorBanner message={error} />

      <div className="bw-card p-4 flex flex-col sm:flex-row flex-wrap gap-3">
        <select
          value={stationId}
          onChange={(e) => setStationId(e.target.value)}
          className="bw-input w-full sm:flex-1 sm:min-w-[200px] rounded-full"
        >
          <option value="">Select Monitoring Station</option>
          {stations.map((s) => (
            <option key={s.stationKey} value={s.stationKey}>
              {s.name} ({s.city} · {s.provider.toUpperCase()})
            </option>
          ))}
        </select>
        <select
          value={days}
          onChange={(e) => setDays(Number(e.target.value))}
          className="bw-input w-full sm:w-44 rounded-full"
        >
          <option value={7}>Last 7 Days</option>
          <option value={30}>Last 30 Days</option>
          <option value={90}>Last 90 Days</option>
        </select>
      </div>

      {loading ? (
        <LoadingSkeleton rows={2} />
      ) : chartData.length === 0 ? (
        <EmptyState
          title="No historical series recorded for this station"
          description="Sync live data on the Live Air Quality page to build historical records over time."
        />
      ) : (
        <div className="bw-card-accent p-4 sm:p-6 h-64 sm:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData}>
              <defs>
                <linearGradient id="histTeal" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0F8A7B" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#0F8A7B" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="time" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Area type="monotone" dataKey="pm25" name="PM2.5 (µg/m³)" stroke="#0F8A7B" fill="url(#histTeal)" strokeWidth={2} />
              <Area type="monotone" dataKey="pm10" name="PM10 (µg/m³)" stroke="#6366F1" fillOpacity={0} strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

// PAGE 37 — Saved Reports (/dashboard/reports)
export function SavedReportsPage() {
  usePageTitle('Saved Air Quality Reports');
  const { entitlements } = useAuth();
  const { addToast } = useToast();
  const [reports, setReports] = useState([]);
  const [city, setCity] = useState('Delhi');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    api
      .get('/reports')
      .then((res) => setReports(res.data.data?.reports || []))
      .catch((err) => setError(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const create = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/reports', { title: `Air Quality Summary — ${city}`, city });
      addToast('Report generated with source attribution', 'success');
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const downloadPdf = async (id) => {
    try {
      const res = await api.get(`/reports/${id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `breathewise-report-${id}.pdf`;
      a.click();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <PortalWelcomeBanner
        eyebrow="REPORTS"
        title="Saved Air Quality Reports"
        subtitle="Generate structured air quality summaries with source attribution and limitations."
        rightBadge="EXPORTS"
        rightTitle={`${reports.length} Saved Reports`}
      />
      <ErrorBanner message={error} />
      <form onSubmit={create} className="bw-card p-4 flex flex-col sm:flex-row flex-wrap gap-3 items-stretch sm:items-center">
        <LocationAutocomplete
          mode="city"
          value={city}
          onChange={setCity}
          showIcon
          placeholder="City for report (e.g., Gwalior, Indore)..."
          className="w-full sm:flex-1 sm:min-w-[200px]"
          inputClassName="bw-input rounded-full"
        />
        <button type="submit" className="w-full sm:w-auto bw-btn-primary">
          <FileText className="h-4 w-4" />
          Generate Report
        </button>
      </form>

      {loading ? (
        <LoadingSkeleton rows={2} />
      ) : reports.length === 0 ? (
        <EmptyState title="No reports generated yet" description="Generate your first city summary above." />
      ) : (
        <div className="space-y-3">
          {reports.map((rep) => (
            <div key={rep._id} className="bw-card-accent p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-bold text-[#0F2942]">{rep.title}</h2>
                <p className="text-xs text-slate-500">
                  Created: {formatTimestamp(rep.createdAt)} · Sources: {(rep.sources || []).join(', ')}
                </p>
              </div>
              {entitlements?.limits?.detailedPdfReports ? (
                <button type="button" onClick={() => downloadPdf(rep._id)} className="bw-btn-secondary text-xs">
                  <Download className="h-4 w-4" />
                  Download PDF
                </button>
              ) : (
                <Link to="/pricing" className="text-xs font-bold text-[#0F8A7B] hover:underline">
                  Upgrade to Plus for PDF Export →
                </Link>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// PAGE 38 — Notifications (/dashboard/notifications)
export function NotificationsPage() {
  usePageTitle('Notifications');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    api
      .get('/notifications')
      .then((res) => setItems(res.data.data?.notifications || []))
      .catch((err) => setError(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id) => {
    try {
      await api.patch(`/notifications/${id}/read`);
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const markAll = async () => {
    try {
      await api.post('/notifications/read-all');
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-[#0F2942]">Notifications</h1>
        <button type="button" onClick={markAll} className="bw-btn-secondary text-xs">
          <Check className="h-4 w-4" />
          Mark All Read
        </button>
      </div>
      <ErrorBanner message={error} />
      {loading ? (
        <LoadingSkeleton rows={2} />
      ) : items.length === 0 ? (
        <EmptyState title="No notifications yet" description="Advisories, location updates, and billing alerts appear here." />
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => (
            <div
              key={n._id}
              className={`bw-card p-4 flex flex-wrap items-start justify-between gap-3 ${
                n.isRead ? 'opacity-75' : 'border-teal-300'
              }`}
            >
              <div>
                <div className="flex items-center gap-2 text-xs text-[#0F8A7B] font-bold uppercase">
                  <Bell className="h-3.5 w-3.5" />
                  {n.category}
                </div>
                <h2 className="font-bold text-sm text-[#0F2942] mt-0.5">{n.title}</h2>
                <p className="text-xs text-slate-600">{n.message}</p>
              </div>
              {!n.isRead && (
                <button type="button" onClick={() => markRead(n._id)} className="bw-btn-secondary py-1 px-3 text-xs">
                  Mark Read
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// PAGE 39 — Notification Preferences (/dashboard/notification-settings)
export function NotificationSettingsPage() {
  usePageTitle('Notification Preferences');
  const { addToast } = useToast();
  const [settings, setSettings] = useState({
    inAppAlerts: true,
    emailAlerts: false,
    frequency: 'immediate',
    alertCategories: ['advisories', 'saved_location_updates'],
  });
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/profile')
      .then((res) => {
        if (res.data.data?.profile?.notificationSettings) {
          setSettings(res.data.data.profile.notificationSettings);
        }
      })
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.put('/profile', { notificationSettings: settings });
      addToast('Notification preferences updated', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Notification Preferences</h1>
      <ErrorBanner message={error} />
      <form onSubmit={save} className="bw-card-accent p-6 space-y-4 text-sm">
        <label className="flex items-center gap-2.5">
          <input
            type="checkbox"
            checked={Boolean(settings.inAppAlerts)}
            onChange={(e) => setSettings({ ...settings, inAppAlerts: e.target.checked })}
          />
          Enable in-app air quality alerts
        </label>
        <label className="flex items-center gap-2.5">
          <input
            type="checkbox"
            checked={Boolean(settings.emailAlerts)}
            onChange={(e) => setSettings({ ...settings, emailAlerts: e.target.checked })}
          />
          Enable email alerts (when SMTP is configured)
        </label>
        <div>
          <label className="bw-label">Alert Frequency</label>
          <select
            value={settings.frequency || 'immediate'}
            onChange={(e) => setSettings({ ...settings, frequency: e.target.value })}
            className="bw-input"
          >
            <option value="immediate">Immediate</option>
            <option value="daily_digest">Daily Digest</option>
            <option value="weekly_digest">Weekly Digest</option>
          </select>
        </div>
        <button type="submit" className="bw-btn-primary">
          Save Preferences
        </button>
      </form>
    </div>
  );
}

// PAGE 40 — My Profile (/dashboard/profile)
export function ProfilePage() {
  usePageTitle('My Profile');
  const { refreshAuth } = useAuth();
  const { addToast } = useToast();
  const [form, setForm] = useState({ name: '', preferredLanguage: 'en', preferredCity: '' });
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/profile')
      .then((res) => {
        const { user, profile } = res.data.data;
        setEmail(user.email);
        setForm({
          name: user.name || '',
          preferredLanguage: profile?.preferredLanguage || 'en',
          preferredCity: profile?.preferredCity || '',
        });
      })
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.put('/profile', form);
      await refreshAuth();
      addToast('Profile updated', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">My Profile</h1>
      <ErrorBanner message={error} />
      <form onSubmit={save} className="bw-card-accent p-6 space-y-4">
        <div>
          <label className="bw-label">Full Name</label>
          <input
            type="text"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className="bw-input"
            required
          />
        </div>
        <div>
          <label className="bw-label">Email Address</label>
          <input type="email" value={email} disabled className="bw-input bg-slate-50" />
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="bw-label">Preferred City</label>
            <LocationAutocomplete
              mode="city"
              value={form.preferredCity}
              onChange={(val) => setForm({ ...form, preferredCity: val })}
              showIcon
              placeholder="e.g., Gwalior, Indore, New Delhi"
            />
          </div>
          <div>
            <label className="bw-label">Preferred Language</label>
            <select
              value={form.preferredLanguage}
              onChange={(e) => setForm({ ...form, preferredLanguage: e.target.value })}
              className="bw-input"
            >
              <option value="en">English</option>
              <option value="hi">Hindi (हिन्दी)</option>
            </select>
          </div>
        </div>
        <button type="submit" className="bw-btn-primary">
          Save Profile
        </button>
      </form>
    </div>
  );
}

// PAGE 41 — Security Settings (/dashboard/security)
export function SecuritySettingsPage() {
  usePageTitle('Security Settings');
  const { addToast } = useToast();
  const [sessions, setSessions] = useState([]);
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/profile')
      .then((res) => setSessions(res.data.data?.user?.activeSessions || []))
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  const changePwd = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/auth/change-password', form);
      setForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      addToast('Password changed successfully', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942] flex items-center gap-2">
        <Shield className="h-6 w-6 text-[#0F8A7B]" />
        Security Settings
      </h1>
      <ErrorBanner message={error} />
      <form onSubmit={changePwd} className="bw-card-accent p-6 space-y-4">
        <h2 className="font-bold text-[#0F2942]">Change Password</h2>
        <input
          type="password"
          required
          placeholder="Current Password"
          value={form.currentPassword}
          onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
          className="bw-input"
        />
        <input
          type="password"
          required
          placeholder="New Password (8+ chars, upper, lower, number)"
          value={form.newPassword}
          onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
          className="bw-input"
        />
        <input
          type="password"
          required
          placeholder="Confirm New Password"
          value={form.confirmPassword}
          onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
          className="bw-input"
        />
        <button type="submit" className="bw-btn-primary">
          Update Password
        </button>
      </form>

      <div className="bw-card p-6 space-y-3">
        <h2 className="font-bold text-[#0F2942]">Recent Active Sessions</h2>
        {sessions.length === 0 ? (
          <p className="text-xs text-slate-500">Current session active.</p>
        ) : (
          sessions.map((s) => (
            <div key={s.tokenId} className="text-xs text-slate-600 border-b border-slate-100 pb-2">
              <div className="break-all">{s.userAgent || 'Browser Session'}</div>
              <div className="text-slate-400">Started: {formatTimestamp(s.createdAt)}</div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// PAGE 42 — Privacy Settings (/dashboard/privacy)
export function PrivacySettingsPage() {
  usePageTitle('Privacy Settings');
  const { logout } = useAuth();
  const { addToast } = useToast();
  const [consentAnalytics, setConsentAnalytics] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/profile')
      .then((res) => setConsentAnalytics(Boolean(res.data.data?.profile?.consentAnalytics)))
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  const saveConsent = async () => {
    try {
      await api.put('/profile', { consentAnalytics });
      addToast('Privacy consent updated', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const deleteAccount = async () => {
    if (!window.confirm('Are you sure you want to clear your personal data and deactivate your account?')) {
      return;
    }
    try {
      await api.delete('/profile/account');
      await logout();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942] flex items-center gap-2">
        <Lock className="h-6 w-6 text-[#0F8A7B]" />
        Privacy & Data Controls
      </h1>
      <ErrorBanner message={error} />
      <div className="bw-card-accent p-6 space-y-4 text-sm">
        <label className="flex items-center gap-2.5">
          <input
            type="checkbox"
            checked={consentAnalytics}
            onChange={(e) => setConsentAnalytics(e.target.checked)}
          />
          Allow non-sensitive usage analytics to improve air quality tooling
        </label>
        <button type="button" onClick={saveConsent} className="bw-btn-primary text-xs">
          Save Consent Preference
        </button>
      </div>

      <div className="bw-card p-6 space-y-3 border-rose-200">
        <h2 className="font-bold text-rose-900">Delete Personal Data & Deactivate Account</h2>
        <p className="text-xs text-slate-600">
          Clears saved locations, family preferences, AI conversations, and deactivates account access.
        </p>
        <button type="button" onClick={deleteAccount} className="bw-btn-danger text-xs">
          Clear Data & Deactivate Account
        </button>
      </div>
    </div>
  );
}

// PAGE 43 — Help & Support (/dashboard/support)
export function SupportPage() {
  usePageTitle('Help & Support');
  const { addToast } = useToast();
  const [tickets, setTickets] = useState([]);
  const [form, setForm] = useState({ category: 'general', subject: '', description: '' });
  const [error, setError] = useState('');

  const load = () => {
    api
      .get('/support/tickets')
      .then((res) => setTickets(res.data.data?.tickets || []))
      .catch((err) => setError(getApiErrorMessage(err)));
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/support/tickets', form);
      setForm({ category: 'general', subject: '', description: '' });
      addToast('Support ticket created', 'success');
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Help & Support</h1>
      <ErrorBanner message={error} />
      <form onSubmit={submit} className="bw-card-accent p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="bw-label">Category</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="bw-input"
            >
              <option value="general">General Question</option>
              <option value="payment">Payment / Invoice</option>
              <option value="refund">Refund Assistance</option>
              <option value="data_quality">Station / Data Quality</option>
              <option value="technical">Technical Issue</option>
            </select>
          </div>
          <div>
            <label className="bw-label">Subject</label>
            <input
              type="text"
              required
              value={form.subject}
              onChange={(e) => setForm({ ...form, subject: e.target.value })}
              className="bw-input"
            />
          </div>
        </div>
        <div>
          <label className="bw-label">Description</label>
          <textarea
            rows={3}
            required
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="bw-input"
          />
        </div>
        <button type="submit" className="bw-btn-primary">
          Submit Support Ticket
        </button>
      </form>

      <div className="space-y-2.5">
        {tickets.map((t) => (
          <div key={t._id} className="bw-card p-4 flex flex-wrap items-center justify-between gap-4 text-sm">
            <div>
              <div className="text-xs font-bold text-[#0F8A7B]">{t.ticketNumber}</div>
              <div className="font-bold text-[#0F2942]">{t.subject}</div>
              <div className="text-xs text-slate-500">{t.description}</div>
            </div>
            <StatusBadge status={t.status} />
          </div>
        ))}
      </div>
    </div>
  );
}

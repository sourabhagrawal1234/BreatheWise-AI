import React, { useEffect, useState } from 'react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  usePageTitle,
  LoadingSkeleton,
  ErrorBanner,
  StatusBadge,
} from '../../components/common/UI.jsx';
import { formatInrFromPaise, formatTimestamp } from '../../utils/aqiHelpers.js';

// PAGE 75 — Coupon Management (/admin/coupons)
export function AdminCouponsPage() {
  usePageTitle('Coupon Management');
  const { addToast } = useToast();
  const [coupons, setCoupons] = useState([]);
  const [form, setForm] = useState({ code: '', discountType: 'percent', discountValue: 10, usageLimit: 50 });
  const [error, setError] = useState('');

  const load = () => {
    api
      .get('/admin/coupons')
      .then((res) => setCoupons(res.data.data?.coupons || []))
      .catch((err) => setError(getApiErrorMessage(err)));
  };

  useEffect(() => {
    load();
  }, []);

  const create = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/admin/coupons', form);
      setForm({ code: '', discountType: 'percent', discountValue: 10, usageLimit: 50 });
      addToast('Coupon created', 'success');
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Coupon Management</h1>
      <ErrorBanner message={error} />
      <form onSubmit={create} className="bw-card p-5 grid sm:grid-cols-4 gap-3 items-end">
        <input
          type="text"
          required
          placeholder="CODE (e.g., CLEAN20)"
          value={form.code}
          onChange={(e) => setForm({ ...form, code: e.target.value })}
          className="bw-input uppercase"
        />
        <select
          value={form.discountType}
          onChange={(e) => setForm({ ...form, discountType: e.target.value })}
          className="bw-input"
        >
          <option value="percent">Percent (%)</option>
          <option value="fixed_paise">Fixed (Paise)</option>
        </select>
        <input
          type="number"
          required
          min={1}
          value={form.discountValue}
          onChange={(e) => setForm({ ...form, discountValue: Number(e.target.value) })}
          className="bw-input"
        />
        <button type="submit" className="bw-btn-primary">Create Coupon</button>
      </form>
      <div className="bw-card p-5 space-y-2 text-xs">
        {coupons.map((c) => (
          <div key={c._id} className="flex justify-between border-b border-slate-100 pb-2">
            <span><strong>{c.code}</strong> ({c.discountType}: {c.discountValue}) · Used {c.usedCount}/{c.usageLimit}</span>
            <StatusBadge status={c.isActive ? 'active' : 'disabled'} />
          </div>
        ))}
      </div>
    </div>
  );
}

// PAGE 76 — API Provider Management (/admin/providers)
export function AdminProvidersPage() {
  usePageTitle('API Provider Management');
  const [providers, setProviders] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/air-quality/providers/status')
      .then((res) => setProviders(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  if (error) return <ErrorBanner message={error} />;
  if (!providers) return <LoadingSkeleton rows={2} />;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">API Provider Status (Secrets Protected)</h1>
      <div className="grid md:grid-cols-3 gap-4">
        {Object.values(providers).map((p) => (
          <div key={p.provider} className="bw-card-accent p-5 space-y-2 text-xs">
            <div className="flex justify-between">
              <strong className="text-sm text-[#0F2942]">{p.label}</strong>
              <StatusBadge status={p.configured ? 'active' : 'disabled'} />
            </div>
            <div>Requests: {p.totalRequests ?? 0} · Failed: {p.failedRequests ?? 0}</div>
            <div>Last Error: {p.lastError || 'None'}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// PAGE 77 — Station Management (/admin/stations)
export function AdminStationsPage() {
  usePageTitle('Station Metadata Management');
  const { addToast } = useToast();
  const [stations, setStations] = useState([]);
  const [error, setError] = useState('');

  const load = () => {
    api
      .get('/admin/stations')
      .then((res) => setStations(res.data.data?.stations || []))
      .catch((err) => setError(getApiErrorMessage(err)));
  };

  useEffect(() => {
    load();
  }, []);

  const toggleVisibility = async (st) => {
    try {
      await api.put(`/admin/stations/${st._id}`, { isVisible: !st.isVisible });
      addToast('Station visibility updated', 'info');
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Monitoring Station Metadata</h1>
      <p className="text-xs text-slate-600">
        Raw environmental measurements remain immutable; only visibility & admin notes can be adjusted.
      </p>
      <ErrorBanner message={error} />
      <div className="bw-card overflow-x-auto">
        <table className="w-full text-left text-xs min-w-[540px]">
          <thead className="bg-[#F3FAF8] uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Station</th>
              <th className="px-4 py-3">City</th>
              <th className="px-4 py-3">Provider</th>
              <th className="px-4 py-3">Visible</th>
              <th className="px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {stations.map((st) => (
              <tr key={st._id}>
                <td className="px-4 py-3 font-semibold text-[#0F2942]">{st.name}</td>
                <td className="px-4 py-3">{st.city}</td>
                <td className="px-4 py-3 uppercase">{st.provider}</td>
                <td className="px-4 py-3"><StatusBadge status={st.isVisible ? 'active' : 'disabled'} /></td>
                <td className="px-4 py-3">
                  <button type="button" onClick={() => toggleVisibility(st)} className="text-[#0F8A7B] font-semibold">
                    Toggle Visibility
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// PAGE 78 — Advisory Management (/admin/advisories)
export function AdminAdvisoriesPage() {
  usePageTitle('Admin Advisory Approval');
  const { addToast } = useToast();
  const [advisories, setAdvisories] = useState([]);
  const [error, setError] = useState('');

  const load = () => {
    api
      .get('/admin/advisories')
      .then((res) => setAdvisories(res.data.data?.advisories || []))
      .catch((err) => setError(getApiErrorMessage(err)));
  };

  useEffect(() => {
    load();
  }, []);

  const review = async (id, reviewStatus) => {
    try {
      await api.put(`/admin/advisories/${id}/review`, { reviewStatus });
      addToast(`Advisory ${reviewStatus}`, 'success');
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Advisory Approval Queue</h1>
      <ErrorBanner message={error} />
      <div className="space-y-3">
        {advisories.map((a) => (
          <div key={a._id} className="bw-card-accent p-5 flex flex-wrap justify-between gap-4 text-sm">
            <div>
              <div className="font-bold text-[#0F2942]">{a.title}</div>
              <div className="text-xs text-slate-600">{a.description}</div>
              <div className="text-xs text-slate-500 mt-1">Scope: {a.locationScope} · Source: {a.sourceReference}</div>
            </div>
            <div className="flex items-center gap-2">
              <StatusBadge status={a.reviewStatus} />
              <button type="button" onClick={() => review(a._id, 'approved')} className="bw-btn-primary py-1.5 px-3 text-xs">
                Approve
              </button>
              <button type="button" onClick={() => review(a._id, 'rejected')} className="bw-btn-danger py-1.5 px-3 text-xs">
                Reject
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// PAGE 79 — Feedback Management (/admin/feedback)
export function AdminFeedbackPage() {
  usePageTitle('Admin Feedback Management');
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/admin/feedback')
      .then((res) => setItems(res.data.data?.items || []))
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Platform Feedback & Issue Reports</h1>
      <ErrorBanner message={error} />
      <div className="space-y-2.5">
        {items.map((i) => (
          <div key={i._id} className="bw-card p-4 flex flex-wrap justify-between gap-4 text-xs">
            <div>
              <strong className="text-[#0F2942]">{i.type} · {i.category}</strong>
              <p className="text-slate-600 mt-0.5">{i.message}</p>
            </div>
            <StatusBadge status={i.status} />
          </div>
        ))}
      </div>
    </div>
  );
}

// PAGE 80 — Reports & Analytics (/admin/reports)
export function AdminReportsPage() {
  usePageTitle('Admin Reports & Analytics');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/admin/reports')
      .then((res) => setData(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  if (error) return <ErrorBanner message={error} />;
  if (!data) return <LoadingSkeleton rows={2} />;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Platform Analytics</h1>
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bw-card-accent p-5">
          <div className="text-xs text-slate-500">Total Verified Revenue</div>
          <div className="text-2xl font-extrabold text-[#0F2942]">{formatInrFromPaise(data.summary.totalRevenuePaise)}</div>
        </div>
        <div className="bw-card-accent p-5">
          <div className="text-xs text-slate-500">Processed Refunds</div>
          <div className="text-2xl font-extrabold text-[#0F2942]">{formatInrFromPaise(data.summary.totalRefundedPaise)}</div>
        </div>
        <div className="bw-card-accent p-5">
          <div className="text-xs text-slate-500">Synced Measurements</div>
          <div className="text-2xl font-extrabold text-[#0F2942]">{data.summary.measurementCount}</div>
        </div>
      </div>
    </div>
  );
}

// PAGE 81 — Audit Logs (/admin/audit-logs)
export function AdminAuditLogsPage() {
  usePageTitle('Audit Logs');
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/admin/audit-logs')
      .then((res) => setLogs(res.data.data?.logs || []))
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">System Audit Logs</h1>
      <ErrorBanner message={error} />
      <div className="bw-card overflow-x-auto">
        <table className="w-full text-left text-xs min-w-[540px]">
          <thead className="bg-[#F3FAF8] uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Actor</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Resource</th>
              <th className="px-4 py-3">Result</th>
              <th className="px-4 py-3">Time</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((l) => (
              <tr key={l._id}>
                <td className="px-4 py-3">{l.actorEmail}</td>
                <td className="px-4 py-3 uppercase">{l.actorRole}</td>
                <td className="px-4 py-3 font-semibold">{l.action}</td>
                <td className="px-4 py-3">{l.resource}</td>
                <td className="px-4 py-3"><StatusBadge status={l.result} /></td>
                <td className="px-4 py-3">{formatTimestamp(l.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// PAGE 82 — System Settings (/admin/settings)
export function AdminSettingsPage() {
  usePageTitle('System Settings');
  const { addToast } = useToast();
  const [settings, setSettings] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/admin/settings')
      .then((res) => setSettings(res.data.data?.settings))
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.put('/admin/settings', settings);
      addToast('System settings saved', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  if (error && !settings) return <ErrorBanner message={error} />;
  if (!settings) return <LoadingSkeleton rows={2} />;
  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">System Settings</h1>
      <ErrorBanner message={error} />
      <form onSubmit={save} className="bw-card-accent p-6 space-y-4">
        <div>
          <label htmlFor="admin-setting-app-title" className="bw-label">Application Title</label>
          <input
            id="admin-setting-app-title"
            type="text"
            value={settings.appTitle || ''}
            onChange={(e) => setSettings({ ...settings, appTitle: e.target.value })}
            className="bw-input"
          />
        </div>
        <div>
          <label htmlFor="admin-setting-tagline" className="bw-label">Tagline</label>
          <input
            id="admin-setting-tagline"
            type="text"
            value={settings.tagline || ''}
            onChange={(e) => setSettings({ ...settings, tagline: e.target.value })}
            className="bw-input"
          />
        </div>
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="admin-setting-fresh-min" className="bw-label">Fresh Max (min)</label>
            <input
              id="admin-setting-fresh-min"
              type="number"
              value={settings.freshnessThresholds?.freshMinutes ?? 90}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  freshnessThresholds: {
                    ...settings.freshnessThresholds,
                    freshMinutes: Number(e.target.value),
                  },
                })
              }
              className="bw-input"
            />
          </div>
          <div>
            <label htmlFor="admin-setting-delayed-min" className="bw-label">Delayed Max (min)</label>
            <input
              id="admin-setting-delayed-min"
              type="number"
              value={settings.freshnessThresholds?.delayedMinutes ?? 360}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  freshnessThresholds: {
                    ...settings.freshnessThresholds,
                    delayedMinutes: Number(e.target.value),
                  },
                })
              }
              className="bw-input"
            />
          </div>
          <div>
            <label htmlFor="admin-setting-ai-model" className="bw-label">AI Model</label>
            <input
              id="admin-setting-ai-model"
              type="text"
              value={settings.aiModelConfig?.model ?? 'gemini-2.5-flash'}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  aiModelConfig: { ...settings.aiModelConfig, model: e.target.value },
                })
              }
              className="bw-input"
            />
          </div>
        </div>
        <button type="submit" className="bw-btn-primary">Save Settings</button>
      </form>
    </div>
  );
}

// PAGE 83 — Admin Profile (/admin/profile)
export function AdminProfilePage() {
  usePageTitle('Admin Profile');
  const { user, refreshAuth } = useAuth();
  const { addToast } = useToast();
  const [name, setName] = useState(user?.name || '');
  const [error, setError] = useState('');

  const save = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.put('/profile', { name });
      await refreshAuth();
      addToast('Admin profile updated', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Admin Profile</h1>
      <ErrorBanner message={error} />
      <form onSubmit={save} className="bw-card-accent p-6 space-y-4">
        <input type="text" value={name} onChange={(e) => setName(e.target.value)} className="bw-input" />
        <input type="email" value={user?.email || ''} disabled className="bw-input bg-slate-50" />
        <button type="submit" className="bw-btn-primary">Update Profile</button>
      </form>
    </div>
  );
}

// PAGE 84 — Maintenance Management (/admin/maintenance)
export function AdminMaintenancePage() {
  usePageTitle('Maintenance Management');
  const { addToast } = useToast();
  const [settings, setSettings] = useState({ maintenanceMode: false, maintenanceMessage: '' });
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/admin/settings')
      .then((res) => {
        if (res.data.data?.settings) setSettings(res.data.data.settings);
      })
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.put('/admin/settings', {
        maintenanceMode: Boolean(settings.maintenanceMode),
        maintenanceMessage: settings.maintenanceMessage,
      });
      addToast('Maintenance settings updated', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Maintenance Mode Control</h1>
      <ErrorBanner message={error} />
      <form onSubmit={save} className="bw-card p-6 space-y-4 text-sm">
        <label className="flex items-center gap-2.5 font-semibold">
          <input
            type="checkbox"
            checked={Boolean(settings.maintenanceMode)}
            onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })}
          />
          Enable Public Maintenance Mode (Admins retain access)
        </label>
        <textarea
          rows={3}
          value={settings.maintenanceMessage || ''}
          onChange={(e) => setSettings({ ...settings, maintenanceMessage: e.target.value })}
          className="bw-input"
        />
        <button type="submit" className="bw-btn-primary">Save Maintenance Config</button>
      </form>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Megaphone, Activity, MessageSquare } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  usePageTitle,
  PortalWelcomeBanner,
  StatTile,
  LoadingSkeleton,
  ErrorBanner,
  StatusBadge,
} from '../../components/common/UI.jsx';
import { formatTimestamp } from '../../utils/aqiHelpers.js';

// PAGE 57 — Staff Dashboard (/staff/dashboard)
export function StaffDashboardPage() {
  usePageTitle('Staff Operations Dashboard');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/staff/dashboard')
      .then((res) => setData(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  if (error) return <ErrorBanner message={error} />;
  if (!data) return <LoadingSkeleton rows={3} />;

  const providerWarnings = [data.providers.cpcb?.configured, data.providers.openaq?.configured].filter(
    (ok) => !ok
  ).length;

  return (
    <div className="space-y-6">
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F8A7B]">
          STAFF WORKSPACE / STAFF DASHBOARD
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F2942]">Staff Dashboard</h1>
        <p className="text-xs sm:text-sm text-slate-600">
          Review assigned work, reported issues, feedback and operational status.
        </p>
      </div>

      <PortalWelcomeBanner
        headingAs="h2"
        variant="staff"
        eyebrow="OPERATIONS OVERVIEW"
        title="Good day, Operations Team"
        subtitle="Review data quality, station reports and content awaiting attention."
        rightBadge="Staff access"
        rightTitle="Role-limited workspace"
      />

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile
          icon={AlertTriangle}
          iconBg="bg-amber-50 text-amber-600"
          topNote="Needs triage"
          value={data.counts.openStationIssuesCount}
          label="Open station issues"
        />
        <StatTile
          icon={Megaphone}
          iconBg="bg-sky-50 text-sky-600"
          topNote="Needs approval"
          value={data.counts.pendingAdvisoriesCount}
          label="Advisories in review"
        />
        <StatTile
          icon={Activity}
          iconBg="bg-rose-50 text-rose-600"
          topNote="Review source status"
          value={providerWarnings}
          label="Unconfigured providers"
        />
        <StatTile
          icon={MessageSquare}
          iconBg="bg-violet-50 text-violet-600"
          topNote="Awaiting response"
          value={data.counts.openFeedbackCount}
          label="Feedback items"
        />
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bw-card-accent p-5 space-y-3">
          <h2 className="font-bold text-base text-[#0F2942]">Priority work queue</h2>
          {(data.stationIssues || []).length === 0 && (data.recentFeedback || []).length === 0 ? (
            <p className="text-xs text-slate-500">No open items in queue.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[520px]">
                <thead className="bg-[#F3FAF8] text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Type</th>
                    <th className="px-3 py-2.5">Item</th>
                    <th className="px-3 py-2.5">Status</th>
                    <th className="px-3 py-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[...(data.stationIssues || []), ...(data.recentFeedback || [])]
                    .slice(0, 6)
                    .map((item) => (
                      <tr key={item._id}>
                        <td className="px-3 py-3 uppercase font-bold text-[#0F8A7B]">
                          {item.type.replace('_', ' ')}
                        </td>
                        <td className="px-3 py-3 font-medium text-[#0F2942] truncate max-w-[260px]">
                          {item.subject || item.stationId || item.message}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge status={item.status} />
                        </td>
                        <td className="px-3 py-3">
                          <Link
                            to={
                              item.type === 'station_issue'
                                ? '/staff/station-issues'
                                : '/staff/feedback'
                            }
                            className="font-semibold text-[#0F8A7B] hover:underline"
                          >
                            Review →
                          </Link>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 space-y-5">
          <div className="bw-card-accent p-5 space-y-3">
            <h2 className="font-bold text-sm text-[#0F2942]">Provider health</h2>
            <div className="text-xs space-y-2.5">
              <div className="flex justify-between items-center">
                <span className="font-medium">CPCB / data.gov.in</span>
                <StatusBadge status={data.providers.cpcb?.configured ? 'active' : 'not_configured'} />
              </div>
              <div className="flex justify-between items-center">
                <span className="font-medium">OpenAQ v3</span>
                <StatusBadge status={data.providers.openaq?.configured ? 'active' : 'not_configured'} />
              </div>
            </div>
          </div>

          <div className="bw-card-accent p-5 space-y-3">
            <h2 className="font-bold text-sm text-[#0F2942]">Quick actions</h2>
            <div className="flex flex-wrap gap-2">
              <Link to="/staff/station-issues" className="bw-btn-primary py-2 px-4 text-xs">
                Review station issues
              </Link>
              <Link to="/staff/feedback" className="bw-btn-secondary py-2 px-4 text-xs">
                Open feedback
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// PAGE 58 — Source Monitoring (/staff/providers)
export function StaffProvidersPage() {
  usePageTitle('Source Monitoring');
  const [providers, setProviders] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/staff/providers')
      .then((res) => setProviders(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  if (error) return <ErrorBanner message={error} />;
  if (!providers) return <LoadingSkeleton rows={2} />;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Data Provider Status (Keys Hidden)</h1>
      <div className="grid md:grid-cols-3 gap-4">
        {Object.values(providers).map((p) => (
          <div key={p.provider} className="bw-card-accent p-5 space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <strong className="text-sm text-[#0F2942]">{p.label}</strong>
              <StatusBadge status={p.configured ? 'active' : 'disabled'} />
            </div>
            <div>Total Requests: {p.totalRequests ?? 0}</div>
            <div>Failed Requests: {p.failedRequests ?? 0}</div>
            <div>Last Success: {p.lastSuccessAt ? formatTimestamp(p.lastSuccessAt) : 'None yet'}</div>
            {p.lastError && <div className="text-rose-600">Last Error: {p.lastError}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

function StaffIssueFeedbackList({ typeFilter, heading }) {
  usePageTitle(heading);
  const { addToast } = useToast();
  const [items, setItems] = useState([]);
  const [notes, setNotes] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    api
      .get('/staff/feedback', { params: typeFilter ? { type: typeFilter } : {} })
      .then((res) => setItems(res.data.data?.items || []))
      .catch((err) => setError(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [typeFilter]);

  const updateItem = async (id, status) => {
    try {
      await api.put(`/staff/feedback/${id}`, { status, resolutionNotes: notes[id] || '' });
      addToast(`Marked as ${status}`, 'success');
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">{heading}</h1>
      <ErrorBanner message={error} />
      {loading ? (
        <LoadingSkeleton rows={2} />
      ) : items.length === 0 ? (
        <p className="text-sm text-slate-500">No items found in this queue.</p>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item._id} className="bw-card-accent p-5 space-y-3 text-sm">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <span className="text-xs font-bold uppercase text-[#0F8A7B]">
                    {item.type} · {item.category}
                  </span>
                  <h2 className="font-bold text-[#0F2942]">{item.subject || item.stationId || 'Submission'}</h2>
                </div>
                <StatusBadge status={item.status} />
              </div>
              <p className="text-slate-700">{item.message}</p>
              <div className="flex flex-wrap gap-2 items-center">
                <input
                  type="text"
                  placeholder="Staff resolution comment..."
                  value={notes[item._id] ?? item.resolutionNotes ?? ''}
                  onChange={(e) => setNotes({ ...notes, [item._id]: e.target.value })}
                  className="bw-input flex-1 min-w-[200px] py-1.5 text-xs"
                />
                <button type="button" onClick={() => updateItem(item._id, 'in_review')} className="bw-btn-secondary py-1.5 px-3 text-xs">
                  In Review
                </button>
                <button type="button" onClick={() => updateItem(item._id, 'resolved')} className="bw-btn-primary py-1.5 px-3 text-xs">
                  Resolve
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// PAGE 59 — Station Issue Review (/staff/station-issues)
export function StaffStationIssuesPage() {
  return <StaffIssueFeedbackList typeFilter="station_issue" heading="Station Issue Review" />;
}

// PAGE 60 — Advisory Management (/staff/advisories)
export function StaffAdvisoriesPage() {
  usePageTitle('Staff Advisory Management');
  const { addToast } = useToast();
  const [advisories, setAdvisories] = useState([]);
  const [form, setForm] = useState({
    title: '',
    description: '',
    locationScope: 'Delhi NCR',
    severity: 'moderate',
    sourceReference: '',
  });
  const [error, setError] = useState('');

  const load = () => {
    api
      .get('/staff/advisories')
      .then((res) => setAdvisories(res.data.data?.advisories || []))
      .catch((err) => setError(getApiErrorMessage(err)));
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/staff/advisories', { ...form, reviewStatus: 'pending_review' });
      setForm({ title: '', description: '', locationScope: 'Delhi NCR', severity: 'moderate', sourceReference: '' });
      addToast('Advisory submitted for Admin approval', 'success');
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Advisory Management</h1>
      <ErrorBanner message={error} />
      <form onSubmit={submit} className="bw-card-accent p-6 space-y-4">
        <h2 className="font-bold text-[#0F2942]">Draft Informational Advisory (Requires Admin Approval)</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          <input
            type="text"
            required
            placeholder="Advisory Title"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="bw-input"
          />
          <input
            type="text"
            required
            placeholder="Location Scope (e.g., Delhi, National)"
            value={form.locationScope}
            onChange={(e) => setForm({ ...form, locationScope: e.target.value })}
            className="bw-input"
          />
          <select
            value={form.severity}
            onChange={(e) => setForm({ ...form, severity: e.target.value })}
            className="bw-input"
          >
            <option value="info">Info</option>
            <option value="moderate">Moderate</option>
            <option value="high">High</option>
            <option value="critical">Critical</option>
          </select>
          <input
            type="text"
            required
            placeholder="Verified Source Reference (e.g., CPCB Bulletin URL)"
            value={form.sourceReference}
            onChange={(e) => setForm({ ...form, sourceReference: e.target.value })}
            className="bw-input"
          />
        </div>
        <textarea
          rows={3}
          required
          placeholder="Advisory description..."
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          className="bw-input"
        />
        <button type="submit" className="bw-btn-primary">
          Submit for Approval
        </button>
      </form>

      <div className="space-y-2.5">
        {advisories.map((a) => (
          <div key={a._id} className="bw-card p-4 flex flex-wrap justify-between gap-4 text-sm">
            <div>
              <div className="font-bold text-[#0F2942]">{a.title}</div>
              <div className="text-xs text-slate-500">
                {a.locationScope} · Source: {a.sourceReference}
              </div>
            </div>
            <StatusBadge status={a.reviewStatus} />
          </div>
        ))}
      </div>
    </div>
  );
}

// PAGE 61 — Feedback Management (/staff/feedback)
export function StaffFeedbackPage() {
  return <StaffIssueFeedbackList typeFilter="feedback" heading="Feedback Management" />;
}

// PAGE 62 — Content Management (/staff/content)
export function StaffContentPage() {
  usePageTitle('Content Management');
  const { addToast } = useToast();
  const [pages, setPages] = useState([]);
  const [form, setForm] = useState({ slug: '', title: '', summary: '', body: '' });
  const [error, setError] = useState('');

  const load = () => {
    api
      .get('/staff/content')
      .then((res) => setPages(res.data.data?.pages || []))
      .catch((err) => setError(getApiErrorMessage(err)));
  };

  useEffect(() => {
    load();
  }, []);

  const save = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.put('/staff/content', { ...form, status: 'pending_approval' });
      setForm({ slug: '', title: '', summary: '', body: '' });
      addToast('Content update logged for approval', 'success');
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Educational Content Management</h1>
      <ErrorBanner message={error} />
      <form onSubmit={save} className="bw-card-accent p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <input
            type="text"
            required
            placeholder="Slug (e.g., winter-smog-note)"
            value={form.slug}
            onChange={(e) => setForm({ ...form, slug: e.target.value })}
            className="bw-input"
          />
          <input
            type="text"
            required
            placeholder="Title"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="bw-input"
          />
        </div>
        <input
          type="text"
          placeholder="Summary"
          value={form.summary}
          onChange={(e) => setForm({ ...form, summary: e.target.value })}
          className="bw-input"
        />
        <textarea
          rows={4}
          required
          placeholder="Educational content body..."
          value={form.body}
          onChange={(e) => setForm({ ...form, body: e.target.value })}
          className="bw-input"
        />
        <button type="submit" className="bw-btn-primary">
          Save Content Draft
        </button>
      </form>

      <div className="space-y-2.5">
        {pages.map((p) => (
          <div key={p._id} className="bw-card p-4 flex flex-wrap justify-between gap-4 text-sm">
            <div>
              <div className="font-bold text-[#0F2942]">{p.title}</div>
              <div className="text-xs text-slate-500">/{p.slug} — {p.summary}</div>
            </div>
            <StatusBadge status={p.status} />
          </div>
        ))}
      </div>
    </div>
  );
}

// PAGE 63 — Staff Profile (/staff/profile)
export function StaffProfilePage() {
  usePageTitle('Staff Profile');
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
      addToast('Staff profile updated', 'success');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="max-w-xl space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Staff Profile</h1>
      <ErrorBanner message={error} />
      <form onSubmit={save} className="bw-card-accent p-6 space-y-4">
        <div>
          <label htmlFor="staff-profile-name" className="bw-label">Name</label>
          <input id="staff-profile-name" type="text" value={name} onChange={(e) => setName(e.target.value)} className="bw-input" />
        </div>
        <div>
          <label htmlFor="staff-profile-email" className="bw-label">Email</label>
          <input id="staff-profile-email" type="email" value={user?.email || ''} disabled className="bw-input bg-slate-50" />
        </div>
        <div>
          <div className="bw-label">Assigned Permissions</div>
          <div className="text-xs text-slate-600">{(user?.permissions || []).join(', ') || 'Standard staff permissions'}</div>
        </div>
        <button type="submit" className="bw-btn-primary">
          Save Changes
        </button>
      </form>
    </div>
  );
}

// PAGE 64 — Staff Activity (/staff/activity)
export function StaffActivityPage() {
  usePageTitle('Staff Operational Activity');
  const [logs, setLogs] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/staff/activity')
      .then((res) => setLogs(res.data.data?.logs || []))
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">My Operational Activity</h1>
      <ErrorBanner message={error} />
      <div className="bw-card overflow-x-auto">
        <table className="w-full text-left text-xs min-w-[480px]">
          <thead className="bg-[#F3FAF8] uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Action</th>
              <th className="px-4 py-3">Resource</th>
              <th className="px-4 py-3">Result</th>
              <th className="px-4 py-3">Timestamp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((l) => (
              <tr key={l._id}>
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

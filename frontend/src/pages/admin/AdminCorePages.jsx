import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Users, Sparkles, BadgeIndianRupee, Activity } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useToast } from '../../context/ToastContext.jsx';
import {
  usePageTitle,
  PortalWelcomeBanner,
  StatTile,
  LoadingSkeleton,
  ErrorBanner,
  StatusBadge,
} from '../../components/common/UI.jsx';
import { formatInrFromPaise, formatTimestamp } from '../../utils/aqiHelpers.js';

// PAGE 65 — Admin Dashboard (/admin/dashboard)
export function AdminDashboardPage() {
  usePageTitle('Admin Dashboard');
  const [data, setData] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.get('/admin/dashboard'), api.get('/admin/audit-logs?limit=6')])
      .then(([dashRes, logRes]) => {
        setData(dashRes.data.data);
        setAuditLogs(logRes.data.data?.logs || []);
      })
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  if (error) return <ErrorBanner message={error} />;
  if (!data) return <LoadingSkeleton rows={3} />;

  return (
    <div className="space-y-6">
      <div>
        <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F8A7B]">
          ADMIN WORKSPACE / ADMIN DASHBOARD
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F2942]">Admin Dashboard</h1>
        <p className="text-xs sm:text-sm text-slate-600">
          A consolidated view of accounts, integrations, memberships and system activity.
        </p>
      </div>

      <PortalWelcomeBanner
        variant="admin"
        eyebrow="PLATFORM CONTROL CENTRE"
        title="Good day, Administrator"
        subtitle="Monitor platform operations, access, data providers and commerce from one workspace."
        rightBadge="Secure admin area"
        rightTitle="Privileged actions are audited"
      />

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatTile
          icon={Users}
          iconBg="bg-sky-50 text-sky-600"
          topNote={`Active: ${data.stats.activeUsers} · Staff: ${data.stats.staffCount}`}
          value={data.stats.totalUsers}
          label="Registered users"
        />
        <StatTile
          icon={Sparkles}
          iconBg="bg-emerald-50 text-emerald-700"
          topNote="Verified entitlements"
          value={data.stats.premiumMemberships}
          label="Premium members"
        />
        <StatTile
          icon={BadgeIndianRupee}
          iconBg="bg-violet-50 text-violet-600"
          topNote="Gateway reconciliation"
          value={data.recentTransactions?.length || 0}
          label="Recent payments"
        />
        <StatTile
          icon={Activity}
          iconBg="bg-amber-50 text-amber-600"
          topNote={`Failed API: ${data.stats.failedApiRequests}`}
          value={data.stats.stationCount}
          label="Synced monitoring stations"
        />
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bw-card-accent p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-bold text-base text-[#0F2942]">Recent administrative events</h2>
            <Link to="/admin/audit-logs" className="text-xs font-semibold text-[#0F8A7B] hover:underline">
              All logs →
            </Link>
          </div>
          {auditLogs.length === 0 ? (
            <p className="text-xs text-slate-500">No audit events recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F3FAF8] text-slate-500 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Actor</th>
                    <th className="px-3 py-2.5">Action</th>
                    <th className="px-3 py-2.5">Resource</th>
                    <th className="px-3 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((l) => (
                    <tr key={l._id}>
                      <td className="px-3 py-2.5 font-semibold text-[#0F2942]">{l.actorEmail}</td>
                      <td className="px-3 py-2.5">{l.action}</td>
                      <td className="px-3 py-2.5">{l.resource}</td>
                      <td className="px-3 py-2.5"><StatusBadge status={l.result} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 space-y-5">
          <div className="bw-card-accent p-5 space-y-3">
            <h2 className="font-bold text-sm text-[#0F2942]">Platform health</h2>
            <div className="text-xs space-y-2.5">
              <div className="flex justify-between items-center">
                <span>Database</span>
                <StatusBadge status={data.health.database} />
              </div>
              <div className="flex justify-between items-center">
                <span>CPCB provider</span>
                <StatusBadge status={data.health.cpcb?.configured ? 'active' : 'not_configured'} />
              </div>
              <div className="flex justify-between items-center">
                <span>OpenAQ provider</span>
                <StatusBadge status={data.health.openaq?.configured ? 'active' : 'not_configured'} />
              </div>
              <div className="flex justify-between items-center">
                <span>Payment gateway</span>
                <StatusBadge
                  status={
                    data.health.razorpay?.configured
                      ? data.health.razorpay.mode === 'live'
                        ? 'live_mode'
                        : 'test_mode'
                      : data.health.razorpayConfigured
                        ? 'active'
                        : 'test_setup'
                  }
                />
              </div>
            </div>
          </div>

          <div className="bw-card-accent p-5 space-y-3">
            <h2 className="font-bold text-sm text-[#0F2942]">Quick controls</h2>
            <div className="flex flex-wrap gap-2">
              <Link to="/admin/users" className="bw-btn-primary py-2 px-4 text-xs">
                Manage users
              </Link>
              <Link to="/admin/payments" className="bw-btn-secondary py-2 px-4 text-xs">
                Review transactions
              </Link>
              <Link to="/admin/settings" className="bw-btn-secondary py-2 px-4 text-xs">
                System settings
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// PAGE 66 — User Management (/admin/users)
export function AdminUsersPage() {
  usePageTitle('User Management');
  const { addToast } = useToast();
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = () => {
    setLoading(true);
    setError('');
    api
      .get('/admin/users', { params: { search } })
      .then((res) => setUsers(res.data.data?.users || []))
      .catch((err) => setError(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const toggleStatus = async (u) => {
    setError('');
    try {
      const next = u.status === 'active' ? 'disabled' : 'active';
      await api.put(`/admin/users/${u._id}`, { status: next });
      addToast(`User marked ${next}`, 'info');
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">User Management</h1>
      <ErrorBanner message={error} onRetry={load} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          load();
        }}
        className="flex flex-wrap gap-2"
      >
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name or email..."
          className="bw-input max-w-sm rounded-full"
        />
        <button type="submit" className="bw-btn-primary">Search</button>
      </form>
      {loading ? (
        <LoadingSkeleton rows={2} />
      ) : (
        <div className="bw-card overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[540px]">
            <thead className="bg-[#F3FAF8] uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u._id}>
                  <td className="px-4 py-3 font-semibold text-[#0F2942]">{u.name}</td>
                  <td className="px-4 py-3">{u.email}</td>
                  <td className="px-4 py-3 uppercase">{u.role}</td>
                  <td className="px-4 py-3"><StatusBadge status={u.status} /></td>
                  <td className="px-4 py-3 space-x-3">
                    <Link to={`/admin/users/${u._id}`} className="text-[#0F8A7B] font-semibold hover:underline">
                      View
                    </Link>
                    <button
                      type="button"
                      onClick={() => toggleStatus(u)}
                      className="text-slate-600 font-semibold hover:underline"
                    >
                      {u.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// PAGE 67 — User Details (/admin/users/:id)
export function AdminUserDetailsPage() {
  const { id } = useParams();
  usePageTitle('User Account Details');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get(`/admin/users/${id}`)
      .then((res) => setData(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err)));
  }, [id]);

  if (error) return <ErrorBanner message={error} />;
  if (!data) return <LoadingSkeleton rows={2} />;
  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">User Details: {data.user.name}</h1>
      <div className="bw-card-accent p-6 text-sm space-y-2">
        <div><strong>Email:</strong> {data.user.email}</div>
        <div><strong>Role:</strong> {data.user.role}</div>
        <div><strong>Status:</strong> <StatusBadge status={data.user.status} /></div>
        <div><strong>Registered:</strong> {formatTimestamp(data.user.createdAt)}</div>
      </div>
      <div className="bw-card p-6 space-y-2 text-xs">
        <h2 className="font-bold text-sm text-[#0F2942]">Subscriptions ({data.subscriptions.length})</h2>
        {data.subscriptions.length === 0 ? (
          <p className="text-slate-500">No paid subscriptions recorded.</p>
        ) : (
          data.subscriptions.map((s) => (
            <div key={s._id} className="flex justify-between border-b border-slate-100 pb-2">
              <span>{s.planId?.name} ({s.billingInterval})</span>
              <StatusBadge status={s.status} />
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// PAGE 68 — Staff Management (/admin/staff)
export function AdminStaffPage() {
  usePageTitle('Staff Management');
  const { addToast } = useToast();
  const [staff, setStaff] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');

  const load = () => {
    api
      .get('/admin/staff')
      .then((res) => setStaff(res.data.data?.staff || []))
      .catch((err) => setError(getApiErrorMessage(err)));
  };

  useEffect(() => {
    load();
  }, []);

  const create = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/admin/staff', {
        ...form,
        permissions: ['review_issues', 'manage_feedback', 'draft_advisories'],
      });
      setForm({ name: '', email: '', password: '' });
      addToast('Staff account created', 'success');
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const toggleStaff = async (s) => {
    try {
      await api.put(`/admin/staff/${s._id}`, { status: s.status === 'active' ? 'disabled' : 'active' });
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Staff Management</h1>
      <ErrorBanner message={error} />
      <form onSubmit={create} className="bw-card-accent p-5 grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
        <input
          type="text"
          required
          placeholder="Staff Name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className="bw-input"
        />
        <input
          type="email"
          required
          placeholder="Staff Email"
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          className="bw-input"
        />
        <input
          type="password"
          required
          placeholder="Temp Password (8+ chars, Aa1)"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          className="bw-input"
        />
        <button type="submit" className="bw-btn-primary">Create Staff Account</button>
      </form>

      <div className="bw-card overflow-x-auto">
        <table className="w-full text-left text-xs min-w-[540px]">
          <thead className="bg-[#F3FAF8] uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Email</th>
              <th className="px-4 py-3">Permissions</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {staff.map((s) => (
              <tr key={s._id}>
                <td className="px-4 py-3 font-semibold text-[#0F2942]">{s.name}</td>
                <td className="px-4 py-3">{s.email}</td>
                <td className="px-4 py-3">{(s.permissions || []).join(', ')}</td>
                <td className="px-4 py-3"><StatusBadge status={s.status} /></td>
                <td className="px-4 py-3">
                  <button type="button" onClick={() => toggleStaff(s)} className="text-[#0F8A7B] font-semibold">
                    {s.status === 'active' ? 'Deactivate' : 'Activate'}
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

// PAGE 69 — Role & Permission Management (/admin/roles)
export function AdminRolesPage() {
  usePageTitle('Role & Permission Definitions');
  const definitions = [
    { role: 'user', perms: ['view_public_aqi', 'manage_own_locations', 'manage_own_family', 'use_ai_copilot', 'checkout_membership'] },
    { role: 'staff', perms: ['review_issues', 'manage_feedback', 'draft_advisories', 'draft_content', 'monitor_providers'] },
    { role: 'admin', perms: ['full_user_management', 'create_staff', 'approve_advisories', 'manage_plans', 'process_refunds', 'system_settings', 'audit_logs'] },
  ];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Roles & Explicit Permissions</h1>
      <p className="text-sm text-slate-600">
        Privilege escalation is enforced server-side: public users cannot assign themselves staff or admin roles.
      </p>
      <div className="grid md:grid-cols-3 gap-4">
        {definitions.map((d) => (
          <div key={d.role} className="bw-card-accent p-5 space-y-2">
            <h2 className="font-bold uppercase text-[#0F8A7B] text-sm">{d.role}</h2>
            <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1">
              {d.perms.map((p) => <li key={p}>{p}</li>)}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

// PAGE 70 — Subscription Management (/admin/subscriptions)
export function AdminSubscriptionsPage() {
  usePageTitle('Admin Subscriptions');
  const [subs, setSubs] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/admin/subscriptions')
      .then((res) => setSubs(res.data.data?.subscriptions || []))
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">All Memberships & Subscriptions</h1>
      <ErrorBanner message={error} />
      <div className="bw-card overflow-x-auto">
        <table className="w-full text-left text-xs min-w-[540px]">
          <thead className="bg-[#F3FAF8] uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Plan</th>
              <th className="px-4 py-3">Interval</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Period End</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {subs.map((s) => (
              <tr key={s._id}>
                <td className="px-4 py-3">{s.userId?.email}</td>
                <td className="px-4 py-3 font-semibold">{s.planId?.name}</td>
                <td className="px-4 py-3 uppercase">{s.billingInterval}</td>
                <td className="px-4 py-3"><StatusBadge status={s.status} /></td>
                <td className="px-4 py-3">{formatTimestamp(s.currentPeriodEnd)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// PAGE 71 — Plan Management (/admin/plans)
export function AdminPlansPage() {
  usePageTitle('Plan Management');
  const { addToast } = useToast();
  const [plans, setPlans] = useState([]);
  const [error, setError] = useState('');

  const load = () => {
    api
      .get('/admin/plans')
      .then((res) => setPlans(res.data.data?.plans || []))
      .catch((err) => setError(getApiErrorMessage(err)));
  };

  useEffect(() => {
    load();
  }, []);

  const updatePrice = async (plan, newPaise) => {
    setError('');
    try {
      await api.put(`/admin/plans/${plan._id}`, { ...plan, amountPaise: Number(newPaise) });
      addToast(`Updated ${plan.name} price for future orders`, 'success');
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Membership Plans</h1>
      <p className="text-xs text-slate-600">
        Price updates apply only to newly created orders; existing orders preserve their immutable snapshot.
      </p>
      <ErrorBanner message={error} />
      <div className="grid md:grid-cols-2 gap-4">
        {plans.map((p) => (
          <div key={p._id} className="bw-card-accent p-5 space-y-3 text-sm">
            <div className="flex justify-between">
              <strong className="text-[#0F2942]">{p.name}</strong>
              <StatusBadge status={p.isActive ? 'active' : 'disabled'} />
            </div>
            <div className="text-xs text-slate-500">Slug: {p.slug} · Tier: {p.tier}</div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs">Amount (Paise):</span>
              <input
                type="number"
                defaultValue={p.amountPaise}
                onBlur={(e) => {
                  if (Number(e.target.value) !== p.amountPaise) {
                    updatePrice(p, e.target.value);
                  }
                }}
                className="bw-input w-32 py-1 text-xs"
              />
              <span className="text-xs font-semibold text-[#0F8A7B]">{formatInrFromPaise(p.amountPaise)}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// PAGE 72 — Payment Management (/admin/payments)
export function AdminPaymentsPage() {
  usePageTitle('Admin Payment Ledger');
  const [payments, setPayments] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/admin/payments')
      .then((res) => setPayments(res.data.data?.payments || []))
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Payment Transactions</h1>
      <ErrorBanner message={error} />
      <div className="bw-card overflow-x-auto">
        <table className="w-full text-left text-xs min-w-[600px]">
          <thead className="bg-[#F3FAF8] uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">User</th>
              <th className="px-4 py-3">Order Ref</th>
              <th className="px-4 py-3">Gateway Payment ID</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Method / Mode</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {payments.map((p) => (
              <tr key={p._id}>
                <td className="px-4 py-3">{p.userId?.email}</td>
                <td className="px-4 py-3 font-mono">{p.orderId?.internalOrderId || '—'}</td>
                <td className="px-4 py-3 font-mono">{p.razorpayPaymentId || '—'}</td>
                <td className="px-4 py-3">{formatInrFromPaise(p.amountPaise)}</td>
                <td className="px-4 py-3 uppercase">
                  {p.paymentMethodType || 'razorpay'}
                  {p.gatewayMode ? ` (${p.gatewayMode})` : ''}
                </td>
                <td className="px-4 py-3"><StatusBadge status={p.paymentStatus} /></td>
                <td className="px-4 py-3">{formatTimestamp(p.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// PAGE 73 — Refund Management (/admin/refunds)
export function AdminRefundsPage() {
  usePageTitle('Admin Refund Management');
  const { addToast } = useToast();
  const [refunds, setRefunds] = useState([]);
  const [error, setError] = useState('');

  const load = () => {
    api
      .get('/admin/refunds')
      .then((res) => setRefunds(res.data.data?.refunds || []))
      .catch((err) => setError(getApiErrorMessage(err)));
  };

  useEffect(() => {
    load();
  }, []);

  const handleAction = async (id, action) => {
    setError('');
    if (
      action === 'approve_and_refund' &&
      !window.confirm('Confirm initiating refund processing? Live gateway refunds cannot be undone.')
    ) {
      return;
    }
    try {
      const res = await api.post(`/admin/refunds/${id}/process`, {
        action,
        confirmGatewayRefund: action === 'approve_and_refund',
      });
      if (action === 'reject') {
        addToast('Refund rejected', 'info');
      } else if (res.data?.pending) {
        addToast('Gateway refund initiated — awaiting Razorpay confirmation.', 'info');
      } else if (res.data?.simulated) {
        addToast('Simulated refund marked in sandbox mode.', 'info');
      } else {
        addToast('Gateway refund confirmed and processed', 'success');
      }
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const reconcileRefund = async (id) => {
    setError('');
    try {
      const res = await api.post(`/admin/refunds/${id}/reconcile`);
      addToast(`Gateway refund status: ${res.data?.data?.refund?.status || 'checked'}`, 'info');
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Refund Requests</h1>
      <ErrorBanner message={error} />
      <div className="space-y-3">
        {refunds.length === 0 ? (
          <p className="text-sm text-slate-500">No refund requests found.</p>
        ) : (
          refunds.map((r) => (
            <div key={r._id} className="bw-card-accent p-5 flex flex-wrap items-center justify-between gap-4 text-sm">
              <div>
                <div className="font-bold text-[#0F2942]">
                  {r.userId?.email} · {formatInrFromPaise(r.amountPaise)} ({r.refundType || 'full'})
                </div>
                <div className="text-xs text-slate-600">{r.reason}</div>
                <div className="text-[11px] text-slate-500 mt-1">
                  Gateway: {r.gatewayStatus || 'not_initiated'}
                  {r.razorpayRefundId ? ` · Ref: ${r.razorpayRefundId}` : ''}
                  {r.isSimulated ? ' · Simulated (non-production)' : ''}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={r.status} />
                {r.status === 'requested' && (
                  <>
                    <button
                      type="button"
                      onClick={() => handleAction(r._id, 'approve_and_refund')}
                      className="bw-btn-primary py-1.5 px-3 text-xs"
                    >
                      Approve & Refund
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAction(r._id, 'reject')}
                      className="bw-btn-danger py-1.5 px-3 text-xs"
                    >
                      Reject
                    </button>
                  </>
                )}
                {r.status === 'approved' && r.gatewayStatus === 'pending' && r.razorpayRefundId && (
                  <button
                    type="button"
                    onClick={() => reconcileRefund(r._id)}
                    className="bw-btn-secondary py-1.5 px-3 text-xs"
                  >
                    Reconcile Gateway Status
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

// PAGE 74 — Invoice Management (/admin/invoices)
export function AdminInvoicesPage() {
  usePageTitle('Admin Invoices & Receipts');
  const [invoices, setInvoices] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/admin/invoices')
      .then((res) => setInvoices(res.data.data?.invoices || []))
      .catch((err) => setError(getApiErrorMessage(err)));
  }, []);

  const downloadPdf = async (inv) => {
    try {
      const res = await api.get(`/invoices/${inv._id}/download`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${inv.invoiceNumber}.pdf`;
      a.click();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Invoices & Payment Receipts</h1>
      <ErrorBanner message={error} />
      <div className="bw-card overflow-x-auto">
        <table className="w-full text-left text-xs min-w-[540px]">
          <thead className="bg-[#F3FAF8] uppercase text-slate-600">
            <tr>
              <th className="px-4 py-3">Number</th>
              <th className="px-4 py-3">Customer</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Amount</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">PDF</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {invoices.map((i) => (
              <tr key={i._id}>
                <td className="px-4 py-3 font-mono font-semibold">{i.invoiceNumber}</td>
                <td className="px-4 py-3">{i.userId?.email}</td>
                <td className="px-4 py-3">{i.documentType}</td>
                <td className="px-4 py-3">{formatInrFromPaise(i.amountPaise)}</td>
                <td className="px-4 py-3"><StatusBadge status={i.invoiceStatus} /></td>
                <td className="px-4 py-3">
                  <button type="button" onClick={() => downloadPdf(i)} className="text-[#0F8A7B] font-semibold hover:underline">
                    Download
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

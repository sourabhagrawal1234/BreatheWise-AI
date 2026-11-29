import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Download, Search } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  usePageTitle,
  LoadingSkeleton,
  ErrorBanner,
  EmptyState,
  StatusBadge,
} from '../../components/common/UI.jsx';
import { formatInrFromPaise, formatTimestamp } from '../../utils/aqiHelpers.js';
import { downloadBlobFile } from '../../utils/download.js';

// PAGE 50 — Payment History (/dashboard/payments)
export function PaymentHistoryPage() {
  usePageTitle('Payment History');
  const [payments, setPayments] = useState([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/payments/history')
      .then((res) => setPayments(res.data.data?.payments || []))
      .catch((err) => setError(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  const filtered = payments.filter((p) => {
    const matchesStatus = statusFilter === 'all' || p.paymentStatus === statusFilter;
    const text = `${p.razorpayPaymentId || ''} ${p.orderId?.internalOrderId || ''} ${
      p.orderId?.planSnapshot?.name || ''
    }`.toLowerCase();
    const matchesSearch = !search || text.includes(search.toLowerCase());
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Payment History</h1>
      <ErrorBanner message={error} />
      <div className="bw-card p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order ID, payment ID, plan..."
            className="bw-input pl-10 rounded-full"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bw-input w-full sm:w-44 rounded-full"
        >
          <option value="all">All Statuses</option>
          <option value="captured">Captured</option>
          <option value="failed">Failed</option>
          <option value="refunded">Refunded</option>
        </select>
      </div>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No transactions found"
          description="Paid membership transactions and receipts will appear here."
          action={
            <Link to="/pricing" className="bw-btn-primary">
              View Plans
            </Link>
          }
        />
      ) : (
        <div className="bw-card overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[680px]">
            <thead className="bg-[#F3FAF8] text-slate-600 uppercase">
              <tr>
                <th className="px-4 py-3">Order Ref</th>
                <th className="px-4 py-3">Payment ID</th>
                <th className="px-4 py-3">Plan</th>
                <th className="px-4 py-3">Amount</th>
                <th className="px-4 py-3">Method</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((p) => (
                <tr key={p._id}>
                  <td className="px-4 py-3 font-mono">{p.orderId?.internalOrderId || '—'}</td>
                  <td className="px-4 py-3 font-mono">{p.razorpayPaymentId || '—'}</td>
                  <td className="px-4 py-3 font-semibold">{p.orderId?.planSnapshot?.name || 'Plan'}</td>
                  <td className="px-4 py-3">{formatInrFromPaise(p.amountPaise)}</td>
                  <td className="px-4 py-3 uppercase">{p.paymentMethodType}</td>
                  <td className="px-4 py-3"><StatusBadge status={p.paymentStatus} /></td>
                  <td className="px-4 py-3">{formatTimestamp(p.createdAt)}</td>
                  <td className="px-4 py-3 space-x-2">
                    {p.invoice && (
                      <Link to={`/dashboard/invoices/${p.invoice._id}`} className="text-[#0F8A7B] font-semibold hover:underline">
                        Receipt
                      </Link>
                    )}
                    {p.refund && (
                      <Link to={`/dashboard/refunds/${p.refund._id}`} className="text-amber-700 font-semibold hover:underline">
                        Refund
                      </Link>
                    )}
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

// PAGE 51 — Subscription Management (/dashboard/subscription)
export function SubscriptionManagementPage() {
  usePageTitle('Subscription Management');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/subscriptions/current')
      .then((res) => setData(res.data.data))
      .catch((err) => setError(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton rows={2} />;
  if (error) return <ErrorBanner message={error} />;

  const ents = data?.entitlements;
  const sub = data?.subscription;

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Subscription Management</h1>
      <div className="bw-card-accent p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-bold uppercase text-[#0F8A7B]">Current Membership</div>
            <h2 className="text-xl font-extrabold text-[#0F2942]">{ents?.planName || 'Free Plan'}</h2>
          </div>
          <StatusBadge status={ents?.status || 'active'} />
        </div>
        <div className="grid sm:grid-cols-3 gap-4 text-xs text-slate-600 border-t border-slate-100 pt-4">
          <div>
            <div>Billing Interval</div>
            <strong className="text-[#0F2942] uppercase">{ents?.billingInterval || 'free'}</strong>
          </div>
          <div>
            <div>Current Period End</div>
            <strong className="text-[#0F2942]">
              {ents?.currentPeriodEnd ? formatTimestamp(ents.currentPeriodEnd) : 'No expiry (Free)'}
            </strong>
          </div>
          <div>
            <div>Recurring Auto-Renew</div>
            <strong className="text-[#0F2942]">
              {data?.recurringBillingConfigured && sub?.autoRenew ? 'Enabled' : 'Not configured / Manual renewal'}
            </strong>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link to="/pricing" className="bw-btn-primary text-xs">
            Compare / Upgrade Plan
          </Link>
          {sub && sub.status === 'active' && (
            <Link to="/dashboard/cancel-subscription" className="bw-btn-secondary text-xs text-rose-700">
              Cancel Subscription
            </Link>
          )}
          <Link to="/dashboard/payments" className="bw-btn-secondary text-xs">
            View Payment History
          </Link>
        </div>
      </div>
    </div>
  );
}

// PAGE 52 — Invoice Details (/dashboard/invoices/:id)
export function InvoiceDetailsPage() {
  const { id } = useParams();
  usePageTitle('Invoice / Payment Receipt');
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get(`/invoices/${id}`)
      .then((res) => setInvoice(res.data.data?.invoice))
      .catch((err) => setError(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [id]);

  const downloadPdf = async () => {
    try {
      const res = await api.get(`/invoices/${id}/download`, { responseType: 'blob' });
      downloadBlobFile(res.data, `${invoice?.invoiceNumber || 'receipt'}.pdf`);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  if (loading) return <LoadingSkeleton rows={2} />;
  if (error) return <ErrorBanner message={error} />;
  if (!invoice) return null;

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-extrabold text-[#0F2942]">
          {invoice.documentType === 'tax_invoice' ? 'Tax Invoice' : 'Payment Receipt'}
        </h1>
        <button type="button" onClick={downloadPdf} className="bw-btn-primary text-xs">
          <Download className="h-4 w-4" />
          Download PDF
        </button>
      </div>
      <div className="bw-card-accent p-6 space-y-4 text-sm">
        <div className="flex flex-wrap justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <div className="font-bold text-[#0F2942]">{invoice.billingDetails?.merchantName}</div>
            {invoice.billingDetails?.merchantGstin && (
              <div className="text-xs text-slate-500">GSTIN: {invoice.billingDetails.merchantGstin}</div>
            )}
          </div>
          <div className="sm:text-right">
            <div className="font-mono font-bold">{invoice.invoiceNumber}</div>
            <div className="text-xs text-slate-500">{formatTimestamp(invoice.generatedAt)}</div>
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-xs text-slate-500">Billed To</div>
          <div className="font-semibold">{invoice.billingDetails?.customerName}</div>
          <div className="text-xs text-slate-600">{invoice.billingDetails?.customerEmail}</div>
        </div>
        <div className="rounded-xl bg-[#F4FBFB] border border-teal-100 p-4 space-y-1.5">
          <div className="flex justify-between">
            <span>{invoice.billingDetails?.planName}</span>
            <strong>{formatInrFromPaise(invoice.amountPaise)}</strong>
          </div>
          <div className="text-xs text-slate-500">{invoice.taxDetails?.note}</div>
        </div>
      </div>
    </div>
  );
}

// PAGE 53 — Refund Request (/dashboard/refunds)
export function RefundRequestPage() {
  usePageTitle('Refund Requests');
  const { addToast } = useToast();
  const [payments, setPayments] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [paymentId, setPaymentId] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [pRes, rRes] = await Promise.all([api.get('/payments/history'), api.get('/refunds')]);
      const captured = (pRes.data.data?.payments || []).filter((p) =>
        ['captured', 'partially_refunded'].includes(p.paymentStatus)
      );
      setPayments(captured);
      if (captured[0]) setPaymentId(captured[0]._id);
      setRefunds(rRes.data.data?.refunds || []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      await api.post('/refunds/request', { paymentId, reason });
      setReason('');
      addToast('Refund request submitted for admin review', 'success');
      load();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Request & Track Refunds</h1>
      <ErrorBanner message={error} />
      <form onSubmit={submit} className="bw-card-accent p-6 space-y-4">
        <div>
          <label htmlFor="refund-payment-select" className="bw-label">Eligible Captured Payment (within 7 days)</label>
          <select id="refund-payment-select" value={paymentId} onChange={(e) => setPaymentId(e.target.value)} className="bw-input">
            <option value="">Select Payment</option>
            {payments.map((p) => (
              <option key={p._id} value={p._id}>
                {p.orderId?.planSnapshot?.name || 'Plan'} — {formatInrFromPaise(p.amountPaise)} (
                {p.razorpayPaymentId})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="refund-reason-input" className="bw-label">Reason for Refund</label>
          <textarea
            id="refund-reason-input"
            rows={3}
            required
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="bw-input"
            placeholder="Explain your refund request..."
          />
        </div>
        <button type="submit" disabled={!paymentId} className="bw-btn-primary">
          Submit Refund Request
        </button>
      </form>

      <div className="space-y-2.5">
        {refunds.map((r) => (
          <Link
            key={r._id}
            to={`/dashboard/refunds/${r._id}`}
            className="bw-card p-4 flex flex-wrap items-center justify-between gap-4 hover:border-teal-400"
          >
            <div>
              <div className="font-bold text-sm text-[#0F2942]">{formatInrFromPaise(r.amountPaise)}</div>
              <div className="text-xs text-slate-500">{r.reason}</div>
            </div>
            <StatusBadge status={r.status} />
          </Link>
        ))}
      </div>
    </div>
  );
}

// PAGE 54 — Refund Status (/dashboard/refunds/:id)
export function RefundStatusPage() {
  const { id } = useParams();
  usePageTitle('Refund Status');
  const [refund, setRefund] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get(`/refunds/${id}`)
      .then((res) => setRefund(res.data.data?.refund))
      .catch((err) => setError(getApiErrorMessage(err)));
  }, [id]);

  if (error) return <ErrorBanner message={error} />;
  if (!refund) return <LoadingSkeleton rows={2} />;

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Refund Request Status</h1>
      <div className="bw-card-accent p-6 space-y-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs text-slate-500">Requested Amount</div>
            <div className="text-xl font-extrabold text-[#0F2942]">{formatInrFromPaise(refund.amountPaise)}</div>
          </div>
          <StatusBadge status={refund.status} />
        </div>
        <div><strong>Reason:</strong> {refund.reason}</div>
        {refund.razorpayRefundId && (
          <div><strong>Gateway Refund Reference:</strong> {refund.razorpayRefundId}</div>
        )}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="font-bold text-xs uppercase text-slate-500">Status History</div>
          {(refund.statusHistory || []).map((h, i) => (
            <div key={i} className="text-xs flex flex-wrap justify-between gap-2 text-slate-600">
              <span><strong>{h.status}</strong>: {h.note}</span>
              <span>{formatTimestamp(h.at)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// PAGE 55 — Cancel Subscription (/dashboard/cancel-subscription)
export function CancelSubscriptionPage() {
  usePageTitle('Cancel Subscription');
  const navigate = useNavigate();
  const { refreshAuth } = useAuth();
  const { addToast } = useToast();
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');

  const handleCancel = async (e) => {
    e.preventDefault();
    if (!confirmed) {
      setError('Please confirm that you understand cancellation terms.');
      return;
    }
    try {
      const res = await api.post('/subscriptions/cancel', { reason });
      await refreshAuth();
      addToast(res.data.data?.message || 'Subscription cancelled', 'info');
      navigate('/dashboard/subscription');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Cancel Membership</h1>
      <ErrorBanner message={error} />
      <form onSubmit={handleCancel} className="bw-card-accent p-6 space-y-4 text-sm">
        <p className="text-slate-600">
          Your paid features will remain active until the end of your already-paid period, after
          which your account returns cleanly to the Free Plan.
        </p>
        <div>
          <label htmlFor="cancel-reason-input" className="bw-label">Cancellation Reason (Optional)</label>
          <textarea
            id="cancel-reason-input"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="bw-input"
          />
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-700">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => setConfirmed(e.target.checked)}
          />
          I confirm I want to cancel my active subscription.
        </label>
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="bw-btn-danger">
            Confirm Cancellation
          </button>
          <Link to="/dashboard/subscription" className="bw-btn-secondary">
            Keep Membership
          </Link>
        </div>
      </form>
    </div>
  );
}

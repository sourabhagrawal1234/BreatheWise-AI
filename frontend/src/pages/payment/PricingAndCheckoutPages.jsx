import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  ShieldCheck,
  Loader2,
  AlertTriangle,
  Clock,
  RefreshCw,
  CreditCard,
  Sparkles,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  usePageTitle,
  PageBanner,
  Breadcrumbs,
  LoadingSkeleton,
  ErrorBanner,
} from '../../components/common/UI.jsx';
import { formatInrFromPaise, formatTimestamp } from '../../utils/aqiHelpers.js';

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

// PAGE 44 — Pricing Plans (/pricing)
export function PricingPage() {
  usePageTitle('Pricing Plans — BreatheWise Plus');
  const { user, entitlements } = useAuth();
  const [plans, setPlans] = useState([]);
  const [razorpay, setRazorpay] = useState({ configured: false, mode: 'test' });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/plans')
      .then((res) => {
        setPlans(res.data.data?.plans || []);
        setRazorpay(res.data.data?.razorpay || { configured: false });
      })
      .catch((err) => setError(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
      <PageBanner
        eyebrow="BREATHEWISE AI / PRICING & PAYMENTS"
        badgeText="Clear choices. Essential information stays free."
        title="Pricing"
        subtitle="Core air-quality information stays accessible. Premium adds optional convenience and deeper analysis."
        icon={CreditCard}
      />

      {!razorpay.configured ? (
        <div className="rounded-2xl border border-teal-200 bg-[#F4FBFB] p-4 text-xs text-slate-700">
          <strong>Gateway Setup Needed:</strong> Configure Test (<code>rzp_test_...</code>) or Live (
          <code>rzp_live_...</code>) Razorpay keys in <code>backend/.env</code> to enable paid plans.
          All Free Plan features remain fully operational without payment setup.
        </div>
      ) : (
        <div
          className={`rounded-2xl border p-4 text-xs flex flex-wrap items-center justify-between gap-2 ${
            razorpay.mode === 'live'
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
              : 'border-amber-200 bg-amber-50/70 text-amber-900'
          }`}
        >
          <div>
            <strong>
              {razorpay.mode === 'live'
                ? 'Razorpay Live Mode Active:'
                : 'Razorpay Test Mode Active (Sandbox):'}
            </strong>{' '}
            {razorpay.mode === 'live'
              ? 'Live INR payments enabled via UPI ID / QR, UPI Apps, Cards, and Netbanking.'
              : 'Uses test credentials — pay with test UPI ID (e.g. success@razorpay) or test cards with no real money debited.'}
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
              razorpay.mode === 'live'
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-amber-100 text-amber-800'
            }`}
          >
            {razorpay.mode === 'live' ? 'Live Gateway' : 'Test Gateway'}
          </span>
        </div>
      )}

      <ErrorBanner message={error} />

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6 items-stretch">
          {plans.map((plan) => {
            const isCurrent = entitlements?.planSlug === plan.slug;
            const isPopular = plan.slug === 'plus-monthly';
            return (
              <div
                key={plan._id}
                className={`bw-card relative overflow-hidden p-6 flex flex-col justify-between ${
                  isPopular
                    ? 'border-2 border-[#0F8A7B] shadow-[0_14px_34px_rgba(15,138,123,0.12)]'
                    : 'bw-card-accent'
                }`}
              >
                {isPopular && (
                  <span className="absolute top-3 -right-8 rotate-45 bg-[#0F8A7B] text-white text-[9px] font-extrabold uppercase tracking-wider px-9 py-1">
                    Most Popular
                  </span>
                )}

                <div className="space-y-4">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F8A7B]">
                      {plan.tier === 'FREE' ? 'Starter' : isPopular ? 'Most Flexible' : plan.tier}
                    </div>
                    <h2 className="text-lg font-extrabold text-[#0F2942] mt-0.5">{plan.name}</h2>
                    <p className="text-xs text-slate-500 mt-1">{plan.description}</p>
                  </div>
                  <div className="text-3xl font-extrabold text-[#0F2942]">
                    {plan.amountPaise === 0 ? '₹0' : formatInrFromPaise(plan.amountPaise)}
                    <span className="text-xs font-medium text-slate-500">
                      {plan.amountPaise === 0 ? ' forever' : ` / ${plan.interval}`}
                    </span>
                  </div>
                  <ul className="space-y-2.5 text-xs text-slate-700 pt-2 border-t border-slate-100">
                    {(plan.features || []).map((f) => (
                      <li key={f} className="flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 text-[#0F8A7B] shrink-0 mt-0.5" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="pt-6">
                  {plan.amountPaise === 0 ? (
                    <Link
                      to={user ? '/dashboard' : '/register'}
                      className="bw-btn-secondary w-full text-center text-xs"
                    >
                      {isCurrent ? 'Current' : user ? 'Go to Dashboard' : 'Start Free'}
                    </Link>
                  ) : (
                    <Link
                      to={`/checkout?plan=${encodeURIComponent(plan.slug)}`}
                      className={`${isPopular ? 'bw-btn-primary' : 'bw-btn-secondary'} w-full text-center text-xs`}
                    >
                      {isCurrent ? 'Renew Plan' : `Choose ${plan.interval}`}
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="bw-card p-4 text-xs text-slate-600 bg-[#F4FBFB]">
        Essential public air-quality information and basic safety guidance remain accessible without
        payment. Paid plans use server-side INR order calculation and Razorpay HMAC SHA-256 verification.{' '}
        <Link to="/refund-policy" className="text-[#0F8A7B] font-semibold hover:underline">
          Read Refund Policy →
        </Link>
      </div>
    </div>
  );
}

// PAGE 45 — Premium Checkout (/checkout)
export function CheckoutPage() {
  usePageTitle('Premium Checkout');
  const [searchParams] = useSearchParams();
  const planSlug = searchParams.get('plan') || 'plus-monthly';
  const navigate = useNavigate();
  const { user, refreshAuth } = useAuth();
  const { addToast } = useToast();

  const [plan, setPlan] = useState(null);
  const [razorpayConfig, setRazorpayConfig] = useState({ configured: false, mode: 'test' });
  const [taxRate, setTaxRate] = useState(0);
  const [couponCode, setCouponCode] = useState('');
  const [contact, setContact] = useState('');
  const [paymentMethodPref, setPaymentMethodPref] = useState('all');
  const [upiId, setUpiId] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/plans')
      .then((res) => {
        const list = res.data.data?.plans || [];
        const selected = list.find((p) => p.slug === planSlug) || list.find((p) => p.amountPaise > 0);
        setPlan(selected || null);
        setRazorpayConfig(res.data.data?.razorpay || { configured: false, mode: 'test' });
        setTaxRate(res.data.data?.taxRatePercent || 0);
      })
      .catch((err) => setError(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [planSlug]);

  const trimmedUpi = upiId.trim();
  const isValidUpiFormat = !trimmedUpi || /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z0-9.-]{2,64}$/.test(trimmedUpi);
  const cleanContact = contact.replace(/[\s-]/g, '');
  const isValidContact = !cleanContact || /^\+?[0-9]{10,15}$/.test(cleanContact);

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (!isValidContact) {
      setError('Please enter a valid 10-digit mobile number or leave it blank.');
      return;
    }
    if (paymentMethodPref === 'upi' && trimmedUpi && !isValidUpiFormat) {
      setError('Please enter a valid UPI ID (e.g. success@razorpay or name@okaxis).');
      return;
    }
    if (!acceptedTerms) {
      setError('Please accept the Terms, Privacy Policy, and Refund Policy to continue.');
      return;
    }
    if (processing) return;

    setProcessing(true);
    setError('');
    try {
      const orderRes = await api.post('/payments/create-order', {
        planSlug: plan.slug,
        couponCode: couponCode.trim(),
      });

      const scriptOk = await loadRazorpayScript();
      if (!scriptOk) {
        throw new Error('Unable to load Razorpay Checkout script. Check your network connection.');
      }

      const { order, razorpayKeyId, customer } = orderRes.data.data;
      const prefillUpi = paymentMethodPref === 'upi' && trimmedUpi ? trimmedUpi : '';

      const options = {
        key: razorpayKeyId,
        amount: order.amountPaise,
        currency: order.currency,
        name: 'BreatheWise AI',
        description: order.planSnapshot?.name || 'BreatheWise Membership',
        order_id: order.razorpayOrderId,
        prefill: {
          name: customer.name,
          email: customer.email,
          ...(cleanContact ? { contact: cleanContact } : {}),
          ...(prefillUpi ? { vpa: prefillUpi } : {}),
        },
        ...(paymentMethodPref === 'upi'
          ? {
              config: {
                display: {
                  blocks: {
                    upi: {
                      name: 'Pay using UPI ID / QR',
                      instruments: [{ method: 'upi' }],
                    },
                  },
                  sequence: ['block.upi'],
                  preferences: {
                    show_default_blocks: true,
                  },
                },
              },
            }
          : {}),
        handler: async (response) => {
          navigate(`/payment-processing?order=${encodeURIComponent(order.internalOrderId)}`);
          try {
            const verifyRes = await api.post('/payments/verify', {
              internalOrderId: order.internalOrderId,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            if (verifyRes.data.pending) {
              navigate(`/payment-pending?order=${encodeURIComponent(order.internalOrderId)}`);
            } else {
              await refreshAuth();
              addToast('Payment verified and membership activated!', 'success');
              navigate(`/payment-success?order=${encodeURIComponent(order.internalOrderId)}`);
            }
          } catch {
            navigate(`/payment-failed?order=${encodeURIComponent(order.internalOrderId)}`);
          }
        },
        modal: {
          ondismiss: () => {
            setProcessing(false);
          },
        },
        theme: { color: '#0F8A7B' },
      };

      const rz = new window.Razorpay(options);
      rz.on('payment.failed', () => {
        navigate(`/payment-failed?order=${encodeURIComponent(order.internalOrderId)}`);
      });
      rz.open();
    } catch (err) {
      setError(getApiErrorMessage(err));
      setProcessing(false);
    }
  };

  if (loading) return <LoadingSkeleton rows={3} />;
  if (!plan) return <ErrorBanner message="Selected plan could not be found." />;

  const taxPaise = taxRate > 0 ? Math.round((plan.amountPaise * taxRate) / 100) : 0;
  const totalPaise = plan.amountPaise + taxPaise;

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / PRICING & PAYMENTS"
        badgeText="Secure order review"
        title="Checkout"
        subtitle="Confirm the selected plan and billing details before continuing to secure payment."
        icon={CreditCard}
      />

      <ErrorBanner message={error} />

      <form onSubmit={handleCheckout} className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-4">
          <div className="bw-card-accent p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#E2F7EC] text-[#0F8A7B] flex items-center justify-center">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-slate-500">1. Your plan</div>
                <div className="font-bold text-[#0F2942]">
                  {plan.name} · {plan.interval}
                </div>
                <div className="text-xs text-slate-500">{plan.description}</div>
              </div>
            </div>
            <Link to="/pricing" className="text-xs font-bold text-[#0F8A7B] hover:underline shrink-0">
              Change
            </Link>
          </div>

          <div className="bw-card-accent p-5 space-y-4">
            <div className="font-bold text-sm text-[#0F2942]">2. Billing details</div>
            <div className="grid sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="bw-label">Full name</label>
                <input type="text" value={user?.name || ''} disabled className="bw-input bg-slate-50" />
              </div>
              <div>
                <label className="bw-label">Email address</label>
                <input type="email" value={user?.email || ''} disabled className="bw-input bg-slate-50" />
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label className="bw-label">Mobile number (recommended for UPI)</label>
                <input
                  type="tel"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="10-digit mobile e.g. 9876543210"
                  className="bw-input"
                />
              </div>
              <div>
                <label className="bw-label">Coupon code (optional — e.g. BREATHE20)</label>
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value)}
                  placeholder="Validated server-side"
                  className="bw-input"
                />
              </div>
            </div>
          </div>

          <div className="bw-card-accent p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-sm text-[#0F2942]">3. Payment method & UPI</div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                  !razorpayConfig.configured
                    ? 'bg-slate-100 text-slate-600'
                    : razorpayConfig.mode === 'live'
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                }`}
              >
                {!razorpayConfig.configured
                  ? 'Gateway Not Configured'
                  : razorpayConfig.mode === 'live'
                    ? 'Live Mode (rzp_live)'
                    : 'Test Mode (rzp_test)'}
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-2.5 text-xs">
              <button
                type="button"
                onClick={() => setPaymentMethodPref('all')}
                className={`rounded-xl border px-3.5 py-2.5 text-left transition ${
                  paymentMethodPref === 'all'
                    ? 'border-[#0F8A7B] bg-[#F4FBFB] text-[#0F2942]'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-teal-200'
                }`}
              >
                <div className="font-bold">All Razorpay Methods</div>
                <div className="text-[11px] text-slate-500 mt-0.5">UPI / QR, Cards, Netbanking, Wallets</div>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethodPref('upi')}
                className={`rounded-xl border px-3.5 py-2.5 text-left transition ${
                  paymentMethodPref === 'upi'
                    ? 'border-[#0F8A7B] bg-[#F4FBFB] text-[#0F2942]'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-teal-200'
                }`}
              >
                <div className="font-bold">UPI ID / VPA or QR</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {razorpayConfig.mode === 'live'
                    ? 'Any real UPI handle or app QR'
                    : 'Test UPI (success@razorpay) or QR'}
                </div>
              </button>
            </div>

            {paymentMethodPref === 'upi' && (
              <div className="rounded-xl border border-teal-100 bg-[#F4FBFB] p-3.5 space-y-2.5">
                <div>
                  <label className="bw-label">UPI ID / VPA (optional prefill for Checkout)</label>
                  <input
                    type="text"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder={
                      razorpayConfig.mode === 'live'
                        ? 'yourname@okaxis, yourname@ybl, 9876543210@paytm'
                        : 'success@razorpay or any UPI VPA'
                    }
                    className="bw-input text-xs"
                  />
                </div>
                {razorpayConfig.mode === 'test' && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    <span className="text-slate-500 font-medium">Test UPI IDs:</span>
                    <button
                      type="button"
                      onClick={() => setUpiId('success@razorpay')}
                      className="rounded-full bg-white border border-teal-200 px-2.5 py-0.5 font-mono font-semibold text-[#0F8A7B] hover:bg-teal-50"
                    >
                      success@razorpay
                    </button>
                    <button
                      type="button"
                      onClick={() => setUpiId('failure@razorpay')}
                      className="rounded-full bg-white border border-slate-200 px-2.5 py-0.5 font-mono font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      failure@razorpay
                    </button>
                    {razorpayConfig.configuredUpiId &&
                      razorpayConfig.configuredUpiId !== 'success@razorpay' && (
                        <button
                          type="button"
                          onClick={() => setUpiId(razorpayConfig.configuredUpiId)}
                          className="rounded-full bg-white border border-teal-200 px-2.5 py-0.5 font-mono font-semibold text-[#0F8A7B] hover:bg-teal-50"
                        >
                          {razorpayConfig.configuredUpiId}
                        </button>
                      )}
                  </div>
                )}
                {razorpayConfig.mode === 'live' && trimmedUpi.toLowerCase().endsWith('@razorpay') && (
                  <p className="text-[11px] text-amber-800">
                    Live gateway active (`rzp_live_`): `@razorpay` test VPAs only simulate in Test Mode.
                    Use your real UPI ID or scan the UPI QR code in Razorpay Checkout.
                  </p>
                )}
                {razorpayConfig.mode === 'test' &&
                  trimmedUpi &&
                  !trimmedUpi.toLowerCase().endsWith('@razorpay') && (
                    <p className="text-[11px] text-[#0B7168]">
                      Test gateway active (`rzp_test_`): no real bank debit will occur. You can also use{' '}
                      <code>success@razorpay</code> for instant sandbox approval.
                    </p>
                  )}
              </div>
            )}

            <p className="text-xs text-slate-600">
              {razorpayConfig.mode === 'live'
                ? 'Live UPI / QR, GPay, PhonePe, Paytm, Cards, Netbanking & Wallets are processed securely by Razorpay.'
                : 'Available methods (UPI / QR, Cards, Netbanking, Wallets) adapt automatically to the server Razorpay keys (Test or Live).'}
            </p>
            <label className="flex items-start gap-2.5 text-xs text-slate-600 pt-1">
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="mt-0.5 rounded border-slate-300"
              />
              <span>
                I accept the{' '}
                <Link to="/terms" className="text-[#0F8A7B] font-semibold hover:underline">
                  Terms
                </Link>
                ,{' '}
                <Link to="/refund-policy" className="text-[#0F8A7B] font-semibold hover:underline">
                  Refund Policy
                </Link>
                , and{' '}
                <Link to="/privacy-policy" className="text-[#0F8A7B] font-semibold hover:underline">
                  Privacy Policy
                </Link>
                .
              </span>
            </label>
          </div>
        </div>

        <div className="lg:col-span-5 bw-card-accent p-6 space-y-4">
          <h2 className="text-lg font-extrabold text-[#0F2942]">Order summary</h2>
          <div className="text-sm space-y-2 border-b border-slate-100 pb-4">
            <div className="flex justify-between">
              <span className="text-slate-600">{plan.name}</span>
              <strong className="text-[#0F2942]">{formatInrFromPaise(plan.amountPaise)}</strong>
            </div>
            <div className="flex justify-between text-slate-600 text-xs">
              <span>Tax</span>
              <span>{taxPaise > 0 ? formatInrFromPaise(taxPaise) : 'As configured (₹0.00)'}</span>
            </div>
          </div>
          <div className="flex justify-between text-lg font-extrabold text-[#0F2942]">
            <span>Total</span>
            <span>{formatInrFromPaise(totalPaise)}</span>
          </div>
          <div className="rounded-xl bg-[#F4FBFB] border border-teal-100 p-3 text-xs text-[#0B7168] flex items-start gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Secure gateway checkout · Final amount is calculated and verified by the server. No card details stored by BreatheWise.
            </span>
          </div>
          <button type="submit" disabled={processing} className="bw-btn-primary w-full py-3">
            {processing ? 'Processing Razorpay Checkout...' : 'Continue to secure payment →'}
          </button>
        </div>
      </form>
    </div>
  );
}

// PAGE 46 — Payment Processing (/payment-processing)
export function PaymentProcessingPage() {
  usePageTitle('Verifying Payment');
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('order') || '';
  return (
    <div className="max-w-lg mx-auto bw-card p-8 text-center space-y-4">
      <Loader2 className="h-10 w-10 text-[#0F8A7B] animate-spin mx-auto" />
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Verifying Payment on Server</h1>
      <p className="text-sm text-slate-600">
        Order Reference: <strong>{orderId || 'Pending'}</strong>. Membership is only activated once
        backend HMAC SHA-256 signature and gateway status verification succeed.
      </p>
    </div>
  );
}

// PAGE 47 — Payment Success (/payment-success)
export function PaymentSuccessPage() {
  usePageTitle('Payment Confirmed');
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('order') || '';
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!orderId) {
      setError('Missing order reference.');
      setLoading(false);
      return;
    }
    api
      .get(`/payments/status/${encodeURIComponent(orderId)}`)
      .then((res) => {
        if (res.data.data?.order?.status !== 'paid') {
          setError('This order has not been confirmed as paid on the server.');
        } else {
          setData(res.data.data);
        }
      })
      .catch((err) => setError(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [orderId]);

  if (loading) return <LoadingSkeleton rows={2} />;
  if (error) return <ErrorBanner message={error} />;

  return (
    <div className="max-w-xl mx-auto bw-card p-8 text-center space-y-5">
      <div className="mx-auto h-14 w-14 rounded-full bg-[#E2F7EC] text-[#15803D] flex items-center justify-center">
        <CheckCircle2 className="h-7 w-7" />
      </div>
      <span className="inline-block rounded-full bg-[#E2F7EC] text-[#15803D] px-3 py-0.5 text-xs font-bold">
        Confirmed
      </span>
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Payment confirmed</h1>
      <p className="text-xs text-slate-500">
        Your verified transaction and membership details are shown below.
      </p>

      <div className="rounded-2xl bg-[#F4FBFB] border border-teal-100 p-4 text-xs space-y-2.5 text-left">
        <div className="flex justify-between">
          <span className="text-slate-500">Order reference</span>
          <strong className="font-mono text-[#0F2942]">{data.order.internalOrderId}</strong>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">Amount</span>
          <strong className="text-[#0F2942]">{formatInrFromPaise(data.order.amountPaise)}</strong>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">Payment reference</span>
          <strong className="font-mono text-[#0F2942]">{data.payment?.razorpayPaymentId}</strong>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">Plan</span>
          <strong className="text-[#0F2942]">{data.order.planSnapshot?.name}</strong>
        </div>
        <div className="flex justify-between">
          <span className="text-slate-500">Date</span>
          <span>{formatTimestamp(data.payment?.verifiedAt || data.order.updatedAt)}</span>
        </div>
      </div>

      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <Link to="/dashboard" className="bw-btn-primary text-xs">
          Go to dashboard
        </Link>
        <Link to="/dashboard/payments" className="bw-btn-secondary text-xs">
          View payment history
        </Link>
        {data.invoice && (
          <Link to={`/dashboard/invoices/${data.invoice._id}`} className="bw-btn-secondary text-xs">
            View Receipt
          </Link>
        )}
      </div>
    </div>
  );
}

// PAGE 48 — Payment Failed (/payment-failed)
export function PaymentFailedPage() {
  usePageTitle('Payment Failed');
  const [searchParams] = useSearchParams();
  const orderId = searchParams.get('order') || '';
  return (
    <div className="max-w-lg mx-auto bw-card p-8 text-center space-y-4">
      <AlertTriangle className="h-10 w-10 text-rose-600 mx-auto" />
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Payment Not Completed</h1>
      <p className="text-sm text-slate-600">
        Your payment could not be verified or failed at the gateway{orderId ? ` (Ref: ${orderId})` : ''}.
        You have not been automatically re-charged.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link to="/pricing" className="bw-btn-primary text-xs">
          Return to Pricing
        </Link>
        <Link to="/payment-support" className="bw-btn-secondary text-xs">
          Payment Support
        </Link>
      </div>
    </div>
  );
}

// PAGE 49 — Payment Pending (/payment-pending)
export function PaymentPendingPage() {
  usePageTitle('Payment Pending');
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshAuth } = useAuth();
  const orderId = searchParams.get('order') || '';
  const [checking, setChecking] = useState(false);

  const refreshStatus = async () => {
    if (!orderId) return;
    setChecking(true);
    try {
      const res = await api.get(`/payments/status/${encodeURIComponent(orderId)}`);
      if (res.data.data?.order?.status === 'paid') {
        await refreshAuth();
        navigate(`/payment-success?order=${encodeURIComponent(orderId)}`);
        return true;
      }
      if (res.data.data?.order?.status === 'failed') {
        navigate(`/payment-failed?order=${encodeURIComponent(orderId)}`);
        return true;
      }
    } finally {
      setChecking(false);
    }
    return false;
  };

  useEffect(() => {
    if (!orderId) return undefined;
    let attempts = 0;
    const timer = setInterval(async () => {
      attempts += 1;
      const done = await refreshStatus().catch(() => false);
      if (done || attempts >= 8) {
        clearInterval(timer);
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [orderId]);

  return (
    <div className="max-w-lg mx-auto bw-card p-8 text-center space-y-4">
      <Clock className="h-10 w-10 text-amber-600 mx-auto" />
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Payment Verification Pending</h1>
      <p className="text-sm text-slate-600">
        Order Reference: <strong>{orderId || 'N/A'}</strong>. Pending orders are not marked as
        paid until gateway confirmation completes.
      </p>
      <div className="flex justify-center gap-3">
        <button type="button" onClick={refreshStatus} disabled={checking} className="bw-btn-primary text-xs">
          <RefreshCw className={`h-4 w-4 ${checking ? 'animate-spin' : ''}`} />
          Refresh Payment Status
        </button>
        <Link to="/payment-support" className="bw-btn-secondary text-xs">
          Payment Support
        </Link>
      </div>
    </div>
  );
}

// PAGE 56 — Payment Support (/payment-support)
export function PaymentSupportPage() {
  usePageTitle('Payment Support');
  const { addToast } = useToast();
  const [form, setForm] = useState({ contactName: '', contactEmail: '', subject: '', message: '' });

  const submit = async (e) => {
    e.preventDefault();
    await api.post('/public/feedback', {
      type: 'contact',
      category: 'payment_support',
      ...form,
    });
    setForm({ contactName: '', contactEmail: '', subject: '', message: '' });
    addToast('Payment support inquiry submitted', 'success');
  };

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / PAYMENT SUPPORT"
        badgeText="Billing & refund assistance"
        title="Payment Support"
        subtitle="Help with failed transactions, duplicate debits, receipts, or refunds."
        icon={CreditCard}
      />
      <div className="bw-card p-5 text-sm text-slate-600 space-y-2">
        <p><strong>Failed transaction debited?</strong> Razorpay automatically reverses uncaptured authorizations within 5–7 business days. Use your order reference below if you need reconciliation help.</p>
        <p><strong>Duplicate payment?</strong> Submit the order references below and our billing team will verify and process an eligible refund.</p>
      </div>
      <form onSubmit={submit} className="bw-card-accent p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <input
            type="text"
            required
            placeholder="Your Name"
            value={form.contactName}
            onChange={(e) => setForm({ ...form, contactName: e.target.value })}
            className="bw-input"
          />
          <input
            type="email"
            required
            placeholder="Your Email"
            value={form.contactEmail}
            onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
            className="bw-input"
          />
        </div>
        <input
          type="text"
          required
          placeholder="Order ID / Issue Subject"
          value={form.subject}
          onChange={(e) => setForm({ ...form, subject: e.target.value })}
          className="bw-input"
        />
        <textarea
          rows={4}
          required
          placeholder="Describe your payment or refund question..."
          value={form.message}
          onChange={(e) => setForm({ ...form, message: e.target.value })}
          className="bw-input"
        />
        <button type="submit" className="bw-btn-primary">
          Submit Payment Inquiry
        </button>
      </form>
    </div>
  );
}

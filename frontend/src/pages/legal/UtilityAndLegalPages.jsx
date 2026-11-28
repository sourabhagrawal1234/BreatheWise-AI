import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, Megaphone, Wrench, WifiOff, AlertTriangle, Shield } from 'lucide-react';
import { api } from '../../services/api.js';
import { usePageTitle, PageBanner, Breadcrumbs, LoadingSkeleton } from '../../components/common/UI.jsx';
import { formatTimestamp } from '../../utils/aqiHelpers.js';

// PAGE 85 — Search Results (/search)
export function SearchPage() {
  usePageTitle('Search BreatheWise AI');
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [results, setResults] = useState({ guides: [], stations: [], advisories: [] });
  const [loading, setLoading] = useState(true);

  const runSearch = async (term) => {
    setLoading(true);
    try {
      const res = await api.get('/public/search', { params: { q: term } });
      setResults(res.data.data || { guides: [], stations: [], advisories: [] });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSearch(searchParams.get('q') || '');
  }, [searchParams]);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / SEARCH"
        badgeText="Guides, cities & monitoring stations"
        title="Search Results"
        subtitle="Find pollutant guides, cities, stations, and public advisories."
        icon={Search}
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setSearchParams(q ? { q } : {});
        }}
        className="flex gap-2.5"
      >
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search PM2.5, Delhi, Indoor Air, Pricing..."
            className="bw-input pl-10 rounded-full"
          />
        </div>
        <button type="submit" className="bw-btn-primary">
          Search
        </button>
      </form>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : (
        <div className="space-y-6">
          <section className="space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Pages & Guides ({results.guides?.length || 0})
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {(results.guides || []).map((g) => (
                <Link key={g.path} to={g.path} className="bw-card p-4 hover:border-teal-400">
                  <div className="text-[11px] font-bold text-[#0F8A7B]">{g.category}</div>
                  <div className="font-bold text-[#0F2942] text-sm mt-0.5">{g.title}</div>
                </Link>
              ))}
            </div>
          </section>

          <section className="space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Monitoring Stations ({results.stations?.length || 0})
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {(results.stations || []).map((st) => (
                <Link
                  key={st.stationKey}
                  to={`/stations/${encodeURIComponent(st.stationKey)}`}
                  className="bw-card p-4 hover:border-teal-400"
                >
                  <div className="font-bold text-[#0F2942] text-sm">{st.name}</div>
                  <div className="text-xs text-slate-500">
                    {st.city} · {st.provider.toUpperCase()}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

// PAGE 86 — Notifications Center (/notifications)
export function PublicNotificationsPage() {
  usePageTitle('Public Advisories & Notifications');
  const [advisories, setAdvisories] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/air-quality/advisories')
      .then((res) => setAdvisories(res.data.data?.advisories || []))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / NOTICES"
        badgeText="Approved public advisories"
        title="Notifications Center"
        subtitle="Active public advisories and platform data notices."
        icon={Megaphone}
      />
      {loading ? (
        <LoadingSkeleton rows={2} />
      ) : advisories.length === 0 ? (
        <div className="bw-card p-6 text-sm text-slate-600">
          No active public advisories are currently published. Sign in to view personal location
          notifications in your User Portal.
        </div>
      ) : (
        <div className="space-y-3">
          {advisories.map((adv) => (
            <div key={adv._id} className="bw-card-accent p-5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F8A7B]">
                  <Megaphone className="h-4 w-4" />
                  {adv.locationScope}
                </span>
                <span className="text-xs text-slate-500">{formatTimestamp(adv.publicationDate)}</span>
              </div>
              <h2 className="font-bold text-[#0F2942]">{adv.title}</h2>
              <p className="text-sm text-slate-600">{adv.description}</p>
              <div className="text-xs text-slate-500">Source Reference: {adv.sourceReference}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function LegalDocLayout({ title, subtitle, sections }) {
  usePageTitle(title);
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / LEGAL & SYSTEM"
        badgeText="Transparent policies & user rights"
        title={title}
        subtitle={subtitle || 'Clear explanation of platform operations, data handling, and user choices.'}
        icon={Shield}
      />
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <aside className="lg:col-span-3 bw-card p-4 space-y-2 text-xs">
          <div className="font-bold uppercase tracking-wider text-slate-400">On This Page</div>
          <ul className="space-y-1.5 text-slate-600">
            {sections.map((s) => (
              <li key={s.heading} className="font-medium hover:text-[#0F8A7B]">
                <a href={`#${s.heading.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{s.heading}</a>
              </li>
            ))}
          </ul>
        </aside>

        <div className="lg:col-span-9 bw-card-accent p-6 sm:p-8 space-y-5 text-sm text-slate-700 leading-relaxed">
          {sections.map((s) => (
            <section
              key={s.heading}
              id={s.heading.toLowerCase().replace(/[^a-z0-9]+/g, '-')}
              className="space-y-1.5"
            >
              <h2 className="text-base font-extrabold text-[#0F2942]">{s.heading}</h2>
              <p>{s.body}</p>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

// PAGE 87 — Privacy Policy (/privacy-policy)
export function PrivacyPolicyPage() {
  return (
    <LegalDocLayout
      title="Privacy Policy"
      subtitle="Understand what information is collected, why it is used and how it is controlled."
      sections={[
        {
          heading: '1. Information we collect',
          body: 'We collect account details you voluntarily provide (name, email, hashed password), optional saved locations, general household preference flags (e.g., presence of children or older adults without requiring medical diagnoses), AI conversation history, and payment gateway references.',
        },
        {
          heading: '2. Payment Credential Safety',
          body: 'BreatheWise AI never stores credit/debit card numbers, CVV codes, UPI PINs, or netbanking passwords. All payments are processed by Razorpay Standard Checkout.',
        },
        {
          heading: '3. Third-Party Providers',
          body: 'Air quality queries interact with CPCB / data.gov.in, OpenAQ v3, and Open-Meteo. AI consultations send only necessary location readings and non-identifying household flags to the Google Gemini API.',
        },
        {
          heading: '4. Your Rights & Deletion',
          body: 'Signed-in users can delete AI conversations, saved locations, family preferences, or deactivate and clear personal data at any time via Privacy Settings.',
        },
      ]}
    />
  );
}

// PAGE 88 — Terms and Conditions (/terms)
export function TermsPage() {
  return (
    <LegalDocLayout
      title="Terms and Conditions"
      sections={[
        {
          heading: '1. Platform Purpose',
          body: 'BreatheWise AI provides informational air quality monitoring displays, analytics, and educational AI explanations. Core public AQI awareness remains free.',
        },
        {
          heading: '2. AI & Data Limitations',
          body: 'Environmental measurements depend on external monitoring stations and provider availability. AI outputs are conservative educational guidance and do not substitute for professional medical advice.',
        },
        {
          heading: '3. Memberships & Payments',
          body: 'Optional BreatheWise Plus / Family memberships are priced in INR and activated strictly after server-side Razorpay payment verification.',
        },
      ]}
    />
  );
}

// PAGE 89 — Refund and Cancellation Policy (/refund-policy)
export function RefundPolicyPage() {
  return (
    <LegalDocLayout
      title="Refund and Cancellation Policy"
      sections={[
        {
          heading: '1. Subscription Cancellation',
          body: 'You may cancel an active BreatheWise Plus or Family membership at any time from your Subscription Management page. Access continues until the end of the already-paid period.',
        },
        {
          heading: '2. Refund Eligibility',
          body: 'Captured payments are eligible for a refund request within 7 calendar days of payment verification via your Refund Request page. Duplicate charges or failed-activation debits are prioritized for review.',
        },
        {
          heading: '3. Refund Processing',
          body: 'Approved refunds are initiated via Razorpay Refunds API to the original payment method and tracked transparently in Refund Status.',
        },
      ]}
    />
  );
}

// PAGE 90 — Cookie Policy (/cookie-policy)
export function CookiePolicyPage() {
  return (
    <LegalDocLayout
      title="Cookie Policy"
      sections={[
        {
          heading: '1. Necessary Session Storage',
          body: 'BreatheWise AI uses necessary authentication tokens and security cookies strictly to maintain signed-in sessions and protect against unauthorized requests.',
        },
        {
          heading: '2. Optional Preferences',
          body: 'You can manage optional analytics consent inside your Privacy Settings page.',
        },
      ]}
    />
  );
}

// PAGE 91 — Data Disclaimer (/disclaimer)
export function DisclaimerPage() {
  return (
    <LegalDocLayout
      title="Data & Non-Medical Disclaimer"
      sections={[
        {
          heading: '1. Monitoring Limitations',
          body: 'Air quality readings reflect point-in-time observations from CPCB / data.gov.in, OpenAQ v3, and Open-Meteo. Sensor downtime, calibration gaps, and spatial distance can create differences between station readings and hyper-local street air.',
        },
        {
          heading: '2. Non-Medical Guidance',
          body: 'Nothing in BreatheWise AI—including AQI category guidance, routine schedules, or Gemini Copilot responses—constitutes medical diagnosis, treatment, or clinical advice.',
        },
      ]}
    />
  );
}

// PAGE 92 — Accessibility Statement (/accessibility)
export function AccessibilityPage() {
  return (
    <LegalDocLayout
      title="Accessibility Statement"
      sections={[
        {
          heading: '1. Commitment to Accessible Design',
          body: 'BreatheWise AI uses high-contrast typography, semantic landmarks, keyboard-navigable controls, and clear text labels alongside color-coded AQI badges so pollution categories are never communicated by color alone.',
        },
        {
          heading: '2. Report an Accessibility Issue',
          body: 'If you encounter a barrier using a screen reader or keyboard navigation, please report it via the Report a Problem page.',
        },
      ]}
    />
  );
}

// PAGE 93 — 404 (/404 & catch-all)
export function NotFoundPage() {
  usePageTitle('Page Not Found');
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-5">
      <div
        className="text-7xl font-black tracking-tight text-emerald-100 select-none"
        style={{ WebkitTextStroke: '2px #0F8A7B' }}
      >
        404
      </div>
      <div className="text-[11px] font-bold uppercase tracking-widest text-[#0F8A7B]">
        BREATHEWISE AI
      </div>
      <h1 className="text-3xl font-extrabold text-[#0F2942]">We could not find that page</h1>
      <p className="text-sm text-slate-600">
        The link may have changed or the page may no longer exist.
      </p>
      <div className="flex justify-center gap-3">
        <Link to="/" className="bw-btn-primary">
          Return to Home
        </Link>
        <Link to="/faq" className="bw-btn-secondary">
          Help & Support
        </Link>
      </div>
    </div>
  );
}

// PAGE 94 — 500 (/500)
export function ServerErrorPage() {
  usePageTitle('Server Error');
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
      <AlertTriangle className="h-12 w-12 text-rose-600 mx-auto" />
      <h1 className="text-2xl font-extrabold text-[#0F2942]">500 — Unexpected Error</h1>
      <p className="text-sm text-slate-600">
        Something went wrong on our end. Please try again shortly or report the issue if it
        persists.
      </p>
      <Link to="/" className="bw-btn-primary inline-flex">
        Return Home
      </Link>
    </div>
  );
}

// PAGE 95 — Maintenance (/maintenance)
export function MaintenancePage() {
  usePageTitle('Scheduled Maintenance');
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
      <Wrench className="h-12 w-12 text-[#0F8A7B] mx-auto" />
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Scheduled Maintenance</h1>
      <p className="text-sm text-slate-600">
        BreatheWise AI is temporarily undergoing maintenance. Please check back shortly.
      </p>
      <Link to="/login" className="bw-btn-secondary inline-flex">
        Administrator Sign In
      </Link>
    </div>
  );
}

// PAGE 96 — Offline (/offline)
export function OfflinePage() {
  usePageTitle('Offline / Data Unavailable');
  return (
    <div className="mx-auto max-w-lg px-4 py-20 text-center space-y-4">
      <WifiOff className="h-12 w-12 text-slate-500 mx-auto" />
      <h1 className="text-2xl font-extrabold text-[#0F2942]">Connection Unavailable</h1>
      <p className="text-sm text-slate-600">
        Live monitoring data cannot be refreshed while offline. Any previously displayed readings may
        be outdated.
      </p>
      <button type="button" onClick={() => window.location.reload()} className="bw-btn-primary">
        Retry Connection
      </button>
    </div>
  );
}

import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckSquare,
  AlertTriangle,
  Search,
  Database,
  Wind,
  Bus,
  Info,
  HelpCircle,
  BookOpen,
  ShieldCheck,
  Leaf,
} from 'lucide-react';
import { usePageTitle, PageBanner } from '../../components/common/UI.jsx';
import { CPCB_CATEGORIES, POLLUTANT_CATALOG } from '../../utils/aqiHelpers.js';

const CODE_BADGE_COLORS = {
  'PM2.5': 'bg-sky-50 text-sky-700 border-sky-200',
  PM10: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  NO2: 'bg-violet-50 text-violet-700 border-violet-200',
  O3: 'bg-amber-50 text-amber-700 border-amber-200',
  SO2: 'bg-teal-50 text-teal-700 border-teal-200',
  CO: 'bg-rose-50 text-rose-700 border-rose-200',
  NH3: 'bg-indigo-50 text-indigo-700 border-indigo-200',
};

// PAGE 7 — Pollutant Guide (/pollutant-guide)
export function PollutantGuidePage() {
  usePageTitle('Pollutant Guide');
  const [expanded, setExpanded] = useState(null);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / PUBLIC WEBSITE"
        badgeText="Know what is in the air you breathe"
        title="Pollutant Guide"
        subtitle="Clear explanations of common air pollutants and how to interpret them."
        icon={Wind}
      />

      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-5">
        {POLLUTANT_CATALOG.map((p) => {
          const isOpen = expanded === p.code;
          return (
            <div key={p.code} className="bw-card p-6 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div
                  className={`inline-flex h-10 px-3 items-center justify-center rounded-xl border text-xs font-extrabold ${
                    CODE_BADGE_COLORS[p.code] || 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {p.code}
                </div>
                <div>
                  <h2 className="text-lg font-extrabold text-[#0F2942]">{p.code}</h2>
                  <p className="text-xs font-medium text-slate-500">{p.name}</p>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">{p.meaning}</p>
                <div className="text-xs font-semibold text-slate-400">Unit: {p.unit}</div>

                {isOpen && (
                  <div className="pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                    <p><strong>Common sources:</strong> {p.sources}</p>
                    <p><strong>Why it matters:</strong> {p.whyItMatters}</p>
                    <p><strong>Precautions:</strong> {p.precautions}</p>
                    <p className="rounded-xl bg-[#F4FBFB] p-2.5 border border-teal-100 text-slate-500">
                      <strong>Interpretation note:</strong> {p.limitations}
                    </p>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setExpanded(isOpen ? null : p.code)}
                className="text-left text-xs font-bold text-[#0F8A7B] hover:underline"
              >
                {isOpen ? 'Hide details ↑' : 'Understand the pollutant →'}
              </button>
            </div>
          );
        })}
      </div>

      <div className="bw-card p-4 text-xs text-slate-600 flex items-center gap-2.5 bg-[#F4FBFB]">
        <Info className="h-4 w-4 text-[#0F8A7B] shrink-0" />
        <span>
          Readings, units and averaging periods can differ by provider. Always check the source and
          measurement timestamp.
        </span>
      </div>
    </div>
  );
}

// PAGE 8 — AQI Categories (/aqi-guide)
export function AqiCategoriesPage() {
  usePageTitle('Indian National AQI Categories');
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / PUBLIC WEBSITE"
        badgeText="Official CPCB 6-category scale"
        title="AQI Categories"
        subtitle="Understand Indian National Air Quality Index bands and health precautions."
        icon={ShieldCheck}
      />

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {CPCB_CATEGORIES.map((cat) => (
          <div key={cat.name} className="bw-card p-5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className={`rounded-full border px-3 py-1 text-xs font-bold ${cat.badgeClass}`}>
                {cat.name}
              </span>
              <span className="text-sm font-extrabold text-[#0F2942]">AQI {cat.range}</span>
            </div>
            <p className="text-sm text-slate-600">{cat.guidance}</p>
          </div>
        ))}
      </div>

      <div className="bw-card-accent p-6 space-y-2 text-sm text-slate-600">
        <h2 className="text-base font-bold text-[#0F2942]">CPCB Methodology & Attribution</h2>
        <p>
          The Indian National Air Quality Index (NAQI) transforms weighted sub-indices of pollutants
          where the highest sub-index determines the overall AQI, subject to minimum data criteria.
          Raw OpenAQ or Open-Meteo concentrations are displayed separately and never mislabelled as
          official CPCB AQI.
        </p>
      </div>
    </div>
  );
}

// PAGE 9 — Indoor Air Quality Guide (/indoor-air)
export function IndoorAirGuidePage() {
  usePageTitle('Indoor Air Quality Guide');
  const checklist = [
    'Use kitchen exhaust fans or cross-ventilation while frying, roasting, or boiling.',
    'Avoid indoor tobacco smoke, incense smoke buildup, and unvented biomass/charcoal heating.',
    'Damp-mop hard floors and wipe surfaces instead of dry sweeping dust into suspension.',
    'Check outdoor AQI before opening windows; ventilate during lower-pollution midday windows when outdoor air is cleaner.',
    'Use a properly sized HEPA air purifier in bedrooms if outdoor AQI is Poor, Very Poor, or Severe.',
    'Keep children’s sleeping areas clear of fragrances, aerosol sprays, and damp mold.',
  ];
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / PUBLIC WEBSITE"
        badgeText="Practical household indoor guidance"
        title="Indoor Air Quality Guide"
        subtitle="Manage kitchen smoke, dust, room ventilation, and filtration effectively."
        icon={Leaf}
      />

      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-950 flex items-start gap-3">
        <AlertTriangle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <strong>Important Fact About Houseplants:</strong> While indoor plants add greenery,
          houseplants alone do <strong>not</strong> meaningfully remove PM2.5 or gaseous urban smog
          and must not be relied upon as a substitute for source control, ventilation, or HEPA
          filtration.
        </div>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <div className="bw-card-accent p-6 space-y-3">
          <h2 className="text-lg font-bold text-[#0F2942]">Household Action Checklist</h2>
          <ul className="space-y-2.5 text-sm text-slate-700">
            {checklist.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <CheckSquare className="h-4 w-4 text-[#0F8A7B] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bw-card-accent p-6 space-y-4 text-sm text-slate-600">
          <h2 className="text-lg font-bold text-[#0F2942]">Room Ventilation & Filtration Decisions</h2>
          <p>
            <strong>Kitchens:</strong> Cooking spikes indoor ultrafine particles and NO2. Run chimney
            exhausts vented outdoors whenever cooking.
          </p>
          <p>
            <strong>Bedrooms & Child Safety:</strong> Seal major window gaps during severe winter
            smog episodes and place HEPA purifiers away from curtains/walls for unobstructed airflow.
          </p>
          <Link to="/dashboard/indoor-air" className="bw-btn-primary inline-flex text-xs">
            Open Interactive Indoor Checklist →
          </Link>
        </div>
      </div>
    </div>
  );
}

// PAGE 10 — Healthy Daily Lifestyle Guide (/healthy-living)
export function HealthyLivingPage() {
  usePageTitle('Healthy Daily Lifestyle Guide');
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / PUBLIC WEBSITE"
        badgeText="Everyday routines & precautions"
        title="Healthy Daily Lifestyle"
        subtitle="Practical outdoor exercise, school commute, and winter smog awareness."
        icon={BookOpen}
      />
      <div className="rounded-2xl border border-teal-200 bg-[#F4FBFB] p-4 text-xs text-slate-700">
        <strong>Educational vs Medical Advice:</strong> Guidance on this page supports everyday
        environmental awareness and is not individualized medical advice. Consult a qualified
        physician regarding asthma, cardiac conditions, or personal respiratory symptoms.
      </div>
      <div className="grid md:grid-cols-2 gap-6">
        {[
          {
            title: 'Outdoor Exercise & Indoor Alternatives',
            text: 'Heavy exertion increases breathing volume. Shift high-intensity running or cycling indoors when AQI enters Poor (201+) or higher bands.',
          },
          {
            title: 'School & Child Commuting',
            text: 'Use lower-traffic side streets, avoid waiting directly behind idling buses, and review morning station freshness before outdoor sports periods.',
          },
          {
            title: 'Winter Smog Awareness',
            text: 'Cool winter mornings trap emissions close to the ground. Midday hours often offer slightly better dispersion than dawn or late evening.',
          },
          {
            title: 'Workplace & Commute Planning',
            text: 'Combine errands, carpool, or choose metro/rail corridors to cut roadside NO2 and particulate exposure.',
          },
        ].map((card) => (
          <div key={card.title} className="bw-card-accent p-6 space-y-2">
            <h2 className="text-lg font-bold text-[#0F2942]">{card.title}</h2>
            <p className="text-sm text-slate-600">{card.text}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// PAGE 11 — Low-Emission Living (/sustainable-living)
export function SustainableLivingPage() {
  usePageTitle('Low-Emission Living');
  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / PUBLIC WEBSITE"
        badgeText="Cleaner daily mobility & energy choices"
        title="Low-Emission Living"
        subtitle="Reduce local roadside exposure and long-term emissions together."
        icon={Bus}
      />
      <div className="bw-card p-5 bg-[#E8F7F2] border-teal-200 text-sm text-slate-700 space-y-2">
        <div className="font-bold text-[#0F2942] flex items-center gap-2">
          <Info className="h-4 w-4 text-[#0F8A7B]" />
          Greenhouse Gases vs Local Air Pollutants
        </div>
        <p>
          Greenhouse gases such as CO2 drive long-term global climate warming, whereas local air
          pollutants (PM2.5, NO2, SO2, CO, O3) directly affect immediate urban air quality and
          respiratory comfort. Shifting trips from solo cars to metro rail, buses, carpooling, or
          cycling (when AQI is safe) helps reduce both.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {[
          { icon: Bus, title: 'Public Transit & Metro', desc: 'Cuts per-passenger corridor emissions and eases road dust resuspension.' },
          { icon: Wind, title: 'Carpooling & Trip Chaining', desc: 'Combining errands avoids cold-start tailpipe emission spikes.' },
          { icon: CheckSquare, title: 'Energy & Household Choices', desc: 'Clean electric/induction cooking with ventilation reduces indoor combustion demand.' },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <div key={item.title} className="bw-card-accent p-5 space-y-2">
              <Icon className="h-5 w-5 text-[#0F8A7B]" />
              <h2 className="font-bold text-[#0F2942]">{item.title}</h2>
              <p className="text-sm text-slate-600">{item.desc}</p>
            </div>
          );
        })}
      </div>
      <Link to="/dashboard/impact" className="bw-btn-primary inline-flex">
        Open Environmental Impact Calculator →
      </Link>
    </div>
  );
}

// PAGE 12 — How It Works (/how-it-works)
export function HowItWorksPage() {
  usePageTitle('How BreatheWise AI Works');
  const steps = [
    'User selects a city, monitoring station, or saved household location.',
    'Backend adapter queries CPCB / data.gov.in, OpenAQ v3, and Open-Meteo atmospheric observations.',
    'Measurement validator checks timestamps, physical units, and freshness (Fresh / Delayed / Stale / Unavailable).',
    'Provider-specific identities remain separated—raw concentrations are never mislabelled as CPCB AQI.',
    'User household preferences (children, older adults, outdoor worker flags) are loaded securely.',
    'Deterministic policy rules + Google Gemini SDK generate structured, explainable JSON advice.',
    'User receives actionable indoor, outdoor, and commute alternatives with full source attribution.',
  ];
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / ARCHITECTURE"
        badgeText="End-to-end explainable pipeline"
        title="How It Works"
        subtitle="From verified environmental observations to transparent family guidance."
      />
      <div className="bw-card p-6 space-y-4">
        {steps.map((s, idx) => (
          <div key={s} className="flex items-start gap-3 pb-3 border-b last:border-b-0 border-slate-100">
            <span className="h-7 w-7 rounded-full bg-[#0F8A7B] text-white text-xs font-bold flex items-center justify-center shrink-0">
              {idx + 1}
            </span>
            <p className="text-sm text-slate-700 pt-1">{s}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// PAGE 13 — About Us (/about)
export function AboutPage() {
  usePageTitle('About BreatheWise AI');
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / ABOUT"
        badgeText="Independent environmental awareness platform"
        title="About BreatheWise AI"
        subtitle="Built for PromptWars: Virtual Challenge 06 — Urban Air Quality Assistant."
      />
      <div className="bw-card-accent p-6 space-y-4 text-sm text-slate-700 leading-relaxed">
        <p>
          <strong>BreatheWise AI</strong> bridges the gap between fragmented environmental
          monitoring tables and practical everyday family decisions.
        </p>
        <p>
          <strong>Our Mission:</strong> Deliver honest, timestamped air quality observations paired
          with explainable AI guidance—never fabricating readings, hiding stale data, or gating
          essential public health awareness behind paywalls.
        </p>
        <p className="text-xs text-slate-500">
          Disclosure: BreatheWise AI is an independent software platform and is not an official
          government agency or certified medical provider.
        </p>
      </div>
    </div>
  );
}

// PAGE 14 — Data Sources & Transparency (/data-sources)
export function DataSourcesPage() {
  usePageTitle('Data Sources & Transparency');
  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / TRANSPARENCY"
        badgeText="Providers, units & freshness rules"
        title="Data Sources & Transparency"
        subtitle="How BreatheWise AI preserves provider identities, units, and timestamps."
        icon={Database}
      />
      <div className="space-y-4">
        {[
          {
            title: 'CPCB / data.gov.in (Resource 3b01bcb8-0b14-4abf-b6f2-c1bfd384ba69)',
            body: 'Supplies Indian regulatory monitoring station readings and official CPCB AQI when reported. Original units (µg/m³ for particulates/gases, mg/m³ for CO) and observation timestamps are preserved verbatim.',
          },
          {
            title: 'OpenAQ API v3',
            body: 'Supplies global and Indian open monitoring sensor measurements via authenticated API requests. OpenAQ raw pollutant values are labelled separately and are never auto-converted into an official CPCB AQI.',
          },
          {
            title: 'Open-Meteo Weather & Atmospheric Air Quality',
            body: 'Provides real-time ambient weather dispersion context and supplementary CAMS model pollutant concentrations (labelled separately as non-CPCB supplementary data).',
          },
          {
            title: 'Freshness Thresholds',
            body: 'Readings ≤ 90 minutes old are marked Fresh; ≤ 6 hours Delayed; > 6 hours Stale; missing timestamps are Unavailable.',
          },
        ].map((card) => (
          <div key={card.title} className="bw-card-accent p-6 space-y-2">
            <h2 className="text-base font-bold text-[#0F2942] flex items-center gap-2">
              <Database className="h-4 w-4 text-[#0F8A7B]" />
              {card.title}
            </h2>
            <p className="text-sm text-slate-600">{card.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

// PAGE 15 — FAQ (/faq)
export function FaqPage() {
  usePageTitle('Frequently Asked Questions');
  const [query, setQuery] = useState('');
  const faqs = [
    { cat: 'AQI & Data', q: 'Why does an OpenAQ or Open-Meteo station say "Unavailable" for Official AQI?', a: 'Those providers supply raw or atmospheric pollutant concentrations rather than an official Indian CPCB composite AQI. We keep them separate for scientific accuracy.' },
    { cat: 'AQI & Data', q: 'What do Fresh, Delayed, and Stale mean?', a: 'They reflect how recently the monitoring station updated its observation relative to current time.' },
    { cat: 'AI Assistant', q: 'How does BreatheWise Copilot avoid hallucinating numbers?', a: 'Our backend injects verified MongoDB/provider JSON into strict schema prompts and runs deterministic post-checks.' },
    { cat: 'Indoor Air', q: 'Are houseplants enough to clean indoor PM2.5?', a: 'No. Source control, kitchen exhaust ventilation, damp dusting, and HEPA filtration are far more effective.' },
    { cat: 'Payments', q: 'How do BreatheWise Plus payments work?', a: 'Optional plans are processed in INR via Razorpay Standard Checkout with server-side order pricing and HMAC SHA-256 verification.' },
    { cat: 'Payments', q: 'What is the refund policy?', a: 'Captured payments may be requested for refund review within 7 days via your User Portal.' },
    { cat: 'Privacy', q: 'Can I delete my AI conversations and family profile?', a: 'Yes. Use Privacy Settings in your dashboard to clear family preferences, saved locations, or AI chat history.' },
  ];

  const filtered = faqs.filter(
    (f) =>
      f.q.toLowerCase().includes(query.toLowerCase()) ||
      f.a.toLowerCase().includes(query.toLowerCase()) ||
      f.cat.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      <PageBanner
        eyebrow="BREATHEWISE AI / HELP"
        badgeText="Searchable answers"
        title="Frequently Asked Questions"
        subtitle="Everything about AQI data, AI Copilot, indoor guidance, payments, and privacy."
        icon={HelpCircle}
      />
      <div className="relative">
        <Search className="h-4 w-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search FAQs (AQI, PM2.5, Razorpay, privacy, indoor air)..."
          className="bw-input pl-10 rounded-full"
        />
      </div>
      <div className="space-y-3">
        {filtered.map((item) => (
          <div key={item.q} className="bw-card p-5 space-y-1.5">
            <div className="text-[11px] font-bold uppercase text-[#0F8A7B]">{item.cat}</div>
            <h2 className="text-base font-bold text-[#0F2942]">{item.q}</h2>
            <p className="text-sm text-slate-600">{item.a}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

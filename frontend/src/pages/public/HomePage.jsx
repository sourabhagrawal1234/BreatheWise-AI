import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Search,
  Wind,
  Sparkles,
  Users,
  MapPin,
  Recycle,
  ArrowRight,
  Crosshair,
  FileText,
  CheckCircle2,
  Trees,
  Clock,
  ChevronDown,
} from 'lucide-react';
import { api } from '../../services/api.js';
import {
  usePageTitle,
  AqiBadge,
  FreshnessBadge,
  SourceTypeBadge,
  AqiRingGauge,
  LoadingSkeleton,
} from '../../components/common/UI.jsx';
import { formatTimestamp, formatConcentration } from '../../utils/aqiHelpers.js';
import { LocationAutocomplete } from '../../components/common/LocationAutocomplete.jsx';

const HOME_FAQS = [
  {
    q: 'Where does BreatheWise AI get its air quality readings?',
    a: 'We integrate with CPCB / data.gov.in for Indian regulatory AQI, OpenAQ API v3 for open station sensors, and Open-Meteo atmospheric observations when official station keys are not yet configured. Every reading shows its exact source and timestamp.',
  },
  {
    q: 'Does BreatheWise AI ever invent or estimate missing AQI numbers?',
    a: 'No. When a source provides only raw pollutant concentrations without an official CPCB composite AQI, Official AQI is marked N/A / Unavailable rather than fabricated.',
  },
  {
    q: 'Is BreatheWise Copilot medical advice?',
    a: 'No. BreatheWise Copilot provides explainable environmental and lifestyle guidance grounded in verified pollutant readings and your household preferences.',
  },
  {
    q: 'Do I have to pay to view live AQI or safety guidance?',
    a: 'Never. Core public air quality monitoring, city search, guides, and fair-use AI assistance remain free for everyone.',
  },
];

export function HomePage() {
  usePageTitle('Understand Your Air. Protect What Matters.');
  const navigate = useNavigate();
  const [cityInput, setCityInput] = useState('');
  const [previewState, setPreviewState] = useState({
    loading: true,
    items: [],
    error: '',
  });
  const [openFaq, setOpenFaq] = useState(0);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        let res = await api.get('/air-quality/search');
        let items = res.data.data?.items || [];
        if (items.length === 0) {
          res = await api.get('/air-quality/search', { params: { city: 'Bhopal', refresh: 'true' } });
          items = res.data.data?.items || [];
        }
        if (!active) return;
        setPreviewState({ loading: false, items, error: '' });
      } catch {
        if (!active) return;
        setPreviewState({
          loading: false,
          items: [],
          error: 'Unable to reach monitoring API.',
        });
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleCitySearch = (e) => {
    e.preventDefault();
    const q = cityInput.trim();
    navigate(q ? `/air-quality?city=${encodeURIComponent(q)}` : '/air-quality');
  };

  const featured =
    previewState.items.find((i) => i.latestMeasurement?.pollutants?.length > 0) ||
    previewState.items[0] ||
    null;
  const featuredStation = featured?.station;
  const featuredReading = featured?.latestMeasurement;
  const featuredPrimaryPollutant =
    featuredReading?.pollutants?.find((p) => p.pollutant === 'PM2.5') ||
    featuredReading?.pollutants?.find((p) => p.pollutant === 'PM10') ||
    featuredReading?.pollutants?.[0] ||
    null;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-10">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-white shadow-[0_14px_40px_rgba(6,56,43,0.08)]">
        <img
          src="/assets/city-family-lake.webp"
          alt="Family walking in clean urban park"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#F4F7F6] via-[#F4F7F6]/94 to-white/30" />

        <div className="relative p-6 sm:p-10 lg:p-12 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#E2F7EC] border border-emerald-200 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#064E3B]">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Cleaner Air · Healthier Tomorrow
            </div>

            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-[#06382B] leading-[1.1]">
              Understand Your Air.
              <br />
              <span className="text-[#0F8A7B]">Protect What Matters.</span>
            </h1>

            <p className="text-sm sm:text-base text-slate-600 max-w-xl leading-relaxed">
              Your intelligent urban air quality assistant, helping you and your family stay safe,
              healthy and informed with source-verified CPCB, OpenAQ, and atmospheric data.
            </p>

            <form onSubmit={handleCitySearch} className="flex flex-wrap items-center gap-2.5 pt-1">
              <div className="w-full sm:flex-1 sm:min-w-[220px] sm:max-w-xs">
                <LocationAutocomplete
                  mode="city"
                  value={cityInput}
                  onChange={setCityInput}
                  onSelectOption={(opt) => navigate(`/air-quality?city=${encodeURIComponent(opt.city)}`)}
                  leftIcon={Search}
                  showIcon
                  placeholder="Search city (e.g., Bhopal, Indore)..."
                  inputClassName="w-full rounded-full border border-slate-200 bg-white/95 py-2.5 text-sm text-[#06382B] shadow-sm focus:border-[#0F8A7B] focus:outline-none"
                />
              </div>
              <button type="submit" className="w-full sm:w-auto bw-btn-primary py-2.5 px-5 text-xs sm:text-sm">
                Explore Live AQI
                <ArrowRight className="h-4 w-4" />
              </button>
              <Link to="/dashboard/assistant" className="w-full sm:w-auto bw-btn-secondary py-2.5 px-5 text-xs sm:text-sm">
                <Sparkles className="h-4 w-4 text-[#0F8A7B]" />
                Get Personalised Guidance
              </Link>
            </form>
          </div>

          {/* Right Frosted Live Station Preview Card */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl bg-white/96 backdrop-blur-md border border-emerald-100/80 shadow-xl p-5 sm:p-6 space-y-4">
              {previewState.loading ? (
                <LoadingSkeleton rows={2} />
              ) : featuredStation ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-sm font-bold text-[#06382B]">
                      <Sparkles className="h-4 w-4 text-[#0F8A7B]" />
                      {featuredStation.city}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <SourceTypeBadge entry={featured} />
                      <FreshnessBadge freshness={featuredReading?.freshness} />
                      {featured?.dataOrigin !== 'live_api' && (
                        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                          Cached preview
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-5">
                    <div className="flex flex-col items-center gap-1.5 shrink-0">
                      <AqiRingGauge
                        aqi={featuredReading?.officialAqi}
                        category={featuredReading?.aqiCategory}
                        primaryPollutant={featuredPrimaryPollutant}
                      />
                      {(featuredReading?.officialAqi === null || featuredReading?.officialAqi === undefined) && (
                        <span className="rounded-full bg-slate-100 border border-slate-200 px-2 py-0.5 text-[9px] font-bold text-slate-600">
                          Official AQI unavailable
                        </span>
                      )}
                    </div>
                    <div className="w-full flex-1 space-y-1.5 text-xs min-w-0">
                      {['PM2.5', 'PM10', 'NO2', 'SO2', 'O3'].map((code) => {
                        const found = featuredReading?.pollutants?.find(
                          (p) => p.pollutant === code
                        );
                        return (
                          <div key={code} className="flex items-center justify-between gap-2">
                            <span className="text-slate-500 font-medium shrink-0">{code}</span>
                            <span className="font-bold text-[#06382B] tabular-nums text-right truncate">
                              {found ? `${formatConcentration(found.value)} ${found.unit}` : 'Unavailable'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1 truncate tabular-nums">
                      <Clock className="h-3 w-3 shrink-0" />
                      {featuredStation.provider.toUpperCase()} ·{' '}
                      {formatTimestamp(featuredReading?.measurementTime)}
                    </span>
                    <Link
                      to={`/stations/${encodeURIComponent(featuredStation.stationKey)}`}
                      className="font-semibold text-[#0F8A7B] hover:underline shrink-0"
                    >
                      Details →
                    </Link>
                  </div>
                </>
              ) : (
                <div className="space-y-3 text-xs text-slate-600">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-[#06382B]">Live Station Preview</span>
                    <AqiBadge aqi={null} category="Unavailable" />
                  </div>
                  <p>
                    {previewState.error ||
                      'No live monitoring observations are cached yet. Search a city to retrieve real-time readings from configured providers.'}
                  </p>
                  <Link
                    to="/air-quality"
                    className="inline-flex items-center gap-1 font-semibold text-[#0F8A7B] hover:underline"
                  >
                    Open Live Air Quality →
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 5 Feature Quick-Action Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          {
            icon: Wind,
            bg: 'bg-emerald-50 text-emerald-700',
            title: 'Live AQI',
            sub: 'Real-time source data',
            to: '/air-quality',
          },
          {
            icon: Sparkles,
            bg: 'bg-teal-50 text-teal-700',
            title: 'AI Assistant',
            sub: 'Personalised advice',
            to: '/dashboard/assistant',
          },
          {
            icon: Users,
            bg: 'bg-sky-50 text-sky-700',
            title: 'Family Safety',
            sub: 'Guidance for everyone',
            to: '/dashboard/family',
          },
          {
            icon: MapPin,
            bg: 'bg-rose-50 text-rose-600',
            title: 'Air Quality Map',
            sub: 'Explore nearby stations',
            to: '/map',
          },
          {
            icon: Recycle,
            bg: 'bg-lime-50 text-lime-700',
            title: 'Sustainable Living',
            sub: 'Lower-emission choices',
            to: '/sustainable-living',
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.title}
              to={card.to}
              className="bw-card p-4 flex items-center justify-between gap-3 hover:border-teal-400 hover:-translate-y-0.5 transition"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className={`h-10 w-10 rounded-full flex items-center justify-center shrink-0 ${card.bg}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[#06382B] truncate">{card.title}</div>
                  <div className="text-[11px] text-slate-500 truncate">{card.sub}</div>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-[#0F8A7B] shrink-0" />
            </Link>
          );
        })}
      </section>

      {/* How It Works + Why Air Quality Matters */}
      <section className="grid lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 space-y-4">
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#06382B] text-center lg:text-left">
            How It Works
          </h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                step: '1',
                icon: Crosshair,
                title: 'Choose a Location',
                desc: 'Find your city or monitoring area',
              },
              {
                step: '2',
                icon: FileText,
                title: 'Get Real Data',
                desc: 'CPCB, OpenAQ & atmospheric sources',
              },
              {
                step: '3',
                icon: Sparkles,
                title: 'AI Analysis',
                desc: 'Understand readings & limits clearly',
              },
              {
                step: '4',
                icon: CheckCircle2,
                title: 'Get Recommendations',
                desc: 'For healthier daily family choices',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.step} className="bw-card p-5 text-center relative mt-3 pt-7 space-y-2">
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 h-7 w-7 rounded-full bg-[#064E3B] text-white text-xs font-extrabold flex items-center justify-center shadow">
                    {item.step}
                  </span>
                  <Icon className="h-5 w-5 text-[#0F8A7B] mx-auto" />
                  <h3 className="text-sm font-bold text-[#06382B]">{item.title}</h3>
                  <p className="text-xs text-slate-500">{item.desc}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4">
          <div className="h-full rounded-3xl border border-emerald-200/70 bg-gradient-to-br from-[#ECF9F1] to-[#E0F5EB] p-6 flex flex-col justify-between space-y-4">
            <div className="space-y-2.5">
              <div className="h-10 w-10 rounded-xl bg-white/80 text-[#064E3B] flex items-center justify-center shadow-sm">
                <Trees className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-extrabold text-[#06382B]">Why Air Quality Matters</h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Understand pollution conditions and make informed everyday choices for children,
                older adults, and outdoor routines—especially during winter smog.
              </p>
            </div>
            <div>
              <Link to="/pollutant-guide" className="bw-btn-primary py-2 px-4 text-xs">
                Learn More →
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Dark Forest Green & Teal CTA Banner */}
      <section className="rounded-3xl bg-gradient-to-r from-[#06382B] via-[#064E3B] to-[#0F8A7B] text-white p-6 sm:p-8 flex flex-wrap items-center justify-between gap-6 shadow-md">
        <div className="space-y-1">
          <h2 className="text-xl sm:text-2xl font-extrabold">Join a Greener Tomorrow</h2>
          <p className="text-xs sm:text-sm text-emerald-100">
            Choose lower-emission transport options and help build a cleaner urban future.
          </p>
        </div>

        <Link
          to="/sustainable-living"
          className="inline-flex items-center gap-2 rounded-full bg-[#B4F05E] text-[#06382B] px-5 py-2.5 text-xs sm:text-sm font-bold shadow hover:brightness-105 transition"
        >
          Explore Sustainable Living →
        </Link>

        <div className="text-left lg:text-right text-xs">
          <div className="text-emerald-200 font-semibold">Our Data Sources</div>
          <div className="font-bold text-white mt-0.5">CPCB · OpenAQ · data.gov.in · Open-Meteo</div>
        </div>
      </section>

      {/* FAQ Preview + Authenticity Card */}
      <section className="grid lg:grid-cols-12 gap-6 pt-2">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold text-[#06382B]">Frequently Asked Questions</h2>
            <Link to="/faq" className="text-xs font-bold text-[#0F8A7B] hover:underline">
              All FAQs →
            </Link>
          </div>
          {HOME_FAQS.map((item, idx) => (
            <div key={item.q} className="bw-card overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? -1 : idx)}
                className="w-full px-5 py-3.5 text-left flex items-center justify-between gap-4 font-bold text-xs sm:text-sm text-[#06382B]"
              >
                <span>{item.q}</span>
                <ChevronDown
                  className={`h-4 w-4 shrink-0 transition-transform ${
                    openFaq === idx ? 'rotate-180' : ''
                  }`}
                />
              </button>
              {openFaq === idx && (
                <div className="px-5 pb-4 text-xs sm:text-sm text-slate-600 border-t border-slate-100 pt-3">
                  {item.a}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="lg:col-span-5 flex flex-col gap-4 justify-between">
          <div className="bw-card-accent p-6 space-y-3">
            <h3 className="text-lg font-extrabold text-[#06382B]">
              Indoor Air & Daily Safety Guides
            </h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Learn why kitchen exhaust ventilation, damp dusting, and HEPA filtration matter far
              more than houseplants alone, and how Indian National AQI bands guide outdoor plans.
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <Link to="/indoor-air" className="bw-btn-secondary py-1.5 px-4 text-xs">
                Indoor Air Guide
              </Link>
              <Link to="/aqi-guide" className="bw-btn-secondary py-1.5 px-4 text-xs">
                AQI Categories
              </Link>
            </div>
          </div>

          <div className="bw-card p-5 text-xs text-slate-600 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="font-bold text-[#06382B]">Honest Data & Real Feedback</div>
              <p className="mt-0.5">
                No fabricated reviews or synthetic AQI numbers.{' '}
                <Link to="/feedback" className="text-[#0F8A7B] font-semibold hover:underline">
                  Share feedback →
                </Link>
              </p>
            </div>
            <Link to="/pricing" className="w-full sm:w-auto bw-btn-primary py-2 px-4 text-xs shrink-0 text-center">
              Pricing
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

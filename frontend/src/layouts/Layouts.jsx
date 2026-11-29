import React, { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  Leaf,
  Menu,
  X,
  LayoutDashboard,
  MapPin,
  Users,
  Bot,
  CalendarClock,
  Home,
  Route,
  Calculator,
  Sparkles,
  LineChart,
  FileText,
  Bell,
  Settings,
  Shield,
  Lock,
  LifeBuoy,
  CreditCard,
  Receipt,
  LogOut,
  Activity,
  AlertTriangle,
  Megaphone,
  MessageSquare,
  FileEdit,
  Sliders,
  Database,
  Server,
  Wrench,
  BadgeIndianRupee,
  RefreshCcw,
  Tag,
  ChevronDown,
  Wind,
  Compass,
  Map as MapIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { LocationAutocomplete } from '../components/common/LocationAutocomplete.jsx';

function SkipToContentLink() {
  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:rounded-lg focus:bg-[#064E3B] focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-white focus:shadow-lg"
    >
      Skip to main content
    </a>
  );
}

export function BrandLogo({ dark = false }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 shrink-0">
      <div
        className={`flex h-10 w-10 items-center justify-center rounded-xl shadow-sm border ${
          dark
            ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30'
            : 'bg-gradient-to-br from-[#064E3B] to-[#0F8A7B] text-white border-emerald-700/20'
        }`}
      >
        <Leaf className="h-5 w-5" />
      </div>
      <div className="leading-tight min-w-0">
        <div className={`text-sm sm:text-base font-extrabold tracking-tight truncate ${dark ? 'text-white' : 'text-[#06382B]'}`}>
          BreatheWise <span className={dark ? 'text-emerald-300' : 'text-[#0F8A7B]'}>AI</span>
        </div>
        <div className={`hidden min-[380px]:block text-[10px] font-medium truncate ${dark ? 'text-emerald-200/80' : 'text-slate-500'}`}>
          Environmental Intelligence Platform
        </div>
      </div>
    </Link>
  );
}

export function PublicLayout({ children }) {
  const { user, entitlements, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [guidesOpen, setGuidesOpen] = useState(false);
  const [locationPick, setLocationPick] = useState('');
  const navigate = useNavigate();

  const handleHeaderLocationSubmit = (e) => {
    e.preventDefault();
    const q = locationPick.trim();
    if (q) {
      navigate(`/air-quality?city=${encodeURIComponent(q)}`);
      setMobileOpen(false);
    } else {
      navigate('/air-quality');
    }
  };

  const initials = (user?.name || 'BW')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const portalPath =
    user?.role === 'admin'
      ? '/admin/dashboard'
      : user?.role === 'staff'
        ? '/staff/dashboard'
        : '/dashboard';

  const guideLinks = [
    { label: 'Pollutant Guide', to: '/pollutant-guide' },
    { label: 'Indian AQI Categories', to: '/aqi-guide' },
    { label: 'Indoor Air Guide', to: '/indoor-air' },
    { label: 'Healthy Daily Lifestyle', to: '/healthy-living' },
    { label: 'Low-Emission Living', to: '/sustainable-living' },
    { label: 'How It Works', to: '/how-it-works' },
    { label: 'Data Sources & Transparency', to: '/data-sources' },
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <SkipToContentLink />
      <header className="sticky top-0 z-40 border-b border-teal-100/80 bg-white/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <BrandLogo />

          <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1 text-[11px] xl:text-xs font-semibold text-slate-600 min-w-0">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-full px-2 xl:px-3 py-1.5 transition shrink-0 ${
                  isActive ? 'bg-[#E6F7F2] text-[#0B7168]' : 'hover:text-[#0F2942] hover:bg-slate-50'
                }`
              }
            >
              <Home className="hidden xl:block h-3.5 w-3.5" />
              Home
            </NavLink>
            <NavLink
              to="/air-quality"
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-full px-2 xl:px-3 py-1.5 transition shrink-0 ${
                  isActive ? 'bg-[#E6F7F2] text-[#0B7168]' : 'hover:text-[#0F2942] hover:bg-slate-50'
                }`
              }
            >
              <Wind className="hidden xl:block h-3.5 w-3.5" />
              Live AQI
            </NavLink>
            <NavLink
              to="/explore-cities"
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-full px-2 xl:px-3 py-1.5 transition shrink-0 ${
                  isActive ? 'bg-[#E6F7F2] text-[#0B7168]' : 'hover:text-[#0F2942] hover:bg-slate-50'
                }`
              }
            >
              <Compass className="hidden xl:block h-3.5 w-3.5" />
              Explore
            </NavLink>
            <NavLink
              to="/map"
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-full px-2 xl:px-3 py-1.5 transition shrink-0 ${
                  isActive ? 'bg-[#E6F7F2] text-[#0B7168]' : 'hover:text-[#0F2942] hover:bg-slate-50'
                }`
              }
            >
              <MapIcon className="hidden xl:block h-3.5 w-3.5" />
              Map
            </NavLink>

            <div
              className="relative"
              onMouseEnter={() => setGuidesOpen(true)}
              onMouseLeave={() => setGuidesOpen(false)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setGuidesOpen(false);
              }}
            >
              <button
                type="button"
                aria-expanded={guidesOpen}
                aria-haspopup="menu"
                onClick={() => setGuidesOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full px-2 xl:px-3 py-1.5 hover:text-[#0F2942] hover:bg-slate-50 shrink-0"
              >
                Guides
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
              {guidesOpen && (
                <div className="absolute left-0 top-full pt-1 w-56 z-50">
                  <div className="rounded-2xl border border-teal-100 bg-white p-2 shadow-xl space-y-0.5">
                    {guideLinks.map((g) => (
                      <Link
                        key={g.to}
                        to={g.to}
                        onClick={() => setGuidesOpen(false)}
                        className="block rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-[#E6F7F2] hover:text-[#0B7168]"
                      >
                        {g.label}
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <NavLink
              to="/about"
              className={({ isActive }) =>
                `rounded-full px-2 xl:px-3 py-1.5 transition shrink-0 ${
                  isActive ? 'bg-[#E6F7F2] text-[#0B7168]' : 'hover:text-[#0F2942] hover:bg-slate-50'
                }`
              }
            >
              About
            </NavLink>
            <NavLink
              to="/faq"
              className={({ isActive }) =>
                `rounded-full px-2 xl:px-3 py-1.5 transition shrink-0 ${
                  isActive ? 'bg-[#E6F7F2] text-[#0B7168]' : 'hover:text-[#0F2942] hover:bg-slate-50'
                }`
              }
            >
              FAQ
            </NavLink>
            <NavLink
              to="/pricing"
              className={({ isActive }) =>
                `rounded-full px-2 xl:px-3 py-1.5 transition shrink-0 ${
                  isActive ? 'bg-[#E6F7F2] text-[#0B7168]' : 'hover:text-[#0F2942] hover:bg-slate-50'
                }`
              }
            >
              Pricing
            </NavLink>
          </nav>

          <div className="hidden md:flex items-center gap-2 shrink-0">
            <form onSubmit={handleHeaderLocationSubmit} className="w-40 lg:hidden xl:block xl:w-52">
              <LocationAutocomplete
                mode="city"
                value={locationPick}
                onChange={setLocationPick}
                onSelectOption={(opt) => {
                  setLocationPick(opt.city);
                  navigate(`/air-quality?city=${encodeURIComponent(opt.city)}`);
                }}
                leftIcon={MapPin}
                showIcon
                placeholder="Select city (e.g., Bhopal)"
                inputClassName="w-full rounded-full border border-slate-200 bg-slate-50/90 py-1.5 text-xs text-[#0D2821] focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </form>
            {user ? (
              <>
                <Link
                  to={portalPath}
                  className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/80 pl-1.5 pr-3 py-1 text-xs font-bold text-[#064E3B] hover:bg-emerald-100 transition"
                >
                  <span className="h-6 w-6 rounded-full bg-[#064E3B] text-white text-[10px] font-extrabold flex items-center justify-center">
                    {initials}
                  </span>
                  <span className="max-w-[90px] truncate">{user.name}</span>
                  <span className="hidden xl:inline text-[10px] font-semibold text-teal-700">
                    · {entitlements?.planName || 'Portal'}
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="bw-btn-secondary py-1.5 px-3.5 text-xs"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link to="/login" className="bw-btn-secondary py-1.5 px-4 text-xs">
                  Login
                </Link>
                <Link to="/register" className="bw-btn-primary py-1.5 px-4 text-xs">
                  Register
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            className="lg:hidden rounded-xl p-2 text-slate-600 hover:bg-slate-100"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-expanded={mobileOpen}
            aria-label="Toggle menu"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
            <form onSubmit={handleHeaderLocationSubmit}>
              <LocationAutocomplete
                id="public-mobile-city-search"
                ariaLabel="Select monitoring city"
                mode="city"
                value={locationPick}
                onChange={setLocationPick}
                onSelectOption={(opt) => {
                  setLocationPick(opt.city);
                  setMobileOpen(false);
                  navigate(`/air-quality?city=${encodeURIComponent(opt.city)}`);
                }}
                leftIcon={MapPin}
                showIcon
                placeholder="Select monitoring city (e.g., Bhopal, Indore)..."
                inputClassName="bw-input rounded-full"
              />
            </form>
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-1.5 text-xs font-semibold">
              {[
                { label: 'Home', to: '/' },
                { label: 'Live AQI', to: '/air-quality' },
                { label: 'Explore Cities', to: '/explore-cities' },
                { label: 'Map', to: '/map' },
                { label: 'Pollutant Guide', to: '/pollutant-guide' },
                { label: 'AQI Categories', to: '/aqi-guide' },
                { label: 'Indoor Air', to: '/indoor-air' },
                { label: 'Data Sources', to: '/data-sources' },
                { label: 'About', to: '/about' },
                { label: 'FAQ', to: '/faq' },
                { label: 'Pricing', to: '/pricing' },
              ].map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl px-3 py-2 text-slate-700 hover:bg-[#E6F7F2]"
                >
                  {item.label}
                </Link>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
              {user ? (
                <>
                  <Link
                    to={portalPath}
                    onClick={() => setMobileOpen(false)}
                    className="bw-btn-primary flex-1 text-center text-xs"
                  >
                    Open Portal
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      logout();
                    }}
                    className="bw-btn-secondary text-xs px-4"
                  >
                    Logout
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="bw-btn-secondary flex-1 text-center text-xs"
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileOpen(false)}
                    className="bw-btn-primary flex-1 text-center text-xs"
                  >
                    Register
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </header>

      <main id="main-content" className="flex-1">
        {children || <Outlet />}
      </main>

      <footer className="border-t border-teal-900/20 bg-[#072B29] text-slate-300 mt-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 text-sm">
          <div>
            <BrandLogo dark />
            <p className="mt-3 text-xs text-teal-100/75 leading-relaxed">
              Your Intelligent Urban Air Quality & Family Safety Assistant. Built for explainable
              environmental awareness using verified CPCB, OpenAQ, and Open-Meteo observations.
            </p>
          </div>
          <div>
            <h4 className="font-semibold text-white mb-3">Air Quality & Guides</h4>
            <ul className="space-y-2 text-xs">
              <li><Link to="/air-quality" className="hover:text-teal-300">Live Air Quality</Link></li>
              <li><Link to="/explore-cities" className="hover:text-teal-300">City Explorer</Link></li>
              <li><Link to="/map" className="hover:text-teal-300">Interactive Map</Link></li>
              <li><Link to="/pollutant-guide" className="hover:text-teal-300">Pollutant Guide</Link></li>
              <li><Link to="/aqi-guide" className="hover:text-teal-300">Indian AQI Categories</Link></li>
              <li><Link to="/indoor-air" className="hover:text-teal-300">Indoor Air Guide</Link></li>
              <li><Link to="/healthy-living" className="hover:text-teal-300">Healthy Daily Lifestyle</Link></li>
              <li><Link to="/sustainable-living" className="hover:text-teal-300">Low-Emission Living</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-semibold text-white mb-3">Platform & Transparency</h4>
            <ul className="space-y-2 text-xs">
              <li><Link to="/how-it-works" className="hover:text-teal-300">How It Works</Link></li>
              <li><Link to="/about" className="hover:text-teal-300">About BreatheWise AI</Link></li>
              <li><Link to="/data-sources" className="hover:text-teal-300">Data Sources & Attribution</Link></li>
              <li><Link to="/faq" className="hover:text-teal-300">FAQ</Link></li>
              <li><Link to="/contact" className="hover:text-teal-300">Contact Us</Link></li>
              <li><Link to="/report-issue" className="hover:text-teal-300">Report a Problem</Link></li>
              <li><Link to="/feedback" className="hover:text-teal-300">Community Feedback</Link></li>
              <li><Link to="/payment-support" className="hover:text-teal-300">Payment Support</Link></li>
            </ul>
          </div>
          <div>
            <h4 className="font-semibold text-white mb-3">Legal & Policies</h4>
            <ul className="space-y-2 text-xs">
              <li><Link to="/privacy-policy" className="hover:text-teal-300">Privacy Policy</Link></li>
              <li><Link to="/terms" className="hover:text-teal-300">Terms & Conditions</Link></li>
              <li><Link to="/refund-policy" className="hover:text-teal-300">Refund & Cancellation Policy</Link></li>
              <li><Link to="/cookie-policy" className="hover:text-teal-300">Cookie Policy</Link></li>
              <li><Link to="/disclaimer" className="hover:text-teal-300">Data & Medical Disclaimer</Link></li>
              <li><Link to="/accessibility" className="hover:text-teal-300">Accessibility Statement</Link></li>
              <li><Link to="/notifications" className="hover:text-teal-300">Public Advisories & Notices</Link></li>
            </ul>
          </div>
        </div>
        <div className="border-t border-teal-900/60 py-4 px-4 text-center text-xs text-teal-200/70">
          © {new Date().getFullYear()} BreatheWise AI · Educational environmental guidance only; not medical advice.
        </div>
      </footer>
    </div>
  );
}

export function AuthLayout({ children }) {
  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <SkipToContentLink />
      {/* Left Visual Split Panel */}
      <div className="hidden lg:flex relative overflow-hidden flex-col justify-between p-10 text-white">
        <img
          src="/assets/city-family-lake.webp"
          alt="Urban family near clean lakefront park"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#063A3B]/80 via-[#084D4A]/65 to-[#063A3B]/75" />
        <div className="relative z-10 space-y-6">
          <div className="inline-block rounded-2xl bg-white/95 px-4 py-2.5 shadow-md">
            <BrandLogo />
          </div>
          <div className="max-w-md space-y-3 pt-4">
            <div className="text-[11px] font-bold uppercase tracking-widest text-emerald-200">
              YOUR AIR. YOUR DAY. YOUR CHOICES.
            </div>
            <h2 className="text-4xl font-extrabold leading-tight">
              Understand your air.{' '}
              <span className="text-[#8CE99A]">Protect what matters.</span>
            </h2>
            <p className="text-sm text-teal-50/90 leading-relaxed">
              Clear environmental information for healthier everyday family decisions.
            </p>
          </div>
        </div>
        <div className="relative z-10 text-xs text-teal-100/80">
          CPCB · OpenAQ · Open-Meteo · Google Gemini Grounded Guidance
        </div>
      </div>

      {/* Right Mint Form Canvas */}
      <div className="flex flex-col bg-gradient-to-br from-[#F2FBF9] to-[#E6F7F2]">
        <div className="p-5 flex items-center justify-between lg:justify-end">
          <div className="lg:hidden">
            <BrandLogo />
          </div>
          <Link to="/air-quality" className="text-xs font-semibold text-[#0B7168] hover:underline">
            Explore Public Live AQI →
          </Link>
        </div>
        <main id="main-content" className="flex-1 flex items-center justify-center px-4 py-6">
          <div className="w-full max-w-md">{children || <Outlet />}</div>
        </main>
      </div>
    </div>
  );
}

export function CheckoutLayout({ children }) {
  return (
    <div className="min-h-screen flex flex-col">
      <SkipToContentLink />
      <header className="border-b border-teal-100 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 min-h-16 py-2 flex flex-wrap items-center justify-between gap-3">
          <BrandLogo />
          <div className="flex items-center gap-3 sm:gap-4 text-xs">
            <Link to="/pricing" className="text-slate-600 hover:text-[#0B7168] font-medium">
              Plans
            </Link>
            <Link to="/dashboard" className="bw-btn-secondary py-1.5 px-3 sm:px-4 text-xs">
              My Account
            </Link>
          </div>
        </div>
      </header>
      <main id="main-content" className="flex-1 mx-auto max-w-6xl w-full px-4 py-6 sm:py-8">
        {children || <Outlet />}
      </main>
      <footer className="border-t border-teal-100 bg-white py-4 px-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-500">
        <Link to="/refund-policy" className="hover:text-teal-700">Refund Policy</Link>
        <Link to="/privacy-policy" className="hover:text-teal-700">Privacy Policy</Link>
        <Link to="/terms" className="hover:text-teal-700">Terms</Link>
        <Link to="/payment-support" className="hover:text-teal-700">Payment Support</Link>
      </footer>
    </div>
  );
}

function SidebarShell({
  workspaceLabel,
  workspaceName,
  sidebarGradient,
  navGroups,
  supportPath = '/dashboard/support',
  children,
}) {
  const { user, entitlements, logout } = useAuth();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const initials = (user?.name || 'BW')
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const navContent = (
    <div className="flex flex-col h-full min-h-0 text-white">
      <div className="shrink-0 px-4 py-3.5 flex items-center justify-between">
        <BrandLogo dark />
        <button
          type="button"
          className="lg:hidden p-1.5 rounded-lg text-white/80 hover:bg-white/10"
          onClick={() => setDrawerOpen(false)}
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="shrink-0 px-4 pb-3">
        <div className="rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-100 flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          {workspaceLabel}
        </div>
      </div>

      <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain bw-sidebar-scroll px-3 pb-4 space-y-4">
        {navGroups.map((group) => (
          <div key={group.heading}>
            <div className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-teal-200/65">
              {group.heading}
            </div>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setDrawerOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium transition ${
                        isActive
                          ? 'bg-gradient-to-r from-[#149888] to-[#0F8A7B] text-white shadow-md'
                          : 'text-teal-50/85 hover:bg-white/10 hover:text-white'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Pinned bottom support & sign-out bar — always visible without scrolling the sidebar */}
      <div className="shrink-0 p-3 space-y-2 border-t border-white/15 bg-black/20">
        <Link
          to={supportPath}
          onClick={() => setDrawerOpen(false)}
          className="block rounded-xl border border-white/15 bg-white/10 px-3 py-2 text-xs hover:bg-white/15 transition"
        >
          <div className="font-semibold text-white">Need a hand?</div>
          <div className="text-[11px] text-teal-100/80">Help & guidance</div>
        </Link>

        <div className="flex items-center justify-between gap-2 rounded-xl bg-black/25 px-3 py-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-full bg-white text-[#064E49] text-xs font-extrabold flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">{user?.name}</div>
              <div className="text-[10px] text-teal-200/80 truncate">{user?.email}</div>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sign Out"
            aria-label="Sign Out"
            className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-teal-50 hover:bg-rose-500 hover:text-white transition shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </div>
  );

  const pageName =
    location.pathname.split('/').filter(Boolean).slice(-1)[0]?.replace(/-/g, ' ') || 'Overview';

  return (
    <div className="min-h-dvh lg:h-dvh lg:overflow-hidden flex">
      <SkipToContentLink />
      <aside className={`hidden lg:flex lg:flex-col w-64 h-dvh shrink-0 bg-gradient-to-b ${sidebarGradient}`}>
        {navContent}
      </aside>

      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex h-dvh"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation"
        >
          <div className={`w-72 max-w-[82vw] h-full flex flex-col bg-gradient-to-b ${sidebarGradient} shadow-2xl`}>
            {navContent}
          </div>
          <button
            type="button"
            aria-label="Close navigation menu"
            className="flex-1 bg-slate-900/50 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0 lg:h-dvh lg:overflow-y-auto lg:overscroll-contain">
        <header className="sticky top-0 z-30 shrink-0 h-14 border-b border-teal-100/80 bg-white/95 backdrop-blur px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 shrink-0"
              aria-expanded={drawerOpen}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-slate-400 hidden sm:inline shrink-0">{workspaceName}</span>
            <span className="text-slate-300 hidden sm:inline shrink-0">/</span>
            <span className="font-semibold text-[#0F2942] capitalize truncate">{pageName}</span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (quickSearch.trim()) {
                  navigate(`/dashboard/air-quality?city=${encodeURIComponent(quickSearch.trim())}`);
                }
              }}
              className="hidden md:block w-44 lg:w-48"
            >
              <LocationAutocomplete
                id="workspace-header-city-search"
                ariaLabel="Jump to city air quality"
                mode="city"
                value={quickSearch}
                onChange={setQuickSearch}
                onSelectOption={(opt) => {
                  setQuickSearch(opt.city);
                  navigate(`/dashboard/air-quality?city=${encodeURIComponent(opt.city)}`);
                }}
                leftIcon={MapPin}
                showIcon
                placeholder="Jump to city AQI..."
                inputClassName="w-full rounded-full border border-slate-200 bg-slate-50 py-1 text-xs focus:border-teal-600 focus:bg-white focus:outline-none"
              />
            </form>
            <Link
              to="/dashboard/notifications"
              className="h-8 w-8 rounded-full border border-slate-200 bg-white flex items-center justify-center text-slate-600 hover:text-teal-700"
              title="Notifications"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
            </Link>
            <div className="hidden sm:flex items-center gap-2 pl-1">
              <div className="h-8 w-8 rounded-full bg-[#E2F7EC] text-[#0B7168] text-xs font-extrabold flex items-center justify-center">
                {initials}
              </div>
              <div className="leading-tight text-xs">
                <div className="font-bold text-[#0F2942] max-w-[110px] truncate">{user?.name}</div>
                <div className="text-[10px] text-slate-500">
                  {entitlements?.planName || user?.role}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              title="Sign Out"
              aria-label="Sign Out"
              className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-600 hover:text-white transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main id="main-content" className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto min-w-0">
          {children || <Outlet />}
        </main>
      </div>
    </div>
  );
}

export function UserLayout({ children }) {
  const groups = [
    {
      heading: 'Overview',
      items: [{ label: 'User Dashboard', to: '/dashboard', icon: LayoutDashboard, end: true }],
    },
    {
      heading: 'Air Quality',
      items: [
        { label: 'My Air Quality', to: '/dashboard/air-quality', icon: Wind },
        { label: 'My Locations', to: '/dashboard/locations', icon: MapPin },
        { label: 'Historical Analytics', to: '/dashboard/history', icon: LineChart },
      ],
    },
    {
      heading: 'Your Wellbeing',
      items: [
        { label: 'Family Profile', to: '/dashboard/family', icon: Users },
        { label: 'AI Assistant', to: '/dashboard/assistant', icon: Bot },
        { label: 'Daily Routine', to: '/dashboard/daily-routine', icon: CalendarClock },
        { label: 'Indoor Air Assistant', to: '/dashboard/indoor-air', icon: Home },
        { label: 'Travel Planner', to: '/dashboard/travel', icon: Route },
        { label: 'Impact Calculator', to: '/dashboard/impact', icon: Calculator },
        { label: 'My Recommendations', to: '/dashboard/recommendations', icon: Sparkles },
      ],
    },
    {
      heading: 'Account & Billing',
      items: [
        { label: 'Saved Reports', to: '/dashboard/reports', icon: FileText },
        { label: 'Notifications', to: '/dashboard/notifications', icon: Bell },
        { label: 'Notification Preferences', to: '/dashboard/notification-settings', icon: Sliders },
        { label: 'Subscription', to: '/dashboard/subscription', icon: CreditCard },
        { label: 'Payment History', to: '/dashboard/payments', icon: Receipt },
        { label: 'Refund Requests', to: '/dashboard/refunds', icon: RefreshCcw },
        { label: 'My Profile', to: '/dashboard/profile', icon: Settings },
        { label: 'Security Settings', to: '/dashboard/security', icon: Shield },
        { label: 'Privacy Settings', to: '/dashboard/privacy', icon: Lock },
        { label: 'Help & Support', to: '/dashboard/support', icon: LifeBuoy },
      ],
    },
  ];
  return (
    <SidebarShell
      workspaceLabel="USER WORKSPACE"
      workspaceName="User workspace"
      sidebarGradient="from-[#06382B] via-[#052E24] to-[#031F18]"
      navGroups={groups}
    >
      {children}
    </SidebarShell>
  );
}

export function StaffLayout({ children }) {
  const groups = [
    {
      heading: 'Workspace',
      items: [{ label: 'Staff Dashboard', to: '/staff/dashboard', icon: LayoutDashboard, end: true }],
    },
    {
      heading: 'Data Operations',
      items: [
        { label: 'Source Monitoring', to: '/staff/providers', icon: Activity },
        { label: 'Station Issue Review', to: '/staff/station-issues', icon: AlertTriangle },
      ],
    },
    {
      heading: 'Content',
      items: [
        { label: 'Advisory Management', to: '/staff/advisories', icon: Megaphone },
        { label: 'Content Management', to: '/staff/content', icon: FileEdit },
        { label: 'Feedback Management', to: '/staff/feedback', icon: MessageSquare },
      ],
    },
    {
      heading: 'Account',
      items: [
        { label: 'Staff Profile', to: '/staff/profile', icon: Settings },
        { label: 'Staff Activity', to: '/staff/activity', icon: FileText },
      ],
    },
  ];
  return (
    <SidebarShell
      workspaceLabel="STAFF WORKSPACE"
      workspaceName="Staff workspace"
      sidebarGradient="from-[#064E3B] via-[#05382E] to-[#03231D]"
      navGroups={groups}
      supportPath="/faq"
    >
      {children}
    </SidebarShell>
  );
}

export function AdminLayout({ children }) {
  const groups = [
    {
      heading: 'Overview',
      items: [{ label: 'Admin Dashboard', to: '/admin/dashboard', icon: LayoutDashboard, end: true }],
    },
    {
      heading: 'People',
      items: [
        { label: 'User Management', to: '/admin/users', icon: Users },
        { label: 'Staff Management', to: '/admin/staff', icon: Shield },
        { label: 'Role Management', to: '/admin/roles', icon: Lock },
      ],
    },
    {
      heading: 'Commerce',
      items: [
        { label: 'Subscription Management', to: '/admin/subscriptions', icon: CreditCard },
        { label: 'Plan Management', to: '/admin/plans', icon: Tag },
        { label: 'Payment Management', to: '/admin/payments', icon: BadgeIndianRupee },
        { label: 'Refund Management', to: '/admin/refunds', icon: RefreshCcw },
        { label: 'Invoice Management', to: '/admin/invoices', icon: Receipt },
        { label: 'Coupon Management', to: '/admin/coupons', icon: Sparkles },
      ],
    },
    {
      heading: 'Data & Content',
      items: [
        { label: 'Provider Management', to: '/admin/providers', icon: Server },
        { label: 'Station Management', to: '/admin/stations', icon: Database },
        { label: 'Advisory Management', to: '/admin/advisories', icon: Megaphone },
        { label: 'Feedback Management', to: '/admin/feedback', icon: MessageSquare },
      ],
    },
    {
      heading: 'Insights & System',
      items: [
        { label: 'Reports & Analytics', to: '/admin/reports', icon: LineChart },
        { label: 'Audit Logs', to: '/admin/audit-logs', icon: FileText },
        { label: 'System Settings', to: '/admin/settings', icon: Settings },
        { label: 'Maintenance', to: '/admin/maintenance', icon: Wrench },
        { label: 'Admin Profile', to: '/admin/profile', icon: Shield },
      ],
    },
  ];
  return (
    <SidebarShell
      workspaceLabel="ADMIN WORKSPACE"
      workspaceName="Admin workspace"
      sidebarGradient="from-[#06382B] via-[#052D28] to-[#031F22]"
      navGroups={groups}
      supportPath="/admin/settings"
    >
      {children}
    </SidebarShell>
  );
}

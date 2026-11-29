import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  Plus,
  Trash2,
  Copy,
  CheckSquare,
  Route,
  Calculator,
  Info,
  Sparkles,
  Sun,
  Moon,
  Sunrise,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api.js';
import { LocationAutocomplete } from '../../components/common/LocationAutocomplete.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  usePageTitle,
  PortalWelcomeBanner,
  ErrorBanner,
  LoadingSkeleton,
} from '../../components/common/UI.jsx';
import { formatTimestamp } from '../../utils/aqiHelpers.js';

const SUGGESTED_PROMPTS = [
  'Should I exercise outdoors today?',
  'Explain current PM2.5 levels',
  'Indoor air tips for my family',
  'Best time window to step outside',
];

// PAGE 30 — AI Air Quality Assistant (/dashboard/assistant)
export function AiAssistantPage() {
  usePageTitle('BreatheWise Copilot AI');
  const { addToast } = useToast();
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState('');
  const [messages, setMessages] = useState([]);
  const [city, setCity] = useState('Delhi');
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const messagesEndRef = useRef(null);

  const loadConversations = async () => {
    try {
      const res = await api.get('/assistant/conversations');
      setConversations(res.data.data?.conversations || []);
    } catch {
      // Handled on chat
    }
  };

  useEffect(() => {
    loadConversations();
    api
      .get('/locations')
      .then((res) => {
        const locs = res.data?.data?.locations || [];
        const defLoc = locs.find((l) => l.isDefault) || locs[0];
        if (defLoc?.city) setCity(defLoc.city);
      })
      .catch((err) => {
        console.warn('[Assistant] Unable to preload saved location:', err?.message || err);
      });
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, sending]);

  const selectConversation = async (id) => {
    setActiveConvId(id);
    setError('');
    try {
      const res = await api.get(`/assistant/conversations/${id}`);
      setMessages(res.data.data?.messages || []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const startNewChat = () => {
    setActiveConvId('');
    setMessages([]);
    setError('');
  };

  const sendMessage = async (textOverride) => {
    const msg = (textOverride ?? input).trim();
    if (!msg || sending) return;
    const tempId = `temp-user-${Date.now()}`;
    const optimisticUser = { _id: tempId, role: 'user', content: msg };
    setMessages((prev) => [...prev, optimisticUser]);
    if (!textOverride) setInput('');
    setSending(true);
    setError('');
    try {
      const res = await api.post('/assistant/chat', {
        conversationId: activeConvId || undefined,
        message: msg,
        city,
      });
      const { conversation, userMessage, assistantMessage } = res.data.data;
      setActiveConvId(conversation._id);
      setMessages((prev) => [
        ...prev.filter((m) => m._id !== tempId),
        userMessage,
        assistantMessage,
      ]);
      loadConversations();
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m._id !== tempId));
      setError(getApiErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  const deleteConv = async (id) => {
    try {
      await api.delete(`/assistant/conversations/${id}`);
      if (activeConvId === id) startNewChat();
      loadConversations();
      addToast('Conversation deleted', 'info');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const copyText = (text) => {
    navigator.clipboard?.writeText(text);
    addToast('Copied to clipboard', 'success');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F8A7B]">
            BREATHEWISE COPILOT
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#06382B]">
            AI Air Quality Assistant · <span className="text-[#0F8A7B]">{city || 'India'}</span>
          </h1>
        </div>
        <button type="button" onClick={startNewChat} className="bw-btn-secondary py-1.5 px-3.5 text-xs">
          <Plus className="h-3.5 w-3.5" />
          New Chat
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Bounded Scrollable Main Chat Area */}
        <div className="lg:col-span-8 bw-card p-4 sm:p-5 flex flex-col h-[500px] sm:h-[560px] lg:h-[calc(100dvh-185px)] lg:min-h-[460px] lg:max-h-[650px] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-xl bg-emerald-50 border border-emerald-200/70 text-[#064E3B] flex items-center justify-center">
                <Sparkles className="h-4 w-4 text-[#0F8A7B]" />
              </div>
              <div>
                <h2 className="font-bold text-sm text-[#06382B]">BreatheWise Copilot</h2>
                <p className="text-[11px] text-slate-500">
                  Gemini AI grounded in live CPCB, OpenAQ & CAMS station data
                </p>
              </div>
            </div>
            <span className="rounded-full bg-[#E2F7EC] text-[#064E3B] px-3 py-0.5 text-[11px] font-bold">
              Ready
            </span>
          </div>

          <ErrorBanner message={error} />

          <div className="flex-1 min-h-0 overflow-y-auto py-3 px-1 space-y-3.5">
            {messages.length === 0 ? (
              <div className="rounded-2xl border border-emerald-100 bg-[#F7FBFA] p-4 max-w-lg text-sm">
                <div className="font-bold text-[#06382B]">
                  Hello! Ask anything about air quality in {city || 'your city'}.
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Click a suggested prompt below or type your own question about outdoor workouts,
                  children/elderly precautions, or pollutants.
                </p>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m._id}
                  className={`rounded-2xl p-3.5 sm:p-4 text-sm min-w-0 ${
                    m.role === 'user'
                      ? 'bg-[#064E3B] text-white ml-auto max-w-[90%] sm:max-w-[85%] shadow-sm'
                      : 'bg-[#FAFDFC] border border-emerald-100 shadow-sm mr-0 sm:mr-2 space-y-2.5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider opacity-75">
                      {m.role === 'user' ? 'You' : 'BreatheWise Copilot'}
                    </span>
                    {m.role === 'assistant' && (
                      <button
                        type="button"
                        onClick={() => copyText(m.content)}
                        className="text-xs text-slate-500 hover:text-[#0F8A7B] inline-flex items-center gap-1"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </button>
                    )}
                  </div>
                  <p className="leading-relaxed whitespace-pre-line break-words">{m.content}</p>

                  {m.structuredOutput && (
                    <div className="space-y-2.5 pt-2 border-t border-emerald-100/80 text-xs text-slate-700">
                      {m.structuredOutput.recommendations?.length > 0 && (
                        <div className="space-y-1">
                          <div className="font-bold text-[#06382B] text-[11px] uppercase tracking-wide">
                            Key Recommendations
                          </div>
                          <ul className="list-disc pl-5 space-y-1 text-slate-700 leading-relaxed">
                            {m.structuredOutput.recommendations.map((r) => (
                              <li key={r}>{r}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <details className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-600">
                        <summary className="cursor-pointer font-semibold text-[#064E3B]">
                          View source measurements, context & reasoning
                        </summary>
                        <div className="mt-2 space-y-2 pt-2 border-t border-slate-100">
                          <div>
                            <strong>Location:</strong> {m.structuredOutput.location} ·{' '}
                            <strong>Observed:</strong> {formatTimestamp(m.structuredOutput.dataTimestamp)}
                          </div>
                          {m.structuredOutput.dataUsed?.length > 0 && (
                            <div>
                              <strong>Measurements Used:</strong>
                              <ul className="list-disc pl-4 mt-0.5 space-y-0.5">
                                {m.structuredOutput.dataUsed.map((d) => (
                                  <li key={d}>{d}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {m.structuredOutput.reasoning?.length > 0 && (
                            <div>
                              <strong>Reasoning:</strong>{' '}
                              {m.structuredOutput.reasoning.join(' ')}
                            </div>
                          )}
                          {m.structuredOutput.indoorGuidance?.length > 0 && (
                            <div>
                              <strong>Indoor Guidance:</strong>
                              <ul className="list-disc pl-4 mt-0.5 space-y-0.5">
                                {m.structuredOutput.indoorGuidance.map((ig) => (
                                  <li key={ig}>{ig}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {m.structuredOutput.alternativeActivities?.length > 0 && (
                            <div>
                              <strong>Alternative Activities:</strong>{' '}
                              {m.structuredOutput.alternativeActivities.join(', ')}
                            </div>
                          )}
                          {m.structuredOutput.dataLimitations?.length > 0 && (
                            <div className="rounded-lg bg-slate-50 border border-slate-200 p-2 text-slate-600">
                              <strong>Context & Limits:</strong>{' '}
                              {m.structuredOutput.dataLimitations.join(' ')}
                            </div>
                          )}
                          <div className="text-[10px] text-slate-500">
                            <strong>Sources:</strong> {(m.structuredOutput.sources || []).join(', ')} ·{' '}
                            {m.structuredOutput.disclaimer}
                          </div>
                        </div>
                      </details>
                    </div>
                  )}
                </div>
              ))
            )}

            {sending && (
              <div className="rounded-2xl p-3.5 bg-[#FAFDFC] border border-emerald-100 text-xs text-slate-600 mr-8 flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#0F8A7B] animate-ping" />
                Analyzing verified {city || 'local'} air quality readings and preparing recommendations...
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="shrink-0 pt-2.5 border-t border-slate-100 space-y-2.5 bg-white">
            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => sendMessage(q)}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1 text-[11px] font-medium text-slate-700 hover:border-[#0F8A7B] hover:text-[#064E3B] disabled:opacity-50"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={sending}
                placeholder={`Ask BreatheWise AI about ${city || 'your city'}...`}
                className="bw-input flex-1 rounded-full py-2 text-sm"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="bw-btn-primary px-5 py-2 shrink-0"
                aria-label="Send message"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>

        {/* Right Context & History Panel */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bw-card-accent p-4 sm:p-5 space-y-3">
            <h3 className="font-bold text-sm text-[#06382B]">Your context</h3>
            <div>
              <label htmlFor="assistant-selected-location" className="bw-label">Selected location</label>
              <LocationAutocomplete
                id="assistant-selected-location"
                mode="city"
                value={city}
                onChange={setCity}
                showIcon
                placeholder="e.g., Bhopal, Delhi, Indore"
                inputClassName="bw-input rounded-full text-xs"
              />
            </div>
            <div className="pt-2 border-t border-slate-100 text-xs text-slate-600">
              <div className="font-bold text-[#06382B]">Family preferences</div>
              <p className="mt-0.5">Saved household sensitivity flags are applied automatically.</p>
            </div>
          </div>

          <div className="bw-card-accent p-4 space-y-1.5 text-xs text-slate-600">
            <h3 className="font-bold text-sm text-[#06382B]">How answers work</h3>
            <p>
              Validated measurements → Context checks → Gemini AI guidance → Source references.
            </p>
          </div>

          <div className="bw-card p-4 space-y-2.5">
            <div className="font-bold text-xs uppercase tracking-wider text-slate-500">
              Recent Conversations
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {conversations.length === 0 ? (
                <p className="text-xs text-slate-500">No saved chats yet.</p>
              ) : (
                conversations.map((c) => (
                  <div
                    key={c._id}
                    className={`flex items-center justify-between rounded-xl p-2 text-xs border ${
                      activeConvId === c._id
                        ? 'bg-[#E6F7F2] border-teal-300 text-[#0B7168]'
                        : 'bg-white border-slate-100'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectConversation(c._id)}
                      className="text-left flex-1 truncate font-medium"
                    >
                      {c.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteConv(c._id)}
                      className="text-slate-400 hover:text-rose-600 ml-2"
                      aria-label="Delete conversation"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// PAGE 31 — Daily Routine Planner (/dashboard/daily-routine)
export function DailyRoutinePage() {
  usePageTitle('Daily Routine Planner');
  const [city, setCity] = useState('Delhi');
  const [routine, setRoutine] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const generate = async (e) => {
    if (e) e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await api.post('/routine/generate', { city });
      setRoutine(res.data.data?.routine);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    generate();
  }, []);

  const times = ['07:00', '12:30', '18:00'];
  const slotIcons = [Sunrise, Sun, Moon];

  return (
    <div className="space-y-6">
      <PortalWelcomeBanner
        headingAs="h1"
        eyebrow="DAILY PLANNER"
        title="Plan the day with better context"
        subtitle="Build flexible routines around available local conditions and your preferences."
        rightBadge="YOUR SPACE"
        rightTitle="Personal air insights"
        tags={['Saved places', 'AI context']}
      />

      <form
        onSubmit={generate}
        className="rounded-2xl bg-gradient-to-r from-[#0F766E] to-[#0B5A53] text-white p-5 flex flex-wrap items-center justify-between gap-4 shadow"
      >
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-teal-200">
            PERSONAL DAILY PLAN
          </div>
          <h2 className="text-xl font-extrabold">A flexible routine for today</h2>
          <p className="text-xs text-teal-100">
            {routine
              ? `${routine.location} · Freshness: ${routine.freshness} · ${formatTimestamp(
                  routine.dataTimestamp
                )}`
              : 'Suggestions depend on current source availability and your selected preferences.'}
          </p>
        </div>
        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
          <LocationAutocomplete
            mode="city"
            value={city}
            onChange={setCity}
            showIcon
            placeholder="City (e.g., Gwalior, Indore)..."
            className="w-full sm:w-48"
            inputClassName="rounded-full px-4 py-2 text-xs text-[#0F2942] bg-white focus:outline-none w-full"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full sm:w-auto rounded-full bg-white text-[#0B5A53] px-4 py-2 text-xs font-bold hover:bg-teal-50"
          >
            {loading ? 'Updating...' : 'Generate Plan'}
          </button>
        </div>
      </form>

      <ErrorBanner message={error} />

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : routine ? (
        <div className="space-y-3">
          {routine.slots.map((slot, idx) => {
            const Icon = slotIcons[idx % slotIcons.length];
            return (
              <div key={slot.period} className="flex items-start gap-4">
                <div className="w-16 pt-4 text-xs font-extrabold text-[#0F8A7B] hidden sm:block">
                  {times[idx]}
                </div>
                <div className="h-9 w-9 rounded-xl bg-[#E6F7F2] text-[#0F8A7B] flex items-center justify-center mt-3 shrink-0">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="flex-1 bw-card p-5 space-y-2 text-sm">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#0F8A7B]">
                    {slot.period}
                  </div>
                  <h3 className="font-extrabold text-[#0F2942]">{slot.outdoorGuidance}</h3>
                  <p className="text-xs text-slate-600">
                    <strong>Indoor Alternative:</strong> {slot.indoorAlternative} ·{' '}
                    <strong>Commute:</strong> {slot.commuteTip}
                  </p>
                  <div className="text-xs font-semibold text-[#0F8A7B]">Why? {slot.why}</div>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

// PAGE 32 — Indoor Air Assistant (/dashboard/indoor-air)
export function IndoorAssistantPage() {
  usePageTitle('Indoor Air Assistant');
  const { addToast } = useToast();
  const todayKey = `bw_indoor_checklist_${new Date().toISOString().slice(0, 10)}`;
  const [checked, setChecked] = useState(() => {
    try {
      const saved = localStorage.getItem(todayKey);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [city, setCity] = useState('Delhi');
  const [outdoorEntry, setOutdoorEntry] = useState(null);
  const [familyPref, setFamilyPref] = useState(null);
  const [loadingAir, setLoadingAir] = useState(true);
  const [airError, setAirError] = useState('');

  const items = [
    { id: 'kitchen', title: 'Kitchen Exhaust Active', desc: 'Vent cooking smoke and gas combustion fumes outdoors.' },
    { id: 'dust', title: 'Damp Mopping Routine', desc: 'Wipe settled dust with damp cloth instead of dry broom.' },
    { id: 'ventilation', title: 'Timed Window Ventilation', desc: 'Open windows only when outdoor air quality is safer than indoor smoke or cooking buildup.' },
    { id: 'smoke', title: 'Zero Indoor Combustion', desc: 'Avoid indoor incense, mosquito coils, or tobacco smoke.' },
    { id: 'bedroom', title: 'Bedroom HEPA Placement', desc: 'Keep air purifier unobstructed when outdoor PM2.5 or official AQI is elevated.' },
  ];

  const loadOutdoorContext = async (targetCity = city, forceRefresh = false) => {
    setLoadingAir(true);
    setAirError('');
    try {
      let res = await api.get('/air-quality/search', {
        params: { city: targetCity, refresh: String(forceRefresh) },
      });
      let list = res.data?.data?.items || [];
      if (!forceRefresh && !list.some((i) => i.latestMeasurement?.pollutants?.length > 0)) {
        res = await api.get('/air-quality/search', {
          params: { city: targetCity, refresh: 'true' },
        });
        list = res.data?.data?.items || [];
      }
      const picked =
        list.find((i) => i.latestMeasurement?.pollutants?.some((p) => p.pollutant === 'PM2.5')) ||
        list.find((i) => i.latestMeasurement?.pollutants?.length > 0) ||
        list[0] ||
        null;
      setOutdoorEntry(picked);
    } catch (err) {
      setAirError(getApiErrorMessage(err));
    } finally {
      setLoadingAir(false);
    }
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      let resolvedCity = 'Delhi';
      try {
        const [locRes, famRes] = await Promise.all([
          api.get('/locations'),
          api.get('/profile/family-preferences'),
        ]);
        if (mounted) {
          setFamilyPref(famRes.data?.data?.familyPreferences || null);
        }
        const locs = locRes.data?.data?.locations || [];
        const defLoc = locs.find((l) => l.isDefault) || locs[0];
        if (defLoc?.city) resolvedCity = defLoc.city;
      } catch {
        // Use default Delhi
      }
      if (!mounted) return;
      setCity(resolvedCity);
      loadOutdoorContext(resolvedCity, false);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const toggleItem = (id, value) => {
    setChecked((prev) => {
      const next = { ...prev, [id]: value };
      try {
        localStorage.setItem(todayKey, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  };

  const resetChecklist = () => {
    setChecked({});
    try {
      localStorage.removeItem(todayKey);
    } catch {
      // Ignore
    }
    addToast('Today indoor checklist reset', 'info');
  };

  const completedCount = items.filter((it) => Boolean(checked[it.id])).length;
  const latest = outdoorEntry?.latestMeasurement || null;
  const pm25 = latest?.pollutants?.find((p) => p.pollutant === 'PM2.5') || null;
  const pm10 = latest?.pollutants?.find((p) => p.pollutant === 'PM10') || null;
  const officialAqi = latest?.officialAqi ?? null;
  const pm25Num = pm25 ? Number(pm25.avg ?? pm25.value) : NaN;
  const pm10Num = pm10 ? Number(pm10.avg ?? pm10.value) : NaN;
  const hasVentilationSignal =
    officialAqi !== null || Number.isFinite(pm25Num) || Number.isFinite(pm10Num);
  const isStaleOutdoor = !latest || latest.freshness === 'Stale' || latest.freshness === 'Unavailable';
  const isHighOutdoor =
    (officialAqi !== null && officialAqi > 150) ||
    (Number.isFinite(pm25Num) && pm25Num >= 60) ||
    (Number.isFinite(pm10Num) && pm10Num >= 150);
  const hasSensitive = Boolean(
    familyPref?.childrenPresent || familyPref?.olderAdultsPresent || familyPref?.sensitiveGroupPrecautions
  );

  return (
    <div className="max-w-4xl space-y-6">
      <PortalWelcomeBanner
        headingAs="h1"
        eyebrow="INDOOR GUIDANCE"
        title="Indoor Air Assistant"
        subtitle={`Progress: ${completedCount} of ${items.length} household practices saved for today.`}
        rightBadge="CHECKLIST"
        rightTitle={`${completedCount}/${items.length} Done`}
        tags={[isHighOutdoor ? 'Keep Windows Shut' : 'Timed Ventilation']}
      />

      {/* Live Outdoor vs Indoor Ventilation Advisor */}
      <div className="bw-card-accent p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-[#06382B]">Live Outdoor Ventilation Check</h2>
            <p className="text-xs text-slate-500">
              Uses real monitoring data outside your home before recommending window ventilation.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              loadOutdoorContext(city, true);
            }}
            className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto"
          >
            <LocationAutocomplete
              mode="city"
              value={city}
              onChange={setCity}
              showIcon
              placeholder="City (e.g., Bhopal, Delhi)..."
              className="w-full sm:w-48"
              inputClassName="bw-input py-1.5 text-xs rounded-full"
            />
            <button type="submit" disabled={loadingAir} className="w-full sm:w-auto bw-btn-primary py-1.5 px-4 text-xs">
              {loadingAir ? 'Checking...' : 'Check Live Air'}
            </button>
          </form>
        </div>

        <ErrorBanner message={airError} onRetry={() => loadOutdoorContext(city, true)} />

        {loadingAir ? (
          <LoadingSkeleton rows={2} />
        ) : outdoorEntry ? (
          <div className="rounded-2xl border border-emerald-200 bg-[#F4FBFB] p-4 space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-[#06382B]">
                {outdoorEntry.station?.name} ({outdoorEntry.station?.provider?.toUpperCase()})
              </div>
              <span className="rounded-full bg-white border border-emerald-200 px-2.5 py-0.5 font-semibold text-[#064E3B]">
                Freshness: {latest?.freshness || 'Unavailable'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2 tabular-nums">
              <span className="rounded-lg bg-white border border-slate-200 px-2.5 py-1">
                Official AQI: <strong>{officialAqi ?? 'Unavailable'}</strong>
              </span>
              <span className="rounded-lg bg-white border border-slate-200 px-2.5 py-1">
                PM2.5: <strong>{pm25 ? `${pm25.avg ?? pm25.value} ${pm25.unit}` : 'Unavailable'}</strong>
              </span>
              <span className="rounded-lg bg-white border border-slate-200 px-2.5 py-1">
                PM10: <strong>{pm10 ? `${pm10.avg ?? pm10.value} ${pm10.unit}` : 'Unavailable'}</strong>
              </span>
              <span className="rounded-lg bg-white border border-slate-200 px-2.5 py-1">
                Observed: {formatTimestamp(latest?.measurementTime)}
              </span>
            </div>

            <div
              className={`rounded-xl border px-3.5 py-2.5 font-semibold ${
                !hasVentilationSignal || isStaleOutdoor || isHighOutdoor
                  ? 'border-amber-300 bg-amber-50 text-amber-950'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-950'
              }`}
            >
              {!hasVentilationSignal || isStaleOutdoor
                ? `Recommendation: Outdoor data for ${city} is currently ${
                    isStaleOutdoor ? latest?.freshness || 'Unavailable' : 'incomplete'
                  }. Check visible outdoor haze or refresh above before opening exterior windows.${
                    hasSensitive ? ' Sensitive family safeguards are active.' : ''
                  }`
                : isHighOutdoor
                  ? `Recommendation: Outdoor particulate load is elevated around ${city}. Keep exterior windows mostly closed during rush hours, run kitchen exhaust outdoors, damp-wipe surfaces, and use bedroom HEPA filtration.${
                      hasSensitive ? ' Sensitive family safeguards are active.' : ''
                    }`
                  : `Recommendation: Current readings around ${city} are relatively calmer. Short afternoon cross-ventilation away from traffic is suitable while keeping kitchen exhaust active during cooking.`}
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            No live outdoor reading cached for {city}. Search a city above and click Check Live Air.
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
        <span>Note: Houseplants alone do not substitute for ventilation, exhaust fans, or HEPA filtration.</span>
        {completedCount > 0 && (
          <button type="button" onClick={resetChecklist} className="font-bold text-amber-950 underline">
            Reset Today&apos;s Checklist
          </button>
        )}
      </div>

      <div className="space-y-3">
        {items.map((item) => (
          <label
            key={item.id}
            className={`bw-card p-4 flex items-start gap-3 cursor-pointer transition ${
              checked[item.id] ? 'border-emerald-300 bg-[#F6FCF9]' : 'hover:border-teal-400'
            }`}
          >
            <input
              type="checkbox"
              checked={Boolean(checked[item.id])}
              onChange={(e) => toggleItem(item.id, e.target.checked)}
              className="mt-1 rounded border-slate-300"
            />
            <div>
              <div className="font-bold text-sm text-[#0F2942] flex items-center gap-2">
                <CheckSquare className="h-4 w-4 text-[#0F8A7B]" />
                {item.title}
              </div>
              <p className="text-xs text-slate-600 mt-0.5">{item.desc}</p>
            </div>
          </label>
        ))}
      </div>
    </div>
  );
}

// PAGE 33 — Travel Planner (/dashboard/travel)
export function TravelPlannerPage() {
  usePageTitle('Sustainable Travel Planner');
  const [form, setForm] = useState({
    start: 'Delhi',
    destination: 'Noida',
    mode: 'solo_car',
    distanceKm: 15,
    timePref: 'morning_peak',
  });
  const [routeReport, setRouteReport] = useState({
    loading: true,
    error: '',
    startEntry: null,
    destEntry: null,
    impact: null,
  });

  const pickBestEntry = (items = []) =>
    items.find((i) => i.latestMeasurement?.pollutants?.some((p) => p.pollutant === 'PM2.5')) ||
    items.find((i) => i.latestMeasurement?.pollutants?.length > 0) ||
    items[0] ||
    null;

  const fetchCityEntry = async (cityName, forceRefresh = false) => {
    const clean = String(cityName || '').trim();
    if (!clean) return null;
    let res = await api.get('/air-quality/search', {
      params: { city: clean, refresh: String(forceRefresh) },
    });
    let list = res.data?.data?.items || [];
    if (!forceRefresh && !list.some((i) => i.latestMeasurement?.pollutants?.length > 0)) {
      res = await api.get('/air-quality/search', {
        params: { city: clean, refresh: 'true' },
      });
      list = res.data?.data?.items || [];
    }
    return pickBestEntry(list);
  };

  const evaluateRoute = async (e, overrideForm = null) => {
    if (e) e.preventDefault();
    const target = overrideForm || form;
    setRouteReport((s) => ({ ...s, loading: true, error: '' }));
    try {
      const impactModeMap = {
        solo_car: 'petrol_car_solo',
        two_wheeler: 'two_wheeler',
        metro: 'metro_rail',
        bus: 'city_bus',
        bicycle: 'bicycle',
      };
      const altMode = target.mode === 'metro' ? 'city_bus' : target.mode === 'bicycle' ? 'metro_rail' : 'metro_rail';
      const [startEntry, destEntry, impactRes] = await Promise.all([
        fetchCityEntry(target.start, Boolean(e)),
        target.destination.trim().toLowerCase() === target.start.trim().toLowerCase()
          ? Promise.resolve(null)
          : fetchCityEntry(target.destination, Boolean(e)),
        api.post('/impact/calculate', {
          distanceKm: Math.max(1, Number(target.distanceKm) || 10),
          currentMode: impactModeMap[target.mode] || 'petrol_car_solo',
          alternativeMode: altMode,
          tripsPerWeek: 10,
        }),
      ]);
      setRouteReport({
        loading: false,
        error: '',
        startEntry,
        destEntry,
        impact: impactRes.data?.data || null,
      });
    } catch (err) {
      setRouteReport((s) => ({
        ...s,
        loading: false,
        error: getApiErrorMessage(err),
      }));
    }
  };

  useEffect(() => {
    let mounted = true;
    (async () => {
      let initialForm = { ...form };
      try {
        const res = await api.get('/locations');
        const locs = res.data?.data?.locations || [];
        const defLoc = locs.find((l) => l.isDefault) || locs[0];
        if (defLoc?.city) {
          initialForm.start = defLoc.city;
          if (defLoc.city.toLowerCase() === 'bhopal') initialForm.destination = 'Indore';
          if (mounted) setForm(initialForm);
        }
      } catch {
        // Keep defaults
      }
      if (mounted) evaluateRoute(null, initialForm);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const renderEndpointCard = (label, cityName, entry) => {
    const latest = entry?.latestMeasurement;
    const pm25 = latest?.pollutants?.find((p) => p.pollutant === 'PM2.5');
    const pm10 = latest?.pollutants?.find((p) => p.pollutant === 'PM10');
    const aqi = latest?.officialAqi;
    return (
      <div className="rounded-2xl border border-slate-200 bg-[#F8FCFB] p-4 space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#0F8A7B]">
            {label} · {cityName}
          </span>
          {latest && (
            <span className="rounded-full bg-white border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-[#064E3B]">
              {latest.freshness || 'Unavailable'}
            </span>
          )}
        </div>
        {entry ? (
          <>
            <div className="font-bold text-sm text-[#06382B]">
              {entry.station?.name} ({entry.station?.provider?.toUpperCase()})
            </div>
            <div className="flex flex-wrap gap-2 tabular-nums">
              <span className="rounded-lg bg-white border border-slate-200 px-2 py-0.5">
                Official AQI: <strong>{aqi ?? 'Unavailable'}</strong>
              </span>
              <span className="rounded-lg bg-white border border-slate-200 px-2 py-0.5">
                PM2.5: <strong>{pm25 ? `${pm25.avg ?? pm25.value} ${pm25.unit}` : 'Unavailable'}</strong>
              </span>
              <span className="rounded-lg bg-white border border-slate-200 px-2 py-0.5">
                PM10: <strong>{pm10 ? `${pm10.avg ?? pm10.value} ${pm10.unit}` : 'Unavailable'}</strong>
              </span>
            </div>
            <div className="text-[11px] text-slate-500">
              Observed: {formatTimestamp(latest?.measurementTime)}
            </div>
          </>
        ) : (
          <p className="text-slate-500">
            No live monitoring station matched &quot;{cityName}&quot;. Select a nearby city name (e.g., Delhi, Noida, Bhopal, Indore).
          </p>
        )}
      </div>
    );
  };

  const startPm25Raw = routeReport.startEntry?.latestMeasurement?.pollutants?.find((p) => p.pollutant === 'PM2.5');
  const startPm25 = startPm25Raw ? Number(startPm25Raw.avg ?? startPm25Raw.value) : NaN;
  const startAqi = routeReport.startEntry?.latestMeasurement?.officialAqi ?? null;
  const hasStartSignal = startAqi !== null || Number.isFinite(startPm25);
  const highExposureRoute =
    (startAqi !== null && startAqi > 150) || (Number.isFinite(startPm25) && startPm25 >= 60);

  return (
    <div className="max-w-4xl space-y-6">
      <PortalWelcomeBanner
        headingAs="h1"
        eyebrow="LOW-EMISSION MOBILITY"
        title="Travel Planner"
        subtitle="Distances are user-entered; live public transit schedules are never fabricated."
        rightBadge="SUSTAINABLE"
        rightTitle={`${form.distanceKm} km Trip`}
      />
      <ErrorBanner message={routeReport.error} onRetry={() => evaluateRoute(null)} />

      <form onSubmit={evaluateRoute} className="bw-card-accent p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div>
          <label htmlFor="travel-start-city" className="bw-label">Start City</label>
          <LocationAutocomplete
            id="travel-start-city"
            mode="city"
            value={form.start}
            onChange={(val) => setForm({ ...form, start: val })}
            showIcon
            placeholder="Start city (e.g., Delhi, Bhopal)..."
          />
        </div>
        <div>
          <label htmlFor="travel-dest-city" className="bw-label">Destination City</label>
          <LocationAutocomplete
            id="travel-dest-city"
            mode="city"
            value={form.destination}
            onChange={(val) => setForm({ ...form, destination: val })}
            showIcon
            placeholder="Destination city (e.g., Noida, Indore)..."
          />
        </div>
        <div>
          <label htmlFor="travel-time-window" className="bw-label">Planned Time Window</label>
          <select
            id="travel-time-window"
            value={form.timePref}
            onChange={(e) => setForm({ ...form, timePref: e.target.value })}
            className="bw-input"
          >
            <option value="morning_peak">Morning Peak (7–10 AM)</option>
            <option value="midday">Midday Dispersion (11 AM–4 PM)</option>
            <option value="evening_peak">Evening Rush (5–9 PM)</option>
            <option value="off_peak">Off-Peak / Late Evening</option>
          </select>
        </div>
        <div>
          <label htmlFor="travel-mode" className="bw-label">Planned Travel Mode</label>
          <select
            id="travel-mode"
            value={form.mode}
            onChange={(e) => setForm({ ...form, mode: e.target.value })}
            className="bw-input"
          >
            <option value="solo_car">Solo Petrol/Diesel Car</option>
            <option value="two_wheeler">Two-Wheeler</option>
            <option value="metro">Metro / Suburban Rail</option>
            <option value="bus">City Bus</option>
            <option value="bicycle">Bicycle / Walking</option>
          </select>
        </div>
        <div>
          <label htmlFor="travel-distance" className="bw-label">Approximate Distance (km)</label>
          <input
            id="travel-distance"
            type="number"
            min={1}
            value={form.distanceKm}
            onChange={(e) => setForm({ ...form, distanceKm: Number(e.target.value) })}
            className="bw-input"
          />
        </div>
        <div className="flex items-end">
          <button type="submit" disabled={routeReport.loading} className="bw-btn-primary w-full">
            <Route className="h-4 w-4" />
            {routeReport.loading ? 'Evaluating Route...' : 'Evaluate Travel Context'}
          </button>
        </div>
      </form>

      {routeReport.loading ? (
        <LoadingSkeleton rows={2} />
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {renderEndpointCard('Origin Conditions', form.start, routeReport.startEntry)}
          {renderEndpointCard(
            'Destination Conditions',
            form.destination,
            routeReport.destEntry ||
              (form.destination.trim().toLowerCase() === form.start.trim().toLowerCase()
                ? routeReport.startEntry
                : null)
          )}
        </div>
      )}

      <div className="bw-card p-5 sm:p-6 space-y-3 text-sm">
        <h2 className="font-bold text-[#0F2942]">Lower-Emission Recommendations</h2>
        <ul className="list-disc pl-5 space-y-1.5 text-slate-700 text-xs sm:text-sm">
          <li>
            {!hasStartSignal
              ? `Numeric particulate/AQI readings near ${form.start} were unavailable for this cycle. Check the Air Quality Map before open-air commuting.`
              : highExposureRoute
                ? `Observed air quality near ${form.start} shows elevated pollution (${
                    Number.isFinite(startPm25) ? `PM2.5: ${startPm25}` : `AQI: ${startAqi}`
                  }). Prefer enclosed Metro Rail or AC City Bus rather than open two-wheelers or highway cycling.`
                : `Current readings near ${form.start} are moderate or calmer; combine errands and select lower-traffic corridors.`}
          </li>
          <li>
            {form.timePref === 'morning_peak' || form.timePref === 'evening_peak'
              ? 'Peak rush-hour corridors elevate roadside NO2 and tailpipe PM2.5. Consider shifting departure 45–60 minutes outside peak congestion if flexible.'
              : 'Midday or off-peak windows typically reduce stop-and-go exhaust inhalation along arterial roads.'}
          </li>
          {routeReport.impact && (
            <li>
              <strong>Commute Footprint Benchmark ({form.distanceKm} km):</strong> Current mode emits ~
              <strong>{routeReport.impact.currentTripKg} kg CO₂e/trip</strong>; switching to Metro Rail lowers this to ~
              <strong>{routeReport.impact.alternativeTripKg} kg CO₂e/trip</strong> (saving ~
              <strong>{routeReport.impact.savedMonthlyKg} kg CO₂e/month</strong> at 10 trips/week).
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}

// PAGE 34 — Environmental Impact Calculator (/dashboard/impact)
export function ImpactCalculatorPage() {
  usePageTitle('Environmental Impact Calculator');
  const [form, setForm] = useState({
    distanceKm: 12,
    currentMode: 'petrol_car_solo',
    alternativeMode: 'metro_rail',
    tripsPerWeek: 10,
  });
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const calculate = async (e) => {
    if (e) e.preventDefault();
    setError('');
    try {
      const res = await api.post('/impact/calculate', form);
      setResult(res.data.data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  useEffect(() => {
    calculate();
  }, []);

  return (
    <div className="max-w-4xl space-y-6">
      <PortalWelcomeBanner
        headingAs="h1"
        eyebrow="EMISSIONS CALCULATOR"
        title="Environmental Impact Calculator"
        subtitle="Reproducible passenger-km CO2e comparison with transparent emission factors."
        rightBadge="REPRODUCIBLE"
        rightTitle={result ? `${result.savedMonthlyKg} kg CO2e/mo` : 'Calculate'}
      />
      <ErrorBanner message={error} />
      <form onSubmit={calculate} className="bw-card-accent p-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-4 items-end">
        <div>
          <label htmlFor="impact-distance" className="bw-label">One-way Distance (km)</label>
          <input
            id="impact-distance"
            type="number"
            min={0.5}
            step={0.5}
            value={form.distanceKm}
            onChange={(e) => setForm({ ...form, distanceKm: Number(e.target.value) })}
            className="bw-input"
          />
        </div>
        <div>
          <label htmlFor="impact-current-mode" className="bw-label">Current Mode</label>
          <select
            id="impact-current-mode"
            value={form.currentMode}
            onChange={(e) => setForm({ ...form, currentMode: e.target.value })}
            className="bw-input"
          >
            <option value="petrol_car_solo">Petrol Car (Solo)</option>
            <option value="diesel_car_solo">Diesel Car (Solo)</option>
            <option value="two_wheeler">Two-Wheeler</option>
            <option value="carpool_2">Carpool (2 riders)</option>
          </select>
        </div>
        <div>
          <label htmlFor="impact-alt-mode" className="bw-label">Alternative Mode</label>
          <select
            id="impact-alt-mode"
            value={form.alternativeMode}
            onChange={(e) => setForm({ ...form, alternativeMode: e.target.value })}
            className="bw-input"
          >
            <option value="metro_rail">Metro Rail</option>
            <option value="city_bus">City Bus</option>
            <option value="carpool_2">Carpool (2 riders)</option>
            <option value="bicycle">Bicycle</option>
            <option value="walking">Walking</option>
          </select>
        </div>
        <button type="submit" className="bw-btn-primary">
          <Calculator className="h-4 w-4" />
          Calculate
        </button>
      </form>

      {result && (
        <div className="bw-card p-6 space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="rounded-xl bg-[#F4FBFB] p-4 border border-teal-100">
              <div className="text-xs text-slate-500">Current Trip CO2e</div>
              <div className="text-xl font-extrabold text-[#0F2942]">{result.currentTripKg} kg</div>
            </div>
            <div className="rounded-xl bg-[#F4FBFB] p-4 border border-teal-100">
              <div className="text-xs text-slate-500">Alternative Trip CO2e</div>
              <div className="text-xl font-extrabold text-[#0F8A7B]">{result.alternativeTripKg} kg</div>
            </div>
            <div className="rounded-xl bg-[#E2F7EC] p-4 border border-emerald-200">
              <div className="text-xs text-emerald-800">Estimated Monthly Savings</div>
              <div className="text-xl font-extrabold text-emerald-950">{result.savedMonthlyKg} kg CO2e</div>
            </div>
          </div>
          <div className="text-xs text-slate-600 flex items-start gap-2">
            <Info className="h-4 w-4 text-[#0F8A7B] shrink-0 mt-0.5" />
            <span>{result.sourceNote}</span>
          </div>
        </div>
      )}
    </div>
  );
}

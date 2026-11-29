import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MapPin, ChevronDown } from 'lucide-react';
import { api } from '../../services/api.js';
import { INDIAN_CITIES, INDIAN_STATES } from '../../data/indianLocations.js';

let cachedLiveCitiesPromise = null;
function fetchCachedLiveCities() {
  if (!cachedLiveCitiesPromise) {
    cachedLiveCitiesPromise = api
      .get('/air-quality/locations')
      .then((res) => res.data?.data?.cities || [])
      .catch(() => []);
  }
  return cachedLiveCitiesPromise;
}

export function LocationAutocomplete({
  id,
  ariaLabel,
  mode = 'city', // 'city' | 'state'
  value = '',
  onChange,
  onSelectOption,
  placeholder = 'Search city...',
  className = '',
  inputClassName = 'bw-input',
  required = false,
  stateFilter = '',
  showIcon = false,
  leftIcon: LeftIcon = null,
}) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const listboxId = `${inputId}-listbox`;
  const [open, setOpen] = useState(false);
  const [filterActive, setFilterActive] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [liveCities, setLiveCities] = useState([]);
  const wrapRef = useRef(null);

  useEffect(() => {
    let mounted = true;
    fetchCachedLiveCities().then((cities) => {
      if (mounted && Array.isArray(cities)) {
        setLiveCities(cities);
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const onDocClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const suggestions = useMemo(() => {
    const rawQuery = String(value || '').trim().toLowerCase();
    const query = filterActive ? rawQuery : '';

    if (mode === 'state') {
      const merged = new Set([...INDIAN_STATES]);
      for (const c of liveCities) {
        if (c.state) merged.add(c.state);
      }
      return [...merged]
        .filter((st) => !query || st.toLowerCase().includes(query))
        .slice(0, 14)
        .map((st) => ({ label: st, state: st, city: '', isLive: false }));
    }

    const byKey = new Map();
    for (const c of liveCities) {
      if (!c.city) continue;
      const key = c.city.toLowerCase();
      byKey.set(key, {
        label: c.city,
        city: c.city,
        state: c.state || '',
        isLive: true,
      });
    }
    for (const item of INDIAN_CITIES) {
      const key = item.city.toLowerCase();
      if (!byKey.has(key)) {
        byKey.set(key, {
          label: item.city,
          city: item.city,
          state: item.state,
          isLive: false,
        });
      }
    }

    const stateLower = String(stateFilter || '').trim().toLowerCase();
    const list = [...byKey.values()].filter((opt) => {
      if (stateLower && !opt.state.toLowerCase().includes(stateLower)) {
        return false;
      }
      if (!query) return true;
      return (
        opt.city.toLowerCase().includes(query) ||
        opt.state.toLowerCase().includes(query)
      );
    });

    // Prioritize exact/prefix matches first when typing, or showcase top recommendations cleanly
    if (query) {
      list.sort((a, b) => {
        const aStarts = a.city.toLowerCase().startsWith(query) ? 0 : 1;
        const bStarts = b.city.toLowerCase().startsWith(query) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.isLive === b.isLive ? 0 : a.isLive ? -1 : 1;
      });
    }

    return list.slice(0, 14);
  }, [mode, value, filterActive, liveCities, stateFilter]);

  const choose = (opt) => {
    const nextVal = mode === 'state' ? opt.state : opt.city;
    onChange(nextVal);
    onSelectOption?.(opt);
    setFilterActive(false);
    setOpen(false);
  };

  const handleKeyDown = (e) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      return;
    }
    if (!open || suggestions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => (i + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => (i - 1 + suggestions.length) % suggestions.length);
    } else if (e.key === 'Enter' && open && suggestions[activeIdx]) {
      // Fill active item on Enter if menu is open & user navigated or typed partial match
      const exactMatch = suggestions.some(
        (s) => (mode === 'state' ? s.state : s.city).toLowerCase() === String(value || '').trim().toLowerCase()
      );
      if (!exactMatch && suggestions.length > 0) {
        e.preventDefault();
        choose(suggestions[activeIdx]);
      } else {
        setOpen(false);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <div className="relative flex items-center">
        {LeftIcon && (
          <LeftIcon className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        )}
        <input
          id={inputId}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open && suggestions.length > 0}
          aria-controls={open && suggestions.length > 0 ? listboxId : undefined}
          aria-activedescendant={
            open && suggestions[activeIdx] ? `${listboxId}-opt-${activeIdx}` : undefined
          }
          aria-label={ariaLabel}
          value={value}
          required={required}
          autoComplete="off"
          onFocus={() => {
            setFilterActive(false);
            setActiveIdx(0);
            setOpen(true);
          }}
          onClick={() => {
            setFilterActive(false);
            setOpen(true);
          }}
          onChange={(e) => {
            onChange(e.target.value);
            setFilterActive(true);
            setActiveIdx(0);
            setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={`${inputClassName} ${LeftIcon ? 'pl-10' : ''} pr-8`}
        />
        <button
          type="button"
          tabIndex={-1}
          onClick={() => {
            setFilterActive(false);
            setOpen((v) => !v);
          }}
          aria-label={`Toggle ${mode} suggestions`}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0F8A7B] p-0.5"
        >
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>

      {open && suggestions.length > 0 && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={mode === 'state' ? 'State suggestions' : 'City suggestions'}
          className="absolute left-0 right-0 mt-1.5 max-h-60 overflow-y-auto overscroll-contain rounded-2xl border border-teal-100 bg-white py-1.5 shadow-xl z-50 text-left"
        >
          <li
            role="presentation"
            className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-400"
          >
            {mode === 'state' ? 'Recommended States & UTs' : 'Recommended Cities'}
          </li>
          {suggestions.map((opt, idx) => (
            <li
              key={`${opt.city}-${opt.state}`}
              id={`${listboxId}-opt-${idx}`}
              role="option"
              aria-selected={idx === activeIdx}
            >
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(opt);
                }}
                className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-xs transition ${
                  idx === activeIdx
                    ? 'bg-[#E6F7F2] text-[#0B7168] font-semibold'
                    : 'text-[#0F2942] hover:bg-slate-50'
                }`}
              >
                <span className="inline-flex items-center gap-1.5 truncate">
                  {showIcon && <MapPin className="h-3.5 w-3.5 text-[#0F8A7B] shrink-0" />}
                  <span className="truncate">{mode === 'state' ? opt.state : opt.city}</span>
                </span>
                <span className="flex items-center gap-1.5 shrink-0">
                  {mode === 'city' && opt.state && (
                    <span className="text-[10px] text-slate-500">{opt.state}</span>
                  )}
                  {opt.isLive && (
                    <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700">
                      Live
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

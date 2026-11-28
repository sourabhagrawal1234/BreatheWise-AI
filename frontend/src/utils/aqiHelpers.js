export const CPCB_CATEGORIES = [
  {
    name: 'Good',
    range: '0 – 50',
    color: '#10B981',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    guidance: 'Minimal health impact. Routine outdoor activities are suitable.',
  },
  {
    name: 'Satisfactory',
    range: '51 – 100',
    color: '#84CC16',
    badgeClass: 'bg-lime-50 text-lime-800 border-lime-200',
    guidance: 'Minor breathing discomfort possible for unusually sensitive people.',
  },
  {
    name: 'Moderate',
    range: '101 – 200',
    color: '#EAB308',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    guidance: 'Sensitive groups (children, older adults, respiratory/cardiac sensitivity) should pace prolonged outdoor exertion.',
  },
  {
    name: 'Poor',
    range: '201 – 300',
    color: '#F97316',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200',
    guidance: 'Breathing discomfort on prolonged exposure; prefer indoor exercise and limit traffic exposure.',
  },
  {
    name: 'Very Poor',
    range: '301 – 400',
    color: '#EF4444',
    badgeClass: 'bg-red-50 text-red-800 border-red-200',
    guidance: 'Risk of respiratory discomfort on prolonged exposure; shift activities indoors and use clean indoor air practices.',
  },
  {
    name: 'Severe',
    range: '401 – 500',
    color: '#7F1D1D',
    badgeClass: 'bg-rose-950 text-rose-50 border-rose-900',
    guidance: 'Affects healthy people and seriously impacts sensitive groups; minimize outdoor exposure.',
  },
];

export const POLLUTANT_CATALOG = [
  {
    code: 'PM2.5',
    name: 'Fine Particulate Matter (≤ 2.5 µm)',
    unit: 'µg/m³',
    meaning: 'Microscopic inhalable particles small enough to penetrate deep into lungs and airways.',
    sources: 'Vehicle exhaust, biomass burning, winter crop residue smoke, industrial combustion, secondary aerosols.',
    whyItMatters: 'Strongly associated with respiratory irritation and cardiovascular strain during prolonged exposure.',
    precautions: 'Shift intense workouts indoors during elevated episodes; use kitchen exhaust and HEPA filtration indoors.',
    limitations: 'Short-term 1-hour sensor spikes may differ from 24-hour regulatory averaging windows.',
  },
  {
    code: 'PM10',
    name: 'Coarse Particulate Matter (≤ 10 µm)',
    unit: 'µg/m³',
    meaning: 'Inhalable coarse particles suspended in air from mechanical and combustion sources.',
    sources: 'Road dust resuspension, construction activities, unpaved roads, windblown soil, industrial dust.',
    whyItMatters: 'Irritates eyes, nose, throat, and upper respiratory passages.',
    precautions: 'Damp-mop household floors instead of dry sweeping; avoid dusty construction corridors.',
    limitations: 'Dry windy conditions can spike PM10 rapidly even when combustion emissions are moderate.',
  },
  {
    code: 'NO2',
    name: 'Nitrogen Dioxide',
    unit: 'µg/m³',
    meaning: 'Reactive reddish-brown gas formed primarily from high-temperature fuel combustion.',
    sources: 'Diesel and petrol vehicle exhaust, power plants, unvented gas stoves indoors.',
    whyItMatters: 'Irritates airways and contributes to ground-level ozone and secondary fine particles.',
    precautions: 'Avoid jogging directly beside congested arterial roads; vent gas cooking appliances outdoors.',
    limitations: 'Roadside monitors typically record much higher NO2 than residential rooftop stations.',
  },
  {
    code: 'SO2',
    name: 'Sulphur Dioxide',
    unit: 'µg/m³',
    meaning: 'Pungent gas emitted when sulphur-containing fuels are burned.',
    sources: 'Coal-fired power generation, industrial boilers, metal smelting, heavy fuel oil.',
    whyItMatters: 'Can rapidly trigger airway constriction in sensitive individuals.',
    precautions: 'Monitor industrial zone advisories and stay indoors during plume episodes.',
    limitations: 'Concentrations are highly localized downwind of industrial point sources.',
  },
  {
    code: 'CO',
    name: 'Carbon Monoxide',
    unit: 'mg/m³',
    meaning: 'Colorless, odorless gas produced by incomplete combustion of carbon fuels.',
    sources: 'Idling vehicles, congested traffic junctions, indoor charcoal/wood heaters, unvented generators.',
    whyItMatters: 'Reduces oxygen delivery in the bloodstream at elevated concentrations.',
    precautions: 'Never run fuel heaters or generators in enclosed rooms; turn off vehicle engines when parked.',
    limitations: 'Reported in mg/m³ by CPCB rather than µg/m³—check units carefully before comparing.',
  },
  {
    code: 'O3',
    name: 'Ground-Level Ozone',
    unit: 'µg/m³',
    meaning: 'Secondary pollutant formed when sunlight reacts with nitrogen oxides and volatile organic compounds.',
    sources: 'Photochemical reactions from traffic/industrial precursors on sunny afternoons.',
    whyItMatters: 'Irritates lung tissue, especially during afternoon outdoor sports.',
    precautions: 'Schedule vigorous outdoor exercise earlier in the morning or indoors on high-ozone afternoons.',
    limitations: 'Peaks in sunny afternoons and often drops sharply after sunset.',
  },
  {
    code: 'NH3',
    name: 'Ammonia',
    unit: 'µg/m³',
    meaning: 'Alkaline gas tracked in CPCB monitoring networks as a precursor to secondary particulate matter.',
    sources: 'Agricultural fertilizers, livestock waste, sewage, certain industrial processes.',
    whyItMatters: 'Reacts with acidic gases in the atmosphere to form fine PM2.5 aerosols.',
    precautions: 'Follow local advisories near industrial or agricultural emission corridors.',
    limitations: 'Not included in every international sensor network such as OpenAQ.',
  },
];

export function getAqiCategoryStyle(category) {
  const found = CPCB_CATEGORIES.find((c) => c.name === category);
  if (found) return found;
  return {
    name: 'Official AQI unavailable',
    range: 'N/A',
    color: '#64748B',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    guidance: 'Official CPCB composite AQI is unavailable for this source.',
  };
}

export function formatConcentration(rawValue) {
  if (rawValue === null || rawValue === undefined || String(rawValue).trim() === '') return '—';
  const num = Number(rawValue);
  if (!Number.isFinite(num)) return '—';
  if (num === 0) return '0';
  const abs = Math.abs(num);
  if (abs >= 10) return String(Number(num.toFixed(2)));
  if (abs >= 1) return String(Number(num.toFixed(3)));
  return String(Number(num.toPrecision(4)));
}

export function formatAgeMinutes(ageMinutes) {
  if (ageMinutes === null || ageMinutes === undefined || Number.isNaN(Number(ageMinutes))) {
    return 'Unknown age';
  }
  const mins = Number(ageMinutes);
  if (mins < 0) return `${Math.abs(mins)} min ahead`;
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem ? `${hrs}h ${rem}m ago` : `${hrs}h ago`;
}

export function getSourceTypeDetails(entry) {
  const station = entry?.station;
  const latest = entry?.latestMeasurement;
  const meta = entry?.sourceMeta;
  const freshnessDetails = latest?.freshnessDetails || null;
  const provider = station?.provider || latest?.provider || '';

  if (provider === 'open-meteo' || meta?.isModelled) {
    return {
      provider,
      dataProvider: meta?.dataProvider || 'Open-Meteo / CAMS Global',
      sourceBadgeLabel: meta?.sourceBadgeLabel || 'CAMS Modelled Estimate',
      dataTypeLabel: meta?.dataTypeLabel || 'Modelled Atmospheric Estimate',
      isModelled: true,
      modelType:
        meta?.modelType ||
        latest?.modelType ||
        station?.modelType ||
        'ECMWF CAMS Global Forecast / Model-Analysis',
      spatialResolution:
        meta?.spatialResolution ||
        latest?.spatialResolution ||
        station?.spatialResolution ||
        'Approximately 0.4° / 45 km spatial resolution',
      temporalResolution:
        meta?.temporalResolution ||
        latest?.temporalResolution ||
        station?.temporalResolution ||
        '1-hourly current step (3-hourly series)',
      elevationMeters: meta?.elevationMeters ?? latest?.elevationMeters ?? station?.elevationMeters ?? null,
      fetchedTimestamp: meta?.fetchedTimestamp || latest?.fetchTime || station?.lastFetchedAt || null,
      validTimestamp:
        meta?.forecastValidTimestamp || latest?.forecastValidTime || latest?.measurementTime || null,
      validTimestampLabel: 'Forecast Valid Timestamp',
      measurementStatusLabel:
        freshnessDetails?.modelRecency || meta?.measurementStatusLabel || 'Current Model Run',
      freshnessDetails,
      officialAqiStatus: 'Official AQI unavailable',
      badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
      shortTag: 'Modelled Estimate',
    };
  }

  if (provider === 'openaq') {
    return {
      provider,
      dataProvider: meta?.dataProvider || 'OpenAQ v3',
      sourceBadgeLabel: meta?.sourceBadgeLabel || 'OpenAQ Ground Sensor',
      dataTypeLabel: meta?.dataTypeLabel || 'Ground Monitoring Sensor Observation',
      isModelled: false,
      locationId: meta?.locationId || latest?.locationId || station?.locationId || station?.sourceId || '',
      stationOwnerName: meta?.stationOwnerName || latest?.stationOwnerName || station?.stationOwnerName || '',
      upstreamProviderName:
        meta?.upstreamProviderName || latest?.upstreamProviderName || station?.upstreamProviderName || '',
      modelType: null,
      spatialResolution: meta?.spatialResolution || station?.spatialResolution || 'Point ground monitoring sensor',
      temporalResolution:
        meta?.temporalResolution || latest?.temporalResolution || 'Latest reported sensor interval',
      elevationMeters: null,
      fetchedTimestamp: meta?.fetchedTimestamp || latest?.fetchTime || station?.lastFetchedAt || null,
      validTimestamp: latest?.measurementTime || null,
      observationLocalTimestamp: meta?.observationLocalTimestamp || latest?.measurementTimeLocal || '',
      validTimestampLabel: 'Observation Timestamp',
      measurementStatusLabel: latest ? 'Measured Ground Observation' : 'Unavailable',
      freshnessDetails,
      officialAqiStatus: 'Official AQI unavailable',
      badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
      shortTag: 'Ground Observation',
    };
  }

  if (provider === 'cpcb') {
    return {
      provider,
      dataProvider: meta?.dataProvider || 'CPCB / data.gov.in',
      sourceBadgeLabel: meta?.sourceBadgeLabel || 'CPCB Ground Station',
      dataTypeLabel: meta?.dataTypeLabel || 'Official Indian AQI Station',
      isModelled: false,
      modelType: null,
      spatialResolution: meta?.spatialResolution || station?.spatialResolution || 'Fixed ground monitoring station',
      temporalResolution: meta?.temporalResolution || latest?.temporalResolution || 'Station reporting window',
      elevationMeters: null,
      fetchedTimestamp: meta?.fetchedTimestamp || latest?.fetchTime || station?.lastFetchedAt || null,
      validTimestamp: latest?.measurementTime || null,
      validTimestampLabel: 'Observation Timestamp',
      measurementStatusLabel: latest ? 'Official Station Measurement' : 'Unavailable',
      freshnessDetails,
      officialAqiStatus:
        latest?.officialAqi !== null && latest?.officialAqi !== undefined
          ? 'Official CPCB AQI'
          : 'Official AQI unavailable',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      shortTag: 'Official CPCB',
    };
  }

  return {
    provider,
    dataProvider: 'Unavailable',
    dataTypeLabel: 'Unavailable',
    isModelled: false,
    modelType: null,
    spatialResolution: 'Unavailable',
    temporalResolution: 'Unavailable',
    elevationMeters: null,
    fetchedTimestamp: null,
    validTimestamp: null,
    validTimestampLabel: 'Timestamp',
    measurementStatusLabel: 'Unavailable',
    freshnessDetails: null,
    officialAqiStatus: 'Official AQI unavailable',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
    shortTag: 'Unavailable',
  };
}

export function getFreshnessBadgeClass(freshness) {
  switch (freshness) {
    case 'Fresh':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Delayed':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Stale':
      return 'bg-orange-50 text-orange-800 border-orange-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

export function formatInrFromPaise(paise) {
  return `₹${(Number(paise || 0) / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Return only genuine data-anomaly/failure flags for amber UI alerts, omitting
 * routine source-schema notices or individually omitted pollutant fields already
 * represented via "Unavailable" cards and empty-sensor states.
 */
export function getActionableQualityFlags(flags = []) {
  return (flags || []).filter(
    (flag) =>
      !/^Official AQI unavailable/i.test(flag) &&
      !/^Pollutant unit metadata omitted by CPCB/i.test(flag) &&
      !/upstream calibration scale unverified/i.test(flag) &&
      !/^Missing avg_value for /i.test(flag) &&
      !/^Missing or invalid .* value in Open-Meteo response/i.test(flag) &&
      !/^OpenAQ \/latest endpoint returned no active sensor readings/i.test(flag)
  );
}

export function formatTimestamp(ts) {
  if (!ts) return 'Unavailable';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return 'Unavailable';
  return `${d.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  })} IST`;
}

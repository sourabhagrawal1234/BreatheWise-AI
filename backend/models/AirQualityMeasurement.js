import mongoose from 'mongoose';

const pollutantReadingSchema = new mongoose.Schema(
  {
    pollutant: { type: String, required: true, trim: true },
    value: { type: Number, required: true },
    unit: { type: String, required: true, trim: true },
    originalValue: { type: Number, default: null },
    originalUnit: { type: String, default: '', trim: true },
    sensorId: { type: String, default: '' },
    parameterDisplayName: { type: String, default: '' },
    unitVerified: { type: Boolean, default: false },
    unitConverted: { type: Boolean, default: false },
    unitSource: { type: String, default: '' },
    conversionNote: { type: String, default: '' },
    qualityFlag: { type: String, default: '' },
    min: { type: Number, default: null },
    max: { type: Number, default: null },
    avg: { type: Number, default: null },
  },
  { _id: false }
);

const airQualityMeasurementSchema = new mongoose.Schema(
  {
    stationRef: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MonitoringStation',
      index: true,
    },
    stationKey: {
      type: String,
      required: true,
      index: true,
    },
    provider: {
      type: String,
      enum: ['cpcb', 'openaq', 'open-meteo'],
      required: true,
      index: true,
    },
    sourceId: {
      type: String,
      required: true,
    },
    stationName: {
      type: String,
      required: true,
    },
    city: {
      type: String,
      required: true,
      index: true,
    },
    state: {
      type: String,
      default: '',
    },
    coordinates: {
      latitude: { type: Number, default: null },
      longitude: { type: Number, default: null },
    },
    officialAqi: {
      type: Number,
      default: null,
    },
    aqiCategory: {
      type: String,
      enum: ['Good', 'Satisfactory', 'Moderate', 'Poor', 'Very Poor', 'Severe', 'Unavailable'],
      default: 'Unavailable',
    },
    aqiResult: {
      aqiSourceType: {
        type: String,
        enum: ['official_cpcb', 'calculated_cpcb_methodology', 'unavailable'],
        default: 'unavailable',
      },
      aqiSourceLabel: { type: String, default: 'AQI unavailable' },
      aqiValue: { type: Number, default: null },
      aqiCategory: { type: String, default: 'Unavailable' },
      dominantPollutant: { type: String, default: '' },
      calculationMethod: { type: String, default: '' },
      sufficiencyReason: { type: String, default: '' },
      subIndices: {
        type: [
          {
            pollutant: String,
            concentration: Number,
            unit: String,
            subIndex: Number,
            category: String,
          },
        ],
        default: [],
      },
    },
    predominantPollutant: {
      type: String,
      default: '',
    },
    pollutants: {
      type: [pollutantReadingSchema],
      default: [],
    },
    measurementTime: {
      type: Date,
      required: true,
      index: true,
    },
    measurementTimeLocal: {
      type: String,
      default: '',
    },
    forecastValidTime: {
      type: Date,
      default: null,
    },
    temporalResolution: {
      type: String,
      default: '',
    },
    locationId: {
      type: String,
      default: '',
    },
    upstreamProviderName: {
      type: String,
      default: '',
    },
    stationOwnerName: {
      type: String,
      default: '',
    },
    source: {
      type: String,
      default: '',
    },
    observedAt: {
      type: Date,
      default: null,
    },
    fetchedAt: {
      type: Date,
      default: null,
    },
    freshnessStatus: {
      type: String,
      enum: ['Fresh', 'Delayed', 'Stale', 'Unavailable'],
      default: 'Unavailable',
    },
    fetchTime: {
      type: Date,
      required: true,
      default: Date.now,
    },
    freshness: {
      type: String,
      enum: ['Fresh', 'Delayed', 'Stale', 'Unavailable'],
      default: 'Unavailable',
    },
    dataCategory: {
      type: String,
      enum: ['official_aqi_station', 'ground_sensor_station', 'modelled_atmospheric_estimate'],
      default: 'ground_sensor_station',
    },
    measurementStatus: {
      type: String,
      enum: ['observed_official', 'observed_ground', 'modelled_forecast', 'unavailable'],
      default: 'observed_ground',
    },
    modelType: {
      type: String,
      default: '',
    },
    spatialResolution: {
      type: String,
      default: '',
    },
    elevationMeters: {
      type: Number,
      default: null,
    },
    attribution: {
      type: String,
      required: true,
    },
    dataQualityStatus: {
      type: String,
      enum: ['verified', 'partial', 'stale', 'unavailable'],
      default: 'verified',
    },
    qualityFlags: {
      type: [String],
      default: [],
    },
    rawHash: {
      type: String,
      index: true,
    },
  },
  { timestamps: true }
);

airQualityMeasurementSchema.index({ stationKey: 1, measurementTime: 1 }, { unique: true });
airQualityMeasurementSchema.index({ stationKey: 1, measurementTime: -1 });
airQualityMeasurementSchema.index({ city: 1, provider: 1, measurementTime: -1 });

export const AirQualityMeasurement = mongoose.model(
  'AirQualityMeasurement',
  airQualityMeasurementSchema
);

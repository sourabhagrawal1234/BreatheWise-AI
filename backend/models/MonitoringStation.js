import mongoose from 'mongoose';

const monitoringStationSchema = new mongoose.Schema(
  {
    stationKey: {
      type: String,
      required: true,
      unique: true,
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
      index: true,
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
    temporalResolution: {
      type: String,
      default: '',
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    city: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    citySlug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    state: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    country: {
      type: String,
      trim: true,
      default: 'IN',
    },
    coordinates: {
      latitude: { type: Number, default: null },
      longitude: { type: Number, default: null },
    },
    availableSensors: {
      type: [String],
      default: [],
    },
    attribution: {
      type: String,
      default: '',
    },
    dataCategory: {
      type: String,
      enum: ['official_aqi_station', 'ground_sensor_station', 'modelled_atmospheric_estimate'],
      default: 'ground_sensor_station',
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
    adminNotes: {
      type: String,
      default: '',
    },
    isVisible: {
      type: Boolean,
      default: true,
    },
    lastMeasurementAt: {
      type: Date,
      default: null,
    },
    lastFetchedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

monitoringStationSchema.index({ citySlug: 1, provider: 1 });

export const MonitoringStation = mongoose.model('MonitoringStation', monitoringStationSchema);

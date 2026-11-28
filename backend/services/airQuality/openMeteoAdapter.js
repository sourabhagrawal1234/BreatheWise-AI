import axios from 'axios';
import { env } from '../../config/env.js';

export async function fetchWeatherContext(latitude, longitude) {
  if (
    env.weatherProvider !== 'open-meteo' ||
    latitude === null ||
    latitude === undefined ||
    longitude === null ||
    longitude === undefined
  ) {
    return null;
  }

  try {
    const res = await axios.get('https://api.open-meteo.com/v1/forecast', {
      params: {
        latitude,
        longitude,
        current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
      },
      timeout: 6000,
    });
    const current = res.data?.current;
    if (!current) return null;
    return {
      provider: 'Open-Meteo',
      temperatureC: current.temperature_2m ?? null,
      humidityPercent: current.relative_humidity_2m ?? null,
      windSpeedKmh: current.wind_speed_10m ?? null,
      observedAt: current.time || null,
    };
  } catch {
    return null;
  }
}

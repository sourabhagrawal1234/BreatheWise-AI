import React from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import './leafletSetup.js';
import { AqiBadge } from '../common/UI.jsx';
import { formatTimestamp } from '../../utils/aqiHelpers.js';

export default function AirQualityNetworkMap({ center, zoom, stations }) {
  return (
    <MapContainer
      key={`${center[0]}-${center[1]}-${zoom}`}
      center={center}
      zoom={zoom}
      className="h-full w-full"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {stations.map(({ station, latestMeasurement }) => (
        <Marker
          key={station.stationKey}
          position={[station.coordinates.latitude, station.coordinates.longitude]}
        >
          <Popup>
            <div className="space-y-1.5 text-xs min-w-[190px]">
              <div className="font-bold text-slate-900">{station.name}</div>
              <div className="text-slate-600">
                {station.city} · {station.provider.toUpperCase()}
              </div>
              <div>
                <AqiBadge
                  aqi={latestMeasurement?.officialAqi}
                  category={latestMeasurement?.aqiCategory}
                  aqiResult={latestMeasurement?.aqiResult}
                />
              </div>
              <div className="text-slate-500">
                {formatTimestamp(latestMeasurement?.measurementTime)}
              </div>
              <Link
                to={`/stations/${encodeURIComponent(station.stationKey)}`}
                className="inline-block font-semibold text-[#0F8A7B] hover:underline pt-1"
              >
                Station Details →
              </Link>
            </div>
          </Popup>
        </Marker>
      ))}
    </MapContainer>
  );
}

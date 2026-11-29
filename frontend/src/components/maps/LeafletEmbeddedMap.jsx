import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { MapContainer, TileLayer, Marker, Popup } from 'react-leaflet';
import './leafletSetup.js';
import { AqiBadge } from '../common/UI.jsx';
import { formatTimestamp, getSourceTypeDetails } from '../../utils/aqiHelpers.js';

export default function LeafletEmbeddedMap({ entries = [], selectedKey = '', onSelectStation }) {
  const geocoded = useMemo(
    () =>
      entries.filter(
        (e) =>
          Number.isFinite(e.station?.coordinates?.latitude) &&
          Number.isFinite(e.station?.coordinates?.longitude)
      ),
    [entries]
  );

  const center = useMemo(() => {
    const picked = geocoded.find((e) => e.station.stationKey === selectedKey) || geocoded[0];
    if (picked) {
      return [picked.station.coordinates.latitude, picked.station.coordinates.longitude];
    }
    return [23.2599, 77.4126];
  }, [geocoded, selectedKey]);

  return (
    <div className="bw-card overflow-hidden">
      <div className="px-5 py-3.5 border-b border-slate-100 bg-[#F8FAFB] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-[#06382B]">
            5. Interactive Monitoring Station Map
          </h3>
          <p className="text-[11px] text-slate-500">
            Separate pins for CPCB stations, OpenAQ physical sensors, and CAMS atmospheric grid centroids.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-[#064E3B]">{geocoded.length} geocoded location(s)</span>
          <Link to="/map" className="font-bold text-[#0F8A7B] hover:underline">
            Full Map →
          </Link>
        </div>
      </div>

      {geocoded.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500">
          No geocoded coordinates available in the current station list.
        </div>
      ) : (
        <div className="h-[260px] sm:h-[340px] w-full relative">
          <MapContainer
            key={`${center[0]}-${center[1]}-${geocoded.length}`}
            center={center}
            zoom={11}
            className="h-full w-full"
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {geocoded.map((entry) => {
              const { station, latestMeasurement } = entry;
              const sMeta = getSourceTypeDetails(entry);
              return (
                <Marker
                  key={station.stationKey}
                  position={[station.coordinates.latitude, station.coordinates.longitude]}
                >
                  <Popup>
                    <div className="space-y-1.5 text-xs min-w-[175px] max-w-[230px]">
                      <div className="font-bold text-[#06382B]">{station.name}</div>
                      <div className="text-[11px] font-semibold text-[#0F8A7B]">
                        {sMeta.sourceBadgeLabel}
                      </div>
                      <AqiBadge
                        aqi={latestMeasurement?.officialAqi}
                        category={latestMeasurement?.aqiCategory}
                        aqiResult={latestMeasurement?.aqiResult}
                      />
                      <div className="text-[11px] text-slate-500">
                        {sMeta.validTimestampLabel}: {formatTimestamp(sMeta.validTimestamp)}
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        {onSelectStation && (
                          <button
                            type="button"
                            onClick={() => onSelectStation(station.stationKey)}
                            className="font-bold text-[#064E3B] hover:underline"
                          >
                            Focus Here
                          </button>
                        )}
                        <Link
                          to={`/stations/${encodeURIComponent(station.stationKey)}`}
                          className="font-semibold text-[#0F8A7B] hover:underline"
                        >
                          Details →
                        </Link>
                      </div>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>
        </div>
      )}
    </div>
  );
}

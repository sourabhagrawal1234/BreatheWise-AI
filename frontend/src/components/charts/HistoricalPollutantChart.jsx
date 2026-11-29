import React from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';

export default function HistoricalPollutantChart({ data }) {
  return (
    <div className="bw-card-accent p-4 sm:p-6 h-64 sm:h-80">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <defs>
            <linearGradient id="histTeal" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor="#0F8A7B" stopOpacity={0.35} />
              <stop offset="95%" stopColor="#0F8A7B" stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
          <XAxis dataKey="time" tick={{ fontSize: 10 }} />
          <YAxis tick={{ fontSize: 10 }} />
          <Tooltip />
          <Area type="monotone" dataKey="pm25" name="PM2.5 (µg/m³)" stroke="#0F8A7B" fill="url(#histTeal)" strokeWidth={2} />
          <Area type="monotone" dataKey="pm10" name="PM10 (µg/m³)" stroke="#6366F1" fillOpacity={0} strokeWidth={2} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

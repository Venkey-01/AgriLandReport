

import React, { useEffect, useState } from 'react';

const WeatherReport = ({ lat, lon }) => {
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (lat && lon) {
      setLoading(true);
      setError('');
      setWeather(null);
      fetch(`/api/weather?lat=${lat}&lon=${lon}`)
        .then(res => {
          if (!res.ok) throw new Error('Failed to fetch weather');
          return res.json();
        })
        .then(data => setWeather(data))
        .catch(err => setError(err.message))
        .finally(() => setLoading(false));
    }
  }, [lat, lon]);

  if (!lat || !lon) return null;

  return (
    <div className="weather-report" style={{ background: '#e3f2fd', borderRadius: 8, padding: 16, margin: '16px 0', maxWidth: 400 }}>
      <h3 style={{ marginTop: 0 }}>☀️ Weather Report</h3>
      {loading && <div>Loading...</div>}
      {error && <div style={{ color: 'red' }}>{error}</div>}
      {weather && (
        <div className="weather-data">
          <div><strong>Location:</strong> {weather.name}</div>
          <div><strong>Temperature:</strong> {weather.main?.temp}°C</div>
          <div><strong>Weather:</strong> {weather.weather?.[0]?.description}</div>
          <div><strong>Humidity:</strong> {weather.main?.humidity}%</div>
          <div><strong>Wind Speed:</strong> {weather.wind?.speed} m/s</div>
        </div>
      )}
    </div>
  );
};

export default WeatherReport;

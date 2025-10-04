import React, { useEffect, useState } from 'react';
import { getLatestSoilReport } from '../services/soil-api-client';
import './LatestSoilReport.css';

function LatestSoilReport() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function fetchReport() {
      setLoading(true);
      setError('');
      try {
        const data = await getLatestSoilReport();
        setReport(data);
      } catch (err) {
        setError(err.message || 'Error fetching report');
      } finally {
        setLoading(false);
      }
    }
    fetchReport();
  }, []);

  if (loading) return <div className="soil-report-card">Loading latest soil report...</div>;
  if (error) return <div className="soil-report-card error">{error}</div>;
  if (!report) return null;

  return (
    <div className="soil-report-card">
      <h2>Latest Soil Report</h2>
      <div className="soil-report-grid">
        <div><span className="label">Nitrogen (N):</span> <span className="value">{report.N}</span></div>
        <div><span className="label">Phosphorus (P):</span> <span className="value">{report.P}</span></div>
        <div><span className="label">Potassium (K):</span> <span className="value">{report.K}</span></div>
        <div><span className="label">pH:</span> <span className="value">{report.ph}</span></div>
        <div><span className="label">Soil Moisture:</span> <span className="value">{report.soil_moisture}</span></div>
        <div><span className="label">Organic Matter:</span> <span className="value">{report.organic_matter}</span></div>
      </div>
    </div>
  );
}

export default LatestSoilReport;

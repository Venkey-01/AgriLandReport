import React, { useEffect, useState } from 'react';

function DownloadSoilReportsList({ enabled = true }) {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function fetchLatestAnalysis() {
      setLoading(true);
      setError('');
      try {
  const response = await fetch('http://localhost:5000/api/latest-soil-report');
        if (!response.ok) throw new Error('No analysis data found');
        const data = await response.json();
        if (!data.analysis || Array.isArray(data.analysis) && !data.analysis.length) throw new Error('No analysis data found');
        // If the endpoint returns an array, pick the most recent
        if (Array.isArray(data.analysis)) {
          setReport(data.analysis[0]);
        } else {
          setReport(data.analysis);
        }
      } catch (err) {
        setError(err.message || 'Error fetching latest analysis');
      } finally {
        setLoading(false);
      }
    }
    fetchLatestAnalysis();
  }, []);

  if (!enabled) {
    return (
      <div style={{ margin: '1em 0', opacity: 0.5 }}>
        <button disabled style={{
          padding: '0.8em 1.5em',
          borderRadius: '8px',
          background: '#ccc',
          color: '#fff',
          fontWeight: 'bold',
          fontSize: '1.08em',
          border: 'none',
          cursor: 'not-allowed',
          boxShadow: '0 2px 8px #eee',
          transition: 'background 0.2s, transform 0.2s'
        }}>
          Complete analysis to enable download
        </button>
      </div>
    );
  }
  if (loading) return <div>Loading latest analysis...</div>;
  if (error) return <div style={{color: 'red'}}>{error}</div>;
  if (!report) return <div>No analysis found.</div>;

  function extractFields(report) {
    const cropRecs = report.cropRecommendations || report.recommendations || [];
    const nitrogen = report.nitrogen ?? 'N/A';
    const phosphorus = report.phosphorus ?? 'N/A';
    const potassium = report.potassium ?? 'N/A';
    const ndsi = report.ndsi ?? 'N/A';
    const ndwi = report.ndwi ?? 'N/A';
    const bsi = report.bsi ?? 'N/A';
    const organicCarbon = report.organicCarbon ?? 'N/A';
    const porosity = report.porosity ?? report.porosityProxy ?? 'N/A';
    const ndvi = report.ndvi ?? 'N/A';
    const evi = report.evi ?? 'N/A';
    const fertilityScore = report.fertilityScore ?? 'N/A';
    const irrigation = report.irrigationFrequency ?? 'N/A';
    return {
      cropRecs,
      nitrogen,
      phosphorus,
      potassium,
      ndsi,
      ndwi,
      bsi,
      organicCarbon,
      porosity,
      ndvi,
      evi,
      fertilityScore,
      irrigation
    };
  }

  const f = extractFields(report);

  return (
    <div style={{border: '1px solid #eee', borderRadius: 8, padding: 16, maxWidth: 600, margin: '0 auto'}}>
      <h3>Latest Soil Analysis Report</h3>
      <div><b>Field ID:</b> {report.fieldId || 'N/A'}</div>
      <div><b>Date:</b> {report.analysisDate ? new Date(report.analysisDate).toLocaleString() : 'N/A'}</div>
      <div><b>Crop Recommendations:</b> <ul>{Array.isArray(f.cropRecs) ? f.cropRecs.map((rec, i) => <li key={i}>{rec}</li>) : <li>{f.cropRecs}</li>}</ul></div>
      <div><b>Nitrogen:</b> {f.nitrogen}</div>
      <div><b>Phosphorus:</b> {f.phosphorus}</div>
      <div><b>Potassium:</b> {f.potassium}</div>
      <div><b>NDSI:</b> {f.ndsi}</div>
      <div><b>NDWI:</b> {f.ndwi}</div>
      <div><b>BSI:</b> {f.bsi}</div>
      <div><b>Organic Carbon:</b> {f.organicCarbon}</div>
      <div><b>Porosity:</b> {f.porosity}</div>
      <div><b>NDVI:</b> {f.ndvi}</div>
      <div><b>EVI:</b> {f.evi}</div>
      <div><b>Fertility Score:</b> {f.fertilityScore}</div>
      <div><b>Irrigation Facilities:</b> {f.irrigation}</div>
      <button style={{marginTop: 8, marginRight: 8}} onClick={() => {
        const blob = new Blob([
          JSON.stringify({
            FieldID: report.fieldId,
            Date: report.analysisDate,
            ...f
          }, null, 2)
        ], {type: 'application/json'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `soil-report-${report.fieldId||report._id}.json`;
        a.click();
        URL.revokeObjectURL(url);
      }}>Download JSON</button>
      <button style={{marginTop: 8}} onClick={() => {
        const header = [
          'Field ID', 'Date', 'Crop Recommendations', 'Nitrogen', 'Phosphorus', 'Potassium', 'NDSI', 'NDWI', 'BSI', 'Organic Carbon', 'Porosity', 'NDVI', 'EVI', 'Fertility Score', 'Irrigation Facilities'
        ];
        const row = [
          report.fieldId || 'N/A',
          report.analysisDate ? new Date(report.analysisDate).toLocaleString() : 'N/A',
          Array.isArray(f.cropRecs) ? f.cropRecs.join('; ') : f.cropRecs,
          f.nitrogen,
          f.phosphorus,
          f.potassium,
          f.ndsi,
          f.ndwi,
          f.bsi,
          f.organicCarbon,
          f.porosity,
          f.ndvi,
          f.evi,
          f.fertilityScore,
          f.irrigation
        ];
        const csv = [header, row].map(r => r.map ? r.map(x => `"${x}"`).join(',') : r).join('\n');
        const blob = new Blob([csv], {type: 'text/csv'});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `soil-report-${report.fieldId||report._id}.csv`;
        a.click();
        URL.revokeObjectURL(url);
      }}>Download as CSV</button>
    </div>
  );
}

export default DownloadSoilReportsList;

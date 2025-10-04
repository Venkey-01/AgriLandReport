import React, { useState } from 'react';
import { getLatestSoilReportPDF } from '../services/soil-api-client';

function DownloadLatestReportButton({ enabled }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fallbackWarning, setFallbackWarning] = useState('');

  const handleDownload = async () => {
    setLoading(true);
    setError('');
    setFallbackWarning('');
    try {
      const url = await getLatestSoilReportPDF();
      if (url) {
        // Check if fallback report is returned (by URL or by content)
        if (url.includes('fallback') || url.includes('Land-Report-Fallback')) {
          setFallbackWarning('Provider returned an internal error. This is a fallback report. Try another date or check provider availability.');
        }
        window.open(url, '_blank');
      } else {
        setError('No PDF available for the latest report.');
      }
    } catch (err) {
      setError(err.message || 'Failed to download PDF.');
    } finally {
      setLoading(false);
    }
  };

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
          Save report to enable download
        </button>
      </div>
    );
  }

  return (
    <div style={{ margin: '1em 0' }}>
      <button onClick={handleDownload} disabled={loading} style={{
        padding: '0.8em 1.5em',
        borderRadius: '8px',
        background: '#219150',
        color: '#fff',
        fontWeight: 'bold',
        fontSize: '1.08em',
        border: 'none',
        cursor: loading ? 'not-allowed' : 'pointer',
        boxShadow: '0 2px 8px #c8e6c9',
        transition: 'background 0.2s, transform 0.2s'
      }}>
        {loading ? 'Preparing PDF...' : 'Download Latest Report PDF'}
      </button>
      {error && <div style={{ color: '#e74c3c', marginTop: '0.7em' }}>{error}</div>}
      {fallbackWarning && <div style={{ color: '#e67e22', marginTop: '0.7em', fontWeight: 'bold' }}>{fallbackWarning}</div>}
    </div>
  );
}

export default DownloadLatestReportButton;

import React, { useState, useEffect } from 'react';

function SoilAnalysis({ lat, lng }) {
  const [porosity, setPorosity] = useState(null);
  const [salinity, setSalinity] = useState(null);
  const [loading, setLoading] = useState(false);

  const fetchSoilData = async () => {
    setLoading(true);
    try {
      const porosityRes = await fetch('/api/soil/porosity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat, lng })
      });
      const porosityData = await porosityRes.json();
      setPorosity(porosityData.porosity);

      const salinityRes = await fetch('/api/soil/salinity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat, lng })
      });
      const salinityData = await salinityRes.json();
      setSalinity(salinityData.salinityProxy);
    } catch (err) {
      setPorosity(null);
      setSalinity(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (lat && lng) {
      fetchSoilData();
    }
  }, [lat, lng]);

  if (loading) return <p>Loading soil data...</p>;

  return null;
}

export default SoilAnalysis;

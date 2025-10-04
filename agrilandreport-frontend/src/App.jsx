import SoilAnalysis from './components/SoilAnalysis';
import Suitability from './components/suitability';
import DownloadSoilReportsList from './components/DownloadSoilReportsList';
import WeatherReport from './components/WeatherReport';

import { useState, useRef, useEffect } from 'react';
import { getSaltIndices, getMapVisualizationData, getGEEIndices } from './services/soil-api-client';
import { MapContainer, TileLayer, FeatureGroup, useMap, Marker, Popup } from 'react-leaflet';
import { EditControl } from 'react-leaflet-draw';
import 'leaflet/dist/leaflet.css';
import 'leaflet-draw/dist/leaflet.draw.css';
import './App.css';

function MapController({ center, zoom }) {
  const map = useMap();

  useEffect(() => {
    if (center && center[0] && center[1]) {
      map.setView(center, zoom);
    }
  }, [map, center, zoom]);

  return null;
}

function SearchBar({ onLocationFound }) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [showResults, setShowResults] = useState(false);

  const searchLocation = async (query) => {
    if (!query.trim()) return;

    setSearching(true);
    setShowResults(false);

    try {
      const response = await fetch(
        `http://localhost:5000/api/search-location?q=${encodeURIComponent(query)}`
      );

      if (!response.ok) {
        throw new Error(`Search service error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();

      if (data.length > 0) {
        setSearchResults(data);
        setShowResults(true);
      } else {
        setSearchResults([]);
        setShowResults(false);
        alert('Location not found. Please try a different search term.');
      }
    } catch (error) {
      console.error('Search error:', error);
      setSearchResults([]);
      setShowResults(false);

      if (error.name === 'TypeError' && error.message.includes('fetch')) {
        alert('Search failed. Please check your internet connection and try again.');
      } else if (error.message.includes('Search service error')) {
        alert('Search service is temporarily unavailable. Please try again later.');
      } else {
        alert('Search failed. Please try again.');
      }
    } finally {
      setSearching(false);
    }
  };

  const selectLocation = (result) => {
    try {
      const lat = parseFloat(result.lat);
      const lon = parseFloat(result.lon);

      // Validate coordinates
      if (isNaN(lat) || isNaN(lon)) {
        alert('Invalid location coordinates. Please select a different location.');
        return;
      }

      if (lat < -90 || lat > 90 || lon < -180 || lon > 180) {
        alert('Location coordinates are out of valid range. Please select a different location.');
        return;
      }

      setShowResults(false);
      setSearchQuery(result.display_name.split(',')[0]);

      if (onLocationFound) {
        onLocationFound({ lat, lon, name: result.display_name });
      }
    } catch (error) {
      console.error('Error selecting location:', error);
      alert('Error selecting location. Please try again.');
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    searchLocation(searchQuery);
  };

  const clearSearch = () => {
    setSearchQuery('');
    setSearchResults([]);
    setShowResults(false);
  };

  return (
    <div className="search-bar">
      <form onSubmit={handleSubmit} className="search-form">
        <div className="search-input-container">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search for location in India..."
            className="search-input"
            disabled={searching}
          />
          <button type="submit" className="search-button" disabled={searching || !searchQuery.trim()}>
            {searching ? '⏳' : '🔎'}
          </button>
        </div>
      </form>

      {showResults && searchResults.length > 0 && (
        <div className="search-results">
          {searchResults.map((result, index) => (
            <div key={index} className="search-result-item" onClick={() => selectLocation(result)}>
              <div className="result-name">{result.display_name.split(',')[0]}</div>
              <div className="result-address">{result.display_name}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Basemap configurations
const basemaps = {
  google: {
    name: 'Google',
    url: 'https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    attribution: '© Google',
    maxZoom: 20
  },
  street: {
    name: 'Street',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap contributors',
    maxZoom: 19
  },
  mapbox: {
    name: 'Mapbox',
    url: 'https://api.mapbox.com/styles/v1/mapbox/satellite-streets-v12/tiles/{z}/{x}/{y}?access_token=pk.eyJ1IjoibWFwYm94IiwiYSI6ImNpejY4NXVycTA2emYycXBndHRqcmZ3N3gifQ.rJcFIG214AriISLbB6B5aw',
    attribution: '© Mapbox © OpenStreetMap',
    maxZoom: 22
  },
  terrain: {
    name: 'Terrain',
    url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
    attribution: '© OpenTopoMap (CC-BY-SA)',
    maxZoom: 17
  },
  roads: {
    name: 'Roads',
    url: 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap contributors, Tiles courtesy of Humanitarian OpenStreetMap Team',
    maxZoom: 19
  },
  highres: {
    name: 'High Resolution',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '© Esri WorldView',
    maxZoom: 19
  },
  gee_rgb: {
    name: 'GEE RGB',
    type: 'gee',
    visualization: 'rgb',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '© Google Earth Engine, Sentinel-2',
    maxZoom: 22
  },
  gee_ndvi: {
    name: 'GEE NDVI',
    type: 'gee',
    visualization: 'ndvi',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '© Google Earth Engine, Sentinel-2',
    maxZoom: 22
  }
};


function App() {
  const [polygonCoords, setPolygonCoords] = useState(null);
  const [analysisData, setAnalysisData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [mapCenter, setMapCenter] = useState([20.5937, 78.9629]);
  const [mapZoom, setMapZoom] = useState(5);
  const [currentBasemap, setCurrentBasemap] = useState('google');
  const [showPOI, setShowPOI] = useState(true);
  const [coordinates, setCoordinates] = useState('');
  const [showCoordinates, setShowCoordinates] = useState(false);

  // NDVI and satellite states  
  const [mapTileUrl, setMapTileUrl] = useState(null);
  const [showNDVI, setShowNDVI] = useState(false);
  const [loadingTiles, setLoadingTiles] = useState(false);
  const [cloudCoverLimit, setCloudCoverLimit] = useState(20);
  const [availableScenes, setAvailableScenes] = useState([]);
  const [selectedScene, setSelectedScene] = useState(null);
  const [loadingScenes, setLoadingScenes] = useState(false);

  // Live location state
  const [liveLocation, setLiveLocation] = useState(null);
  const [liveLocationLoading, setLiveLocationLoading] = useState(false);

  // Error states
  const [errors, setErrors] = useState({
    search: null,
    scenes: null,
    tiles: null,
    analysis: null
  });

  const featureGroupRef = useRef(null);

  // Dashboard state
  const [fieldId, setFieldId] = useState('');
  const [sensedDay, setSensedDay] = useState('');
  const [reportUrl, setReportUrl] = useState(null);
  const [saltIndices, setSaltIndices] = useState(null);
  const [mapData, setMapData] = useState(null);
  const [dashboardLoading, setDashboardLoading] = useState(false);
  const [dashboardError, setDashboardError] = useState(null);
  // Track if report was just saved
  const [reportJustSaved, setReportJustSaved] = useState(false);

  // Weather state
  const [weather, setWeather] = useState(null);

  // Move onCreated function definition before its usage
  const onCreated = (e) => {
    const layer = e.layer;
    // Swap to [longitude, latitude] for backend compatibility
    const coords = layer.getLatLngs()[0].map(latlng => [latlng.lng, latlng.lat]);

    // Validate polygon coordinates
    if (!coords || coords.length < 3) {
      alert('Invalid polygon created. Please draw a polygon with at least 3 points.');
      return;
    }

    // Check for valid coordinate ranges
    const invalidCoords = coords.some(([lng, lat]) => 
      isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180
    );

    if (invalidCoords) {
      alert('Invalid coordinates detected. Please draw the polygon again.');
      return;
    }

    setPolygonCoords(coords);
    setAnalysisData(null);
    setErrors(prev => ({ ...prev, analysis: null }));
  };

  // Detect live location and set marker
  const detectLiveLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser.');
      return;
    }
    setLiveLocationLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        setLiveLocation({ latitude, longitude });
        setMapCenter([latitude, longitude]);
        setMapZoom(16);
        setLiveLocationLoading(false);
      },
      (err) => {
        alert('Unable to retrieve your location.');
        setLiveLocationLoading(false);
      }
    );
  };

  // Function to update coordinates display
  const updateCoordinates = (lat, lon) => {
    setCoordinates(`${lat.toFixed(6)}, ${lon.toFixed(6)}`);
  };

  // Load available scenes
  const loadAvailableScenes = async () => {
    if (!selectedLocation) return;

    setLoadingScenes(true);
    setErrors(prev => ({ ...prev, scenes: null }));

    try {
      const response = await fetch('http://localhost:5000/api/get-available-scenes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bounds: [
            selectedLocation.lon - 0.1,
            selectedLocation.lat - 0.1,
            selectedLocation.lon + 0.1,
            selectedLocation.lat + 0.1
          ],
          startDate: '2024-01-01',
          endDate: '2024-12-31',
          maxCloudCover: cloudCoverLimit
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Server error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();

      if (Array.isArray(data.scenes)) {
        setAvailableScenes(data.scenes);
        if (data.scenes.length > 0) {
          setSelectedScene(data.scenes[0]);
        }
      } else {
        setAvailableScenes([]);
        setSelectedScene(null);
      }
    } catch (error) {
      console.error('Failed to load available scenes:', error);
      setErrors(prev => ({ ...prev, scenes: error.message }));
      setAvailableScenes([]);
      setSelectedScene(null);
    } finally {
      setLoadingScenes(false);
    }
  };

  // Get high-resolution tiles using enhanced GEE endpoint
  const getSceneTiles = async () => {
    if (!selectedLocation || (currentBasemap !== 'satellite' && !currentBasemap.startsWith('gee_'))) return;

    setLoadingTiles(true);
    setMapTileUrl(null);

    try {
      console.log('🔄 Requesting satellite tiles...', {
        basemap: currentBasemap,
        visualization: currentBasemap.startsWith('gee_') ? basemaps[currentBasemap].visualization : (showNDVI ? 'ndvi' : 'rgb'),
        cloudCover: cloudCoverLimit,
        sceneId: selectedScene?.systemId
      });

      const response = await fetch('http://localhost:5000/api/get-scene-tiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sceneId: selectedScene?.systemId,
          visualization: currentBasemap.startsWith('gee_') ? basemaps[currentBasemap].visualization : (showNDVI ? 'ndvi' : 'rgb'),
          bounds: [
            selectedLocation.lon - 0.1,
            selectedLocation.lat - 0.1,
            selectedLocation.lon + 0.1,
            selectedLocation.lat + 0.1
          ],
          startDate: '2024-01-01',
          endDate: '2024-12-31',
          maxCloudCover: Math.max(cloudCoverLimit, 10) // Ensure minimum 10% cloud cover
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || `Server error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      console.log('📡 Server response:', data);

      if (data.urlFormat && typeof data.urlFormat === 'string') {
        console.log('✅ GEE tiles loaded:', data.urlFormat);
        setMapTileUrl(data.urlFormat);
        setErrors(prev => ({ ...prev, tiles: null })); // Clear any previous errors
      } else {
        throw new Error('Invalid tile URL received from server');
      }
    } catch (error) {
      console.error('❌ Failed to get GEE tiles:', error);
      setMapTileUrl(null);
      setErrors(prev => ({ ...prev, tiles: error.message }));
    } finally {
      setLoadingTiles(false);
    }
  };


  const submitPolygon = async () => {
    console.log('submitPolygon called');

    if (!polygonCoords) {
      console.warn('No polygon drawn yet');
      alert('Please draw a polygon first.');
      return;
    }

    if (polygonCoords.length < 3) {
      console.warn('Polygon has fewer than 3 points');
      alert('Polygon must have at least 3 points. Please draw a valid polygon.');
      return;
    }

    console.log('Submitting polygon coords:', polygonCoords);
    console.log('Selected location:', selectedLocation);
    console.log('Selected scene ID:', selectedScene?.systemId);

    setLoading(true);
    setAnalysisData(null);

    try {
      const response = await fetch('http://localhost:5000/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          polygon: polygonCoords,
          location: selectedLocation ? selectedLocation.name : null,
          sceneId: selectedScene?.systemId
        }),
      });

      console.log('Fetch response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('Server responded with error:', errorData);
        throw new Error(errorData.error || `Server error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      console.log('Response data:', data);

      // Store both raw response and analysisData for display
      if (data.analysisData) {
        setAnalysisData({ ...data.analysisData, _rawResponse: data });
        alert('Analysis completed successfully!');
      } else {
        setAnalysisData({ ...data, _rawResponse: data });
        alert('Analysis completed successfully!');
      }

      // Set weather report (hardcoded for now, replace with API call if needed)
      setWeather({
        "currentTime": "2025-01-28T22:04:12.025273178Z",
        "timeZone": { "id": "America/Los_Angeles" },
        "isDaytime": true,
        "weatherCondition": {
          "iconBaseUri": "https://maps.gstatic.com/weather/v1/sunny",
          "description": { "text": "Sunny", "languageCode": "en" },
          "type": "CLEAR"
        },
        "temperature": { "degrees": 13.7, "unit": "CELSIUS" },
        "feelsLikeTemperature": { "degrees": 13.1, "unit": "CELSIUS" },
        "dewPoint": { "degrees": 1.1, "unit": "CELSIUS" },
        "heatIndex": { "degrees": 13.7, "unit": "CELSIUS" },
        "windChill": { "degrees": 13.1, "unit": "CELSIUS" },
        "relativeHumidity": 42,
        "uvIndex": 1,
        "precipitation": {
          "probability": { "percent": 0, "type": "RAIN" },
          "qpf": { "quantity": 0, "unit": "MILLIMETERS" }
        },
        "thunderstormProbability": 0,
        "airPressure": { "meanSeaLevelMillibars": 1019.16 },
        "wind": {
          "direction": { "degrees": 335, "cardinal": "NORTH_NORTHWEST" },
          "speed": { "value": 8, "unit": "KILOMETERS_PER_HOUR" },
          "gust": { "value": 18, "unit": "KILOMETERS_PER_HOUR" }
        },
        "visibility": { "distance": 16, "unit": "KILOMETERS" },
        "cloudCover": 0,
        "currentConditionsHistory": {
          "temperatureChange": { "degrees": -0.6, "unit": "CELSIUS" },
          "maxTemperature": { "degrees": 14.3, "unit": "CELSIUS" },
          "minTemperature": { "degrees": 3.7, "unit": "CELSIUS" },
          "qpf": { "quantity": 0, "unit": "MILLIMETERS" }
        }
      });

    } catch (err) {
      console.error('Analysis failed:', err);
      setAnalysisData(null);
      setWeather(null);

      if (err.name === 'TypeError' && err.message.includes('fetch')) {
        alert('Unable to connect to the analysis service. Please check if the backend is running.');
      } else if (err.message.includes('Server error: 400')) {
        alert('Invalid polygon data. Please draw a new polygon and try again.');
      } else if (err.message.includes('Server error: 500')) {
        alert('Server error during analysis. Please try again later.');
      } else if (err.message.includes('No NDVI data available')) {
        alert('No satellite data available for this area. Try selecting a different location or adjusting the date range.');
      } else {
        alert(`Analysis failed: ${err.message}`);
      }
    } finally {
      setLoading(false);
    }
  };

  const submitSoilAnalysis = async () => {
    console.log('submitSoilAnalysis called');

    if (!polygonCoords) {
      console.warn('No polygon drawn yet');
      alert('Please draw a polygon first.');
      return;
    }

    if (polygonCoords.length < 3) {
      console.warn('Polygon has fewer than 3 points');
      alert('Polygon must have at least 3 points. Please draw a valid polygon.');
      return;
    }

    console.log('Submitting soil analysis for polygon coords:', polygonCoords);
    console.log('Selected location:', selectedLocation);

    setLoading(true);
    setAnalysisData(null);
    setReportJustSaved(false);

    try {
      const response = await fetch('http://localhost:5000/api/soil-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          polygon: polygonCoords,
          location: selectedLocation ? selectedLocation.name : null
        }),
      });

      console.log('Soil analysis response status:', response.status);

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('Server responded with error:', errorData);
        throw new Error(errorData.error || `Server error: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      console.log('Soil analysis response data:', data);

      setAnalysisData(data);
      setReportJustSaved(true); // Enable download button after successful save
      alert('Soil analysis completed successfully!');
    } catch (err) {
      console.error('Soil analysis failed:', err);
      setAnalysisData(null);
      setReportJustSaved(false);

      if (err.name === 'TypeError' && err.message.includes('fetch')) {
        alert('Unable to connect to the analysis service. Please check if the backend is running.');
      } else if (err.message.includes('Server error: 400')) {
        alert('Invalid polygon data. Please draw a new polygon and try again.');
      } else if (err.message.includes('Server error: 500')) {
        alert('Server error during analysis. Please try again later.');
      } else {
        alert(`Soil analysis failed: ${err.message}`);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLocationFound = (location) => {
    setSelectedLocation(location);
    setMapCenter([location.lat, location.lon]);
    setMapZoom(16);
  };

  // Clear errors when starting new operations
  const clearError = (errorType) => {
    setErrors(prev => ({ ...prev, [errorType]: null }));
  };

  // Handle basemap change
  const handleBasemapChange = (basemapKey) => {
    setCurrentBasemap(basemapKey);
    // Clear tile errors when switching basemaps
    setErrors(prev => ({ ...prev, tiles: null }));
    // Reset tile URL to force reload
    setMapTileUrl(null);
  };

  // Fetch latest available FieldID and Sensed Day from backend
  useEffect(() => {
    async function fetchLatestFieldInfo() {
      try {
        // Example: get latest field from backend (customize endpoint as needed)
        const response = await fetch('http://localhost:5000/api/reports');
        const reports = await response.json();
        if (Array.isArray(reports) && reports.length > 0) {
          // Use most recent report
          setFieldId(reports[0].polygonCoords ? reports[0]._id : reports[0].fieldId || '');
          // Try to get Sensed Day from report or set a default/test value
          setSensedDay(reports[0].analysisDate ? reports[0].analysisDate.split('T')[0].replace(/-/g, '') : '20250101');
        } else {
          setFieldId('');
          setSensedDay('');
        }
      } catch (err) {
        setFieldId('');
        setSensedDay('');
      }
    }
    fetchLatestFieldInfo();
  }, []);

  useEffect(() => {
    if (selectedLocation) {
      loadAvailableScenes();
      updateCoordinates(selectedLocation.lat, selectedLocation.lon);
    }
  }, [selectedLocation, cloudCoverLimit]);

  useEffect(() => {
    if (selectedScene && (currentBasemap === 'satellite' || currentBasemap.startsWith('gee_'))) {
      getSceneTiles();
    }
  }, [selectedScene, showNDVI, currentBasemap]);

  // Dashboard actions

  // Fetch NDWI, NDSI, BSI from GEE
  const handleGetGEEIndices = async () => {
    setDashboardLoading(true);
    setDashboardError(null);
    try {
      // Use first point of polygon or selected location
      let lat = null, lng = null;
      if (polygonCoords && polygonCoords.length > 0) {
        lat = polygonCoords[0][0];
        lng = polygonCoords[0][1];
      } else if (selectedLocation) {
        lat = selectedLocation.lat;
        lng = selectedLocation.lon;
      }
      if (lat == null || lng == null) throw new Error('No coordinates available');
      const today = new Date().toISOString().slice(0, 10);
      const result = await getGEEIndices(lat, lng, today);
      console.log('GEE Indices API response:', result);
      setSaltIndices(result);
    } catch (err) {
      setDashboardError(err.message);
      setSaltIndices(null);
    } finally {
      setDashboardLoading(false);
    }
  };

  const handleGetSaltIndices = async () => {
    setDashboardLoading(true);
    setDashboardError(null);
    try {
      const result = await getSaltIndices(fieldId, sensedDay);
      console.log('Salt Indices API response:', result);
      // If result is an object with fieldId as key, extract it
      let indices = result;
      if (result && typeof result === 'object' && result[fieldId]) {
        indices = result[fieldId];
      } else if (result && typeof result === 'object') {
        // Try to extract first key if fieldId is not present
        const keys = Object.keys(result);
        if (keys.length === 1) {
          indices = result[keys[0]];
        }
      }
      // Log actual index values for visibility
      if (indices && typeof indices === 'object') {
        console.log('NDWI:', indices.ndwi || indices.NDWI || 'N/A');
        console.log('NDSI:', indices.ndsi || indices.NDSI || 'N/A');
        console.log('BSI:', indices.bsi || indices.BSI || 'N/A');
      }
      setSaltIndices(indices);
    } catch (err) {
      setDashboardError(err.message);
      setSaltIndices(null);
    } finally {
      setDashboardLoading(false);
    }
  };

  const handleGetMapData = async () => {
    setDashboardLoading(true);
    setDashboardError(null);
    try {
      const result = await getMapVisualizationData(fieldId, 'si', sensedDay);
      setMapData(result);
    } catch (err) {
      setDashboardError(err.message);
      setMapData(null);
    } finally {
      setDashboardLoading(false);
    }
  };

  return (
    <div className="app">
      <header className="header">
        <h1>🌍 Professional Satellite Analysis</h1>
        <p>Google Earth Engine powered agricultural analysis with multiple basemap options</p>
      </header>

      {/* Dashboard Section for Land Report, Salt Indices, Map Visualization */}
      <section className="dashboard-section">
        <h2>🗂️ Land Report Dashboard</h2>
        <div className="dashboard-form">
          <button onClick={handleGetGEEIndices} disabled={dashboardLoading} className="dashboard-btn">
            Get Salt Indices (GEE)
          </button>
        </div>
        {dashboardLoading && <div className="dashboard-loading">Loading...</div>}
        {dashboardError && <div className="dashboard-error">{dashboardError}</div>}
        {saltIndices && (
          <div className="dashboard-salt-indices">
            <h4>Salt Indices</h4>
            <ul>
              {Object.entries(saltIndices).map(([index, value]) => (
                <li key={index}><strong>{index.toUpperCase()}:</strong> {JSON.stringify(value)}</li>
              ))}
            </ul>
          </div>
        )}
        {mapData && (
          <div className="dashboard-map-visualization">
            <h4>Map Visualization</h4>
            <div><strong>Coordinates:</strong> {JSON.stringify(mapData.coordinates)}</div>
            {mapData.imageUrl && (
              <div>
                <img 
                  src={mapData.imageUrl} 
                  alt="Salt Index Map" 
                  style={{ maxWidth: '400px', border: '1px solid #ccc', marginTop: '10px' }} 
                />
              </div>
            )}
          </div>
        )}
      </section>

      <SearchBar onLocationFound={handleLocationFound} />

      <div className="map-container">
        {/* Map Controls Header */}
        <div className="map-header-controls">
          <div className="location-display">
            {selectedLocation && (
              <>
                <span className="location-name">{selectedLocation.name.split(',')[0]}</span>
                <button 
                  className="coordinates-toggle"
                  onClick={() => setShowCoordinates(!showCoordinates)}
                >
                  Coordinates
                </button>
                {showCoordinates && (
                  <div className="coordinates-display">
                    {coordinates}
                  </div>
                )}
                {/* SoilAnalysis component integration */}
                {selectedLocation.lat && selectedLocation.lon && (
                  <SoilAnalysis lat={selectedLocation.lat} lng={selectedLocation.lon} />
                )}
              </>
            )}
          </div>
          <div className="map-options">
            <button 
              className="hide-bg-btn"
              onClick={() => setShowPOI(!showPOI)}
            >
              {showPOI ? 'Hide background map' : 'Show background map'}
            </button>
          </div>
        </div>

        {/* Live Location Button & Info */}
        <div style={{ margin: '1em 0', display: 'flex', alignItems: 'center', gap: '1em' }}>
          <button onClick={detectLiveLocation} disabled={liveLocationLoading} style={{ fontWeight: 'bold' }}>
            {liveLocationLoading ? 'Detecting…' : '📍 Detect Live Location'}
          </button>
          {liveLocation && (
            <span style={{ fontWeight: 'bold', color: 'green', display: 'flex', alignItems: 'center' }}>
              <span role="img" aria-label="live">🟢</span>&nbsp;
              Live Location:&nbsp;
              <span style={{ fontFamily: 'monospace' }}>
                {liveLocation.latitude.toFixed(5)}, {liveLocation.longitude.toFixed(5)}
              </span>
            </span>
          )}
        </div>

        {/* Basemap Selection Panel */}
        <div className="basemap-selector">
          {Object.entries(basemaps).map(([key, basemap], idx) => (
            <div
              key={key}
              className={`basemap-option ${currentBasemap === key ? 'active' : ''}`}
              onClick={() => handleBasemapChange(key)}
            >
              <div className="basemap-thumbnail">
                <img 
                  src={`/images/logo${idx + 1}.${idx + 1 === 10 ? 'png' : 'jpg'}`} 
                  alt={basemap.name}
                  style={{
                    backgroundColor: key === 'google' ? '#4285f4' : 
                                   key === 'street' ? '#7dd3c0' :
                                   key === 'mapbox' ? '#000' :
                                   key === 'terrain' ? '#8B4513' :
                                   key === 'roads' ? '#FF6B35' : '#2E8B57'
                  }}
                />
              </div>
              <span className="basemap-name">{basemap.name}</span>
            </div>
          ))}

          {/* Satellite option for GEE */}
          <div
            className={`basemap-option ${currentBasemap === 'satellite' ? 'active' : ''}`}
            onClick={() => handleBasemapChange('satellite')}
          >
            <div className="basemap-thumbnail">
              <img 
                src="/images/logo9.jpg"
                alt="Satellite"
                className="satellite-bg"
              />
            </div>
            <span className="basemap-name">Satellite</span>
          </div>
        </div>

        {/* NDVI Toggle for Satellite Mode */}
        {(currentBasemap === 'satellite' || currentBasemap.startsWith('gee_')) && (
          <div className="satellite-controls">
            <button 
              className={`ndvi-toggle ${!showNDVI ? 'active' : ''}`}
              onClick={() => setShowNDVI(false)}
              disabled={loadingTiles}
            >
              🛰️ RGB {loadingTiles && !showNDVI ? '⏳' : ''}
            </button>
            <button 
              className={`ndvi-toggle ${showNDVI ? 'active' : ''}`}
              onClick={() => setShowNDVI(true)}
              disabled={loadingTiles}
            >
              🌿 NDVI {loadingTiles && showNDVI ? '⏳' : ''}
            </button>
            <button 
              className="ndvi-toggle"
              onClick={() => getSceneTiles()}
              disabled={loadingTiles}
              style={{ backgroundColor: '#1a73e8', color: 'white' }}
            >
              🔄 Reload Tiles {loadingTiles ? '⏳' : ''}
            </button>
          </div>
        )}

        {/* Cloud Cover Control for Satellite */}
        {(currentBasemap === 'satellite' || currentBasemap.startsWith('gee_')) && selectedLocation && (
          <div className="cloud-control">
            <label>Max Cloud Cover: {cloudCoverLimit}%</label>
            <input
              type="range"
              min="0"
              max="100"
              value={cloudCoverLimit}
              onChange={(e) => setCloudCoverLimit(parseInt(e.target.value))}
              className="cloud-slider"
            />
          </div>
        )}

        {/* Main Map */}
        <MapContainer 
          center={mapCenter} 
          zoom={mapZoom} 
          style={{ height: '400px', width: '100%', maxWidth: '100%' }}
          maxZoom={22}
          minZoom={2}
        >
          {/* Render appropriate basemap */}
          {(currentBasemap === 'satellite' || currentBasemap.startsWith('gee_')) && mapTileUrl ? (
            <TileLayer
              url={mapTileUrl}
              attribution="© Google Earth Engine, Sentinel-2"
              maxZoom={22}
              key={mapTileUrl}
            />
          ) : currentBasemap === 'satellite' ? (
            <TileLayer
              url={basemaps.google.url}
              attribution={basemaps.google.attribution}
              maxZoom={basemaps.google.maxZoom}
              key="satellite-fallback"
            />
          ) : currentBasemap.startsWith('gee_') ? (
            <TileLayer
              url={basemaps.google.url}
              attribution={basemaps.google.attribution}
              maxZoom={basemaps.google.maxZoom}
              key="gee-fallback"
            />
          ) : (
            <TileLayer
              url={basemaps[currentBasemap].url}
              attribution={basemaps[currentBasemap].attribution}
              maxZoom={basemaps[currentBasemap].maxZoom}
              key={currentBasemap}
            />
          )}

          {/* POI/Labels overlay for satellite imagery */}
          {(currentBasemap === 'google' || currentBasemap === 'satellite' || currentBasemap.startsWith('gee_')) && showPOI && (
            <TileLayer
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution="© OpenStreetMap contributors"
              opacity={0.3}
            />
          )}

          {/* Live Location Marker */}
          {liveLocation && (
            <Marker position={[liveLocation.latitude, liveLocation.longitude]}>
              <Popup>
                🟢 You are here<br />
                {liveLocation.latitude.toFixed(5)}, {liveLocation.longitude.toFixed(5)}
              </Popup>
            </Marker>
          )}

          <MapController center={mapCenter} zoom={mapZoom} />

          <FeatureGroup ref={featureGroupRef}>
            <EditControl
              position="topright"
              onCreated={onCreated}
              draw={{ 
                rectangle: false, circle: false, marker: false, 
                polyline: false, circlemarker: false 
              }}
            />
          </FeatureGroup>
        </MapContainer>

        {/* Scene Timeline (for satellite mode) */}
        {(currentBasemap === 'satellite' || currentBasemap.startsWith('gee_')) && availableScenes.length > 0 && (
          <div className="scene-selector">
            <div className="scene-header">
              <span>Available Scenes</span>
              <span className="cloud-range">Cloud Cover: 0% ——————— 100%</span>
            </div>
            <div className="scene-timeline">
              {availableScenes.slice(0, 6).map((scene) => (
                <div
                  key={scene.id}
                  className={`scene-item ${selectedScene?.id === scene.id ? 'active' : ''}`}
                  onClick={() => setSelectedScene(scene)}
                >
                  <div className="scene-id">{scene.satellite}</div>
                  <div className="scene-date">{scene.date}</div>
                  <div className="scene-time">{scene.time}</div>
                  <div className="scene-cloud">{scene.cloudCover.toFixed(1)}%</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Analysis Controls */}
      <div className="controls">
        <button 
          onClick={submitPolygon} 
          disabled={loading || !polygonCoords}
          className="analyze-btn"
        >
          {loading ? '🔄 Analyzing NDVI...' : '📊 Quick NDVI Analysis'}
        </button>
        <button 
          onClick={submitSoilAnalysis} 
          disabled={loading || !polygonCoords}
          className="analyze-btn soil-btn"
          style={{ marginLeft: '10px', background: 'linear-gradient(135deg, #8B4513, #A0522D)' }}
        >
          {loading ? '🔄 Analyzing Soil...' : '🌱 Complete Soil Report'}
        </button>
      </div>

      {/* Error Display */}
      {(errors.search || errors.scenes || errors.tiles || errors.analysis) && (
        <div className="error-display">
          <h3>⚠️ Errors</h3>
          {errors.search && (
            <div className="error-item">
              <strong>Search Error:</strong> {errors.search}
              <button onClick={() => clearError('search')}>✕</button>
            </div>
          )}
          {errors.scenes && (
            <div className="error-item">
              <strong>Scene Loading Error:</strong> {errors.scenes}
              <button onClick={() => clearError('scenes')}>✕</button>
            </div>
          )}
          {errors.tiles && (
            <div className="error-item">
              <strong>Tile Loading Error:</strong> {errors.tiles}
              <button onClick={() => clearError('tiles')}>✕</button>
            </div>
          )}
          {errors.analysis && (
            <div className="error-item">
              <strong>Analysis Error:</strong> {errors.analysis}
              <button onClick={() => clearError('analysis')}>✕</button>
            </div>
          )}
        </div>
      )}

      {/* GEE Console Debug Panel */}
      {(currentBasemap === 'satellite' || currentBasemap.startsWith('gee_')) && selectedLocation && (
        <div className="console-debug-panel">
          <h4>🛰️ GEE Console Debug</h4>
          <div className="debug-info">
            <div><strong>Location:</strong> {selectedLocation.lat.toFixed(4)}, {selectedLocation.lon.toFixed(4)}</div>
            <div><strong>Basemap:</strong> {currentBasemap}</div>
            <div><strong>Visualization:</strong> {currentBasemap.startsWith('gee_') ? basemaps[currentBasemap].visualization : (showNDVI ? 'ndvi' : 'rgb')}</div>
            <div><strong>Cloud Cover:</strong> {cloudCoverLimit}%</div>
            <div><strong>Scene ID:</strong> {selectedScene?.systemId || 'Collection-based'}</div>
            <div><strong>Tile Status:</strong> {mapTileUrl ? '✅ Loaded' : '❌ Not loaded'}</div>
            {mapTileUrl && (
              <div><strong>Tile URL:</strong> {mapTileUrl.substring(0, 50)}...</div>
            )}
          </div>
        </div>
      )}



  {/* Weather Report for selected region (centroid) */}
  {polygonCoords && polygonCoords.length > 0 && (
    <WeatherReport
      lat={(
        polygonCoords.reduce((sum, c) => sum + c[1], 0) / polygonCoords.length
      ).toFixed(6)}
      lon={(
        polygonCoords.reduce((sum, c) => sum + c[0], 0) / polygonCoords.length
      ).toFixed(6)}
    />
  )}

      {/* Analysis Results */}
      {analysisData && analysisData.analysis && analysisData.soilData && analysisData.soilData.surface ? (
        <div className="soil-report">
          <h3>🌱 Complete Soil Analysis Report</h3>
          {/* ...existing report rendering code... */}
        </div>
      ) : analysisData ? (
        <div className="soil-report styled-report">
          <h3>🌱 Complete Soil Analysis Report</h3>
          {/* ...existing styled report rendering code... */}
        </div>
      ) : (
        <div className="soil-report">
          <h3>🌱 Complete Soil Analysis Report</h3>
          <p>No valid analysis data available. Please check your input or try again.</p>
        </div>
      )}

      {/* Crop Suitability Section */}
      <Suitability />

      {/* Land Report Section */}
      <section id="land-report">
        <h2>Land Report</h2>
        {/* Show download button only after successful save */}
  {/* DownloadLatestReportButton removed */}
  <DownloadSoilReportsList enabled={!!analysisData && reportJustSaved} />
        {/* ...other land report content... */}
      </section>
    </div>
  );
}

export default App;

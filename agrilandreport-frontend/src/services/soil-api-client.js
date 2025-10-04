/**
 * Get all saved soil analysis reports
 * @param {Object} [params] - Optional query params (fieldId, farmId)
 * @returns {Promise<Array>} List of soil analysis reports
 */
export const getAllSoilReports = async (params = {}) => {
    try {
        const response = await soilApiClient.get('/reports', { params });
        return response.data.reports;
    } catch (error) {
        throw new Error(error.response?.data?.error || 'Failed to fetch soil reports');
    }
};
/**
 * Get NDWI, NDSI, BSI from GEE
 * @param {number} lat
 * @param {number} lng
 * @param {string} date (optional, YYYY-MM-DD)
 * @returns {Promise<Object>} { ndwi, ndsi, bsi }
 */
export const getGEEIndices = async (lat, lng, date) => {
    try {
        const response = await soilApiClient.post('/gee-indices', { lat, lng, date });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.error || 'Failed to get GEE indices');
    }
};
/**
 * Soil Analysis API Client for Frontend
 * Location: agrilandreport-frontend/src/services/soil-api-client.js
 */

import axios from 'axios';

// Configure axios instance
// Use Vite env var if provided, otherwise rely on Vite dev proxy with a relative path
const API_BASE = (import.meta?.env?.VITE_API_URL) || '/api/soil';

const soilApiClient = axios.create({
    baseURL: API_BASE,
    timeout: 60000, // 60 seconds for soil analysis
    headers: {
        'Content-Type': 'application/json'
    }
});

// Request interceptor for logging
soilApiClient.interceptors.request.use(
    (config) => {
        const summary = (() => {
            try {
                if (config.data && typeof config.data === 'object' && Array.isArray(config.data.farmCoordinates)) {
                    const coords = config.data.farmCoordinates;
                    const head = coords.slice(0, 2);
                    return `coords:${coords.length} first:${JSON.stringify(head)}`;
                }
            } catch {}
            return '';
        })();
        console.log('🌱 Soil API Request:', config.method?.toUpperCase(), config.url, summary);
        return config;
    },
    (error) => Promise.reject(error)
);

// Response interceptor for error handling
soilApiClient.interceptors.response.use(
    (response) => response,
    (error) => {
        console.error('❌ Soil API Error:', error.response?.data || error.message);
        return Promise.reject(error);
    }
);

/**
 * Analyze soil for given farm coordinates
 * @param {Array} farmCoordinates - Array of [longitude, latitude] pairs
 * @param {string} farmId - Optional farm identifier
 * @param {boolean} exportData - Whether to export data as CSV
 * @returns {Promise<Object>} Soil analysis results
 */
export const analyzeSoil = async (farmCoordinates, farmId = null, exportData = false) => {
    try {
        const response = await soilApiClient.post('/analyze', {
            farmCoordinates,
            farmId,
            exportData
        });

        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to analyze soil');
    }
};

/**
 * Get existing soil analysis for a farm
 * @param {string} farmId - Farm identifier
 * @returns {Promise<Object>} Existing soil analysis
 */
export const getSoilAnalysis = async (farmId) => {
    try {
        const response = await soilApiClient.get(`/analysis/${farmId}`);
        return response.data;
    } catch (error) {
        if (error.response?.status === 404) {
            return { success: false, error: 'No soil analysis found' };
        }
        throw new Error(error.response?.data?.message || 'Failed to get soil analysis');
    }
};

/**
 * Batch analyze multiple farms
 * @param {Array} farms - Array of {farmId, coordinates} objects
 * @returns {Promise<Object>} Batch analysis results
 */
export const batchAnalyzeSoil = async (farms) => {
    try {
        const response = await soilApiClient.post('/batch-analyze', { farms });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to batch analyze soil');
    }
};

/**
 * Get available soil properties information
 * @returns {Promise<Object>} Soil properties and depth layers
 */
export const getSoilProperties = async () => {
    try {
        const response = await soilApiClient.get('/properties');
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to get soil properties');
    }
};

/**
 * Format soil property value for display
 * @param {number} value - Raw value
 * @param {string} property - Property name
 * @returns {string} Formatted value with unit
 */
export const formatSoilValue = (value, property) => {
    if (value === null || value === undefined) return 'N/A';

    const units = {
        clay: '%',
        sand: '%',
        silt: '%',
        soc: 'g/kg',
        phh2o: 'pH',
        bdod: 'kg/dm³',
        cec: 'cmol(c)/kg',
        nitrogen: 'g/kg'
    };

    const unit = units[property] || '';
    return `${Number(value).toFixed(2)} ${unit}`.trim();
};

/**
 * Get soil quality color based on score
 * @param {number} score - Quality score (0-100)
 * @returns {string} Color code
 */
export const getQualityColor = (score) => {
    if (score >= 85) return '#27ae60'; // Green
    if (score >= 70) return '#f39c12'; // Orange
    if (score >= 55) return '#e67e22'; // Dark orange
    return '#e74c3c'; // Red
};

/**
 * Get soil quality rating text
 * @param {number} score - Quality score (0-100)
 * @returns {string} Rating text
 */
export const getQualityRating = (score) => {
    if (score >= 85) return 'Excellent';
    if (score >= 70) return 'Good';
    if (score >= 55) return 'Fair';
    return 'Poor';
};

/**
 * Validate farm coordinates
 * @param {Array} coordinates - Array of [longitude, latitude] pairs
 * @returns {boolean} True if valid
 */
export const validateCoordinates = (coordinates) => {
    if (!Array.isArray(coordinates) || coordinates.length < 3) {
        return false;
    }

    return coordinates.every(coord => 
        Array.isArray(coord) && 
        coord.length === 2 && 
        typeof coord[0] === 'number' && 
        typeof coord[1] === 'number' &&
        coord[0] >= -180 && coord[0] <= 180 && // longitude
        coord[1] >= -90 && coord[1] <= 90      // latitude
    );
};

/**
 * Farmonaut API functions - Comprehensive Integration
 */

// ===== CONNECTION & TESTING =====

/**
 * Test Farmonaut API connection
 * @returns {Promise<Object>}
 */
export const testFarmonautConnection = async () => {
    try {
        const response = await soilApiClient.get('/farmonaut/test');
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to test Farmonaut connection');
    }
};

// ===== FIELD MANAGEMENT =====

/**
 * Submit new field for Farmonaut monitoring
 * @param {Object} fieldData - Field information
 * @param {string} fieldData.FieldName - Name of the field
 * @param {Array} fieldData.FieldCoordinates - Array of [lat, lng] coordinates
 * @param {string} fieldData.CropCode - Crop type code
 * @param {string} fieldData.SowingDate - Sowing date (YYYY-MM-DD)
 * @param {string} fieldData.Area - Field area in hectares
 * @returns {Promise<Object>} Field registration response
 */
export const submitFarmonautField = async (fieldData) => {
    try {
        const response = await soilApiClient.post('/farmonaut/submit-field', fieldData);
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to submit field to Farmonaut');
    }
};

/**
 * Get comprehensive field data from Farmonaut
 * @param {string} FieldID - Field identifier
 * @returns {Promise<Object>} Complete field data
 */
export const getFarmonautFieldData = async (FieldID) => {
    try {
        const response = await soilApiClient.post('/farmonaut/field-data', { FieldID });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to get Farmonaut field data');
    }
};

/**
 * Update field data in Farmonaut
 * @param {Object} updateData - Field update information
 * @returns {Promise<Object>} Update response
 */
export const updateFarmonautField = async (updateData) => {
    try {
        const response = await soilApiClient.post('/farmonaut/update-field', updateData);
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to update Farmonaut field');
    }
};

/**
 * Update crop code for a field
 * @param {string} FieldID - Field identifier
 * @param {string} CropCode - New crop code
 * @returns {Promise<Object>} Update response
 */
export const updateFarmonautCropCode = async (FieldID, CropCode) => {
    try {
        const response = await soilApiClient.post('/farmonaut/update-crop', { FieldID, CropCode });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to update crop code');
    }
};

// ===== SATELLITE & SOIL DATA =====

/**
 * Get all vegetation and soil indices from Farmonaut
 * @param {string} FieldID - Field identifier
 * @param {string} SensedDay - Date to get data for (YYYY-MM-DD)
 * @returns {Promise<Object>} Vegetation and soil indices data
 */
export const getFarmonautIndices = async (FieldID, SensedDay) => {
    try {
        const response = await soilApiClient.post('/farmonaut/indices', { FieldID, SensedDay });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to get Farmonaut indices');
    }
};

/**
 * Get vegetation time series from Farmonaut
 * @param {string} FieldID - Field identifier
 * @param {string} startDate - Start date (YYYY-MM-DD)
 * @param {string} endDate - End date (YYYY-MM-DD)
 * @returns {Promise<Object>} Time series data
 */
export const getFarmonautTimeSeries = async (FieldID, startDate, endDate) => {
    try {
        const response = await soilApiClient.post('/farmonaut/time-series', { FieldID, startDate, endDate });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to get Farmonaut time series');
    }
};

// ===== WEATHER DATA =====

/**
 * Get current weather from Farmonaut
 * @param {string} FieldID - Field identifier
 * @returns {Promise<Object>} Current weather data
 */
export const getFarmonautCurrentWeather = async (FieldID) => {
    try {
        const response = await soilApiClient.post('/farmonaut/current-weather', { FieldID });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to get current weather');
    }
};

/**
 * Get weather forecast from Farmonaut
 * @param {string} FieldID - Field identifier
 * @param {number} days - Number of forecast days (default: 7)
 * @returns {Promise<Object>} Weather forecast data
 */
export const getFarmonautForecastWeather = async (FieldID, days = 7) => {
    try {
        const response = await soilApiClient.post('/farmonaut/forecast-weather', { FieldID, days });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to get weather forecast');
    }
};

// ===== AI ADVISORY & YIELD =====

/**
 * Get AI advisory from Farmonaut
 * @param {string} FieldID - Field identifier
 * @param {string} question - Specific question or request
 * @returns {Promise<Object>} AI advisory response
 */
export const getFarmonautAdvisory = async (FieldID, question) => {
    try {
        const response = await soilApiClient.post('/farmonaut/advisory', { FieldID, question });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to get Farmonaut advisory');
    }
};

/**
 * Get yield prediction from Farmonaut
 * @param {string} FieldID - Field identifier
 * @returns {Promise<Object>} Yield prediction data
 */
export const getFarmonautYieldPrediction = async (FieldID) => {
    try {
        const response = await soilApiClient.post('/farmonaut/yield-prediction', { FieldID });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to get yield prediction');
    }
};

// ===== REPORTS =====

/**
 * Generate field report from Farmonaut
 * @param {string} FieldID - Field identifier
 * @param {string} reportType - Type of report to generate
 * @returns {Promise<Object>} Report generation response
 */
export const getFarmonautFieldReport = async (FieldID, reportType = 'comprehensive') => {
    try {
        const response = await soilApiClient.post('/farmonaut/field-report', { FieldID, reportType });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to generate field report');
    }
};

// ===== WEBHOOKS =====

/**
 * Setup webhook for Farmonaut real-time updates
 * @param {string} webhookUrl - URL to receive webhook notifications
 * @param {Array} events - Array of events to subscribe to
 * @returns {Promise<Object>} Webhook setup response
 */
export const setupFarmonautWebhook = async (webhookUrl, events = ['satellite_data', 'advisory_update']) => {
    try {
        const response = await soilApiClient.post('/farmonaut/setup-webhook', { webhookUrl, events });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to setup webhook');
    }
};

// ===== LEGACY COMPATIBILITY =====

/**
 * Legacy method for vegetation summary (now uses getFarmonautIndices)
 * @param {Array} farmCoordinates - Array of [longitude, latitude] pairs
 * @param {string} startDate - Start date (YYYY-MM-DD)
 * @param {string} endDate - End date (YYYY-MM-DD)
 * @returns {Promise<Object>} Vegetation summary data
 */
export const getFarmonautVegetationSummary = async (farmCoordinates, startDate, endDate) => {
    try {
        const response = await soilApiClient.post('/farmonaut/vegetation-summary', {
            farmCoordinates,
            startDate,
            endDate
        });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to get Farmonaut vegetation summary');
    }
};

/**
 * Legacy method for NDVI series (now uses getFarmonautTimeSeries)
 * @param {Array} farmCoordinates - Array of [longitude, latitude] pairs
 * @param {string} startDate - Start date (YYYY-MM-DD)
 * @param {string} endDate - End date (YYYY-MM-DD)
 * @param {string} interval - Data interval (daily, weekly, monthly)
 * @returns {Promise<Object>} NDVI time series data
 */
export const getFarmonautNdviSeries = async (farmCoordinates, startDate, endDate, interval = 'weekly') => {
    try {
        const response = await soilApiClient.post('/farmonaut/ndvi-series', {
            farmCoordinates,
            startDate,
            endDate,
            interval
        });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to get Farmonaut NDVI series');
    }
};

/**
 * Legacy method for soil properties (now uses getFarmonautIndices)
 * @param {Array} farmCoordinates - Array of [longitude, latitude] pairs
 * @returns {Promise<Object>} Soil properties data
 */
export const getFarmonautSoilProperties = async (farmCoordinates) => {
    try {
        const response = await soilApiClient.post('/farmonaut/soil-properties', {
            farmCoordinates
        });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.message || 'Failed to get Farmonaut soil properties');
    }
};

/**
 * Downloadable Land Report (PDF/HTML)
 * @param {string} fieldId
 * @param {string} sensedDay
 * @param {string} format
 * @param {string} language
 * @param {string} polygonId
 * @returns {Promise<Object>} { url }
 */
export const getDownloadableLandReport = async (fieldId, sensedDay, format = 'PDF', language = 'en', polygonId = null) => {
    try {
        // Normalize sensedDay to YYYY-MM-DD to match Farmonaut expectations
        let normalizedSensedDay = sensedDay;
        if (typeof sensedDay === 'string') {
            if (/^\d{8}$/.test(sensedDay)) {
                normalizedSensedDay = `${sensedDay.slice(0,4)}-${sensedDay.slice(4,6)}-${sensedDay.slice(6,8)}`;
            } else if (!/^\d{4}-\d{2}-\d{2}$/.test(sensedDay)) {
                const parsed = new Date(sensedDay);
                if (!isNaN(parsed.getTime())) {
                    const y = parsed.getFullYear();
                    const m = String(parsed.getMonth() + 1).padStart(2, '0');
                    const d = String(parsed.getDate()).padStart(2, '0');
                    normalizedSensedDay = `${y}-${m}-${d}`;
                }
            }
        }

        const response = await soilApiClient.post('/land-report/download', {
            fieldId, sensedDay: normalizedSensedDay, format, language, polygonId
        });
        return response.data;
    } catch (error) {
        // One retry with forceFallback to guarantee a URL
        try {
            const retry = await soilApiClient.post('/land-report/download', {
                fieldId,
                sensedDay: typeof sensedDay === 'string' ? sensedDay : normalizedSensedDay,
                format,
                language,
                polygonId,
                forceFallback: true
            });
            return retry.data;
        } catch (_) {
            throw new Error(error.response?.data?.error || 'Failed to get downloadable land report');
        }
    }
};

/**
 * Get Salt Indices (SI, NDSI, BSI)
 * @param {string} fieldId
 * @param {string} sensedDay
 * @returns {Promise<Object>} indices
 */
export const getSaltIndices = async (fieldId, sensedDay) => {
    try {
        const response = await soilApiClient.post('/land-report/salt-indices', {
            fieldId, sensedDay
        });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.error || 'Failed to get salt indices');
    }
};

/**
 * Get Map Visualization Data (coordinates + index image URL)
 * @param {string} fieldId
 * @param {string} imageType
 * @param {string} sensedDay
 * @returns {Promise<Object>} { coordinates, imageUrl }
 */
export const getMapVisualizationData = async (fieldId, imageType = 'si', sensedDay) => {
    try {
        const response = await soilApiClient.post('/land-report/map-data', {
            fieldId, imageType, sensedDay
        });
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.error || 'Failed to get map visualization data');
    }
};

/**
 * Get the latest soil report for display
 * @returns {Promise<Object>} Latest soil report values
 */
export const getLatestSoilReport = async () => {
    try {
        const response = await axios.get('/api/latest-soil-analysis');
        return response.data;
    } catch (error) {
        throw new Error(error.response?.data?.error || 'Failed to fetch latest soil report');
    }
};

/**
 * Get downloadable PDF URL for the latest soil report
 * @returns {Promise<string>} PDF download URL
 */
export const getLatestSoilReportPDF = async () => {
    try {
        // Fetch latest report to get fieldId and sensedDay
        const latest = await getLatestSoilReport();
        // Use fieldId and analysisDate if available, else fallback
        const fieldId = latest.fieldId || latest._id || '';
        const sensedDay = latest.analysisDate || latest.dateRange || '';
        // Use correct API path (not nested under /soil)
        const response = await axios.post('/api/land-report/download', {
            fieldId,
            sensedDay,
            format: 'PDF',
            language: 'en'
        });
        return response.data.url;
    } catch (error) {
        throw new Error(error.response?.data?.error || 'Failed to get PDF download URL');
    }
};

export default {
    analyzeSoil,
    getSoilAnalysis,
    batchAnalyzeSoil,
    getSoilProperties,
    formatSoilValue,
    getQualityColor,
    getQualityRating,
    validateCoordinates,
    // Farmonaut functions - Comprehensive
    testFarmonautConnection,
    submitFarmonautField,
    getFarmonautFieldData,
    updateFarmonautField,
    updateFarmonautCropCode,
    getFarmonautIndices,
    getFarmonautTimeSeries,
    getFarmonautCurrentWeather,
    getFarmonautForecastWeather,
    getFarmonautAdvisory,
    getFarmonautYieldPrediction,
    getFarmonautFieldReport,
    setupFarmonautWebhook,
    // Legacy Farmonaut functions
    getFarmonautVegetationSummary,
    getFarmonautNdviSeries,
    getFarmonautSoilProperties,
    getDownloadableLandReport,
    getSaltIndices,
    getMapVisualizationData
};
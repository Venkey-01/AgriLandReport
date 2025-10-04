/**
 * Farmonaut API client
 * Reads API key from process.env.FARMONAUT_API_KEY
 * Provides comprehensive wrappers for all Farmonaut endpoints.
 */
export default class FarmonautClient {
  constructor(options = {}) {
    this.apiKey = options.apiKey || process.env.FARMONAUT_API_KEY;
    this.baseUrl = options.baseUrl || 'https://us-central1-farmbase-b2f7e.cloudfunctions.net';
    if (!this.apiKey) {
      throw new Error('FARMONAUT_API_KEY is not set. Please set it in your .env file or environment variables.');
    }
  }

  async request(path, { method = 'GET', headers = {}, body } = {}) {
    const url = `${this.baseUrl}${path}`;
    const res = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
        ...headers
      },
      body: body ? JSON.stringify(body) : undefined
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`Farmonaut request failed ${res.status}: ${text}`);
    }
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      return res.json();
    }
    return res.text();
  }

  // ===== FIELD MANAGEMENT =====

  /**
   * Submit new farm field for monitoring
   * @param {Object} fieldData - Field information
   * @param {string} fieldData.FieldName - Name of the field
   * @param {Array} fieldData.FieldCoordinates - Array of [lat, lng] coordinates
   * @param {string} fieldData.CropCode - Crop type code
   * @param {string} fieldData.SowingDate - Sowing date (YYYY-MM-DD)
   * @param {string} fieldData.Area - Field area in hectares
   * @returns {Promise<Object>} Field registration response
   */
  async submitField(fieldData) {
    return this.request('/submitField', { 
      method: 'POST', 
      body: {
        FieldName: fieldData.FieldName,
        FieldPoints: fieldData.FieldCoordinates, // Farmonaut expects FieldPoints
        CropCode: fieldData.CropCode,
        SowingDate: fieldData.SowingDate,
        Area: fieldData.Area
      }
    });
  }

  /**
   * Get comprehensive field data
   * @param {string} FieldID - Field identifier
   * @returns {Promise<Object>} Complete field data including satellite, soil, weather
   */
  async getFarmerData(FieldID) {
    return this.request('/getFarmerData', { 
      method: 'POST', 
      body: { FieldID }
    });
  }

  /**
   * Update field data
   * @param {Object} updateData - Field update information
   * @returns {Promise<Object>} Update response
   */
  async changeFieldData(updateData) {
    return this.request('/changefielddata', { 
      method: 'POST', 
      body: updateData
    });
  }

  /**
   * Update crop code for a field
   * @param {string} FieldID - Field identifier
   * @param {string} CropCode - New crop code
   * @returns {Promise<Object>} Update response
   */
  async updateCropCode(FieldID, CropCode) {
    return this.request('/updateCropCode', { 
      method: 'POST', 
      body: { FieldID, CropCode }
    });
  }

  /**
   * Update sowing date for a field
   * @param {string} FieldID - Field identifier
   * @param {string} SowingDate - New sowing date (YYYY-MM-DD)
   * @returns {Promise<Object>} Update response
   */
  async updateSowingDate(FieldID, SowingDate) {
    return this.request('/updateSowingDate', { 
      method: 'POST', 
      body: { FieldID, SowingDate }
    });
  }

  /**
   * Pause field monitoring
   * @param {string} FieldID - Field identifier
   * @returns {Promise<Object>} Pause response
   */
  async pauseFieldMonitoring(FieldID) {
    return this.request('/pauseFieldMonitoring', { 
      method: 'POST', 
      body: { FieldID }
    });
  }

  // ===== SATELLITE & SOIL DATA =====

  /**
   * Get all vegetation and soil indices for a field
   * @param {string} FieldID - Field identifier
   * @param {string} SensedDay - Date to get data for (YYYY-MM-DD)
   * @returns {Promise<Object>} Vegetation and soil indices data
   */
  async getAllIndexValues(FieldID, SensedDay) {
    return this.request('/getAllIndexValues', { 
      method: 'POST', 
      body: { FieldID, SensedDay }
    });
  }

  /**
   * Get vegetation indices time series
   * @param {string} FieldID - Field identifier
   * @param {string} startDate - Start date (YYYY-MM-DD)
   * @param {string} endDate - End date (YYYY-MM-DD)
   * @returns {Promise<Object>} Time series data
   */
  async getVegetationTimeSeries(FieldID, startDate, endDate) {
    return this.request('/getAllIndexValues', { 
      method: 'POST', 
      body: { 
        FieldID, 
        StartDate: startDate,
        EndDate: endDate
      }
    });
  }

  // ===== WEATHER DATA =====

  /**
   * Get current weather for field location
   * @param {string} FieldID - Field identifier
   * @returns {Promise<Object>} Current weather data
   */
  async getPresentWeather(FieldID) {
    return this.request('/getPresentWeather', { 
      method: 'POST', 
      body: { FieldID }
    });
  }

  /**
   * Get weather forecast for field location
   * @param {string} FieldID - Field identifier
   * @param {number} days - Number of forecast days (default: 7)
   * @returns {Promise<Object>} Weather forecast data
   */
  async getForecastWeather(FieldID, days = 7) {
    return this.request('/getForecastWeather', { 
      method: 'POST', 
      body: { FieldID, Days: days }
    });
  }

  // ===== AI ADVISORY & YIELD =====

  /**
   * Get AI-powered farm advisory
   * @param {string} FieldID - Field identifier
   * @param {string} question - Specific question or request
   * @returns {Promise<Object>} AI advisory response
   */
  async askJeevnAPI(FieldID, question) {
    return this.request('/askJeevnAPI', { 
      method: 'POST', 
      body: { FieldID, Question: question }
    });
  }

  /**
   * Get yield prediction for field
   * @param {string} FieldID - Field identifier
   * @returns {Promise<Object>} Yield prediction data
   */
  async getYieldPrediction(FieldID) {
    return this.request('/getYieldPrediction', { 
      method: 'POST', 
      body: { FieldID }
    });
  }

  // ===== REPORTS & DOCUMENTS =====

  /**
   * Generate field report PDF
   * @param {string} FieldID - Field identifier
   * @param {string} reportType - Type of report to generate
   * @returns {Promise<Object>} Report generation response
   */
  async getFieldReport(FieldID, reportType = 'comprehensive') {
    return this.request('/getFieldReport', { 
      method: 'POST', 
      body: { FieldID, ReportType: reportType }
    });
  }

  // ===== WEBHOOKS =====

  /**
   * Setup webhook for real-time updates
   * @param {string} webhookUrl - URL to receive webhook notifications
   * @param {Array} events - Array of events to subscribe to
   * @returns {Promise<Object>} Webhook setup response
   */
  async setupWebhook(webhookUrl, events = ['satellite_data', 'advisory_update']) {
    return this.request('/setupwebhook', { 
      method: 'POST', 
      body: { 
        WebhookURL: webhookUrl,
        Events: events
      }
    });
  }

  // ===== LEGACY COMPATIBILITY =====

  /**
   * Legacy method for vegetation summary (now uses getAllIndexValues)
   * @param {{FieldID: string, SensedDay: string}} params
   */
  async getVegetationSummary(params) {
    return this.getAllIndexValues(params.FieldID, params.SensedDay);
  }

  /**
   * Legacy method for soil properties (now uses getAllIndexValues)
   * @param {{FieldID: string, SensedDay: string}} params
   */
  async getSoilProperties(params) {
    return this.getAllIndexValues(params.FieldID, params.SensedDay);
  }

  /**
   * Legacy method for NDVI series (now uses getVegetationTimeSeries)
   * @param {{FieldID: string, startDate: string, endDate: string}} params
   */
  async getNdviSeries(params) {
    return this.getVegetationTimeSeries(params.FieldID, params.startDate, params.endDate);
  }
}



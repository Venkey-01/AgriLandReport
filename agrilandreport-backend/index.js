// ---------- Latest Soil Analysis for Suitability Form ----------
// ...existing code...
import dotenv from 'dotenv';
dotenv.config();

import { fileURLToPath } from 'url';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import fetch from 'node-fetch'; // Add this dependency: npm install node-fetch


import PolygonReport from './models/PolygonReport.js';
import soilRoutes from './routes/soil-routes.js';
import cropSuitabilityRouter from './routes/crop-suitability-ml.js';
import authRouter from './routes/auth.js';
import weatherReportRouter from './routes/weather-report.js';


const app = express();

// ...existing code...

// Endpoint to get latest soil analysis values (mock: returns last analysis or sample values)
app.get('/api/latest-soil-analysis', async (req, res) => {

// ...existing code...
const app = express();

// Direct insert soil report endpoint for testing
app.post('/api/insert-soil-report', async (req, res) => {
  try {
    const reportData = req.body;
    // Robustly fix recommendations format
    if (reportData.soilAnalysis && reportData.soilAnalysis.recommendations) {
      let recs = reportData.soilAnalysis.recommendations;
      if (typeof recs === 'string') {
        try {
          // Replace single quotes with double quotes for valid JSON
          const jsonStr = recs.replace(/'/g, '"');
          recs = JSON.parse(jsonStr);
        } catch (e) {
          // If parsing fails, fallback to empty array
          recs = [];
        }
      }
      if (!Array.isArray(recs)) recs = [];
      reportData.soilAnalysis.recommendations = recs;
    }
    const soilReport = new PolygonReport(reportData);
    await soilReport.save();
    res.json({ success: true, id: soilReport._id });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Direct retrieve latest soil report endpoint for testing
app.get('/api/latest-soil-report', async (req, res) => {
  try {
    const latestReport = await PolygonReport.findOne().sort({ _id: -1 });
    res.json(latestReport);
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});
  try {
    // Find the most recent PolygonReport
    const latestReport = await PolygonReport.findOne().sort({ createdAt: -1 });
    if (!latestReport || !latestReport.soilAnalysis) {
      console.log('No latest report found, returning sample values.');
      return res.json({
        N: 15,
        P: 7,
        K: 8,
        ph: 7.0,
        soil_moisture: 20,
        organic_matter: 3.0
      });
    }
    // Extract values from soilAnalysis.nutrientAnalysis and soilProperties if available
    const na = latestReport.soilAnalysis.nutrientAnalysis;
    const sp = latestReport.soilProperties || latestReport.soilAnalysis?.soilProperties || {};

    // pH: Prefer sp.ph, then sp.phh2o, then na, then fallback
    let ph = sp.ph;
    if (ph === undefined && sp.phh2o !== undefined) ph = sp.phh2o;
    if (ph === undefined && sp.surface?.phh2o?.['phh2o_0-5cm_mean'] !== undefined) ph = sp.surface.phh2o['phh2o_0-5cm_mean'];
    if (ph === undefined && na?.ph !== undefined) ph = na.ph;
    if (ph === undefined && latestReport.soilAnalysis?.ph !== undefined) ph = latestReport.soilAnalysis.ph;
    if (ph === undefined) ph = 7.0;

    // Organic matter: Prefer sp.organicCarbon, then sp.soc, then na, then fallback
    let organic_matter = sp.organicCarbon;
    if (organic_matter === undefined && sp.soc !== undefined) organic_matter = sp.soc;
    if (organic_matter === undefined && sp.surface?.soc?.['soc_0-5cm_mean'] !== undefined) organic_matter = sp.surface.soc['soc_0-5cm_mean'];
    if (organic_matter === undefined && na?.organic_matter !== undefined) organic_matter = na.organic_matter;
    if (organic_matter === undefined) organic_matter = 3.0;

    // Soil moisture: Prefer sp.waterHoldingCapacity, then irrigationNeeds, then fallback
    let soil_moisture = sp.waterHoldingCapacity;
    if (soil_moisture === undefined && latestReport.soilAnalysis?.irrigationNeeds?.waterHoldingCapacity !== undefined) soil_moisture = latestReport.soilAnalysis.irrigationNeeds.waterHoldingCapacity;
    if (soil_moisture === undefined) soil_moisture = 20;

    // N, P, K: Prefer na, then sp, then fallback
    let N = na?.nitrogen?.value ?? sp.nitrogen;
    if (N === undefined && sp.surface?.nitrogen?.['nitrogen_0-5cm_mean'] !== undefined) N = sp.surface.nitrogen['nitrogen_0-5cm_mean'];
    if (N === undefined) N = 15;
    let P = na?.phosphorus?.value ?? sp.phosphorus;
    if (P === undefined && sp.surface?.phosphorus?.['phosphorus_0-5cm_mean'] !== undefined) P = sp.surface.phosphorus['phosphorus_0-5cm_mean'];
    if (P === undefined) P = 7;
    let K = na?.potassium?.value ?? sp.potassium;
    if (K === undefined && sp.surface?.potassium?.['potassium_0-5cm_mean'] !== undefined) K = sp.surface.potassium['potassium_0-5cm_mean'];
    if (K === undefined) K = 8;

    console.log('Latest report:', JSON.stringify(latestReport, null, 2));
    console.log('Extracted values:', { N, P, K, ph, soil_moisture, organic_matter });

    res.json({
      N,
      P,
      K,
      ph,
      soil_moisture,
      organic_matter,
      fieldId: latestReport.fieldId || latestReport._id || '',
      analysisDate: latestReport.analysisDate || latestReport.createdAt || ''
    });
  } catch (err) {
    console.error('Error in /api/latest-soil-analysis:', err);
    res.status(500).json({ error: 'Failed to fetch latest soil analysis', details: err.message });
  }
});

// Crop Suitability Prediction Endpoint is now handled by cropSuitabilityRouter
// Resolve __dirname for ESM
const __dirname = path.dirname(fileURLToPath(import.meta.url));

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Mount soil analysis routes
app.use('/api/soil', soilRoutes);
// Also mount soilRoutes at /api for /api/land-report/download
app.use('/api', soilRoutes);
app.use('/api', cropSuitabilityRouter);
app.use('/api/auth', authRouter);
app.use('/api/weather', weatherReportRouter);
import { spawn } from 'child_process';


// Serve generated exports
app.use('/exports', express.static(path.join(__dirname, 'data', 'exports')));

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('✅ MongoDB connected'))
  .catch(err => console.error('❌ MongoDB connection error:', err));

// Farmonaut API client
import FarmonautClient from './services/farmonaut-client.js';

let farmonaut;
try {
    farmonaut = new FarmonautClient();
    console.log('✅ Farmonaut API client initialized');
} catch (e) {
    console.warn('⚠️ Farmonaut disabled:', e.message);
    farmonaut = null;
}

// Enhanced soil analysis function with all required fields
function generateComprehensiveSoilAnalysis(polygon, location) {
  const lat = polygon[0][0];
  const lng = polygon[0][1];
  
  // Add randomization for variation
  const random = Math.random();
  const timeVariation = Date.now() % 1000;
  
  // Base hash calculation with variation
  const latHash = (Math.abs(lat * 10000) + timeVariation) % 1000;
  const lngHash = (Math.abs(lng * 10000) + random * 100) % 1000;
  
  // Generate realistic soil properties with variation
  const ph = Math.max(4.5, Math.min(9.0, 5.5 + (latHash % 30) / 10 + (random - 0.5) * 0.5));
  const organicCarbon = Math.max(0.5, Math.min(5.0, 0.8 + (lngHash % 40) / 10 + (random - 0.5) * 0.3));
  const clay = Math.max(5, Math.min(80, 10 + ((latHash + lngHash) % 50) + (random - 0.5) * 10));
  const sand = Math.max(10, Math.min(85, 15 + ((latHash + lngHash) % 45) + (random - 0.5) * 8));
  const silt = Math.max(5, Math.min(70, 100 - clay - sand));
  const nitrogen = Math.max(0.2, Math.min(3.0, 0.5 + (latHash % 25) / 10 + (random - 0.5) * 0.2));
  const phosphorus = Math.max(0.1, Math.min(2.5, 0.5 + (lngHash % 15) / 10 + (random - 0.5) * 0.15));
  const potassium = Math.max(0.3, Math.min(4.0, 0.8 + (latHash % 20) / 10 + (random - 0.5) * 0.25));
  const ndvi = Math.max(0.1, Math.min(0.9, 0.2 + ((latHash + lngHash) % 60) / 100 + (random - 0.5) * 0.1));
  const evi = Math.max(0.05, Math.min(0.8, 0.1 + (latHash % 70) / 100 + (random - 0.5) * 0.08));
  
  // Water holding capacity calculation
  const waterHoldingCapacity = Math.round((10 + clay * 0.5 + organicCarbon * 2) * 10) / 10;
  
  // Generate comprehensive recommendations (array of objects)
  const recommendations = [];
  if (ph < 6.0) recommendations.push({
    type: 'Acidity',
    priority: 'High',
    action: 'Apply lime to raise pH to optimal range (6.0-7.5)',
    timing: 'Pre-planting'
  });
  else if (ph > 8.0) recommendations.push({
    type: 'Alkalinity',
    priority: 'Medium',
    action: 'Add sulfur or organic matter to lower pH',
    timing: 'Pre-planting'
  });
  if (organicCarbon < 1.5) recommendations.push({
    type: 'Organic Matter',
    priority: 'Medium',
    action: 'Add compost, manure, or cover crops to improve soil fertility',
    timing: 'Before land preparation'
  });
  if (clay > 50) recommendations.push({
    type: 'Drainage',
    priority: 'High',
    action: 'Install drainage systems or add sand/compost',
    timing: 'Before monsoon season'
  });
  if (nitrogen < 1.0) recommendations.push({
    type: 'Nitrogen',
    priority: 'High',
    action: 'Apply nitrogen fertilizer or plant nitrogen-fixing crops',
    timing: 'Split application - before planting and during early growth'
  });
  if (phosphorus < 0.8) recommendations.push({
    type: 'Phosphorus',
    priority: 'Medium',
    action: 'Apply phosphate fertilizers before planting',
    timing: 'At the time of planting'
  });
  if (potassium < 1.0) recommendations.push({
    type: 'Potassium',
    priority: 'Medium',
    action: 'Apply potash fertilizer to improve crop quality',
    timing: 'At the time of planting'
  });
  if (waterHoldingCapacity < 15) recommendations.push({
    type: 'Water Retention',
    priority: 'Medium',
    action: 'Add organic matter to improve water retention',
    timing: 'During soil preparation'
  });
  else if (waterHoldingCapacity > 25) recommendations.push({
    type: 'Water Drainage',
    priority: 'Medium',
    action: 'Monitor for waterlogging and improve drainage',
    timing: 'During rainy season'
  });
  
  // Generate management recommendations with priority and timing
  const managementRecommendations = [];
  
  if (ph < 6.0) {
    managementRecommendations.push({
      type: 'Soil pH Management',
      priority: 'High',
      action: 'Apply agricultural lime at 2-4 tons per hectare to increase pH',
      timing: '2-3 months before planting season'
    });
  } else if (ph > 8.0) {
    managementRecommendations.push({
      type: 'Alkalinity Control',
      priority: 'Medium',
      action: 'Apply sulfur at 500-1000 kg/ha or add organic matter',
      timing: 'During off-season preparation'
    });
  }
  
  if (nitrogen < 1.0) {
    managementRecommendations.push({
      type: 'Nitrogen Management',
      priority: 'High',
      action: 'Apply urea or ammonium sulfate at recommended rates for target crop',
      timing: 'Split application - before planting and during early growth'
    });
  }
  
  if (organicCarbon < 1.5) {
    managementRecommendations.push({
      type: 'Organic Matter Enhancement',
      priority: 'Medium',
      action: 'Add 5-10 tons of well-decomposed compost per hectare',
      timing: 'Before land preparation'
    });
  }
  
  if (clay > 50) {
    managementRecommendations.push({
      type: 'Drainage Improvement',
      priority: 'High',
      action: 'Install subsurface drainage or create raised beds',
      timing: 'Before monsoon season'
    });
  } else if (sand > 70) {
    managementRecommendations.push({
      type: 'Water Retention',
      priority: 'Medium',
      action: 'Add clay amendments and organic matter to improve water retention',
      timing: 'During soil preparation'
    });
  }
  
  if (phosphorus < 0.8) {
    managementRecommendations.push({
      type: 'Phosphorus Management',
      priority: 'Medium',
      action: 'Apply DAP or single super phosphate as basal dose',
      timing: 'At the time of planting'
    });
  }
  
  // Generate crop recommendations based on soil conditions
  const cropRecommendations = [];
  
  if (clay > 40 && ph >= 6.0 && ph <= 7.5) {
    cropRecommendations.push({
      crop: 'Rice',
      suitability: 'High',
      reason: 'Clay soil with good pH suitable for rice cultivation with adequate water retention.'
    });
    cropRecommendations.push({
      crop: 'Wheat',
      suitability: 'High',
      reason: 'Well-drained clay loam with optimal pH perfect for wheat production.'
    });
  } else if (sand > 60 && ph >= 6.0) {
    cropRecommendations.push({
      crop: 'Groundnut',
      suitability: 'High',
      reason: 'Sandy soil with good drainage ideal for groundnut cultivation.'
    });
    cropRecommendations.push({
      crop: 'Pearl Millet',
      suitability: 'High',
      reason: 'Sandy soil suitable for drought-tolerant millet crops.'
    });
  } else {
    cropRecommendations.push({
      crop: 'Maize',
      suitability: 'High',
      reason: 'Balanced soil texture suitable for maize with proper nutrient management.'
    });
    cropRecommendations.push({
      crop: 'Soybean',
      suitability: 'Medium',
      reason: 'Moderate suitability with soil amendments for nitrogen fixation.'
    });
  }
  
  // Add seasonal crops based on conditions
  if (organicCarbon > 2.0 && nitrogen > 1.2) {
    cropRecommendations.push({
      crop: 'Vegetables (Tomato/Brinjal)',
      suitability: 'High',
      reason: 'Rich organic matter and good nitrogen levels support intensive vegetable cultivation.'
    });
  }
  
  // Irrigation needs calculation
  const irrigationNeeds = {
    frequency: clay > 50 ? 'Every 5-6 days' : clay > 30 ? 'Every 3-4 days' : 'Every 2-3 days',
    waterHoldingCapacity: waterHoldingCapacity,
    drainage: clay > 60 ? 'Poor - needs improvement' : clay > 40 ? 'Moderate' : clay < 20 ? 'Excellent' : 'Good',
    waterRequirement: Math.round((organicCarbon * 8 + clay * 0.4 + nitrogen * 5) * 10) / 10 + ' mm/week',
    irrigationMethod: clay > 50 ? 'Drip irrigation recommended' : sand > 60 ? 'Frequent light irrigation' : 'Furrow or sprinkler irrigation',
    criticalStages: 'Flowering and grain filling stages need assured irrigation'
  };
  
  // Water analysis
  const waterAnalysis = {
    waterHoldingCapacity: waterHoldingCapacity + ' mm/cm',
    irrigationFrequency: irrigationNeeds.frequency,
    drainage: irrigationNeeds.drainage,
    waterRequirement: irrigationNeeds.waterRequirement,
    soilMoisture: clay > 40 ? 'High retention' : sand > 60 ? 'Low retention' : 'Moderate retention',
    fieldCapacity: Math.round((clay * 0.4 + organicCarbon * 3 + 15) * 10) / 10 + '%',
    wiltingPoint: Math.round((clay * 0.2 + organicCarbon * 1.5 + 8) * 10) / 10 + '%'
  };
  
  // Nutrient analysis
  const nutrientAnalysis = {
    nitrogen: {
      level: nitrogen < 0.8 ? 'Low' : nitrogen > 1.5 ? 'High' : 'Medium',
      status: nitrogen < 0.8 ? 'Deficient' : nitrogen > 2.0 ? 'Excess' : 'Adequate',
      value: nitrogen,
      recommendation: nitrogen < 0.8 ? 'Apply nitrogen fertilizer' : nitrogen > 2.0 ? 'Reduce nitrogen application' : 'Maintain current levels'
    },
    phosphorus: {
      level: phosphorus < 0.5 ? 'Low' : phosphorus > 1.2 ? 'High' : 'Medium',
      status: phosphorus < 0.5 ? 'Deficient' : phosphorus > 1.8 ? 'Excess' : 'Adequate',
      value: phosphorus,
      recommendation: phosphorus < 0.5 ? 'Apply phosphate fertilizer' : 'Maintain current levels'
    },
    potassium: {
      level: potassium < 0.6 ? 'Low' : potassium > 1.8 ? 'High' : 'Medium',
      status: potassium < 0.6 ? 'Deficient' : potassium > 2.2 ? 'Excess' : 'Adequate',
      value: potassium,
      recommendation: potassium < 0.6 ? 'Apply potash fertilizer' : 'Maintain current levels'
    }
  };
  
  // Soil texture classification
  let soilTexture;
  if (clay > 40) soilTexture = 'Clay';
  else if (sand > 85) soilTexture = 'Sand';
  else if (silt > 80) soilTexture = 'Silt';
  else if (clay > 27 && sand > 20 && sand < 45) soilTexture = 'Clay Loam';
  else if (sand > 43 && clay < 20) soilTexture = 'Sandy Loam';
  else if (silt > 50 && clay < 27 && sand < 50) soilTexture = 'Silt Loam';
  else soilTexture = 'Loam';
  
  // Calculate fertility score
  const fertilityScore = Math.round(
    (ph >= 6.0 && ph <= 7.5 ? 25 : ph < 6.0 ? 10 : 15) +
    (organicCarbon >= 1.5 ? 20 : organicCarbon * 10) +
    (nitrogen >= 1.0 ? 15 : nitrogen * 12) +
    (phosphorus >= 0.8 ? 15 : phosphorus * 12) +
    (potassium >= 1.0 ? 15 : potassium * 10) +
    (waterHoldingCapacity >= 15 && waterHoldingCapacity <= 25 ? 10 : 5)
  );
  
  // Soil health grade
  let soilHealthGrade;
  if (fertilityScore >= 85) soilHealthGrade = 'A';
  else if (fertilityScore >= 70) soilHealthGrade = 'B';
  else if (fertilityScore >= 55) soilHealthGrade = 'C';
  else soilHealthGrade = 'D';
  
  return {
    // Field identification
    fieldId: `field_${Date.now()}_${Math.round(lat * 1000)}_${Math.round(lng * 1000)}`,
    analysisDate: new Date().toISOString(),
    dataSource: 'Enhanced Mock Farmonaut API',
    location: location || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    
    // Soil Analysis
    analysis: {
      soilHealthGrade,
      soilTexture,
      fertilityScore,
      cropRecommendations,
      nutrientAnalysis,
      recommendations: managementRecommendations,
      irrigationNeeds
    },
    
    // Detailed soil data
    soilData: {
      surface: {
        phh2o: { 'phh2o_0-5cm_mean': Math.round(ph * 100) / 100 },
        soc: { 'soc_0-5cm_mean': Math.round(organicCarbon * 100) / 100 },
        clay: { 'clay_0-5cm_mean': Math.round(clay * 10) / 10 },
        sand: { 'sand_0-5cm_mean': Math.round(sand * 10) / 10 },
        silt: { 'silt_0-5cm_mean': Math.round(silt * 10) / 10 },
        nitrogen: { 'nitrogen_0-5cm_mean': Math.round(nitrogen * 100) / 100 },
        phosphorus: { 'phosphorus_0-5cm_mean': Math.round(phosphorus * 100) / 100 },
        potassium: { 'potassium_0-5cm_mean': Math.round(potassium * 100) / 100 }
      }
    },
    
    // Vegetation indices
    vegetation: {
      ndvi: Math.round(ndvi * 10000) / 10000,
      evi: Math.round(evi * 10000) / 10000,
      vegetationHealth: ndvi > 0.6 ? 'Excellent' : ndvi > 0.4 ? 'Good' : ndvi > 0.2 ? 'Moderate' : 'Poor'
    },
    
    // Water analysis
    waterAnalysis,
    
    // General recommendations
    recommendations,
    
    // Crop recommendations
    cropRecommendations,
    
    // Management recommendations
    managementRecommendations,
    
    // Irrigation guidelines
    irrigationNeeds,
    
    // Nutrient analysis
    nutrientAnalysis,
    
    // Soil properties summary
    soilProperties: {
      nitrogen: Math.round(nitrogen * 100) / 100,
      phosphorus: Math.round(phosphorus * 100) / 100,
      potassium: Math.round(potassium * 100) / 100,
      ph: Math.round(ph * 100) / 100,
      organicCarbon: Math.round(organicCarbon * 100) / 100,
      clayContent: Math.round(clay * 10) / 10,
      sandContent: Math.round(sand * 10) / 10,
      siltContent: Math.round(silt * 10) / 10,
      soilTexture,
      fertilityScore,
      soilHealthGrade
    }
  };
}

// Enhanced soil analysis endpoint
app.post('/api/soil-analysis', async (req, res) => {
  const { polygon, location } = req.body;

  if (!polygon || !Array.isArray(polygon) || polygon.length < 3) {
    return res.status(400).json({ error: 'Valid polygon coordinates required (minimum 3 points)' });
  }

  try {
    // Generate comprehensive soil analysis
    const analysisData = generateComprehensiveSoilAnalysis(polygon, location);
    
    // Save to database
    let reportId = analysisData.fieldId;
    let dbStatus = 'not saved';
    
    try {
      const soilReport = new PolygonReport({
        polygonCoords: polygon,
        location: analysisData.location,
        analysisDate: analysisData.analysisDate,
        dataSource: analysisData.dataSource,
        fieldId: analysisData.fieldId,
        meanNDVI: analysisData.vegetation?.ndvi ?? 0,
        soilAnalysis: {
          fertilityScore: analysisData.analysis?.fertilityScore,
          soilHealthGrade: analysisData.analysis?.soilHealthGrade,
          cropRecommendations: Array.isArray(analysisData.analysis?.cropRecommendations) ? analysisData.analysis.cropRecommendations : [],
          nutrientAnalysis: analysisData.analysis?.nutrientAnalysis || {},
            recommendations: (() => {
              if (Array.isArray(analysisData.managementRecommendations)) {
                return analysisData.managementRecommendations;
              }
              if (typeof analysisData.managementRecommendations === 'string') {
                let str = analysisData.managementRecommendations;
                // Replace single quotes with double quotes for valid JSON
                str = str.replace(/'/g, '"');
                try {
                  const arr = JSON.parse(str);
                  return Array.isArray(arr) ? arr : [];
                } catch {
                  return [];
                }
              }
              return [];
            })(),
          soilTexture: analysisData.analysis?.soilTexture,
          irrigationNeeds: analysisData.analysis?.irrigationNeeds || {}
        },
        soilData: analysisData.soilData,
        vegetation: analysisData.vegetation,
        managementRecommendations: analysisData.managementRecommendations,
        waterAnalysis: analysisData.waterAnalysis
      });
      await soilReport.save();
      reportId = soilReport._id;
      dbStatus = 'saved';
      console.log('✅ Comprehensive soil report saved to database:', reportId);
    } catch (dbError) {
      console.warn('❌ Database save failed:', dbError.message);
    }

    // Return complete analysis data
    res.json({
      reportId,
      dbStatus,
      ...analysisData
    });

  } catch (error) {
    console.error('❌ Soil analysis error:', error);
    res.status(500).json({ 
      error: 'Server error processing soil analysis request', 
      details: error.message 
    });
  }
});

// Updated analyze endpoint with same comprehensive data
app.post('/api/analyze', async (req, res) => {
  const { polygon, location } = req.body;

  console.log('---[ START Farmonaut-compatible analyze ]---');
  console.log('Received polygon:', polygon);
  console.log('Received location:', location);

  if (!polygon || !Array.isArray(polygon) || polygon.length < 3) {
    console.error('Invalid polygon received:', polygon);
    return res.status(400).json({ error: 'Valid polygon coordinates required (minimum 3 points)' });
  }

  try {
    // Generate comprehensive soil analysis
    const analysisData = generateComprehensiveSoilAnalysis(polygon, location);
    
    // Save to database
    let reportId = analysisData.fieldId;
    
    try {
      const soilReport = new PolygonReport({
        polygonCoords: polygon,
        meanNDVI: analysisData.vegetation?.ndvi ?? 0,
        location: analysisData.location,
        soilAnalysis: {
          fertilityScore: analysisData.analysis?.fertilityScore,
          soilHealthGrade: analysisData.analysis?.soilHealthGrade,
          cropRecommendations: Array.isArray(analysisData.analysis?.cropRecommendations) ? analysisData.analysis.cropRecommendations : [],
          nutrientAnalysis: analysisData.analysis?.nutrientAnalysis || {},
          recommendations: Array.isArray(analysisData.managementRecommendations) ? analysisData.managementRecommendations : [],
          soilTexture: analysisData.analysis?.soilTexture,
          irrigationNeeds: analysisData.analysis?.irrigationNeeds || {}
        },
        dateRange: '2024'
      });
      await soilReport.save();
      reportId = soilReport._id;
      console.log('Soil report saved to database');
    } catch (dbError) {
      console.warn('Database save failed (continuing without DB):', dbError.message);
    }

    res.json(analysisData);
    console.log('Farmonaut-compatible response sent successfully');
    
  } catch (error) {
    console.error('Farmonaut-compatible analysis error:', error);
    res.status(500).json({ error: 'Server error processing soil request', details: error.message });
  }
});

// Mock available scenes endpoint
app.get('/api/get-available-scenes', (req, res) => {
  res.json({
    scenes: [
      {
        id: 'scene1',
        satellite: 'Sentinel-2',
        date: '2025-09-01',
        time: '10:30',
        cloudCover: 12.5,
        systemId: 'COPERNICUS/S2/20250901T053621_20250901T054621_T44QKF'
      },
      {
        id: 'scene2',
        satellite: 'Landsat-8',
        date: '2025-08-25',
        time: '11:00',
        cloudCover: 8.2,
        systemId: 'LANDSAT/LC08/C01/T1_TOA/LC08_142043_20250825'
      },
      {
        id: 'scene3',
        satellite: 'Sentinel-2',
        date: '2025-08-15',
        time: '10:45',
        cloudCover: 15.8,
        systemId: 'COPERNICUS/S2/20250815T053621_20250815T054621_T44QKF'
      }
    ]
  });
});

app.post('/api/get-available-scenes', (req, res) => {
  const { bounds, startDate, endDate, maxCloudCover } = req.body;
  
  // Filter scenes based on cloud cover if provided
  const allScenes = [
    {
      id: 'scene1',
      satellite: 'Sentinel-2',
      date: '2025-09-01',
      time: '10:30',
      cloudCover: 12.5,
      systemId: 'COPERNICUS/S2/20250901T053621_20250901T054621_T44QKF'
    },
    {
      id: 'scene2',
      satellite: 'Landsat-8',
      date: '2025-08-25',
      time: '11:00',
      cloudCover: 8.2,
      systemId: 'LANDSAT/LC08/C01/T1_TOA/LC08_142043_20250825'
    },
    {
      id: 'scene3',
      satellite: 'Sentinel-2',
      date: '2025-08-15',
      time: '10:45',
      cloudCover: 15.8,
      systemId: 'COPERNICUS/S2/20250815T053621_20250815T054621_T44QKF'
    },
    {
      id: 'scene4',
      satellite: 'Sentinel-2',
      date: '2025-08-10',
      time: '11:15',
      cloudCover: 25.3,
      systemId: 'COPERNICUS/S2/20250810T053621_20250810T054621_T44QKF'
    }
  ];
  
  const filteredScenes = maxCloudCover ? 
    allScenes.filter(scene => scene.cloudCover <= maxCloudCover) : 
    allScenes;
  
  res.json({ scenes: filteredScenes });
});

// Scene tiles endpoint
app.post('/api/get-scene-tiles', (req, res) => {
  const { sceneId, visualization, bounds } = req.body;
  
  // Mock tile URL format
  const tileUrl = `https://earthengine.googleapis.com/v1alpha/tile/{z}/{x}/{y}?sceneId=${sceneId}&visualization=${visualization}`;
  
  res.json({
    urlFormat: tileUrl,
    attribution: '© Google Earth Engine, Sentinel-2',
    maxZoom: 22,
    minZoom: 1
  });
});

// Location search proxy
app.get('/api/search-location', async (req, res) => {
  const { q } = req.query;
  
  if (!q) {
    return res.status(400).json({ error: 'Query parameter "q" is required' });
  }

  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=5&countrycodes=in`
    );
    
    if (!response.ok) {
      throw new Error(`Nominatim API error: ${response.status} ${response.statusText}`);
    }
    
    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('Nominatim proxy error:', error);
    res.status(500).json({ error: 'Failed to search location', details: error.message });
  }
});

// Reports endpoint
app.get('/api/reports', async (req, res) => {
  try {
    const reports = await PolygonReport.find().sort({ createdAt: -1 }).limit(20);
    res.json(reports);
  } catch (error) {
    console.error('Failed to fetch reports:', error);
    res.status(500).json({ error: 'Failed to fetch reports' });
  }
});

// Health check endpoints
app.get('/', (req, res) => res.send('🌾 Agriland Report Backend Running'));
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'Backend is running', 
    timestamp: new Date().toISOString(),
    features: ['Soil Analysis', 'Crop Recommendations', 'Irrigation Management', 'Management Recommendations']
  });
});

// Placeholder image route
app.get('/api/placeholder/:w/:h', (req, res) => {
  const { w, h } = req.params;
  res.redirect(`https://via.placeholder.com/${w}x${h}`);
});

// Error handling middleware (fixed parameters)
app.use((err, req, res, next) => {
  if (err.name === 'ValidationError') {
    return res.status(400).json({ 
      success: false, 
      error: 'Validation Error', 
      details: err.message 
    });
  }
  if (err.name === 'CastError') {
    return res.status(400).json({ 
      success: false, 
      error: 'Invalid ID format' 
    });
  }
  console.error('Unhandled error:', err);
  res.status(500).json({ 
    success: false, 
    error: 'Internal server error' 
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ 
    success: false, 
    error: 'API endpoint not found',
    path: req.path,
    method: req.method
  });
});

// Start server
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log('🌱 Enhanced soil analysis endpoints ready');
  console.log('✅ All fields guaranteed with non-null values');
  console.log('📊 Management recommendations included');
  console.log('💧 Irrigation analysis comprehensive');
});

export default app;
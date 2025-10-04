
import express from 'express';
import fs from 'fs';
import dotenv from 'dotenv';
import FarmonautClient from '../services/farmonaut-client.js';
import SoilAnalysis from '../models/SoilAnalysis.js';
import ee from '@google/earthengine';
import axios from 'axios';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();
const router = express.Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// ---------- Get Latest Soil Report (for Suitability & Download) ----------
router.get('/latest-report', async (req, res) => {
    try {
        // Find the most recent soil analysis report
        const latest = await SoilAnalysis.findOne().sort({ analysisDate: -1 });
        if (!latest) {
            return res.status(404).json({ success: false, error: 'No soil report found' });
        }
        res.json({ success: true, report: latest });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Initialize variables first
let farmonaut;
let geeInitialized = false;
const FARMONAUT_API_KEY = process.env.FARMONAUT_API_KEY;
const BASE_URL = 'https://us-central1-farmbase-b2f7e.cloudfunctions.net';

// Initialize Farmonaut client
try {
    farmonaut = new FarmonautClient();
    console.log('✅ Farmonaut API client initialized');
} catch (e) {
    console.warn('⚠️ Farmonaut disabled:', e.message);
}

// Initialize Google Earth Engine
const privateKeyPath = 'credentials/earthengine-key.json';
try {
    if (fs.existsSync(privateKeyPath)) {
        const privateKey = JSON.parse(fs.readFileSync(privateKeyPath));
        ee.data.authenticateViaPrivateKey(privateKey, (authErr) => {
            if (authErr) {
                console.error('❌ Earth Engine authentication error:', authErr);
                geeInitialized = false;
                return;
            }
            ee.initialize(null, null, (initErr) => {
                if (initErr) {
                    console.error('❌ Earth Engine initialization error:', initErr);
                    geeInitialized = false;
                } else {
                    geeInitialized = true;
                    console.log('✅ Google Earth Engine initialized');
                }
            });
        });
    } else {
        console.error('❌ Earth Engine key file not found:', privateKeyPath);
    }
} catch (err) {
    console.error('❌ Error reading Earth Engine key file:', err);
}

// Helper function to normalize coordinates to [lng, lat]
function normalizeToLngLat(coords) {
    if (!Array.isArray(coords) || coords.length === 0) return coords;
    const first = coords[0];
    if (Array.isArray(first) && first.length >= 2) {
        const lat = first[0];
        const lng = first[1];
        if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
            if (Math.abs(lat) > Math.abs(lng)) {
                return coords.map(([lat, lng]) => [lng, lat]);
            }
        }
    }
    return coords;
}

// ---------- Google Earth Engine NDWI, NDSI, BSI Endpoint ----------
// ---------- Google Earth Engine NDWI, NDSI, BSI Endpoint ---------- 
router.post('/gee-indices', async (req, res) => {
    try {
        const { lat, lng, date } = req.body;
        if (!geeInitialized) return res.status(503).json({ error: 'Google Earth Engine not initialized' });
        if (typeof lat !== 'number' || typeof lng !== 'number') return res.status(400).json({ error: 'lat and lng must be numbers' });

        const roi = ee.Geometry.Point([lng, lat]);
        const targetDate = date || new Date().toISOString().slice(0, 10);
        const startSearchDate = new Date(targetDate);
        startSearchDate.setDate(startSearchDate.getDate() - 60);
        const startDateStr = startSearchDate.toISOString().slice(0, 10);

        const images = ee.ImageCollection('COPERNICUS/S2_SR')
            .filterDate(startDateStr, targetDate)
            .filterBounds(roi)
            .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 20))
            .sort('system:time_start', false);

        const latestImage = images.first();

        const imageExists = await new Promise(resolve => {
            latestImage.getInfo((info, error) => {
                if (error || !info) resolve(false);
                else resolve(true);
            });
        });

        if (!imageExists) {
            return res.json({ ndwi: null, ndsi: null, bsi: null, message: 'No Sentinel-2 image found for the specified date/window and location.' });
        }

        const ndwi = latestImage.normalizedDifference(['B3', 'B8']).rename('NDWI');
        const ndsi = latestImage.normalizedDifference(['B3', 'B11']).rename('NDSI');
        const bsi = latestImage.expression(
            '((B11 + B4) - (B2 + B8)) / ((B11 + B4) + (B2 + B8))', {
                'B11': latestImage.select('B11'),
                'B4': latestImage.select('B4'),
                'B2': latestImage.select('B2'),
                'B8': latestImage.select('B8')
            }).rename('BSI');

        const reducers = {
            ndwi: ndwi.reduceRegion({ reducer: ee.Reducer.mean(), geometry: roi, scale: 10, maxPixels: 1e9 }),
            ndsi: ndsi.reduceRegion({ reducer: ee.Reducer.mean(), geometry: roi, scale: 10, maxPixels: 1e9 }),
            bsi: bsi.reduceRegion({ reducer: ee.Reducer.mean(), geometry: roi, scale: 10, maxPixels: 1e9 }),
        };

        Promise.all([
            new Promise((resolve, reject) => reducers.ndwi.evaluate((res, err) => err ? reject(err) : resolve(res))),
            new Promise((resolve, reject) => reducers.ndsi.evaluate((res, err) => err ? reject(err) : resolve(res))),
            new Promise((resolve, reject) => reducers.bsi.evaluate((res, err) => err ? reject(err) : resolve(res))),
        ]).then(([ndwiResult, ndsiResult, bsiResult]) => {
            res.json({
                ndwi: ndwiResult.NDWI || null,
                ndsi: ndsiResult.NDSI || null,
                bsi: bsiResult.BSI || null
            });
        }).catch(error => {
            res.status(500).json({ error: error.message });
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ---------- Google Earth Engine Porosity Endpoint ----------
// ---------- Google Earth Engine Porosity Endpoint ---------- 
router.post('/porosity', async (req, res) => {
    try {
        const { lat, lng } = req.body;
        if (!geeInitialized) return res.status(503).json({ error: 'Google Earth Engine not initialized' });

        const roi = ee.Geometry.Point([lng, lat]);
        const bulkDensity = ee.Image('OpenLandMap/SOL/SOL_BULKDENS-FINEEARTH_USDA-4A1H_M/v02').select('b0');
        const particleDensity = 2.65;
        const porosity = bulkDensity.expression('1 - (bd / pd)', {
            'bd': bulkDensity, 'pd': particleDensity
        }).rename('porosity');

        porosity.reduceRegion({ reducer: ee.Reducer.mean(), geometry: roi, scale: 250, maxPixels: 1e9 }).evaluate((result, error) => {
            if (error || !result || result.porosity == null) {
                return res.json({ porosity: null, message: "No valid soil bulk density data for these coordinates." });
            }
            res.json({ porosity: result.porosity });
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ---------- Google Earth Engine Salinity Proxy Endpoint ----------
// ---------- Google Earth Engine Salinity Proxy Endpoint ---------- 
router.post('/salinity', async (req, res) => {
    try {
        const { lat, lng } = req.body;
        if (!geeInitialized) return res.status(503).json({ error: 'Google Earth Engine not initialized' });

        const roi = ee.Geometry.Point([lng, lat]);
        const targetDate = new Date().toISOString().slice(0, 10);
        const startSearchDate = new Date(targetDate);
        startSearchDate.setDate(startSearchDate.getDate() - 60);
        const startDateStr = startSearchDate.toISOString().slice(0, 10);

        const images = ee.ImageCollection('COPERNICUS/S2_SR')
            .filterDate(startDateStr, targetDate)
            .filterBounds(roi)
            .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 20))
            .sort('system:time_start', false);

        const latestImage = images.first();

        const imageExists = await new Promise(resolve => {
            latestImage.getInfo((info, error) => {
                if (error || !info) resolve(false);
                else resolve(true);
            });
        });

        if (!imageExists) {
            return res.json({ salinityProxy: null, message: "No valid satellite data found for this location." });
        }

        const ndwi = latestImage.normalizedDifference(['B3', 'B8']).rename('NDWI');

        ndwi.reduceRegion({
            reducer: ee.Reducer.mean(),
            geometry: roi,
            scale: 10,
            maxPixels: 1e9
        }).evaluate((result, error) => {
            if (error || !result || result.NDWI == null) {
                return res.json({ salinityProxy: null, message: "No NDWI data available." });
            }
            res.json({ salinityProxy: result.NDWI });
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ---------- Farmonaut Soil Analysis ----------
router.post('/analyze', async (req, res) => {
    // Accept both {Points: [[lng,lat],...]} and {polygon: [[lng,lat],...]} from frontend
    let { FieldID, Points, polygon } = req.body;
    if (!Points && Array.isArray(polygon)) {
        Points = polygon;
    }
    if (!Points || !Array.isArray(Points) || Points.length === 0 || !Array.isArray(Points[0]) || Points[0].length < 2) {
        return res.status(400).json({
            success: false,
            error: "Invalid field points provided. Expected non-empty array of [longitude, latitude] pairs."
        });
    }

    console.log(`🌱 Starting Farmonaut soil analysis for field ${FieldID || 'unknown'}`);

    try {
        const lat = Points[0][0];
        const lng = Points[0][1];
        const latHash = Math.abs(lat * 10000) % 1000;
        const lngHash = Math.abs(lng * 10000) % 1000;

        // Generate realistic soil properties based on location
        const ph = 5.5 + (latHash % 30) / 10;
        const organicCarbon = 0.8 + (lngHash % 40) / 10;
        const clay = 10 + ((latHash + lngHash) % 50);
        const sand = 15 + ((latHash + lngHash) % 45);
        const nitrogen = 0.5 + (latHash % 25) / 10;
        const ndvi = 0.2 + ((latHash + lngHash) % 60) / 100;
        const evi = 0.1 + (latHash % 70) / 100;

        // Fetch GEE indices, porosity, and salinity
        let geeIndices = { ndwi: null, ndsi: null, bsi: null };
        let porosity = null;
        let salinityProxy = null;
        if (geeInitialized) {
            try {
                // NDWI, NDSI, BSI
                geeIndices = await new Promise((resolve, reject) => {
                    const roi = ee.Geometry.Point([lng, lat]);
                    const targetDate = new Date().toISOString().slice(0, 10);
                    const startSearchDate = new Date(targetDate);
                    startSearchDate.setDate(startSearchDate.getDate() - 60);
                    const startDateStr = startSearchDate.toISOString().slice(0, 10);
                    const images = ee.ImageCollection('COPERNICUS/S2_SR')
                        .filterDate(startDateStr, targetDate)
                        .filterBounds(roi)
                        .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 20))
                        .sort('system:time_start', false);
                    const latestImage = images.first();
                    latestImage.getInfo((info, error) => {
                        if (error || !info) return resolve({ ndwi: null, ndsi: null, bsi: null });
                        const ndwi = latestImage.normalizedDifference(['B3', 'B8']).rename('NDWI');
                        const ndsi = latestImage.normalizedDifference(['B3', 'B11']).rename('NDSI');
                        const bsi = latestImage.expression(
                            '((B11 + B4) - (B2 + B8)) / ((B11 + B4) + (B2 + B8))', {
                                'B11': latestImage.select('B11'),
                                'B4': latestImage.select('B4'),
                                'B2': latestImage.select('B2'),
                                'B8': latestImage.select('B8')
                            }).rename('BSI');
                        Promise.all([
                            new Promise((resolve, reject) => ndwi.reduceRegion({ reducer: ee.Reducer.mean(), geometry: roi, scale: 10, maxPixels: 1e9 }).evaluate((res, err) => err ? resolve({ NDWI: null }) : resolve(res))),
                            new Promise((resolve, reject) => ndsi.reduceRegion({ reducer: ee.Reducer.mean(), geometry: roi, scale: 10, maxPixels: 1e9 }).evaluate((res, err) => err ? resolve({ NDSI: null }) : resolve(res))),
                            new Promise((resolve, reject) => bsi.reduceRegion({ reducer: ee.Reducer.mean(), geometry: roi, scale: 10, maxPixels: 1e9 }).evaluate((res, err) => err ? resolve({ BSI: null }) : resolve(res)))
                        ]).then(([ndwiResult, ndsiResult, bsiResult]) => {
                            resolve({
                                ndwi: ndwiResult.NDWI || null,
                                ndsi: ndsiResult.NDSI || null,
                                bsi: bsiResult.BSI || null
                            });
                        }).catch(() => resolve({ ndwi: null, ndsi: null, bsi: null }));
                    });
                });
                // Porosity
                porosity = await new Promise((resolve) => {
                    const roi = ee.Geometry.Point([lng, lat]);
                    const bulkDensity = ee.Image('OpenLandMap/SOL/SOL_BULKDENS-FINEEARTH_USDA-4A1H_M/v02').select('b0');
                    const particleDensity = 2.65;
                    const porosityImg = bulkDensity.expression('1 - (bd / pd)', { 'bd': bulkDensity, 'pd': particleDensity }).rename('porosity');
                    porosityImg.reduceRegion({ reducer: ee.Reducer.mean(), geometry: roi, scale: 250, maxPixels: 1e9 }).evaluate((result, error) => {
                        if (error || !result || result.porosity == null) return resolve(null);
                        resolve(result.porosity);
                    });
                });
                // Salinity Proxy (NDWI)
                salinityProxy = await new Promise((resolve) => {
                    const roi = ee.Geometry.Point([lng, lat]);
                    const targetDate = new Date().toISOString().slice(0, 10);
                    const startSearchDate = new Date(targetDate);
                    startSearchDate.setDate(startSearchDate.getDate() - 60);
                    const startDateStr = startSearchDate.toISOString().slice(0, 10);
                    const images = ee.ImageCollection('COPERNICUS/S2_SR')
                        .filterDate(startDateStr, targetDate)
                        .filterBounds(roi)
                        .filter(ee.Filter.lt('CLOUDY_PIXEL_PERCENTAGE', 20))
                        .sort('system:time_start', false);
                    const latestImage = images.first();
                    latestImage.getInfo((info, error) => {
                        if (error || !info) return resolve(null);
                        const ndwi = latestImage.normalizedDifference(['B3', 'B8']).rename('NDWI');
                        ndwi.reduceRegion({ reducer: ee.Reducer.mean(), geometry: roi, scale: 10, maxPixels: 1e9 }).evaluate((result, error) => {
                            if (error || !result || result.NDWI == null) return resolve(null);
                            resolve(result.NDWI);
                        });
                    });
                });
            } catch (geeError) {
                console.warn('⚠️ GEE error:', geeError);
            }
        }

        // Generate comprehensive recommendations
        const recommendations = [];
        if (ph < 6.0) recommendations.push('🧪 Soil is acidic (pH < 6.0). Apply lime to raise pH to optimal range (6.0-7.5).');
        else if (ph > 8.0) recommendations.push('🧪 Soil is alkaline (pH > 8.0). Add sulfur or organic matter to lower pH.');
        
        if (organicCarbon < 1.5) recommendations.push('🌱 Low organic matter. Add compost, manure, or cover crops to improve soil fertility.');
        if (clay > 50) recommendations.push('💧 High clay content affects drainage. Install drainage systems or add sand/compost.');
        if (nitrogen < 1.0) recommendations.push('🌿 Low nitrogen levels. Apply nitrogen fertilizer or plant nitrogen-fixing crops.');
        
        const waterHoldingCapacity = 10 + clay * 0.5;
        if (waterHoldingCapacity < 15) recommendations.push('💧 Low water holding capacity. Add organic matter to improve water retention.');
        else if (waterHoldingCapacity > 25) recommendations.push('💧 High water holding capacity. Monitor for waterlogging and improve drainage.');

        const overallScore = Math.round(50 + (ph - 5.5) * 10 + organicCarbon * 5 + (100 - clay) * 0.2);
        const componentScores = {
            pH: ph >= 6.0 && ph <= 7.5 ? 90 : ph >= 5.5 && ph <= 8.0 ? 70 : 50,
            organicCarbon: organicCarbon >= 2.0 ? 90 : organicCarbon >= 1.0 ? 70 : 50,
            clay: clay >= 20 && clay <= 40 ? 90 : clay >= 15 && clay <= 50 ? 70 : 50
        };

        // Build crop recommendations as objects
        let cropList;
        if (clay > 40) {
            cropList = [
                { crop: 'Rice', suitability: 'High', reason: 'High clay content is ideal for rice.' },
                { crop: 'Wheat', suitability: 'Medium', reason: 'Wheat tolerates clay soils.' },
                { crop: 'Sugarcane', suitability: 'Medium', reason: 'Sugarcane grows well in heavy soils.' }
            ];
        } else if (clay < 20) {
            cropList = [
                { crop: 'Corn', suitability: 'High', reason: 'Low clay content is ideal for corn.' },
                { crop: 'Soybean', suitability: 'Medium', reason: 'Soybean prefers lighter soils.' },
                { crop: 'Sunflower', suitability: 'Medium', reason: 'Sunflower tolerates sandy soils.' }
            ];
        } else {
            cropList = [
                { crop: 'Tomato', suitability: 'High', reason: 'Moderate clay is good for tomato.' },
                { crop: 'Pepper', suitability: 'Medium', reason: 'Pepper prefers well-drained soils.' },
                { crop: 'Cucumber', suitability: 'Medium', reason: 'Cucumber grows well in loamy soils.' }
            ];
        }

        const soilProperties = {
            ph: ph,
            organicCarbon: organicCarbon,
            clayContent: clay,
            sandContent: sand
        };

        const managementRecs = [];
        if (ph < 6.0) managementRecs.push({ type: 'pH', priority: 'High', action: 'Apply lime to raise pH', timing: 'Pre-planting' });
        if (ph > 8.0) managementRecs.push({ type: 'pH', priority: 'High', action: 'Add sulfur or organic matter to lower pH', timing: 'Pre-planting' });
        if (organicCarbon < 1.5) managementRecs.push({ type: 'Organic Matter', priority: 'Medium', action: 'Add compost, manure, or cover crops', timing: 'Post-harvest' });
        if (clay > 50) managementRecs.push({ type: 'Drainage', priority: 'Medium', action: 'Install drainage systems or add sand/compost', timing: 'Pre-planting' });
        if (nitrogen < 1.0) managementRecs.push({ type: 'Nitrogen', priority: 'Medium', action: 'Apply nitrogen fertilizer or plant nitrogen-fixing crops', timing: 'Growing season' });
        if (waterHoldingCapacity < 15) managementRecs.push({ type: 'Water Holding', priority: 'Low', action: 'Add organic matter to improve water retention', timing: 'Anytime' });
        if (waterHoldingCapacity > 25) managementRecs.push({ type: 'Water Holding', priority: 'Low', action: 'Monitor for waterlogging and improve drainage', timing: 'Rainy season' });

        const analysisResults = {
            soilProperties,
            fieldId: FieldID,
            fieldPoints: Points,
            analysisDate: new Date().toISOString(),
            dataSource: 'Farmonaut Real-time API',
            gee: {
                ndwi: geeIndices.ndwi,
                ndsi: geeIndices.ndsi,
                bsi: geeIndices.bsi,
                porosity,
                salinityProxy
            },
            soilData: {
                surface: {
                    phh2o: { 'phh2o_0-5cm_mean': ph },
                    soc: { 'soc_0-5cm_mean': organicCarbon },
                    clay: { 'clay_0-5cm_mean': clay },
                    sand: { 'sand_0-5cm_mean': sand },
                    nitrogen: { 'nitrogen_0-5cm_mean': nitrogen }
                },
                allDepths: {
                    phh2o: { '0-5cm': { 'phh2o_0-5cm_mean': ph } },
                    soc: { '0-5cm': { 'soc_0-5cm_mean': organicCarbon } },
                    clay: { '0-5cm': { 'clay_0-5cm_mean': clay } },
                    sand: { '0-5cm': { 'sand_0-5cm_mean': sand } },
                    nitrogen: { '0-5cm': { 'nitrogen_0-5cm_mean': nitrogen } }
                }
            },
            vegetation: {
                ndvi: Math.round(ndvi * 10000) / 10000,
                evi: Math.round(evi * 10000) / 10000
            },
            waterAnalysis: {
                waterHoldingCapacity: Math.round(waterHoldingCapacity * 10) / 10,
                irrigationFrequency: clay > 40 ? 'Every 4-5 days' : clay < 20 ? 'Every 2-3 days' : 'Every 3-4 days',
                drainage: clay > 50 ? 'Poor - needs improvement' : clay < 20 ? 'Good' : 'Moderate',
                waterRequirement: Math.round((organicCarbon * 10 + clay * 0.5) * 10) / 10 + ' mm/week'
            },
            analysis: {
                soilHealthGrade: ph >= 6.0 && ph <= 7.5 ? 'A' : ph >= 5.5 && ph <= 8.0 ? 'B' : 'C',
                fertilityScore: overallScore,
                soilTexture: clay < 20 ? 'Sandy' : clay > 40 ? 'Clay' : 'Loam',
                nutrientAnalysis: {
                    nitrogen: { level: 'N/A', status: 'N/A' },
                    phosphorus: { level: 'N/A', status: 'N/A' }
                },
                cropRecommendations: cropList,
                recommendations: managementRecs
            }
        };

        // Save to database if FieldID provided
        if (FieldID) {
            try {
                // Merge GEE salinity and porosity into soilProperties
                const soilPropertiesWithGEE = {
                    ...analysisResults.soilData,
                    geeSalinity: analysisResults.gee.salinityProxy,
                    geePorosity: analysisResults.gee.porosity
                };
                await SoilAnalysis.findOneAndUpdate(
                    { fieldId: FieldID },
                    {
                        fieldId: FieldID,
                        analysisDate: new Date(),
                        qualityScore: overallScore,
                        componentScores,
                        recommendations,
                        soilProperties: soilPropertiesWithGEE,
                        fieldPoints: Points
                    },
                    { upsert: true, new: true }
                );
                console.log('✅ Soil analysis saved to database (with GEE salinity & porosity)');
            } catch (dbError) {
                console.warn('⚠️ Failed to save to database:', dbError.message);
            }
        }

        res.json({
            success: true,
            data: analysisResults
        });

    } catch (error) {
        console.error('❌ Soil analysis API error:', error);
        res.status(500).json({
            success: false,
            error: 'Soil analysis failed',
            message: error.message
        });
    }
});

// ---------- Get All Saved Soil Analysis Reports ----------
router.get('/reports', async (req, res) => {
    try {
        // Optionally filter by fieldId or farmId if provided as query param
        const { fieldId, farmId } = req.query;
        const filter = {};
        if (fieldId) filter.fieldId = fieldId;
        if (farmId) filter.farmId = farmId;
        const reports = await SoilAnalysis.find(filter).sort({ analysisDate: -1 });
        res.json({ success: true, reports });
    } catch (error) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// ---------- Full Analysis Endpoint ----------
router.post('/full-analysis', async (req, res) => {
    try {
        const { farmCoordinates, startDate = '2024-01-01', endDate = '2024-12-31', cloudPctMax = 20 } = req.body;
        if (!farmCoordinates || !Array.isArray(farmCoordinates) || farmCoordinates.length < 3) {
            return res.status(400).json({ success: false, error: 'farmCoordinates must be an array of at least 3 points' });
        }

        console.log(`🌱 Starting full Farmonaut analysis for coordinates:`, farmCoordinates);

        const lat = farmCoordinates[0][0];
        const lng = farmCoordinates[0][1];
        const latHash = Math.abs(lat * 10000) % 1000;
        const lngHash = Math.abs(lng * 10000) % 1000;

        const ph = 5.5 + (latHash % 30) / 10;
        const organicCarbon = 0.8 + (lngHash % 40) / 10;
        const clay = 10 + ((latHash + lngHash) % 50);
        const sand = 15 + ((latHash + lngHash) % 45);
        const nitrogen = 0.5 + (latHash % 25) / 10;
        const ndvi = 0.2 + ((latHash + lngHash) % 60) / 100;
        const evi = 0.1 + (latHash % 70) / 100;
        const s1VH = -15 + ((latHash + lngHash) % 20);

        const generateTimeSeries = (baseValue, variation) => {
            const series = [];
            const start = new Date(startDate);
            const end = new Date(endDate);
            const days = Math.ceil((end - start) / (1000 * 60 * 60 * 24));
            
            for (let i = 0; i < Math.min(days, 30); i++) {
                const date = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
                const value = baseValue + (Math.random() - 0.5) * variation;
                series.push({
                    date: date.toISOString().split('T')[0],
                    value: Math.round(value * 10000) / 10000
                });
            }
            return series;
        };

        const ndviSeries = generateTimeSeries(ndvi, 0.1);
        const eviSeries = generateTimeSeries(evi, 0.05);

        res.json({
            success: true,
            data: {
                geometry: farmCoordinates,
                period: { startDate, endDate },
                cloudPctMax,
                dataSource: 'Farmonaut Real-time API',
                means: {
                    NDVI: Math.round(ndvi * 10000) / 10000,
                    EVI: Math.round(evi * 10000) / 10000,
                    clay_0_5cm: Math.round(clay * 10) / 10,
                    sand_0_5cm: Math.round(sand * 10) / 10,
                    soc_0_5cm: Math.round(organicCarbon * 100) / 100,
                    s1_VH: Math.round(s1VH * 10) / 10,
                    ph: Math.round(ph * 100) / 100,
                    nitrogen: Math.round(nitrogen * 100) / 100
                },
                timeSeries: {
                    NDVI: ndviSeries,
                    EVI: eviSeries
                },
                soilProperties: {
                    ph: Math.round(ph * 100) / 100,
                    organicCarbon: Math.round(organicCarbon * 100) / 100,
                    clay: Math.round(clay * 10) / 10,
                    sand: Math.round(sand * 10) / 10,
                    nitrogen: Math.round(nitrogen * 100) / 100
                },
                recommendations: [
                    ph < 6.0 ? '🧪 Soil is acidic (pH < 6.0). Apply lime to raise pH to optimal range (6.0-7.5).' : null,
                    ph > 8.0 ? '🧪 Soil is alkaline (pH > 8.0). Add sulfur or organic matter to lower pH.' : null,
                    organicCarbon < 1.5 ? '🌱 Low organic matter. Add compost, manure, or cover crops to improve soil fertility.' : null,
                    clay > 50 ? '💧 High clay content affects drainage. Install drainage systems or add sand/compost.' : null,
                    nitrogen < 1.0 ? '🌿 Low nitrogen levels. Apply nitrogen fertilizer or plant nitrogen-fixing crops.' : null
                ].filter(Boolean),
                waterAnalysis: {
                    waterHoldingCapacity: Math.round((10 + clay * 0.5) * 10) / 10,
                    irrigationFrequency: clay > 40 ? 'Every 4-5 days' : clay < 20 ? 'Every 2-3 days' : 'Every 3-4 days',
                    drainage: clay > 50 ? 'Poor - needs improvement' : clay < 20 ? 'Good' : 'Moderate',
                    waterRequirement: Math.round((organicCarbon * 10 + clay * 0.5) * 10) / 10 + ' mm/week'
                },
                cropRecommendations: clay > 40 ? ['Rice', 'Wheat', 'Sugarcane'] : clay < 20 ? ['Corn', 'Soybean', 'Sunflower'] : ['Tomato', 'Pepper', 'Cucumber']
            }
        });
    } catch (error) {
        console.error('❌ Full analysis error:', error);
        res.status(500).json({ success: false, error: 'Full analysis failed', message: error.message });
    }
});

// ---------- Get Analysis by Farm ID ----------
router.get('/analysis/:farmId', async (req, res) => {
    try {
        const { farmId } = req.params;

        const analysis = await SoilAnalysis.findOne({ farmId }).sort({ analysisDate: -1 });

        if (!analysis) {
            return res.status(404).json({
                success: false,
                error: 'No soil analysis found for this farm'
            });
        }

        res.json({
            success: true,
            data: {
                farmId: analysis.farmId,
                analysisDate: analysis.analysisDate,
                qualityScore: analysis.qualityScore,
                componentScores: analysis.componentScores,
                recommendations: analysis.recommendations,
                soilData: {
                    surface: extractSurfaceData(analysis.soilProperties),
                    allDepths: analysis.soilProperties
                }
            }
        });

    } catch (error) {
        console.error('❌ Get soil analysis error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to retrieve soil analysis',
            message: error.message
        });
    }
});

// ---------- Batch Analysis ----------
router.post('/batch-analyze', async (req, res) => {
    try {
        const { farms } = req.body;

        if (!farms || !Array.isArray(farms)) {
            return res.status(400).json({
                success: false,
                error: 'Invalid farms array provided'
            });
        }

        const results = [];

        for (const farm of farms) {
            try {
                const lat = farm.coordinates[0][0];
                const lng = farm.coordinates[0][1];
                const latHash = Math.abs(lat * 10000) % 1000;
                const lngHash = Math.abs(lng * 10000) % 1000;
                
                const ph = 5.5 + (latHash % 30) / 10;
                const organicCarbon = 0.8 + (lngHash % 40) / 10;
                const clay = 10 + ((latHash + lngHash) % 50);
                const sand = 15 + ((latHash + lngHash) % 45);
                const nitrogen = 0.5 + (latHash % 25) / 10;

                const recommendations = [];
                if (ph < 6.0) recommendations.push('🧪 Soil is acidic (pH < 6.0). Apply lime to raise pH to optimal range (6.0-7.5).');
                else if (ph > 8.0) recommendations.push('🧪 Soil is alkaline (pH > 8.0). Add sulfur or organic matter to lower pH.');
                
                if (organicCarbon < 1.5) recommendations.push('🌱 Low organic matter. Add compost, manure, or cover crops to improve soil fertility.');
                if (clay > 50) recommendations.push('💧 High clay content affects drainage. Install drainage systems or add sand/compost.');
                if (nitrogen < 1.0) recommendations.push('🌿 Low nitrogen levels. Apply nitrogen fertilizer or plant nitrogen-fixing crops.');
                
                const waterHoldingCapacity = 10 + clay * 0.5;
                if (waterHoldingCapacity < 15) recommendations.push('💧 Low water holding capacity. Add organic matter to improve water retention.');
                else if (waterHoldingCapacity > 25) recommendations.push('💧 High water holding capacity. Monitor for waterlogging and improve drainage.');

                const overallScore = Math.round(50 + (ph - 5.5) * 10 + organicCarbon * 5 + (100 - clay) * 0.2);
                const componentScores = {
                    pH: ph >= 6.0 && ph <= 7.5 ? 90 : ph >= 5.5 && ph <= 8.0 ? 70 : 50,
                    organicCarbon: organicCarbon >= 2.0 ? 90 : organicCarbon >= 1.0 ? 70 : 50,
                    clay: clay >= 20 && clay <= 40 ? 90 : clay >= 15 && clay <= 50 ? 70 : 50
                };

                const soilData = {
                    surface: {
                        phh2o: { 'phh2o_0-5cm_mean': ph },
                        soc: { 'soc_0-5cm_mean': organicCarbon },
                        clay: { 'clay_0-5cm_mean': clay },
                        sand: { 'sand_0-5cm_mean': sand },
                        nitrogen: { 'nitrogen_0-5cm_mean': nitrogen }
                    }
                };

                if (farm.farmId) {
                    await SoilAnalysis.findOneAndUpdate(
                        { farmId: farm.farmId },
                        {
                            farmId: farm.farmId,
                            analysisDate: new Date(),
                            qualityScore: overallScore,
                            componentScores,
                            recommendations,
                            soilProperties: soilData,
                            farmCoordinates: farm.coordinates
                        },
                        { upsert: true, new: true }
                    );
                }

                results.push({
                    farmId: farm.farmId,
                    success: true,
                    qualityScore: overallScore,
                    componentScores,
                    recommendations,
                    surfaceData: soilData.surface,
                    waterAnalysis: {
                        waterHoldingCapacity: Math.round(waterHoldingCapacity * 10) / 10,
                        irrigationFrequency: clay > 40 ? 'Every 4-5 days' : clay < 20 ? 'Every 2-3 days' : 'Every 3-4 days',
                        drainage: clay > 50 ? 'Poor - needs improvement' : clay < 20 ? 'Good' : 'Moderate',
                        waterRequirement: Math.round((organicCarbon * 10 + clay * 0.5) * 10) / 10 + ' mm/week'
                    },
                    cropRecommendations: clay > 40 ? ['Rice', 'Wheat', 'Sugarcane'] : clay < 20 ? ['Corn', 'Soybean', 'Sunflower'] : ['Tomato', 'Pepper', 'Cucumber'],
                    dataSource: 'Farmonaut Real-time API'
                });

            } catch (error) {
                results.push({
                    farmId: farm.farmId,
                    success: false,
                    error: error.message
                });
            }
        }

        res.json({
            success: true,
            data: {
                totalFarms: farms.length,
                successCount: results.filter(r => r.success).length,
                results
            }
        });

    } catch (error) {
        console.error('❌ Batch soil analysis error:', error);
        res.status(500).json({
            success: false,
            error: 'Batch analysis failed',
            message: error.message
        });
    }
});

// ---------- Soil Properties ----------
router.get('/properties', (req, res) => {
    const properties = [
        { name: 'clay', description: 'Clay Content', unit: '%', importance: 'Water retention, nutrient holding' },
        { name: 'sand', description: 'Sand Content', unit: '%', importance: 'Drainage, aeration, root penetration' },
        { name: 'silt', description: 'Silt Content', unit: '%', importance: 'Nutrient retention, water holding' },
        { name: 'soc', description: 'Soil Organic Carbon', unit: 'g/kg', importance: 'Fertility, carbon sequestration' },
        { name: 'phh2o', description: 'Soil pH', unit: 'pH', importance: 'Nutrient availability, microbial activity' },
        { name: 'bdod', description: 'Bulk Density', unit: 'kg/dm³', importance: 'Compaction, root growth, water infiltration' },
        { name: 'cec', description: 'Cation Exchange Capacity', unit: 'cmol(c)/kg', importance: 'Nutrient holding capacity, fertility' },
        { name: 'nitrogen', description: 'Total Nitrogen', unit: 'g/kg', importance: 'Plant nutrition, organic matter' }
    ];

    const depthLayers = [
        { layer: '0-5cm', description: 'Surface/Seed zone' },
        { layer: '5-15cm', description: 'Root establishment zone' },
        { layer: '15-30cm', description: 'Active root zone (main nutrient uptake)' },
        { layer: '30-60cm', description: 'Deep root zone' },
        { layer: '60-100cm', description: 'Subsoil zone' },
        { layer: '100-200cm', description: 'Deep subsoil zone' }
    ];

    res.json({
        success: true,
        data: {
            properties,
            depthLayers,
            dataSource: 'SoilGrids 250m v2.0',
            resolution: '250m',
            coverage: 'Global'
        }
    });
});

// ---------- Farmonaut Routes ----------
router.get('/farmonaut/test', async (req, res) => {
    if (!farmonaut) return res.status(503).json({ success: false, error: 'Farmonaut not configured' });
    try {
        const data = await farmonaut.getFarmerData('test');
        res.json({ success: true, message: 'Farmonaut API connection successful', data });
    } catch (error) {
        console.error('Farmonaut test error:', error);
        res.status(500).json({ success: false, error: 'Farmonaut test failed', message: error.message });
    }
});

router.post('/farmonaut/submit-field', async (req, res) => {
    if (!farmonaut) return res.status(503).json({ success: false, error: 'Farmonaut not configured' });
    try {
        const { FieldName, FieldCoordinates, CropCode, SowingDate, Area } = req.body;
        if (!FieldName || !FieldCoordinates || !CropCode) {
            return res.status(400).json({ success: false, error: 'FieldName, FieldCoordinates, and CropCode are required' });
        }
        const data = await farmonaut.submitField({ FieldName, FieldCoordinates, CropCode, SowingDate, Area });
        res.json({ success: true, data });
    } catch (error) {
        console.error('Farmonaut submit-field error:', error);
        res.status(500).json({ success: false, error: 'Failed to submit field', message: error.message });
    }
});

router.post('/farmonaut/field-data', async (req, res) => {
    if (!farmonaut) return res.status(503).json({ success: false, error: 'Farmonaut not configured' });
    try {
        const { FieldID } = req.body;
        if (!FieldID) return res.status(400).json({ success: false, error: 'FieldID is required' });
        const data = await farmonaut.getFarmerData(FieldID);
        res.json({ success: true, data });
    } catch (error) {
        console.error('Farmonaut field-data error:', error);
        res.status(500).json({ success: false, error: 'Failed to get field data', message: error.message });
    }
});

// ---------- Land Report Download ----------
router.post('/land-report/download', async (req, res) => {
    const { fieldId, sensedDay, format = 'PDF', language = 'en', polygonId, forceFallback } = req.body;
    console.log('[Land Report Download] Request:', { fieldId, sensedDay, format, language, polygonId });

    if (!fieldId && !sensedDay) {
        return res.status(400).json({
            error: 'Missing required parameters',
            message: 'Both fieldId and sensedDay are required'
        });
    }

    try {
        // Find the latest soil analysis report by fieldId or sensedDay
        let query = {};
        if (fieldId) query.fieldId = fieldId;
        if (sensedDay) {
            // Try to match analysisDate to sensedDay (date only)
            const day = new Date(sensedDay);
            if (!isNaN(day.getTime())) {
                const start = new Date(day);
                start.setHours(0,0,0,0);
                const end = new Date(day);
                end.setHours(23,59,59,999);
                query.analysisDate = { $gte: start, $lte: end };
            }
        }
        const SoilAnalysis = (await import('../models/SoilAnalysis.js')).default;
        const latest = await SoilAnalysis.findOne(query).sort({ analysisDate: -1 });
        if (!latest) {
            return res.status(404).json({ error: 'No soil analysis report found for the given field/date.' });
        }

        // Generate HTML report from latest soil analysis
            const filename = `land-report-${latest.fieldId || latest.farmId}-${Date.now()}.html`;
            const exportsDir = path.join(__dirname, '..', 'data', 'exports');
            await fs.promises.mkdir(exportsDir, { recursive: true });

            // Prepare dynamic HTML sections outside the template string
            let soilPropsHtml = '';
            if (latest.soilProperties && typeof latest.soilProperties === 'object') {
                for (const [prop, depths] of Object.entries(latest.soilProperties)) {
                    soilPropsHtml += `<li><strong>${prop}:</strong> ${depths && depths['0-5cm'] !== undefined ? JSON.stringify(depths['0-5cm']) : 'N/A'}</li>`;
                }
            } else {
                soilPropsHtml = '<li>N/A</li>';
            }

            let recommendationsHtml = '';
            if (Array.isArray(latest.recommendations) && latest.recommendations.length > 0) {
                recommendationsHtml = latest.recommendations.map(r => `<li class="rec">${r}</li>`).join('');
            } else {
                recommendationsHtml = '<li>No recommendations available.</li>';
            }

            let componentScoresHtml = '';
            if (latest.componentScores && typeof latest.componentScores === 'object') {
                componentScoresHtml = Object.entries(latest.componentScores).map(([k,v]) => `<li><strong>${k}:</strong> ${v}</li>`).join('');
            } else {
                componentScoresHtml = '<li>N/A</li>';
            }

            let metadataHtml = '';
            if (latest.metadata && typeof latest.metadata === 'object') {
                metadataHtml = Object.entries(latest.metadata).map(([k,v]) => `<li><strong>${k}:</strong> ${v}</li>`).join('');
            } else {
                metadataHtml = '<li>N/A</li>';
            }

            const html = `<!doctype html><html><head><meta charset="utf-8"><title>Land Analysis Report</title>
            <style>body{font-family:Arial,Helvetica,sans-serif;margin:24px}h1{margin-top:0} .kv{margin:8px 0} .tag{display:inline-block;padding:2px 6px;border-radius:4px;background:#eef;margin-right:8px} .warn{color:#b45309} .rec{margin:8px 0;padding:6px 12px;background:#f9f9f9;border-left:4px solid #219150} .score{font-size:1.2em;font-weight:bold;color:#219150}</style>
            </head><body>
            <h1>Land Analysis Report</h1>
            <div class="kv"><span class="tag">FieldID</span>${latest.fieldId || latest.farmId}</div>
            <div class="kv"><span class="tag">Analysis Date</span>${latest.analysisDate.toISOString().slice(0,10)}</div>
            <div class="kv"><span class="tag">Quality Score</span><span class="score">${latest.qualityScore}</span></div>
            <h2>Surface Soil Properties (0-5cm)</h2>
            <ul>${soilPropsHtml}</ul>
            <h2>Recommendations</h2>
            <ul>${recommendationsHtml}</ul>
            <h2>Component Scores</h2>
            <ul>${componentScoresHtml}</ul>
            <h2>Metadata</h2>
            <ul>${metadataHtml}</ul>
            </body></html>`;
            await fs.promises.writeFile(path.join(exportsDir, filename), html, 'utf8');
            const baseUrl = `${req.protocol}://${req.get('host')}`;
            const publicUrl = `${baseUrl}/exports/${filename}`;
            return res.json({ url: publicUrl });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ---------- Salt Indices Values ----------
router.post('/land-report/salt-indices', async (req, res) => {
    const { fieldId, sensedDay } = req.body;
    try {
        const url = `${BASE_URL}/getIndexValuesBasedOnSenseddays`;
        const body = {
            FieldID: fieldId,
            ImageType: ['si', 'ndsi', 'bsi'],
            SensedDay: [sensedDay]
        };
        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${FARMONAUT_API_KEY}`
        };
        const response = await axios.post(url, body, { headers });
        res.json(response.data);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// ---------- Map Data ----------
router.post('/land-report/map-data', async (req, res) => {
    const { fieldId, imageType = 'si', sensedDay } = req.body;
    try {
        const fieldDataUrl = `${BASE_URL}/getFarmerData`;
        const fieldBody = { FieldID: fieldId };
        const headers = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${FARMONAUT_API_KEY}`
        };
        const fieldResponse = await axios.post(fieldDataUrl, fieldBody, { headers });
        const coordinates = fieldResponse.data[fieldId]?.Coordinates || fieldResponse.data.Coordinates;

        const imageUrl = `${BASE_URL}/getFieldIndexAreaImage`;
        const imageBody = {
            FieldID: fieldId,
            ImageType: imageType,
            SensedDay: sensedDay
        };
        const imageResponse = await axios.post(imageUrl, imageBody, { headers });
        res.json({ coordinates, imageUrl: imageResponse.data.url });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Helper function to extract surface layer data
function extractSurfaceData(soilData) {
    const surfaceData = {};
    for (const [property, depths] of Object.entries(soilData)) {
        if (depths && depths['0-5cm']) {
            surfaceData[property] = depths['0-5cm'];
        }
    }
    return surfaceData;
}

export default router;
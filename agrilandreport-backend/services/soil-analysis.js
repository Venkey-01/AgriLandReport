import ee from '@google/earthengine';
import fs from 'fs-extra';
import path from 'path';
import { createObjectCsvWriter as createCsvWriter } from 'csv-writer';

class SoilAnalyzer {
    constructor() {
        this.soilDatasets = {
            clay: ee.Image('projects/soilgrids-isric/clay_mean'),
            sand: ee.Image('projects/soilgrids-isric/sand_mean'),
            silt: ee.Image('projects/soilgrids-isric/silt_mean'),
            soc: ee.Image('projects/soilgrids-isric/soc_mean'),
            phh2o: ee.Image('projects/soilgrids-isric/phh2o_mean'),
            bdod: ee.Image('projects/soilgrids-isric/bdod_mean'),
            cec: ee.Image('projects/soilgrids-isric/cec_mean'),
            nitrogen: ee.Image('projects/soilgrids-isric/nitrogen_mean')
        };

        this.depthLayers = ['0-5cm', '5-15cm', '15-30cm', '30-60cm', '60-100cm', '100-200cm'];

        this.conversionFactors = {
            clay: 0.1,      // g/kg to %
            sand: 0.1,      // g/kg to %
            silt: 0.1,      // g/kg to %
            soc: 0.1,       // dg/kg to g/kg
            phh2o: 0.1,     // pH*10 to pH
            bdod: 0.01,     // cg/cm³ to kg/dm³
            cec: 0.1,       // mmol(c)/kg to cmol(c)/kg
            nitrogen: 0.01  // cg/kg to g/kg
        };
    }

    // Earth Engine is initialized at server start in index.js
    async initialize() { return Promise.resolve(); }

    createFarmPolygon(coordinates) {
        const ring = Array.isArray(coordinates) ? coordinates.slice() : [];
        if (ring.length >= 1) {
            const first = ring[0];
            const last = ring[ring.length - 1];
            if (first[0] !== last[0] || first[1] !== last[1]) {
                ring.push(first);
            }
        }
        return ee.Geometry.Polygon([ring]);
    }

    getBandName(property, depth) {
        return `${property}_${depth}_mean`;
    }

    async extractSoilData(farmPolygon) {
        console.log('🌱 Extracting soil data...');
        const results = {};

        for (const [propertyName, dataset] of Object.entries(this.soilDatasets)) {
            results[propertyName] = {};

            for (const depth of this.depthLayers) {
                const bandName = this.getBandName(propertyName, depth);

                try {
                    const reduction = dataset.select(bandName).reduceRegion({
                        reducer: ee.Reducer.mean().combine({
                            reducer2: ee.Reducer.stdDev().combine({
                                reducer2: ee.Reducer.minMax(),
                                sharedInputs: true
                            }),
                            sharedInputs: true
                        }),
                        geometry: farmPolygon,
                        scale: 250,
                        maxPixels: 1e9
                    });

                    const stats = await this.getInfo(reduction);
                    results[propertyName][depth] = stats;

                    const meanValue = stats[`${bandName}_mean`];
                    console.log(`✅ ${propertyName} ${depth}: ${meanValue || 'N/A'}`);

                } catch (error) {
                    console.error(`❌ Error extracting ${propertyName} ${depth}:`, error);
                    results[propertyName][depth] = null;
                }
            }
        }
        return results;
    }

    convertSoilUnits(rawData) {
        const convertedData = {};

        for (const [propertyName, depths] of Object.entries(rawData)) {
            convertedData[propertyName] = {};
            const factor = this.conversionFactors[propertyName] || 1;

            for (const [depth, stats] of Object.entries(depths)) {
                if (stats) {
                    convertedData[propertyName][depth] = {};
                    for (const [statName, value] of Object.entries(stats)) {
                        convertedData[propertyName][depth][statName] = value !== null ? value * factor : null;
                    }
                } else {
                    convertedData[propertyName][depth] = null;
                }
            }
        }
        return convertedData;
    }

    calculateSoilQualityScore(soilData) {
        const scores = {};
        const surfaceData = {};
        for (const [prop, depths] of Object.entries(soilData)) {
            if (depths['0-5cm']) {
                surfaceData[prop] = depths['0-5cm'];
            }
        }

        if (surfaceData.phh2o) {
            const phValue = surfaceData.phh2o['phh2o_0-5cm_mean'];
            scores.pH = (phValue >= 6.0 && phValue <= 7.5) ? 100 :
                       ((phValue >= 5.5 && phValue < 6.0) || (phValue > 7.5 && phValue <= 8.0)) ? 80 : 60;
        }

        if (surfaceData.soc) {
            const socValue = surfaceData.soc['soc_0-5cm_mean'];
            if (socValue >= 3.0) scores.organicCarbon = 100;
            else if (socValue >= 2.0) scores.organicCarbon = 85;
            else if (socValue >= 1.0) scores.organicCarbon = 70;
            else scores.organicCarbon = 50;
        }

        if (surfaceData.clay) {
            const clayValue = surfaceData.clay['clay_0-5cm_mean'];
            scores.texture = (clayValue >= 20 && clayValue <= 40) ? 100 :
                            ((clayValue >= 15 && clayValue < 20) || (clayValue > 40 && clayValue <= 50)) ? 85 : 70;
        }

        const overallScore = Object.values(scores).length ? Object.values(scores).reduce((a, b) => a + b) / Object.values(scores).length : 0;
        return { overallScore, componentScores: scores };
    }

    generateRecommendations(soilData, qualityScore) {
        const recommendations = [];
        const surfaceData = {};
        for (const [prop, depths] of Object.entries(soilData)) {
            if (depths['0-5cm']) {
                surfaceData[prop] = depths['0-5cm'];
            }
        }

        if (surfaceData.phh2o) {
            const phValue = surfaceData.phh2o['phh2o_0-5cm_mean'];
            if (phValue < 6.0) recommendations.push('🧪 Soil is acidic (pH < 6.0). Consider lime application to raise pH.');
            else if (phValue > 8.0) recommendations.push('🧪 Soil is alkaline (pH > 8.0). Consider sulfur application or organic matter.');
        }

        if (surfaceData.soc) {
            const socValue = surfaceData.soc['soc_0-5cm_mean'];
            if (socValue < 1.0) recommendations.push('🌱 Low organic matter. Add compost, cover crops, or organic fertilizers.');
            else if (socValue > 3.0) recommendations.push('✅ Good organic matter levels. Maintain with regular organic inputs.');
        }

        if (surfaceData.clay) {
            const clayValue = surfaceData.clay['clay_0-5cm_mean'];
            if (clayValue > 50) recommendations.push('🏔️ High clay content. Improve drainage and avoid compaction.');
            else if (clayValue < 15) recommendations.push('🏖️ Sandy soil. Improve water retention with organic matter.');
        }

        if (qualityScore >= 85) recommendations.push('🎯 Excellent soil quality! Focus on maintenance practices.');
        else if (qualityScore >= 70) recommendations.push('📈 Good soil quality with room for improvement.');
        else recommendations.push('⚠️ Soil quality needs significant improvement. Consider soil amendment program.');

        return recommendations;
    }

    async exportToCSV(soilData, filename = 'soil_analysis_results.csv') {
        const records = [];

        for (const [propertyName, depths] of Object.entries(soilData)) {
            for (const [depth, stats] of Object.entries(depths)) {
                if (stats) {
                    for (const [statName, value] of Object.entries(stats)) {
                        records.push({
                            property: propertyName,
                            depth,
                            statistic: statName,
                            value,
                            extractionDate: new Date().toISOString()
                        });
                    }
                }
            }
        }

        const exportDir = path.join(__dirname, '..', 'data', 'processed');
        await fs.ensureDir(exportDir);

        const csvWriter = createCsvWriter({
            path: path.join(exportDir, filename),
            header: [
                { id: 'property', title: 'Property' },
                { id: 'depth', title: 'Depth' },
                { id: 'statistic', title: 'Statistic' },
                { id: 'value', title: 'Value' },
                { id: 'extractionDate', title: 'Extraction Date' }
            ]
        });

        await csvWriter.writeRecords(records);
        console.log(`📊 Data exported to data/processed/${filename}`);

        return records;
    }

    getInfo(eeObject) {
        return new Promise((resolve, reject) => {
            eeObject.getInfo((result, error) => {
                if (error) reject(error);
                else resolve(result);
            });
        });
    }
}

export default SoilAnalyzer;

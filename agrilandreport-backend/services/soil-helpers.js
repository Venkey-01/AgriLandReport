/**
 * soil-helpers.js
 * Utility functions for soil analysis
 */

/**
 * Convert SoilGrids raw values to agricultural standard units
 * @param {Object} rawValues SoilGrids raw statistical values
 * @param {string} property Soil property name
 * @returns {number|null} Converted value or null
 */
function convertValue(rawValues, property) {
  const conversionFactors = {
    clay: 0.1,     // g/kg to %
    sand: 0.1,
    silt: 0.1,
    soc: 0.1,      // dg/kg to g/kg
    phh2o: 0.1,    // pH*10 to pH
    bdod: 0.01,    // cg/cm³ to kg/dm³
    cec: 0.1,
    nitrogen: 0.01
  };

  if (!rawValues) return null;

  const factor = conversionFactors[property] || 1;

  if (typeof rawValues === 'number') {
    return rawValues * factor;
  }

  if (typeof rawValues === 'object') {
    const converted = {};
    for (const [key, value] of Object.entries(rawValues)) {
      converted[key] = value !== null ? value * factor : null;
    }
    return converted;
  }

  return null;
}

/**
 * Calculate Soil Texture Classification based on % clay, sand, silt
 * @param {number} clayPerc Percent clay content
 * @param {number} sandPerc Percent sand content
 * @param {number} siltPerc Percent silt content
 * @returns {string} Texture Class
 */
function classifySoilTexture(clayPerc, sandPerc, siltPerc) {
  if (clayPerc > 40) return 'Clay';
  if (clayPerc > 27 && siltPerc > 40) return 'Clay Loam';
  if (clayPerc > 27) return 'Clay Loam';
  if (sandPerc > 45 && clayPerc < 20) return 'Loam';
  if (sandPerc > 70) return 'Sandy';
  if (siltPerc > 50) return 'Silty';
  return 'Loam';
}

/**
 * Helper to safely compute average of an array with null handling
 * @param {Array<number|null>} values 
 * @returns {number|null}
 */
function safeAverage(values) {
  const filtered = values.filter(v => v !== null && v !== undefined);
  if (filtered.length === 0) return null;
  const sum = filtered.reduce((a, b) => a + b, 0);
  return sum / filtered.length;
}

module.exports = {
  convertValue,
  classifySoilTexture,
  safeAverage
};

import mongoose from 'mongoose';

const PolygonReportSchema = new mongoose.Schema({
  fieldId: {
    type: String,
    required: false
  },
  polygonCoords: [{
    type: [Number],
    required: true
  }],
  meanNDVI: {
    type: Number,
    required: false // Make optional for compatibility
  },
  location: {
    type: String
  },
  dateRange: {
    type: String
  },
  soilAnalysis: {
    fertilityScore: Number,
    soilHealthGrade: String,
    cropRecommendations: [{
      crop: String,
      suitability: String,
      reason: String
    }], // Array of objects
    nutrientAnalysis: {
      nitrogen: {
        level: String,
        status: String,
        value: Number,
        recommendation: String
      },
      phosphorus: {
        level: String,
        status: String,
        value: Number,
        recommendation: String
      },
      potassium: {
        level: String,
        status: String,
        value: Number,
        recommendation: String
      }
    },
    recommendations: [{
      type: String,
      priority: String,
      action: String,
      timing: String
    }], // Array of objects for management recommendations
    soilTexture: String,
    irrigationNeeds: {
      frequency: String,
      waterHoldingCapacity: Number,
      drainage: String,
      waterRequirement: String
    }
  }
}, {
  timestamps: true,
  strict: false
});

const PolygonReport = mongoose.model('PolygonReport', PolygonReportSchema);
export default PolygonReport;

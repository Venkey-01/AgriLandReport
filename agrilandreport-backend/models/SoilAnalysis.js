import mongoose from 'mongoose';

const soilAnalysisSchema = new mongoose.Schema({
    fieldId: {
        type: String,
        required: false,
        index: true
    },
    farmId: {
        type: String,
        required: true,
        index: true
    },
    analysisDate: {
        type: Date,
        default: Date.now,
        index: true
    },
    farmCoordinates: {
        type: [[Number]], // Array of [longitude, latitude] pairs
        required: true
    },
    qualityScore: {
        type: Number,
        min: 0,
        max: 100
    },
    componentScores: {
        pH: {
            type: Number,
            min: 0,
            max: 100
        },
        organicCarbon: {
            type: Number,
            min: 0,
            max: 100
        },
        clay: {
            type: Number,
            min: 0,
            max: 100
        }
    },
    recommendations: [{
        type: String
    }],
    soilProperties: {
        clay: {
            '0-5cm': mongoose.Schema.Types.Mixed,
            '5-15cm': mongoose.Schema.Types.Mixed,
            '15-30cm': mongoose.Schema.Types.Mixed,
            '30-60cm': mongoose.Schema.Types.Mixed,
            '60-100cm': mongoose.Schema.Types.Mixed,
            '100-200cm': mongoose.Schema.Types.Mixed
        },
        sand: {
            '0-5cm': mongoose.Schema.Types.Mixed,
            '5-15cm': mongoose.Schema.Types.Mixed,
            '15-30cm': mongoose.Schema.Types.Mixed,
            '30-60cm': mongoose.Schema.Types.Mixed,
            '60-100cm': mongoose.Schema.Types.Mixed,
            '100-200cm': mongoose.Schema.Types.Mixed
        },
        silt: {
            '0-5cm': mongoose.Schema.Types.Mixed,
            '5-15cm': mongoose.Schema.Types.Mixed,
            '15-30cm': mongoose.Schema.Types.Mixed,
            '30-60cm': mongoose.Schema.Types.Mixed,
            '60-100cm': mongoose.Schema.Types.Mixed,
            '100-200cm': mongoose.Schema.Types.Mixed
        },
        soc: {
            '0-5cm': mongoose.Schema.Types.Mixed,
            '5-15cm': mongoose.Schema.Types.Mixed,
            '15-30cm': mongoose.Schema.Types.Mixed,
            '30-60cm': mongoose.Schema.Types.Mixed,
            '60-100cm': mongoose.Schema.Types.Mixed,
            '100-200cm': mongoose.Schema.Types.Mixed
        },
        phh2o: {
            '0-5cm': mongoose.Schema.Types.Mixed,
            '5-15cm': mongoose.Schema.Types.Mixed,
            '15-30cm': mongoose.Schema.Types.Mixed,
            '30-60cm': mongoose.Schema.Types.Mixed,
            '60-100cm': mongoose.Schema.Types.Mixed,
            '100-200cm': mongoose.Schema.Types.Mixed
        },
        bdod: {
            '0-5cm': mongoose.Schema.Types.Mixed,
            '5-15cm': mongoose.Schema.Types.Mixed,
            '15-30cm': mongoose.Schema.Types.Mixed,
            '30-60cm': mongoose.Schema.Types.Mixed,
            '60-100cm': mongoose.Schema.Types.Mixed,
            '100-200cm': mongoose.Schema.Types.Mixed
        },
        cec: {
            '0-5cm': mongoose.Schema.Types.Mixed,
            '5-15cm': mongoose.Schema.Types.Mixed,
            '15-30cm': mongoose.Schema.Types.Mixed,
            '30-60cm': mongoose.Schema.Types.Mixed,
            '60-100cm': mongoose.Schema.Types.Mixed,
            '100-200cm': mongoose.Schema.Types.Mixed
        },
        nitrogen: {
            '0-5cm': mongoose.Schema.Types.Mixed,
            '5-15cm': mongoose.Schema.Types.Mixed,
            '15-30cm': mongoose.Schema.Types.Mixed,
            '30-60cm': mongoose.Schema.Types.Mixed,
            '60-100cm': mongoose.Schema.Types.Mixed,
            '100-200cm': mongoose.Schema.Types.Mixed
        }
    },
    metadata: {
        dataSource: {
            type: String,
            default: 'SoilGrids 250m v2.0'
        },
        resolution: {
            type: String,
            default: '250m'
        },
        extractionMethod: {
            type: String,
            default: 'Google Earth Engine API'
        }
    }
}, {
    timestamps: true
});

// Indexes for performance
soilAnalysisSchema.index({ farmId: 1, analysisDate: -1 });
soilAnalysisSchema.index({ qualityScore: -1 });
soilAnalysisSchema.index({ 'metadata.dataSource': 1 });

// Virtual getter for latest analysis date
soilAnalysisSchema.virtual('isLatest').get(function() {
    return this.analysisDate;
});

// Static method to find latest analysis for a farm
soilAnalysisSchema.statics.findLatestByFarmId = function(farmId) {
    return this.findOne({ farmId }).sort({ analysisDate: -1 });
};

// Static method to get quality statistics summary
soilAnalysisSchema.statics.getQualityStats = function() {
    return this.aggregate([
        {
            $group: {
                _id: null,
                avgQuality: { $avg: '$qualityScore' },
                minQuality: { $min: '$qualityScore' },
                maxQuality: { $max: '$qualityScore' },
                totalAnalyses: { $sum: 1 }
            }
        }
    ]);
};

// Instance method to get surface soil summary
soilAnalysisSchema.methods.getSurfaceSummary = function() {
    const surface = {};

    for (const [property, depths] of Object.entries(this.soilProperties)) {
        if (depths && depths['0-5cm']) {
            surface[property] = depths['0-5cm'];
        }
    }

    return {
        farmId: this.farmId,
        analysisDate: this.analysisDate,
        qualityScore: this.qualityScore,
        surfaceProperties: surface,
        recommendations: this.recommendations
    };
};

// Instance method to interpret overall quality
soilAnalysisSchema.methods.getQualityInterpretation = function() {
    const score = this.qualityScore;

    if (score >= 85) {
        return {
            rating: 'Excellent',
            description: 'Outstanding soil quality with optimal conditions for most crops',
            color: '#27ae60'
        };
    } else if (score >= 70) {
        return {
            rating: 'Good',
            description: 'Good soil quality with minor improvements possible',
            color: '#f39c12'
        };
    } else if (score >= 55) {
        return {
            rating: 'Fair',
            description: 'Moderate soil quality requiring some improvements',
            color: '#e67e22'
        };
    } else {
        return {
            rating: 'Poor',
            description: 'Poor soil quality requiring significant improvements',
            color: '#e74c3c'
        };
    }
};

// Pre-save middleware to clamp quality score between 0 and 100
soilAnalysisSchema.pre('save', function(next) {
    if (this.qualityScore < 0) this.qualityScore = 0;
    if (this.qualityScore > 100) this.qualityScore = 100;
    next();
});

export default mongoose.model('SoilAnalysis', soilAnalysisSchema);

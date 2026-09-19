import mongoose from 'mongoose';

/**
 * AI Request Metrics Schema
 * 
 * Tracks latency, token usage, and quality metrics for every AI request.
 */

const aiRequestMetricSchema = new mongoose.Schema({
  requestId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  
  // Route information
  route: {
    type: String,
    required: true,
    index: true
  },
  
  confidence: {
    type: Number,
    default: 0
  },
  
  // Model information
  model: {
    type: String,
    required: true,
    index: true
  },
  
  promptVersion: {
    type: String,
    required: true,
    index: true
  },
  
  // Token usage
  promptTokens: {
    type: Number,
    default: 0
  },
  
  completionTokens: {
    type: Number,
    default: 0
  },
  
  totalTokens: {
    type: Number,
    default: 0
  },
  
  // Latency breakdown (milliseconds)
  routeMs: {
    type: Number,
    default: 0
  },
  
  retrievalMs: {
    type: Number,
    default: 0
  },
  
  compileMs: {
    type: Number,
    default: 0
  },
  
  providerTtftMs: {
    type: Number,
    default: 0,
    min: 0
  },
  
  totalMs: {
    type: Number,
    required: true,
    min: 0
  },
  
  // Streaming status
  streamCompleted: {
    type: Boolean,
    default: true
  },
  
  // Error tracking
  error: {
    type: Boolean,
    default: false
  },
  
  errorMessage: {
    type: String,
    maxlength: 500
  },
  
  // Timestamps
  firstTokenAt: Date,
  
  completedAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  
  // Context used
  contextUsed: [{
    type: String,
    enum: ['resume', 'jobDescription', 'examples', 'example']
  }],
  
  // Metadata
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  }
}, {
  collection: 'ai_request_metrics'
});

// Indexes for analytics
aiRequestMetricSchema.index({ userId: 1, completedAt: -1 });
aiRequestMetricSchema.index({ model: 1, completedAt: -1 });
aiRequestMetricSchema.index({ route: 1, error: 1 });
aiRequestMetricSchema.index({ completedAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 }); // TTL: 90 days

export const AIRequestMetric = mongoose.models.AIRequestMetric ||
  mongoose.model('AIRequestMetric', aiRequestMetricSchema);

/**
 * Usage Summary helper
 */
export async function getUserUsageSummary(userId, startDate, endDate) {
  const match = {
    userId: mongoose.Types.ObjectId(userId),
    completedAt: { $gte: startDate, $lte: endDate }
  };
  
  const metrics = await AIRequestMetric.aggregate([
    { $match: match },
    {
      $group: {
        _id: null,
        totalRequests: { $sum: 1 },
        successfulRequests: {
          $sum: { $cond: [{ $eq: ['$error', false] }, 1, 0] }
        },
        totalPromptTokens: { $sum: '$promptTokens' },
        totalCompletionTokens: { $sum: '$completionTokens' },
        avgTotalMs: { $avg: '$totalMs' },
        p50TotalMs: {
          $percentile: { input: '$totalMs', p: 0.5 }
        },
        p95TotalMs: {
          $percentile: { input: '$totalMs', p: 0.95 }
        },
        avgProviderTtftMs: { $avg: '$providerTtftMs' }
      }
    }
  ]);
  
  return metrics[0] || {
    totalRequests: 0,
    successfulRequests: 0,
    totalPromptTokens: 0,
    totalCompletionTokens: 0,
    avgTotalMs: 0,
    p50TotalMs: 0,
    p95TotalMs: 0,
    avgProviderTtftMs: 0
  };
}

/**
 * System-wide analytics
 */
export async function getSystemMetrics(startDate, endDate) {
  const match = {
    completedAt: { $gte: startDate, $lte: endDate }
  };
  
  const metrics = await AIRequestMetric.aggregate([
    { $match: match },
    {
      $group: {
        _id: '$route',
        count: { $sum: 1 },
        avgLatency: { $avg: '$totalMs' },
        avgTokens: { $avg: '$totalTokens' },
        errorRate: {
          $avg: { $cond: [{ $eq: ['$error', true] }, 1, 0] }
        }
      }
    },
    { $sort: { count: -1 } }
  ]);
  
  return metrics;
}

export default {
  AIRequestMetric,
  getUserUsageSummary,
  getSystemMetrics
};

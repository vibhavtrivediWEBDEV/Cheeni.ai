import mongoose from 'mongoose';

/**
 * Response Profile Schema
 * 
 * Stores user preferences for how the AI should answer questions.
 * This is versioned to allow rollback and comparison.
 */
const responseProfileSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  
  // Version number for this profile (increments on save)
  version: {
    type: Number,
    default: 1,
    min: 1
  },
  
  // Whether this is the active profile
  isActive: {
    type: Boolean,
    default: true,
    index: true
  },
  
  // Preferred response language
  language: {
    type: String,
    enum: ['en', 'hi', 'hinglish', 'es', 'pt', 'zh'],
    default: 'en'
  },
  
  // Answer length preference
  answerLength: {
    type: String,
    enum: ['short', 'balanced', 'detailed'],
    default: 'balanced'
  },
  
  // Communication tone
  tone: {
    type: String,
    enum: ['confident', 'friendly', 'formal', 'direct'],
    default: 'confident'
  },
  
  // Technical depth percentage (0-100)
  technicalDepth: {
    type: Number,
    default: 70,
    min: 0,
    max: 100
  },
  
  // Preferred answer structure
  preferredStructure: {
    type: String,
    enum: ['natural', 'star', 'definition_example', 'think_aloud'],
    default: 'natural'
  },
  
  // Answer construction rules
  answerRules: {
    startWithDirectAnswer: {
      type: Boolean,
      default: true
    },
    avoidGenericOpenings: {
      type: Boolean,
      default: true
    },
    useRealResumeExamples: {
      type: Boolean,
      default: true
    },
    explainAcronyms: {
      type: Boolean,
      default: false
    }
  },
  
  // Custom user-defined guidelines (max 10)
  customGuidelines: [{
    type: String,
    maxlength: 500,
    trim: true
  }],
  
  // Metadata
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  
  updatedAt: {
    type: Date,
    default: Date.now
  },
  
  createdBy: {
    type: String,
    enum: ['user', 'system'],
    default: 'user'
  }
}, {
  collection: 'response_profiles'
});

// Compound index for user + version
responseProfileSchema.index({ userId: 1, version: -1 });

// Ensure only one active profile per user
responseProfileSchema.index({ userId: 1, isActive: 1 }, {
  unique: true,
  partialFilterExpression: { isActive: true }
});

export const ResponseProfile = mongoose.models.ResponseProfile || 
  mongoose.model('ResponseProfile', responseProfileSchema);

/**
 * Teaching Example Schema
 * 
 * User-approved question/answer pairs used to personalize AI responses.
 */
const teachingExampleSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  
  // The interview question
  question: {
    type: String,
    required: true,
    maxlength: 2000,
    trim: true
  },
  
  // Original AI-generated answer (if improvement)
  originalAnswer: {
    type: String,
    maxlength: 5000,
    trim: true
  },
  
  // User's preferred answer
  preferredAnswer: {
    type: String,
    required: true,
    maxlength: 5000,
    trim: true
  },
  
  // Classification
  questionType: {
    type: String,
    enum: ['behavioral', 'technical', 'coding', 'resume', 'general'],
    default: 'general',
    index: true
  },
  
  // Tags for retrieval
  tags: [{
    type: String,
    trim: true,
    maxlength: 50
  }],
  
  // Whether user explicitly approved this example
  approved: {
    type: Boolean,
    default: false
  },
  
  // Whether this example is active (not deleted)
  isActive: {
    type: Boolean,
    default: true,
    index: true
  },
  
  // Source of this example
  source: {
    type: String,
    enum: ['user_input', 'ai_improvement', 'feedback'],
    default: 'user_input'
  },
  
  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  
  approvedAt: Date,
  
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, {
  collection: 'teaching_examples'
});

teachingExampleSchema.index({ userId: 1, questionType: 1 });
teachingExampleSchema.index({ userId: 1, approved: 1, isActive: 1 });
teachingExampleSchema.index({ tags: 1 });

export const TeachingExample = mongoose.models.TeachingExample ||
  mongoose.model('TeachingExample', teachingExampleSchema);

/**
 * Context Chunk Schema
 * 
 * Indexed resume and job description sections for retrieval.
 */
const contextChunkSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  
  // Document this chunk belongs to
  documentId: {
    type: String,
    required: true,
    index: true
  },
  
  // Source document type
  source: {
    type: String,
    enum: ['resume', 'job_description'],
    required: true,
    index: true
  },
  
  // Section type
  section: {
    type: String,
    enum: [
      'summary',
      'experience',
      'project',
      'skills',
      'education',
      'achievements',
      'requirements',
      'responsibilities',
      'qualifications'
    ],
    required: true,
    index: true
  },
  
  // The actual text content
  text: {
    type: String,
    required: true,
    maxlength: 2000
  },
  
  // Optional embedding vector (for semantic search)
  embedding: {
    type: [Number],
    default: undefined
  },
  
  // Extracted keywords for filtering
  keywords: [{
    type: String,
    trim: true
  }],
  
  // Metadata
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  },
  
  // Document version (for versioning)
  version: {
    type: Number,
    default: 1,
    min: 1
  },
  
  // Timestamps
  createdAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  
  // For cleanup of old versions
  expiresAt: {
    type: Date,
    default: undefined,
    index: true
  }
}, {
  collection: 'context_chunks'
});

contextChunkSchema.index({ userId: 1, source: 1 });
contextChunkSchema.index({ userId: 1, section: 1 });
contextChunkSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const ContextChunk = mongoose.models.ContextChunk ||
  mongoose.model('ContextChunk', contextChunkSchema);

export default { ResponseProfile, TeachingExample, ContextChunk };

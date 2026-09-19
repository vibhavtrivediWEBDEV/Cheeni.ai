import express from 'express';
import { getActiveProfile, updateProfile, getProfileHistory, restoreProfileVersion, validateProfile } from './response-profile-service.js';
import { createRouteDecision } from './intent-router.js';
import { planContext } from './context-planner.js';
import { compilePrompt } from './prompt-compiler.js';
import { TeachingExample } from './models.js';

const router = express.Router();

/**
 * Authentication middleware
 * Verifies user is authenticated before accessing profile endpoints
 */
function requireAuth(request, response, next) {
  if (!request.user) {
    return response.status(401).json({ error: { message: 'Unauthorized' } });
  }
  next();
}

/**
 * GET /v1/response-profile
 * Get the user's active response profile
 */
router.get('/v1/response-profile', requireAuth, async (request, response) => {
  try {
    const profile = await getActiveProfile(request.user._id);
    response.json({ profile, success: true });
  } catch (error) {
    console.error('Failed to get profile:', error);
    response.status(500).json({ error: { message: 'Failed to retrieve profile' } });
  }
});

/**
 * PUT /v1/response-profile
 * Update the user's active response profile
 */
router.put('/v1/response-profile', requireAuth, async (request, response) => {
  try {
    const updates = request.body;
    
    // Validate updates
    const validation = validateProfile(updates);
    if (!validation.valid) {
      return response.status(400).json({ 
        error: { message: 'Invalid profile data', details: validation.errors }
      });
    }
    
    const profile = await updateProfile(request.user._id, updates);
    response.json({ profile, success: true });
  } catch (error) {
    console.error('Failed to update profile:', error);
    response.status(500).json({ error: { message: 'Failed to update profile' } });
  }
});

/**
 * GET /v1/response-profile/history
 * Get profile version history
 */
router.get('/v1/response-profile/history', requireAuth, async (request, response) => {
  try {
    const limit = Math.min(Number(request.query.limit) || 10, 20);
    const history = await getProfileHistory(request.user._id, limit);
    response.json({ history, success: true });
  } catch (error) {
    console.error('Failed to get profile history:', error);
    response.status(500).json({ error: { message: 'Failed to retrieve history' } });
  }
});

/**
 * POST /v1/response-profile/restore
 * Restore a previous profile version
 */
router.post('/v1/response-profile/restore', requireAuth, async (request, response) => {
  try {
    const { version } = request.body;
    
    if (!version || typeof version !== 'number') {
      return response.status(400).json({ error: { message: 'Version number is required' } });
    }
    
    const profile = await restoreProfileVersion(request.user._id, version);
    response.json({ profile, success: true });
  } catch (error) {
    console.error('Failed to restore profile:', error);
    response.status(404).json({ error: { message: error.message || 'Profile version not found' } });
  }
});

/**
 * POST /v1/ai/preview
 * Preview how an answer would be generated with given settings
 */
router.post('/v1/ai/preview', requireAuth, async (request, response) => {
  try {
    const { question, profileSettings, language = 'en' } = request.body;
    
    if (!question || typeof question !== 'string' || question.trim().length === 0) {
      return response.status(400).json({ error: { message: 'Question is required' } });
    }
    
    // Create route decision
    const route = createRouteDecision(question, { language });
    
    // Plan context
    const retrievedContext = await planContext(route, request.user._id, question);
    
    // Get profile (use provided settings or active profile)
    let profile = profileSettings;
    if (!profile) {
      profile = await getActiveProfile(request.user._id);
    }
    
    // Compile prompt
    const compiled = compilePrompt({
      route,
      profile,
      retrievedContext,
      history: [],
      question
    });
    
    // Return compiled prompt as preview
    response.json({
      success: true,
      preview: {
        route: route.intent,
        confidence: route.confidence,
        contextUsed: compiled.metadata.contextUsed,
        promptMetadata: compiled.metadata,
        // For security, don't return the full compiled prompt
        // In production, this would call the model and return a generated answer
        stubPreview: 'This endpoint will generate an actual answer preview when integrated with the model gateway.'
      }
    });
  } catch (error) {
    console.error('Preview failed:', error);
    response.status(500).json({ error: { message: 'Failed to generate preview' } });
  }
});

/**
 * POST /v1/teaching-examples
 * Save an approved answer example
 */
router.post('/v1/teaching-examples', requireAuth, async (request, response) => {
  try {
    const { question, originalAnswer, preferredAnswer, questionType, tags = [], approved = false } = request.body;
    
    if (!question || typeof question !== 'string') {
      return response.status(400).json({ error: { message: 'Question is required' } });
    }
    
    if (!preferredAnswer || typeof preferredAnswer !== 'string') {
      return response.status(400).json({ error: { message: 'Preferred answer is required' } });
    }
    
    const example = await TeachingExample.create({
      userId: request.user._id,
      question: question.trim(),
      originalAnswer: originalAnswer?.trim() || undefined,
      preferredAnswer: preferredAnswer.trim(),
      questionType: questionType || 'general',
      tags: tags.slice(0, 10),
      approved,
      approvedAt: approved ? new Date() : undefined,
      isActive: true,
      createdAt: new Date()
    });
    
    response.json({ example: example.toObject(), success: true });
  } catch (error) {
    console.error('Failed to save teaching example:', error);
    response.status(500).json({ error: { message: 'Failed to save example' } });
  }
});

/**
 * GET /v1/teaching-examples
 * List teaching examples for the user
 */
router.get('/v1/teaching-examples', requireAuth, async (request, response) => {
  try {
    const limit = Math.min(Number(request.query.limit) || 20, 50);
    const examples = await TeachingExample.find({
      userId: request.user._id,
      isActive: { $ne: false }
    })
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean()
      .exec();
    
    response.json({ examples, success: true });
  } catch (error) {
    console.error('Failed to list teaching examples:', error);
    response.status(500).json({ error: { message: 'Failed to list examples' } });
  }
});

/**
 * DELETE /v1/teaching-examples/:id
 * Soft-delete a teaching example
 */
router.delete('/v1/teaching-examples/:id', requireAuth, async (request, response) => {
  try {
    const result = await TeachingExample.updateOne(
      { _id: request.params.id, userId: request.user._id },
      { $set: { isActive: false } }
    ).exec();
    
    if (result.matchedCount === 0) {
      return response.status(404).json({ error: { message: 'Example not found' } });
    }
    
    response.json({ success: true });
  } catch (error) {
    console.error('Failed to delete teaching example:', error);
    response.status(500).json({ error: { message: 'Failed to delete example' } });
  }
});

/**
 * POST /v1/feedback
 * Record feedback on an AI response
 */
router.post('/v1/feedback', requireAuth, async (request, response) => {
  try {
    const { answerId, feedbackType, comment, action } = request.body;
    
    // TODO: Store in feedback collection when implemented
    // For now, just acknowledge the feedback
    
    response.json({ 
      success: true, 
      message: 'Feedback recorded',
      action: action || 'none'
    });
  } catch (error) {
    console.error('Failed to record feedback:', error);
    response.status(500).json({ error: { message: 'Failed to record feedback' } });
  }
});

export default router;

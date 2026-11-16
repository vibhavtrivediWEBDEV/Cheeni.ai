# Teach AI Integration Guide

## Overview

Teach AI feature enables users to train their personal AI interview coach through examples. This guide shows how to integrate the new backend modules into your existing `server/index.js`.

---

## Backend Integration Steps

### Step 1: Import New Modules

Add these imports at the top of `server/index.js` (after existing imports):

```javascript
// Teach AI modules
import teachAiRoutes from './routes-teach-ai.js';
import { teachingExampleSchema, profileVersionSchema } from './teach-ai-service.js';

// Initialize Teach AI models (add after mongoose connection)
const TeachingExample = mongoose.model('TeachingExample', teachingExampleSchema);
const ProfileVersion = mongoose.model('ProfileVersion', profileVersionSchema);
```

### Step 2: Register Teach AI Routes

Add this route registration after your other API routes (search for `app.post('/api/auth/login')` and add near similar routes):

```javascript
// Teach AI feature routes
app.use('/v1', teachAiRoutes);
```

**That's it!** The routes are now available.

---

## How It Works

### Backend Modules Created

1. **`teach-ai-service.js`**
   - MongoDB schemas: `TeachingExample`, `ProfileVersion`
   - CRUD operations for examples
   - Tag-based retrieval
   - Version history management
   - Similarity matching algorithm

2. **`ai-playground-service.js`**
   - GLM-5 integration with streaming
   - Profile comparison
   - Answer quality analysis
   - Prompt building with examples

3. **`routes-teach-ai.js`**
   - `/v1/teach` - Save/update/delete examples
   - `/v1/preview` - Generate with profile (streaming)
   - `/v1/preview/compare` - Compare profiles
   - `/v1/learning/stats` - Get learning statistics
   - `/v1/learning/history` - Get version history

---

## API Endpoints

### 1. Save Teaching Example
```http
POST /v1/teach
Authorization: Bearer <token>
Content-Type: application/json

{
  "question": "Tell me about your React experience.",
  "originalAnswer": "I have worked with React...",
  "preferredAnswer": "Maine React ka use apne HRMS project mein kiya...",
  "userInstructions": "Always use concrete project examples",
  "tags": ["project_questions", "technical"],
  "scope": "global"
}
```

### 2. Get User Examples
```http
GET /v1/teach?tags=project_questions,technical
Authorization: Bearer <token>
```

### 3. Preview with Profile (Streaming)
```http
POST /v1/preview
Authorization: Bearer <token>
Content-Type: application/json

{
  "question": "Tell me about your Node.js experience",
  "context": "Interview for backend role",
  "useExamples": true
}
```

Response: Server-Sent Events (SSE) stream

### 4. Compare Two Profiles
```http
POST /v1/preview/compare
Authorization: Bearer <token>
Content-Type: application/json

{
  "question": "Tell me about yourself",
  "context": "Opening question",
  "profileA": { /* current profile */ },
  "profileB": { /* new settings */ }
}
```

### 5. Get Learning Statistics
```http
GET /v1/learning/stats
Authorization: Bearer <token>
```

Response:
```json
{
  "success": true,
  "stats": {
    "totalExamples": 12,
    "totalUsage": 45,
    "avgUsage": 3.75,
    "tagsBreakdown": [
      { "_id": "project_questions", "count": 5 },
      { "_id": "behavioral", "count": 3 }
    ],
    "recentExamples": [...]
  }
}
```

---

## MongoDB Collections

Two new collections will be auto-created:

1. **`teaching_examples`**
   - userId
   - question, originalAnswer, preferredAnswer
   - tags, scope
   - useCount, lastUsedAt
   - version tracking

2. **`profile_versions`**
   - userId
   - profileSnapshot
   - version, isActive
   - changeSummary

---

## Testing

### Test Example Save
```bash
curl -X POST http://localhost:8080/v1/teach \
  -H "Authorization: Bearer <your-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "question": "Tell me about your React experience",
    "originalAnswer": "I worked with React",
    "preferredAnswer": "Maine HRMS project mein React use kiya",
    "tags": ["project_questions"]
  }'
```

### Test Preview Generation
```bash
curl -X POST http://localhost:8080/v1/preview \
  -H "Authorization: Bearer <your-token>" \
  -H "Content-Type: application/json" \
  -d '{
    "question": "Tell me about yourself",
    "useExamples": true
  }'
```

---

## Next Steps

After backend integration:

1. **Frontend UI** - Create Response Studio components:
   - `TeachAI.tsx` - Example editor
   - `AIPlayground.tsx` - Testing interface
   - `LearningHistory.tsx` - Version timeline
   - `ProfileDashboard.tsx` - Enhanced profile view

2. **Example Flow**:
   - User asks question
   - AI generates answer
   - User edits answer
   - Save as teaching example
   - Backend stores with tags
   - Next similar question → retrieve example → enhance prompt

---

## Feature Highlights

- **Example-Based Learning**: Store approved Q&A pairs
- **Smart Retrieval**: Jaccard similarity matching
- **Version Control**: Track profile changes
- **Streaming Responses**: SSE for real-time generation
- **Tag-Based Organization**: 10 predefined tags
- **Quality Analysis**: Automatic answer scoring

---

## Architecture

```
User Question
    ↓
Intent Detection (intent-router.js)
    ↓
Context Retrieval + Example Retrieval (teach-ai-service.js)
    ↓
Prompt Compilation (prompt-compiler.js + ai-playground-service.js)
    ↓
GLM-5 API (streaming)
    ↓
User receives answer
    ↓
User can edit & approve → New teaching example
```

---

## Troubleshooting

### Common Issues

1. **401 Unauthorized**
   - Check JWT token in Authorization header
   - Verify token format: `Bearer <token>`

2. **MongoDB Connection Error**
   - Ensure MongoDB is running
   - Check `MONGODB_URI` in `.env`

3. **Examples Not Retrieved**
   - Verify tags match
   - Check `isActive: true` in database
   - Use similar keywords to original question

---

## Security

- All routes protected by `requireAuth` middleware
- User isolation enforced on all queries
- Input validation on all endpoints
- No sensitive data logged

---

## Cost Impact

- Each preview generation is billed from actual provider prompt and response token usage using the configured tokens-per-credit rate.
- Teaching examples storage: Free
- Retrieval: In-memory caching for frequently used examples

---

## Monitoring

Check MongoDB collections:
```javascript
// Count examples
db.teaching_examples.countDocuments({ userId: "..." })

// Recent examples
db.teaching_examples.find({ userId: "..." }).sort({ approvedAt: -1 }).limit(10)

// Profile versions
db.profile_versions.find({ userId: "..." }).sort({ version: -1 })
```

---

## Deployment

1. **Backend**: Copy 3 new files to `server/`
2. **Restart**: `pm2 restart smartyai-backend` or `node index.js`
3. **Frontend**: Deploy new UI components
4. **Monitor**: Check logs for errors
5. **Test**: Use curl commands above

---

Ready for integration! Next: Create frontend components.

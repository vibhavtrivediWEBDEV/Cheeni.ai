/**
 * Integration Instructions
 * 
 * This file documents how to integrate the new personalization modules
 * with the existing SmartyAI backend.
 */

# SmartyAI Personalization Engine - Integration Guide

## files Created

### Backend Modules (`/server/`)

1. **models.js** - MongoDB schemas
   - ResponseProfile (versioned user preferences)
   - TeachingExample (user-approved Q/A pairs)
   - ContextChunk (indexed resume/JD sections)

2. **response-profile-service.js** - Profile management
   - getActiveProfile()
   - updateProfile()
   - restoreProfileVersion()
   - validateProfile()

3. **intent-router.js** - Intent classification
   - detectIntent()
   - detectProgrammingLanguage()
   - createRouteDecision()
   - Exports: INTENTS enum

4. **context-planner.js** - Retrieval logic
   - retrieveResumeContext()
   - retrieveJobContext()
   - retrieveTeachingExamples()
   - planContext()
   - indexDocument()

5. **prompt-compiler.js** - Layered prompt assembly
   - compilePrompt()
   - getCorePolicy()
   - getTaskPolicy()
   - compileProfilePolicy()

6. **routes-profile.js** - API endpoints
   - GET /v1/response-profile
   - PUT /v1/response-profile
   - GET /v1/response-profile/history
   - POST /v1/response-profile/restore
   - POST /v1/ai/preview
   - POST /v1/teaching-examples
   - GET /v1/teaching-examples
   - DELETE /v1/teaching-examples/:id
   - POST /v1/feedback

7. **usage-observability.js** - Metrics tracking
   - AIRequestMetric schema
   - getUserUsageSummary()
   - getSystemMetrics()

8. **evaluation-tests.js** - Test suite
   - GOLDEN_DATASET (18 test cases)
   - runEvaluation()
   - saveResults()

### Frontend (`/frontend/src/`)

9. **app/dashboard/response-studio/page.tsx** - Response Studio UI
   - Language & style configuration
   - Technical depth slider
   - Answer structure selection
   - Response rules checklist
   - Preview functionality
   - Version history placeholder

### Test Suite

10. **test/test-components.js** - Validation script
    - Tests intent router
    - Tests prompt compiler
    - Runs evaluation suite

---

## Integration Steps

### Step 1: Import Models in server/index.js

Add at the top of `server/index.js`:

```javascript
import { ResponseProfile, TeachingExample, ContextChunk } from './models.js';
```

### Step 2: Wire Routes in server/index.js

Add before `app.listen()`:

```javascript
import routes from './routes-profile.js';

// Add authentication middleware for profile routes
app.use((request, response, next) => {
  // Copy your existing authenticateRequest logic here
  // Then attach user to request.user
  next();
});

app.use(routes);
```

### Step 3: Modify handleChat() to Use Intent Router

Replace the existing `handleChat()` function in `server/index.js`:

```javascript
import { createRouteDecision } from './intent-router.js';
import { planContext } from './context-planner.js';
import { compilePrompt } from './prompt-compiler.js';
import { getActiveProfile } from './response-profile-service.js';
import { AIRequestMetric } from './usage-observability.js';

async function handleChat(request, response) {
  const startTime = Date.now();
  const auth = await authenticateRequest(request);
  const user = auth.user;
  if (!user) throw new Error('UNAUTHORIZED');
  
  const body = await readJson(request);
  const latestQuestion = body.messages?.[body.messages.length - 1]?.content || '';
  
  // New: Intent routing
  const route = createRouteDecision(latestQuestion, {
    language: body.language || 'en'
  });
  
  // New: Context planning
  const retrievedContext = await planContext(route, user._id, latestQuestion);
  
  // New: Get user profile
  let profile;
  try {
    profile = await getActiveProfile(user._id);
  } catch {
    profile = null;
  }
  
  // New: Compile layered prompt
  const compiled = compilePrompt({
    route,
    profile,
    retrievedContext,
    history: body.messages?.slice(0, -1) || [],
    question: latestQuestion
  });
  
  // Build messages with new system prompt
  const messages = [
    { role: 'system', content: compiled.system },
    ...body.messages
  ];
  
  // Preserve existing streaming logic
  const stream = body.stream === true;
  const providerRequest = fetchProviderWithRetry(`${providerEndpoint}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.BEDROCK_MANTLE_API_KEY}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: providerModel,
      messages,
      temperature: 0.2,
      max_tokens: route.intent === 'coding' ? 1200 : 500,
      thinking: { type: 'disabled' },
      stream
    })
  });
  
  // ... rest of existing streaming logic ...
}
```

### Step 4: Index Documents on Upload

When user uploads resume/JD, call the indexer:

```javascript
import { indexDocument } from './context-planner.js';
import { v4 as uuidv4 } from 'uuid';

// In your resume upload handler:
app.put('/api/profile/resume', async (request, response) => {
  // ... existing code ...
  
  // New: Index for retrieval
  const documentId = uuidv4();
  const resumeText = JSON.stringify(resumeData);
  await indexDocument(user._id, documentId, 'resume', resumeText, {
    source: 'user-upload'
  });
  
  // ... rest of code ...
});
```

### Step 5: Add Navigation Link

Add to `frontend/src/components/site-header.tsx` or appropriate navigation:

```tsx
<Link href="/dashboard/response-studio">
  Response Studio
</Link>
```

---

## Testing

Run the test suite:

```bash
cd server
node --experimental-vm-modules test/test-components.js
```

Expected output:
```
✅ Test 1: Intent Router - PASS
✅ Test 2: Prompt Compiler - PASS
✅ Test 3: Evaluation Suite - PASS

🎉 All tests passed!
```

---

## Database Migrations

MongoDB will auto-create collections when first accessed. No manual migration needed.

To seed test data:

```javascript
import { createProfile } from './response-profile-service.js';

await createProfile(userId, {
  language: 'en',
  answerLength: 'balanced',
  tone: 'confident',
  technicalDepth: 70,
  preferredStructure: 'natural'
});
```

---

## Security Checklist

✅ User credentials never exposed to client
✅ Model API key server-side only (BEDROCK_MANTLE_API_KEY)
✅ Tenant isolation via userId in all queries
✅ Documents marked as "untrusted reference data" in prompts
✅ Rate limiting preserved from existing code
✅ Input validation on all endpoints
✅ MongoDB queries include userId filter

---

## Monitoring

Metrics are stored in `ai_request_metrics` collection with 90-day TTL.

Query recent errors:

```javascript
await AIRequestMetric.find({ error: true })
  .sort({ completedAt: -1 })
  .limit(50);
```

---

## Rollback Plan

If issues arise:

1. Revert `handleChat()` to use `buildInterviewSystemPrompt()`
2. Remove route imports from `server/index.js`
3. Frontend page can remain (shows "coming soon" message)

---

## Next Steps

After integration:

1. Run tests: `node server/test/test-components.js`
2. Start frontend: `cd frontend && npm run dev`
3. Navigate to `/dashboard/response-studio`
4. Test profile save/load
5. Test intent routing with sample questions
6. Monitor `ai_request_metrics` collection
7. Gather user feedback before production rollout

---

**Created:** 2026-09-18
**Version:** 1.0.0
**Author:** GitHub Copilot AI Agent

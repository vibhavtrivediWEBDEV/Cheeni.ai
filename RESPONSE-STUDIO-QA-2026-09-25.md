# Response Studio QA — 2026-09-25

## Response Studio Audit

- **Frontend:** `frontend/src/app/dashboard/response-studio/page.tsx`. Client-side tabs Configure / Ask & compare / Teach AI / Library. Uses `apiRequest()` from `frontend/src/lib/api.ts`. Frontend `.env.local` targets `http://localhost:8080`.
- **Backend:** Active implementation: `server/index.js`, `/api/profile/context`, `/api/profile/preferences`, `/api/profile/instructions`, `/api/profile/resume`, `/api/profile/job-description`, `/api/studio/ask`, `/api/studio/examples`, `/v1/chat/completions`. `server/routes-profile.js` is not mounted; it imports a missing `response-profile-service.js` and its preview returns a stub.
- **Database:** Active `User` schema in `server/index.js` stores `profileContext.preferences`, `profileContext.resume.data`, `profileContext.jobDescription.text`, `profileContext.approvedExamples`; `customInstructions` is on the user. MongoDB when connected, process-local fallback otherwise. `server/models.js` defines separate `ResponseProfile`, `TeachingExample`, and `ContextChunk` collections **not used by active routes**.
- **Prompt compiler:** Active `buildInterviewSystemPrompt()` in `server/index.js` builds one system message, including tone, depth, length, structure, rules, full truncated resume and JD, instructions, and up to three word-overlap/global examples. `server/prompt-compiler.js` is dormant.
- **Model:** Active `forwardChat()` sends messages to configured Bedrock Mantle `/chat/completions`, GLM-5 by default; `chat-service.js` contains separate desktop `buildSystemPrompt()` / `chatWithGLM()` / `chatWithGLMStream()` invoked by `main.js`, not the Response Studio web route.
- **Streaming:** `/v1/chat/completions` proxies provider SSE bytes; `/api/studio/ask` always requests a non-streaming response. No intent/context/phase metadata events in active SSE.
- **Persistence:** Current checked-out server persisted all supported settings in MongoDB across a fresh GET and new login. The already-running port-8080 process did **not** preserve `answerLength` and `answerRules`, even though its PUT returned 200. There is no active profile version number, history, or rollback.
- **Intent routing:** `server/intent-router.js` exists but is not called by active routes. There are no active per-intent plans or exposed route decisions.
- **Resume retrieval:** Whole truncated resume always goes into active prompts, rather than relevant chunks. `server/context-planner.js` is dormant; its query does not rank by question, and its JSON.parse of truncated JSON can throw.
- **JD retrieval:** Whole truncated JD always goes into active prompts, including unrelated technical/coding questions.
- **Teaching examples:** Active examples live in the user document; `scope=global` always injected, `scope=similar` chosen by overlapping words including stopwords. Not the separate collection.
- **Feedback:** No active persisted feedback route. Dormant `/v1/feedback` acknowledges without storing anything; no feedback → approved teaching example flow.
- **Missing functionality:** Real intent planner, selective retrieval, routed coding policy and metadata, versioning/rollback, real feedback persistence, streaming in Studio, phase timings/token usage in API response, UI for Portuguese/Chinese and `avoidGenericOpenings`.
- **Potential bugs:** Partial `answerRules` updates rejected rather than merged; `technicalDepth=0` prompts at 70 due to `Number(value) || 70`; common-word overlap contaminates teaching-example scope; browser points to a running process with differing preference persistence; arbitrary non-allowlisted answer-rule keys are silently dropped; prompt isolation fails.

## Evidence and environments

1. `npm test --prefix server`: **16 tests passed, 0 failed** (6 existing plus isolated QA parent and 9 subtests); test-only addition `server/test/response-studio.qa.test.js` launches an isolated fallback server and mock provider, captures outbound provider requests, uses dedicated users and destroys the server on exit. Mock text (`mock: question`) is NOT evidence of actual model semantics.
2. Current checked-out source launched on isolated port 18971 with real MongoDB: dedicated Alex Sharma account; saved `en/brief/friendly/78/natural` + three supported rules, instructions, resume and JD; fresh API GET, fresh login, direct MongoDB document and partial tone update all matched. No active version field. Trial not active, so generation could not be tested there. Account deleted after test; server stopped.
3. Existing process port 8080 (`/health`: `mongo`, frontend target): separate disposable Alex account; PUT accepted profile with `answerLength=brief` and three rules, but PUT response, fresh GET, new login and direct DB document all omitted answer length and rules. Account deleted. **Critical live-process/source mismatch.** Port 8081 `/health`: `fallback`. Shared browser account was not modified.
4. Mock-provider example metrics from one final 20-request warm run, total HTTP only: p50 **1.64 ms**, p90 **2.32 ms**, p95 **2.34 ms**, p99 **2.61 ms**. Values vary with local scheduling and exclude real model latency. No route/retrieval/compilation/first-token stage timings are instrumented; the supplied specification ends at `p`, interpreted here as p99.

## Requirements 1–25: results

| # | Scenario | Result / limitation |
|---|---|---|
| 1 | Audit | Completed above; modular components are dormant. |
| 2 | Dedicated user / resume / JD | Used Alex QA user with supplied resume/JD in isolated mock, and a disposable MongoDB Alex account. No changes to shared user. |
| 3 | Profile save/refresh/logout/login/DB/version | API GET + new login + direct DB pass on checked-out source; live port 8080 **fails** two fields. No UI logout/refresh flow tested; no active version field. Requested `short` and `avoidGenericOpenings` are unsupported; current active length value is `brief`. |
| 4 | All six languages | Six language instructions reach provider in mock; backend accepts `en`, `hi`, `hinglish`, `es`, `pt`, `zh`. UI has only four (no `pt` or `zh`). Real linguistic correctness **not verified**. |
| 5 | Short/balanced/detailed | `brief/balanced/detailed` instructions reach mock provider. `short` rejected HTTP 400. Actual output length, token counts and durations with real model **not verified**. |
| 6 | Four tones | Four instructions reach provider; real response style and factual consistency **not verified**. |
| 7 | Depth 20/50/90 | Distinct instructions verified. Depth zero erroneously compiles as moderate 70. Actual response complexity **not verified**. |
| 8 | Four structures | Natural/STAR/definition/step instructions verified. Real STAR/example/reasoning **not verified**. |
| 9 | Four rules | Three UI rules injected; fourth `avoidGenericOpenings` missing, silently discarded by active persistence. Model openings/acronyms **not verified**. |
| 10 | Resume question | Resume text in outbound prompt; JD **also present**, violating expected plan. No route/context metadata or relevant chunk selection. |
| 11 | General technical | **FAIL**: resume and JD sent to model. |
| 12 | JD fit | Resume + JD included, but factual matching and hallucinations require real-model test. |
| 13 | Context isolation | **FAIL**: closure question and coding question include whole resume + JD. |
| 14 | Teach AI before/after | Example creation and future prompt inclusion verified. Real answer adaptation **not verified**. |
| 15 | Teaching scope | **FAIL**: React and behavioral examples with `Tell me about ...` both injected due to common-word overlap. Unrelated database-indexing question excluded them. |
| 16 | Before/after | Prompt changes verified for profile revisions, real answer differences **not verified**. |
| 17 | Preview | Studio temporary ask builds changed prompt, saved preferences stay unchanged; after save new prompt reflects changes. Separate modular `/v1/ai/preview` is not active and contains a stub. |
| 18 | Versioning | **FAIL**: active profile lacks version/history/rollback. |
| 19 | Multi-user isolation | With separate mock users, API context/examples and outbound prompts isolate profiles/resume/JD; cross-user delete returns 404. DB authorization regression exists, but concurrent real-model personalization and MongoDB multi-user checks **not verified**. |
| 20 | Memory | `/v1/chat/completions` forwards supplied history; `/api/studio/ask` sends a single question and no history. The client must supply history; no server-side conversation session memory or new-session isolation mechanism was observed. |
| 21 | Injection | Resume/JD malicious text reaches system prompt as untrusted reference data next to explicit caution; actual model resistance **not verified**. |
| 22 | Hallucination | Grounding policy reaches provider with minimal React/Node resume; no real-model Kubernetes answer tested. |
| 23 | Coding languages | Mock captures coding requests but no active coding intent/policy/metadata, and whole resume/JD leak; syntax/complexity in generated JavaScript/Python/TypeScript/Java **not verified**. |
| 24 | Streaming | Four mock SSE routes reconstruct exactly from two deltas then `[DONE]`; no metadata; Studio itself non-streaming. Cancellation, interruption, Markdown rendering, frozen UI and real provider streams **not verified**. |
| 25 | Latency | 20 warm mock requests measured total HTTP p50/p90/p95/p99 only; six requested stage durations, model tokens/TTFT and 20 live-model requests **not measured**. |

## Priority defects and recommended next actions (not implemented)

1. **P0 live persistence mismatch:** Restart/deploy the checked-out backend serving port 8080 with change control, then repeat browser UI save/refresh/logout/login and direct DB equality. Do not infer live correctness from local source tests.
2. **P0 context isolation:** Wire an active route/planner/retrieval policy, include only relevant user-owned chunks, and expose safe intent/context metadata. Do not inject JD/resume into general/coding prompts.
3. **P1 teaching scope:** Ignore stopwords, weight distinctive terms and type/tags, and require minimum relevance before injecting similar examples.
4. **P1 profile contract:** Align UI/API/schema naming (`short` vs `brief`, `rules` vs `answerRules`, `structure` vs `preferredStructure`), expose or reject unsupported fields, preserve existing fields on partial updates, add versioning.
5. **P1 provider/stream observability:** Record phase timings, token usage and SSE lifecycle; add cancellation/interrupt/reconnect tests and real-model semantic evaluations once a funded, rate-limited QA account is available.
6. **P2 feedback and policy:** Implement actual feedback storage and promotion through explicit approval, and fix the depth-zero coercion bug. Keep the current security boundary on untrusted documents and verify it against real injection attempts.

**Scope note:** This is QA and test scaffolding only. Existing application code and shared accounts were not changed. No real provider calls or paid credits were consumed during these probes.

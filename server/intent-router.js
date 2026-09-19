/**
 * Intent Router
 * 
 * Classifies incoming questions and determines context requirements.
 * Uses deterministic rules for obvious cases and lightweight classification for ambiguity.
 */

/**
 * Intent Types
 */
export const INTENTS = Object.freeze({
  RESUME_QUESTION: 'resume_question',
  JOB_FIT_QUESTION: 'job_fit_question',
  BEHAVIORAL: 'behavioral',
  TECHNICAL: 'technical',
  CODING: 'coding',
  SYSTEM_DESIGN: 'system_design',
  FEEDBACK: 'feedback',
  GENERAL: 'general'
});

/**
 * Context Plan
 * Determines what data to retrieve for this request
 */
export const DEFAULT_CONTEXT_PLAN = Object.freeze({
  resume: false,
  jobDescription: false,
  userExamples: false,
  conversationMemory: true
});

/**
 * Question Type Patterns (Deterministic Routing)
 */
const RESUME_PATTERNS = [
  /\b(my|our|the)\s+(hrms|project|experience|work|internship|role|position|company)\b/i,
  /\btell\s+me\s+about\s+(your|my)\s+/i,
  /\bdescribe\s+(your|my)\s+/i,
  /\bwhat\s+did\s+you\s+do\s+at\b/i,
  /\bhave\s+you\s+(worked|used|built|developed)\b/i,
  /\b(your|my)\s+resume\b/i,
  /\b(strengths?|weaknesses?)\b/i,
  /\b(achieved|accomplished|contributed)\b/i,
  /\b(education|degree|university|college)\b/i
];

const JOB_FIT_PATTERNS = [
  /\bwhy\s+(should|do)\s+you\s+(want|hire)\b/i,
  /\bwhy\s+are\s+you\s+(a\s+)?good\s+(fit|match)\b/i,
  /\bwhat\s+makes\s+you\s+(suitable|ideal)\b/i,
  /\bhow\s+do\s+you\s+match\b/i,
  /\bjob\s+description\b/i,
  /\brole\s+requirements?\b/i,
  /\bthis\s+(role|position|job|company)\b/i
];

const BEHAVIORAL_PATTERNS = [
  /\btell\s+me\s+about\s+a\s+time\b/i,
  /\bgive\s+an\s+example\b/i,
  /\bdescribe\s+a\s+situation\b/i,
  /\bhow\s+did\s+you\s+handle\b/i,
  /\b(challenge|conflict|failure|success|obstacle)\b/i,
  /\b(work|collaborate|lead|manage)\s+(with|a\s+team)\b/i,
  /\b(star|situation|task|action|result)\b/i
];

const CODING_PATTERNS = [
  /\b(write|implement|code|solve|program)\b.+\b(in|using)\b/i,
  /\b(algorithm|data\s+structure|time\s+complexity|space\s+complexity)\b/i,
  /\b(reverse|sort|search|traverse|traverse|balance)\b.+\b(list|tree|array|string)\b/i,
  /\b(linked\s+list|binary\s+tree|hash\s+map|graph|queue|stack)\b/i,
  /\b(dfs|bfs|dynamic\s+programming|recursion|iteration)\b/i,
  /\bleetcode\b/i,
  /\bsolve\s+this\b/i,
  /\bfunction\s+\w+\s*\(/i,
  /```(javascript|python|java|cpp|typescript|go|rust)/i
];

const TECHNICAL_PATTERNS = [
  /\bexplain\s+(what|how|why)\b/i,
  /\bwhat\s+is\s+\w+\b/i,
  /\bhow\s+does\s+\w+\s+work\b/i,
  /\bdifference\s+between\b/i,
  /\bvs\.?\s+vs\.?\b/i,
  /\b(api|rest|graphql|database|sql|nosql)\b/i,
  /\b(react|angular|vue|node|python|java)\b/i,
  /\b(design\s+pattern|architecture|microservice|monolith)\b/i,
  /\bnormali[zs]ation\b/i,
  /\bclosures?\b/i,
  /\b(async|await|promise|callback)\b/i
];

const SYSTEM_DESIGN_PATTERNS = [
  /\bdesign\s+(a|an|the)\s+\w+\s+(system|service|architecture|platform)\b/i,
  /\bscalab(le|ility)\b/i,
  /\b(high\s+availability|load\s+balancing|caching)\b/i,
  /\b(sharding|replication|partitioning)\b/i,
  /\b(rate\s+limiting|circuit\s+breaker)\b/i,
  /\b(cap\s+theorem|acid|base)\b/i,
  /\bmicroservices?\s+architecture\b/i
];

const FEEDBACK_PATTERNS = [
  /\bimprove\s+(my|this|the)\s+(answer|response)\b/i,
  /\bmake\s+it\s+(shorter|longer|more\s+technical|simpler)\b/i,
  /\bbetter\s+way\s+to\s+(answer|say|respond)\b/i,
  /\bcritique\s+(my|this)\s+(answer|approach)\b/i,
  /\b(what\s+)?(would\s+you\s+change|how\s+can\s+i\s+improve)\b/i,
  /\bfeedback\s+on\s+my\s+(answer|solution)\b/i
];

/**
 * Programming Language Detection
 */
const LANGUAGE_PATTERNS = {
  javascript: [/\bjavascript\b/i, /\bjs\b/i, /\bnode\.?js\b/i, /\breact\b/i, /\bexpress\b/i],
  typescript: [/\btypescript\b/i, /\bts\b/i],
  python: [/\bpython\b/i],
  java: [/\bjava\b(?!script)/i],
  cpp: [/\bc\+\+\b/i, /\bcpp\b/i],
  go: [/\bgolang\b/i, /\bgo\s+lang\b/i],
  rust: [/\brust\b/i],
  sql: [/\bsql\b/i, /\bquery\b/i, /\bselect\s+from\b/i]
};

/**
 * Detect intent from question using deterministic rules
 */
export function detectIntent(question, conversationHistory = []) {
  if (!question || typeof question !== 'string') {
    return { intent: INTENTS.GENERAL, confidence: 0.5, contextPlan: DEFAULT_CONTEXT_PLAN };
  }
  
  // Check coding first (more specific)
  const codingMatch = CODING_PATTERNS.some(pattern => pattern.test(question));
  if (codingMatch) {
    const programmingLanguage = detectProgrammingLanguage(question) || 'javascript';
    return {
      intent: INTENTS.CODING,
      confidence: 0.9,
      contextPlan: { ...DEFAULT_CONTEXT_PLAN, resume: false, jobDescription: false },
      programmingLanguage
    };
  }
  
  // Check system design
  if (SYSTEM_DESIGN_PATTERNS.some(pattern => pattern.test(question))) {
    return {
      intent: INTENTS.SYSTEM_DESIGN,
      confidence: 0.85,
      contextPlan: { ...DEFAULT_CONTEXT_PLAN, resume: true, jobDescription: true }
    };
  }
  
  // Check feedback/improvement
  if (FEEDBACK_PATTERNS.some(pattern => pattern.test(question))) {
    return {
      intent: INTENTS.FEEDBACK,
      confidence: 0.85,
      contextPlan: { ...DEFAULT_CONTEXT_PLAN, resume: true, jobDescription: true, userExamples: true }
    };
  }
  
  // Check resume-specific questions
  if (RESUME_PATTERNS.some(pattern => pattern.test(question))) {
    return {
      intent: INTENTS.RESUME_QUESTION,
      confidence: 0.85,
      contextPlan: { ...DEFAULT_CONTEXT_PLAN, resume: true, jobDescription: false, userExamples: true }
    };
  }
  
  // Check job fit questions
  if (JOB_FIT_PATTERNS.some(pattern => pattern.test(question))) {
    return {
      intent: INTENTS.JOB_FIT_QUESTION,
      confidence: 0.85,
      contextPlan: { ...DEFAULT_CONTEXT_PLAN, resume: true, jobDescription: true }
    };
  }
  
  // Check behavioral questions
  if (BEHAVIORAL_PATTERNS.some(pattern => pattern.test(question))) {
    return {
      intent: INTENTS.BEHAVIORAL,
      confidence: 0.8,
      contextPlan: { ...DEFAULT_CONTEXT_PLAN, resume: true, jobDescription: false, userExamples: true }
    };
  }
  
  // Check technical questions (default to no resume/JD)
  if (TECHNICAL_PATTERNS.some(pattern => pattern.test(question))) {
    return {
      intent: INTENTS.TECHNICAL,
      confidence: 0.75,
      contextPlan: { ...DEFAULT_CONTEXT_PLAN, resume: false, jobDescription: false }
    };
  }
  
  // Ambiguous case - low confidence, conservative context
  return {
    intent: INTENTS.GENERAL,
    confidence: 0.5,
    contextPlan: { ...DEFAULT_CONTEXT_PLAN, resume: false, jobDescription: false }
  };
}

/**
 * Detect programming language from question
 */
export function detectProgrammingLanguage(question) {
  for (const [language, patterns] of Object.entries(LANGUAGE_PATTERNS)) {
    if (patterns.some(pattern => pattern.test(question))) {
      return language;
    }
  }
  return null;
}

/**
 * Create a route decision object
 */
export function createRouteDecision(question, options = {}) {
  const detected = detectIntent(question);
  
  return {
    intent: detected.intent,
    confidence: detected.confidence,
    contextPlan: detected.contextPlan,
    programmingLanguage: detected.programmingLanguage || null,
    language: options.language || 'en',
    responseMode: options.responseMode || 'interview'
  };
}

export default {
  INTENTS,
  detectIntent,
  detectProgrammingLanguage,
  createRouteDecision,
  DEFAULT_CONTEXT_PLAN
};

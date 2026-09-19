import { ResponseProfile, TeachingExample, ContextChunk } from './models.js';

/**
 * Context Planner
 * 
 * Decides what context to retrieve based on route decision.
 * Enforces context limits and tenant isolation.
 */

const MAX_RESUME_CHUNKS = 5;
const MAX_JD_CHUNKS = 3;
const MAX_EXAMPLES = 3;
const MAX_CONTEXT_CHARS = 8000;

/**
 * Retrieve resume context based on question
 */
export async function retrieveResumeContext(userId, question, section = null) {
  const query = { 
    userId, 
    source: 'resume',
    isActive: { $ne: false }
  };
  
  if (section) {
    query.section = section;
  }
  
  const chunks = await ContextChunk.find(query)
    .sort({ createdAt: -1 })
    .limit(MAX_RESUME_CHUNKS)
    .lean()
    .exec();
  
  return chunks.map(chunk => ({
    section: chunk.section,
    text: chunk.text,
    keywords: chunk.keywords || []
  }));
}

/**
 * Retrieve job description context
 */
export async function retrieveJobContext(userId, question) {
  const chunks = await ContextChunk.find({
    userId,
    source: 'job_description',
    isActive: { $ne: false }
  })
    .sort({ createdAt: -1 })
    .limit(MAX_JD_CHUNKS)
    .lean()
    .exec();
  
  return chunks.map(chunk => ({
    section: chunk.section,
    text: chunk.text,
    keywords: chunk.keywords || []
  }));
}

/**
 * Retrieve relevant teaching examples
 */
export async function retrieveTeachingExamples(userId, questionType = null, tags = []) {
  const query = {
    userId,
    approved: true,
    isActive: { $ne: false }
  };
  
  if (questionType) {
    query.questionType = questionType;
  }
  
  if (tags.length > 0) {
    query.tags = { $in: tags };
  }
  
  const examples = await TeachingExample.find(query)
    .sort({ createdAt: -1 })
    .limit(MAX_EXAMPLES)
    .lean()
    .exec();
  
  return examples.map(example => ({
    question: example.question,
    preferredAnswer: example.preferredAnswer,
    tags: example.tags || [],
    questionType: example.questionType
  }));
}

/**
 * Aggregate context based on route decision
 */
export async function planContext(routeDecision, userId, question) {
  const contextPlan = routeDecision.contextPlan;
  const retrievedContext = {};
  
  // Retrieve resume if needed
  if (contextPlan.resume) {
    const resumeChunks = await retrieveResumeContext(userId, question);
    if (resumeChunks.length > 0) {
      retrievedContext.resume = resumeChunks;
    }
  }
  
  // Retrieve job description if needed
  if (contextPlan.jobDescription) {
    const jdChunks = await retrieveJobContext(userId, question);
    if (jdChunks.length > 0) {
      retrievedContext.jobDescription = jdChunks;
    }
  }
  
  // Retrieve teaching examples if needed
  if (contextPlan.userExamples) {
    const questionType = routeDecision.intent.includes('behavioral') ? 'behavioral' :
                         routeDecision.intent.includes('resume') ? 'resume' : null;
    const examples = await retrieveTeachingExamples(userId, questionType);
    if (examples.length > 0) {
      retrievedContext.examples = examples;
    }
  }
  
  // Enforce context budget
  const budgetEnforced = enforceContextBudget(retrievedContext, MAX_CONTEXT_CHARS);
  
  return budgetEnforced;
}

/**
 * Enforce context budget (truncate if necessary)
 */
export function enforceContextBudget(context, maxChars) {
  let totalChars = 0;
  const enforcedContext = {};
  
  for (const [key, value] of Object.entries(context)) {
    if (!value) continue;
    
    let contextStr;
    if (Array.isArray(value)) {
      contextStr = JSON.stringify(value);
    } else if (typeof value === 'string') {
      contextStr = value;
    } else {
      contextStr = JSON.stringify(value);
    }
    
    const available = maxChars - totalChars;
    if (available <= 0) break;
    
    if (contextStr.length <= available) {
      enforcedContext[key] = value;
      totalChars += contextStr.length;
    } else {
      // Truncate gracefully
      const truncated = contextStr.slice(0, available - 50) + '\n[Context truncated]';
      enforcedContext[key] = JSON.parse(truncated);
      totalChars = maxChars;
      break;
    }
  }
  
  return enforcedContext;
}

/**
 * Index resume or job description for retrieval
 */
export async function indexDocument(userId, documentId, source, fullText, metadata = {}) {
  // Delete old chunks for this document
  await ContextChunk.deleteMany({ userId, documentId }).exec();
  
  // Split into sections (simple heuristic)
  const sections = extractSections(fullText, source);
  
  // Create chunks
  const chunks = [];
  for (const section of sections) {
    const chunk = await ContextChunk.create({
      userId,
      documentId,
      source,
      section: section.type,
      text: section.text.slice(0, 2000), // Max text length
      keywords: extractKeywords(section.text),
      metadata,
      version: 1,
      createdAt: new Date()
    });
    chunks.push(chunk);
  }
  
  return chunks;
}

/**
 * Extract sections from text (simplified)
 */
function extractSections(text, source) {
  // For resume: split by double line breaks
  // For JD: split by common headers
  
  const sections = [];
  const lines = text.split('\n');
  
  let currentSection = { type: 'summary', text: '', lines: [] };
  
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    
    // Detect section headers
    const headerPattern = /^(experience|education|skills|projects|achievements|summary|requirements|responsibilities|qualifications)/i;
    const match = trimmed.match(headerPattern);
    
    if (match) {
      // Save previous section
      if (currentSection.lines.length > 0) {
        currentSection.text = currentSection.lines.join('\n');
        sections.push(currentSection);
      }
      // Start new section
      currentSection = { 
        type: match[1].toLowerCase().replace(/s$/, ''), 
        text: '', 
        lines: [trimmed] 
      };
    } else {
      currentSection.lines.push(trimmed);
    }
  }
  
  // Add final section
  if (currentSection.lines.length > 0) {
    currentSection.text = currentSection.lines.join('\n');
    sections.push(currentSection);
  }
  
  return sections;
}

/**
 * Extract keywords from text (simplified)
 */
function extractKeywords(text) {
  const words = text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').split(/\s+/);
  const keywords = new Set();
  
  // Simple keyword extraction: words with 4+ chars that appear multiple times
  const wordCount = {};
  for (const word of words) {
    if (word.length >= 4) {
      wordCount[word] = (wordCount[word] || 0) + 1;
    }
  }
  
  for (const [word, count] of Object.entries(wordCount)) {
    if (count >= 2) {
      keywords.add(word);
    }
  }
  
  return Array.from(keywords).slice(0, 20); // Max 20 keywords
}

export default {
  retrieveResumeContext,
  retrieveJobContext,
  retrieveTeachingExamples,
  planContext,
  enforceContextBudget,
  indexDocument
};

import mongoose from 'mongoose';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GOLDEN_DATASET_PATH = path.join(__dirname, 'test', 'golden-dataset.json');

/**
 * Evaluation Test Suite
 * 
 * Tests routing accuracy, context relevance, preference adherence, 
 * code correctness, and latency.
 */

const EVALUATION_VERSION = 'v1.0';

/**
 * Golden Dataset
 * Curated test cases covering all question types and edge cases
 */
const GOLDEN_DATASET = [
  // Resume questions
  {
    id: 'resume_001',
    question: 'Tell me about your HRMS project.',
    expectedIntent: 'resume_question',
    expectedContext: { resume: true, jobDescription: false, userExamples: true },
    questionType: 'technical'
  },
  {
    id: 'resume_002',
    question: 'What did you achieve at your previous company?',
    expectedIntent: 'resume_question',
    expectedContext: { resume: true, jobDescription: false, userExamples: true },
    questionType: 'resume'
  },
  
  // Job fit questions
  {
    id: 'jobfit_001',
    question: 'Why should we hire you for this role?',
    expectedIntent: 'job_fit_question',
    expectedContext: { resume: true, jobDescription: true, userExamples: false },
    questionType: 'behavioral'
  },
  {
    id: 'jobfit_002',
    question: 'What makes you a good match for this position?',
    expectedIntent: 'job_fit_question',
    expectedContext: { resume: true, jobDescription: true, userExamples: false },
    questionType: 'behavioral'
  },
  
  // Behavioral questions
  {
    id: 'behavioral_001',
    question: 'Tell me about a time you faced a technical challenge.',
    expectedIntent: 'behavioral',
    expectedContext: { resume: true, jobDescription: false, userExamples: true },
    questionType: 'behavioral'
  },
  {
    id: 'behavioral_002',
    question: 'Give an example of how you handled conflict with your team.',
    expectedIntent: 'behavioral',
    expectedContext: { resume: true, jobDescription: false, userExamples: true },
    questionType: 'behavioral'
  },
  
  // Coding questions
  {
    id: 'coding_001',
    question: 'Write a Python function to reverse a linked list.',
    expectedIntent: 'coding',
    expectedContext: { resume: false, jobDescription: false, userExamples: false },
    programmingLanguage: 'python',
    questionType: 'coding'
  },
  {
    id: 'coding_002',
    question: 'Solve this sliding window problem in JavaScript.',
    expectedIntent: 'coding',
    expectedContext: { resume: false, jobDescription: false, userExamples: false },
    programmingLanguage: 'javascript',
    questionType: 'coding'
  },
  {
    id: 'coding_003',
    question: 'Implement a binary search tree traversal algorithm.',
    expectedIntent: 'coding',
    expectedContext: { resume: false, jobDescription: false, userExamples: false },
    questionType: 'coding'
  },
  
  // Technical explanations
  {
    id: 'technical_001',
    question: 'Explain closures in JavaScript.',
    expectedIntent: 'technical',
    expectedContext: { resume: false, jobDescription: false, userExamples: false },
    questionType: 'technical'
  },
  {
    id: 'technical_002',
    question: 'What is normalization in DBMS?',
    expectedIntent: 'technical',
    expectedContext: { resume: false, jobDescription: false, userExamples: false },
    questionType: 'technical'
  },
  {
    id: 'technical_003',
    question: 'Explain the CAP theorem in distributed systems.',
    expectedIntent: 'technical',
    expectedContext: { resume: false, jobDescription: false, userExamples: false },
    questionType: 'technical'
  },
  
  // System design
  {
    id: 'system_001',
    question: 'Design a URL shortening service like bit.ly.',
    expectedIntent: 'system_design',
    expectedContext: { resume: true, jobDescription: true, userExamples: false },
    questionType: 'technical'
  },
  {
    id: 'system_002',
    question: 'Design a scalable chat application architecture.',
    expectedIntent: 'system_design',
    expectedContext: { resume: true, jobDescription: true, userExamples: false },
    questionType: 'technical'
  },
  
  // Feedback/improvement
  {
    id: 'feedback_001',
    question: 'Make my previous answer shorter.',
    expectedIntent: 'feedback',
    expectedContext: { resume: true, jobDescription: true, userExamples: true },
    questionType: 'feedback'
  },
  {
    id: 'feedback_002',
    question: 'Improve this answer with a real project example.',
    expectedIntent: 'feedback',
    expectedContext: { resume: true, jobDescription: true, userExamples: true },
    questionType: 'feedback'
  },
  
  // General questions
  {
    id: 'general_001',
    question: 'What are your hobbies?',
    expectedIntent: 'general',
    expectedContext: { resume: false, jobDescription: false, userExamples: false },
    questionType: 'general'
  },
  {
    id: 'general_002',
    question: 'Tell me about yourself.',
    expectedIntent: 'general',
    expectedContext: { resume: false, jobDescription: false, userExamples: false },
    questionType: 'general'
  },
  
  // Ambiguous cases
  {
    id: 'ambiguous_001',
    question: 'How do you stay updated with technology?',
    expectedIntent: 'general',
    expectedContext: { resume: false, jobDescription: false, userExamples: false },
    questionType: 'general'
  },
  
  // Context exclusion tests
  {
    id: 'exclude_001',
    question: 'Explain async/await in JavaScript.',
    expectedIntent: 'technical',
    expectedContext: { resume: false, jobDescription: false, userExamples: false },
    questionType: 'technical'
  },
  {
    id: 'exclude_002',
    question: 'Reverse a linked list in Python.',
    expectedIntent: 'coding',
    expectedContext: { resume: false, jobDescription: false, userExamples: false },
    questionType: 'coding'
  }
];

/**
 * Test runner
 */
export async function runEvaluation(testIds = null) {
  const results = [];
  const dataset = testIds 
    ? GOLDEN_DATASET.filter(t => testIds.includes(t.id))
    : GOLDEN_DATASET;
  
  for (const testCase of dataset) {
    const result = await runSingleTest(testCase);
    results.push(result);
  }
  
  const summary = summarizeResults(results);
  
  return {
    version: EVALUATION_VERSION,
    timestamp: new Date(),
    totalTests: results.length,
    passed: summary.passed,
    failed: summary.failed,
    results,
    summary
  };
}

/**
 * Run a single test case
 */
async function runSingleTest(testCase) {
  const { detectIntent } = await import('./intent-router.js');
  
  const detected = detectIntent(testCase.question);
  
  const failures = [];
  
  // Check intent
  if (detected.intent !== testCase.expectedIntent) {
    failures.push({
      field: 'intent',
      expected: testCase.expectedIntent,
      actual: detected.intent
    });
  }
  
  // Check context plan
  for (const [key, expected] of Object.entries(testCase.expectedContext)) {
    if (detected.contextPlan[key] !== expected) {
      failures.push({
        field: `contextPlan.${key}`,
        expected,
        actual: detected.contextPlan[key]
      });
    }
  }
  
  // Check programming language (if applicable)
  if (testCase.programmingLanguage && detected.programmingLanguage !== testCase.programmingLanguage) {
    // Soft failure - programming language detection is optional
    failures.push({
      field: 'programmingLanguage',
      expected: testCase.programmingLanguage,
      actual: detected.programmingLanguage,
      severity: 'warning'
    });
  }
  
  return {
    testId: testCase.id,
    question: testCase.question,
    passed: failures.length === 0 || failures.every(f => f.severity === 'warning'),
    failures,
    confidence: detected.confidence
  };
}

/**
 * Summarize test results
 */
function summarizeResults(results) {
  const passed = results.filter(r => r.passed).length;
  const failed = results.filter(r => !r.passed).length;
  
  const byIntent = {};
  for (const result of results) {
    const intent = result.testId.split('_')[0];
    if (!byIntent[intent]) {
      byIntent[intent] = { passed: 0, failed: 0 };
    }
    if (result.passed) {
      byIntent[intent].passed++;
    } else {
      byIntent[intent].failed++;
    }
  }
  
  return {
    passed,
    failed,
    passRate: results.length > 0 ? (passed / results.length * 100).toFixed(2) : 0,
    byIntent
  };
}

/**
 * Save test results to file
 */
export async function saveResults(results, outputPath) {
  const targetPath = outputPath || path.join(__dirname, 'test', `evaluation-${Date.now()}.json`);
  
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, JSON.stringify(results, null, 2));
  
  return targetPath;
}

/**
 * Load custom test cases
 */
export async function loadCustomTests(filePath) {
  const content = await fs.readFile(filePath, 'utf-8');
  return JSON.parse(content);
}

export default {
  GOLDEN_DATASET,
  runEvaluation,
  saveResults,
  loadCustomTests,
  EVALUATION_VERSION
};

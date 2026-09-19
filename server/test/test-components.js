#!/usr/bin/env node
/**
 * Template Test Runner
 * Validates the SmartyAI personalization engine components.
 */

import { fileURLToPath } from 'node:url';
import path from 'node:path';
import process from 'node:process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  console.log('');
  console.log('=================================');
  console.log('SmartyAI Personalization Tests');
  console.log('=================================');
  console.log('');

  try {
    // Test 1: Intent Router
    console.log('📋 Test 1: Intent Router');
    const { detectIntent, INTENTS } = await import('../intent-router.js');
    
    const test1a = detectIntent('Tell me about your HRMS project.');
    console.log('  Question: Tell me about your HRMS project.');
    console.log(`  Intent: ${test1a.intent} (expected: resume_question)`);
    console.log(`  Context: resume=${test1a.contextPlan.resume}, JD=${test1a.contextPlan.jobDescription}`);
    const test1aPass = test1a.intent === 'resume_question' && test1a.contextPlan.resume === true;
    console.log(`  ${test1aPass ? '✅ PASS' : '❌ FAIL'}\n`);
    
    const test1b = detectIntent('Reverse a linked list in Python.');
    console.log('  Question: Reverse a linked list in Python.');
    console.log(`  Intent: ${test1b.intent} (expected: coding)`);
    console.log(`  Context: resume=${test1b.contextPlan.resume}, JD=${test1b.contextPlan.jobDescription}`);
    const test1bPass = test1b.intent === 'coding' && test1b.contextPlan.resume === false;
    console.log(`  ${test1bPass ? '✅ PASS' : '❌ FAIL'}\n`);
    
    // Test 2: Prompt Compiler
    console.log('📝 Test 2: Prompt Compiler');
    const { compilePrompt } = await import('../prompt-compiler.js');
    
    const test2Route = { intent: INTENTS.TECHNICAL, confidence: 0.85, contextPlan: { resume: false, jobDescription: false } };
    const test2 = compilePrompt({
      route: test2Route,
      profile: { language: 'en', answerLength: 'balanced', tone: 'confident', technicalDepth: 70 },
      retrievedContext: {},
      history: [],
      question: 'Explain closures in JavaScript.'
    });
    
    console.log(`  Prompt version: ${test2.metadata.promptVersion}`);
    console.log(`  Route: ${test2.metadata.route}`);
    console.log(`  System prompt length: ${test2.system.length} chars`);
    const test2Pass = test2.system.length > 500 && test2.metadata.route === 'technical';
    console.log(`  ${test2Pass ? '✅ PASS' : '❌ FAIL'}\n`);
    
    // Test 3: Evaluation Suite
    console.log('🧪 Test 3: Evaluation Suite');
    const { runEvaluation } = await import('../evaluation-tests.js');
    
    const testIds = ['coding_001', 'resume_001', 'technical_001'];
    const test3 = await runEvaluation(testIds);
    
    console.log(`  Tests run: ${test3.totalTests}`);
    console.log(`  Passed: ${test3.passed}`);
    console.log(`  Failed: ${test3.failed}`);
    console.log(`  Pass rate: ${test3.summary.passRate}%`);
    const test3Pass = test3.failed === 0;
    console.log(`  ${test3Pass ? '✅ PASS' : '❌ FAIL'}\n`);
    
    // Summary
    console.log('=================================');
    console.log('Test Summary');
    console.log('=================================');
    const totalPassed = [test1aPass, test1bPass, test2Pass, test3Pass].filter(Boolean).length;
    console.log(`✅ Passed: ${totalPassed}/4`);
    
    if (totalPassed === 4) {
      console.log('\n🎉 All tests passed!\n');
      process.exit(0);
    } else {
      console.log('\n⚠️  Some tests failed. Review output above.\n');
      process.exit(1);
    }
    
  } catch (error) {
    console.error('\n❌ Test execution failed:', error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});

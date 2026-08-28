/**
 * Test script for GLM-5 response quality
 * Tests various technical questions and validates response format
 */

const { chatWithGLM } = require('./chat-service');

async function testResponses() {
  console.log('\n🧪 Testing GLM-5 Response Quality...\n');
  console.log('=' .repeat(80));

  const testCases = [
    {
      name: 'TEST 1: Simple definition',
      question: 'What is useEffect?',
      expected: 'Short definition + syntax/example. No huge essay.',
      validate: (response) => {
        const length = response.length;
        const hasCode = response.includes('```');
        const isConcise = length < 800;
        return {
          pass: isConcise && hasCode,
          details: `Length: ${length}, Has code: ${hasCode}, Concise: ${isConcise}`
        };
      }
    },
    {
      name: 'TEST 2: Technical concept',
      question: 'What is Redux?',
      expected: 'Short definition + purpose + tiny example if useful.',
      validate: (response) => {
        const length = response.length;
        const isConcise = length < 1000;
        return {
          pass: isConcise,
          details: `Length: ${length}, Concise: ${isConcise}`
        };
      }
    },
    {
      name: 'TEST 3: Code request',
      question: 'Give me code for a React counter.',
      expected: 'Code is inside code block. No visible ``` markers.',
      validate: (response) => {
        const hasCodeBlock = response.includes('```');
        const hasVisibleFences = response.includes('\\`\\`\\`javascript');
        return {
          pass: hasCodeBlock,
          details: `Has code block: ${hasCodeBlock}`
        };
      }
    },
    {
      name: 'TEST 4: Code only request',
      question: 'Return only the code for a debounce function.',
      expected: 'Only code. No explanation.',
      validate: (response) => {
        const hasOnlyCode = response.trim().startsWith('```');
        return {
          pass: hasOnlyCode,
          details: `Starts with code: ${hasOnlyCode}`
        };
      }
    },
    {
      name: 'TEST 5: Comparison',
      question: 'What is useMemo vs useCallback?',
      expected: 'Short comparison. No unnecessary React tutorial.',
      validate: (response) => {
        const length = response.length;
        const isConcise = length < 800;
        return {
          pass: isConcise,
          details: `Length: ${length}, Concise: ${isConcise}`
        };
      }
    }
  ];

  let passed = 0;
  let total = testCases.length;

  for (const test of testCases) {
    console.log(`\n${test.name}`);
    console.log(`Question: "${test.question}"`);
    console.log(`Expected: ${test.expected}`);
    console.log('-'.repeat(80));

    try {
      const response = await chatWithGLM(test.question, []);
      const result = test.validate(response);
      
      console.log(`\n📝 RESPONSE:\n${response}\n`);
      console.log(`✅ Result: ${result.pass ? 'PASS' : 'FAIL'}`);
      console.log(`📊 ${result.details}`);
      
      if (result.pass) passed++;
    } catch (error) {
      console.error(`❌ Error: ${error.message}`);
    }
    
    console.log('='.repeat(80));
  }

  console.log(`\n🎯 Test Results: ${passed}/${total} passed\n`);
}

// Run tests
testResponses().catch(console.error);

const axios = require('axios');
const { PRODUCTION_BACKEND_URL } = require('./src/config/backend');

const backendUrl = (process.env.SMARTYAI_BACKEND_URL || PRODUCTION_BACKEND_URL).replace(/\/$/, '');
const apiKey = process.env.SMARTYAI_TEST_API_KEY;

if (!apiKey) {
  console.error('Set SMARTYAI_TEST_API_KEY before running this integration test.');
  process.exit(1);
}

async function testNonStream() {
  console.log('\n=== TESTING NON-STREAMING ===\n');
  
  const endpoint = `${backendUrl}/v1/chat/completions`;
  const messages = [
    { role: 'system', content: 'You are a helpful assistant.' },
    { role: 'user', content: 'What is 2+2?' }
  ];
  
  const startTime = Date.now();
  console.log('Sending request to:', endpoint);
  
  try {
    const response = await axios.post(
      endpoint,
      {
        model: 'zai.glm-5',
        messages,
        temperature: 0.2,
        max_tokens: 100,
        stream: false
      },
      {
        headers: {
          'X-Tunnel-Skip-Anti-Phishing-Page': 'true',
          'x-api-key': apiKey,
          'Content-Type': 'application/json'
        },
        timeout: 30000
      }
    );
    
    const elapsed = Date.now() - startTime;
    console.log('✅ Response received in', elapsed, 'ms');
    console.log('Status:', response.status);
    console.log('Response:', JSON.stringify(response.data, null, 2));
    
  } catch (error) {
    const elapsed = Date.now() - startTime;
    console.error('❌ Error after', elapsed, 'ms:', error.message);
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
    }
  }
}

async function testStream() {
  console.log('\n=== TESTING STREAMING ===\n');
  
  const endpoint = `${backendUrl}/v1/chat/completions`;
  const messages = [
    { role: 'system', content: 'You are a helpful assistant.' },
    { role: 'user', content: 'What is 2+2?' }
  ];
  
  const startTime = Date.now();
  console.log('Sending request to:', endpoint);
  
  try {
    const response = await axios.post(
      endpoint,
      {
        model: 'zai.glm-5',
        messages,
        temperature: 0.2,
        max_tokens: 100,
        stream: true
      },
      {
        headers: {
          'X-Tunnel-Skip-Anti-Phishing-Page': 'true',
          'x-api-key': apiKey,
          'Content-Type': 'application/json'
        },
        responseType: 'stream',
        timeout: 30000
      }
    );
    
    console.log('✅ Stream connection established in', Date.now() - startTime, 'ms');
    
    let chunks = [];
    let completeResponse = '';
    let buffered = '';
    
    for await (const chunk of response.data) {
      buffered += chunk.toString('utf8');
      
      const events = buffered.split(/\r?\n\r?\n/);
      buffered = events.pop() || '';
      
      for (const event of events) {
        const data = event.split(/\r?\n/)
          .filter(line => line.startsWith('data:'))
          .map(line => line.slice(5).trim())
          .join('\n');
        
        if (!data || data === '[DONE]') continue;
        
        try {
          const payload = JSON.parse(data);
          const content = payload?.choices?.[0]?.delta?.content;
          
          if (typeof content === 'string' && content) {
            completeResponse += content;
            chunks.push({ elapsed: Date.now() - startTime, content });
            process.stdout.write(content);
          }
        } catch (parseError) {
          console.error('\nParse error:', parseError.message);
        }
      }
    }
    
    const totalTime = Date.now() - startTime;
    console.log('\n\n✅ Stream completed in', totalTime, 'ms');
    console.log('Total chunks:', chunks.length);
    console.log('Complete response:', completeResponse);
    
  } catch (error) {
    const elapsed = Date.now() - startTime;
    console.error('\n❌ Error after', elapsed, 'ms:', error.message);
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
    }
  }
}

async function main() {
  // Test non-stream first
  await testNonStream();
  
  // Wait a bit
  console.log('\n\nWaiting 2 seconds before testing stream...\n');
  await new Promise(resolve => setTimeout(resolve, 2000));
  
  // Test stream
  await testStream();
}

main();

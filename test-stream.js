const axios = require('axios');
const { PRODUCTION_BACKEND_URL } = require('./src/config/backend');

const backendUrl = (process.env.SMARTYAI_BACKEND_URL || PRODUCTION_BACKEND_URL).replace(/\/$/, '');
const apiKey = process.env.SMARTYAI_TEST_API_KEY;

if (!apiKey) {
  console.error('Set SMARTYAI_TEST_API_KEY before running this integration test.');
  process.exit(1);
}

// Test streaming endpoint
async function testStream() {
  console.log('Testing streaming chat endpoint...\n');
  
  const endpoint = `${backendUrl}/v1/chat/completions`;
  
  const messages = [
    { role: 'system', content: 'You are a helpful assistant.' },
    { role: 'user', content: 'What is 2+2?' }
  ];
  
  console.log('Sending request to:', endpoint);
  console.log('Messages:', JSON.stringify(messages, null, 2));
  
  const startTime = Date.now();
  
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
    
    console.log('\n✅ Stream connected in', Date.now() - startTime, 'ms');
    console.log('Status:', response.status);
    console.log('Headers:', response.headers);
    
    let chunks = [];
    let completeResponse = '';
    let buffered = '';
    
    for await (const chunk of response.data) {
      const elapsed = Date.now() - startTime;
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
            chunks.push({ elapsed, content });
            console.log(`[${elapsed}ms] Chunk:`, content);
          }
        } catch (parseError) {
          console.error('Parse error:', parseError.message, 'for data:', data);
        }
      }
    }
    
    const totalTime = Date.now() - startTime;
    console.log('\n✅ Stream completed in', totalTime, 'ms');
    console.log('Total chunks:', chunks.length);
    console.log('Complete response:', completeResponse);
    
    if (chunks.length > 0) {
      console.log('\nTime between chunks:');
      for (let i = 1; i < chunks.length; i++) {
        const diff = chunks[i].elapsed - chunks[i-1].elapsed;
        console.log(`  Chunk ${i}: ${diff}ms since previous`);
      }
    }
    
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
    }
  }
}

testStream();

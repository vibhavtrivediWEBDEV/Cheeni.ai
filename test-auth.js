const axios = require('axios');

const LOCAL_BACKEND = 'http://localhost:8080';

async function testChat() {
  console.log('=== Testing Local Backend Auth & Streaming ===\n');
  
  try {
    // First, try to generate a JWT token
    console.log('1. Getting JWT token...');
    const email = 'test@example.com';
    
    // Try to register or login
    let token;
    try {
      const registerResponse = await axios.post(`${LOCAL_BACKEND}/api/auth/register`, {
        email,
        password: 'test123456',
        name: 'Test User'
      });
      token = registerResponse.data.token;
      console.log('✅ Registered and got token');
    } catch (error) {
      if (error.response?.data?.message?.includes('already exists')) {
        console.log('User exists, trying to login...');
        const loginResponse = await axios.post(`${LOCAL_BACKEND}/api/auth/login`, {
          email,
          password: 'test123456'
        });
        token = loginResponse.data.token;
        console.log('✅ Logged in and got token');
      } else {
        console.error('Auth failed:', error.response?.data || error.message);
        return;
      }
    }
    
    console.log('\n2. Testing streaming with JWT token...');
    const startTime = Date.now();
    
    const response = await axios.post(
      `${LOCAL_BACKEND}/v1/chat/completions`,
      {
        model: 'zai.glm-5',
        messages: [
          { role: 'system', content: 'You are a helpful assistant.' },
          { role: 'user', content: 'What is 2+2?' }
        ],
        temperature: 0.2,
        max_tokens: 100,
        stream: true
      },
      {
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        responseType: 'stream',
        timeout: 30000
      }
    );
    
    console.log('✅ Stream connected in', Date.now() - startTime, 'ms\n');
    
    let chunks = [];
    let completeResponse = '';
    let buffered = '';
    let firstChunkTime = null;
    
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
            if (!firstChunkTime) {
              firstChunkTime = Date.now() - startTime;
              console.log('⚡ Time to first token:', firstChunkTime, 'ms\n');
            }
            
            completeResponse += content;
            chunks.push({ elapsed: Date.now() - startTime, content });
            process.stdout.write(content);
          }
        } catch (parseError) {
          // Ignore parse errors for now
        }
      }
    }
    
    const totalTime = Date.now() - startTime;
    console.log('\n\n✅ Stream completed in', totalTime, 'ms');
    console.log('Total chunks:', chunks.length);
    console.log('Complete response:', completeResponse);
    
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
    }
  }
}

testChat();

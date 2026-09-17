const axios = require('axios');

const LOCAL_BACKEND = 'http://localhost:8080';

async function setupTestAuth() {
  try {
    console.log('Registering test user...');
    const email = 'test@smartyai.local';
    const password = 'test123456';
    
    let token, apiKey;
    
    try {
      const registerResponse = await axios.post(`${LOCAL_BACKEND}/api/auth/register`, {
        email,
        password,
        name: 'Test User'
      });
      token = registerResponse.data.token;
      console.log('✅ Registered');
    } catch (error) {
      if (error.response?.data?.message?.includes('already')) {
        console.log('User exists, logging in...');
        const loginResponse = await axios.post(`${LOCAL_BACKEND}/api/auth/login`, {
          email,
          password
        });
        token = loginResponse.data.token;
        console.log('✅ Logged in');
      } else {
        throw error;
      }
    }
    
    // Generate API key
    console.log('\nGenerating API key...');
    const apiKeyResponse = await axios.post(
      `${LOCAL_BACKEND}/api/auth/api-key`,
      {},
      { headers: { Authorization: `Bearer ${token}` } }
    );
    
    apiKey = apiKeyResponse.data.apiKey;
    console.log('✅ API Key generated:', apiKey);
    
    console.log('\n======================================');
    console.log('Use this API key in the desktop app:');
    console.log(apiKey);
    console.log('======================================\n');
    
    // Test that the API key works
    console.log('Testing API key with streaming...');
    const response = await axios.post(
      `${LOCAL_BACKEND}/v1/chat/completions`,
      {
        model: 'zai.glm-5',
        messages: [
          { role: 'user', content: 'Say "hello" in one word' }
        ],
        temperature: 0.2,
        max_tokens: 20,
        stream: true
      },
      {
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json'
        },
        responseType: 'stream'
      }
    );
    
    console.log('✅ Stream connected!\n');
    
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
          if (content) {
            completeResponse += content;
            process.stdout.write(content);
          }
        } catch (e) {}
      }
    }
    
    console.log('\n\n✅ Streaming works perfectly!');
    console.log('Response:', completeResponse);
    
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
    }
  }
}

setupTestAuth();

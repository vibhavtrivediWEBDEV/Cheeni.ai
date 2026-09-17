const axios = require('axios');

async function testBackendChat() {
  console.log('Testing backend chat endpoint...\n');
  
  const endpoint = 'http://localhost:8080/v1/chat/completions';
  const apiKey = '4c794ea0e7e92fc3de2d728a4d7cadcf6da04832fc74821b';
  
  try {
    console.log('Sending test message...');
    const startTime = Date.now();
    
    const response = await axios.post(
      endpoint,
      {
        model: 'zai.glm-5',
        messages: [
          { role: 'system', content: 'You are a helpful assistant.' },
          { role: 'user', content: 'Say "Hello, streaming works!" in exactly those words.' }
        ],
        temperature: 0.2,
        max_tokens: 50,
        stream: true
      },
      {
        headers: {
          'x-api-key': apiKey,
          'Content-Type': 'application/json'
        },
        responseType: 'stream',
        timeout: 15000
      }
    );
    
    console.log('✅ Stream connected in', Date.now() - startTime, 'ms\n');
    
    let completeResponse = '';
    let buffered = '';
    let chunkCount = 0;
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
          
          if (content) {
            if (!firstChunkTime) {
              firstChunkTime = Date.now() - startTime;
              console.log('⚡ First token received:', firstChunkTime, 'ms\n');
            }
            
            completeResponse += content;
            chunkCount++;
            process.stdout.write(content);
          }
        } catch (e) {}
      }
    }
    
    const totalTime = Date.now() - startTime;
    console.log('\n\n✅ Streaming test PASSED!');
    console.log('Total time:', totalTime, 'ms');
    console.log('Time to first token:', firstChunkTime || 'N/A', 'ms');
    console.log('Total chunks:', chunkCount);
    console.log('Complete response:', completeResponse);
    
  } catch (error) {
    console.error('\n❌ Test FAILED:', error.message);
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
    }
  }
}

testBackendChat();

const axios = require('axios');

async function testLocalBackend() {
  console.log('Testing LOCAL backend streaming...\n');
  
  const endpoint = 'http://localhost:8080/v1/chat/completions';
  const messages = [
    { role: 'system', content: 'You are a helpful assistant.' },
    { role: 'user', content: 'What is 2+2?' }
  ];
  
  const startTime = Date.now();
  console.log('Sending request to:', endpoint);
  
  try {
    // Test streaming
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
          'x-api-key': 'smartyai-qT4x2KpK9mXvBzWp3YfX8LmRjYHz2y',
          'Content-Type': 'application/json'
        },
        responseType: 'stream',
        timeout: 30000
      }
    );
    
    const connectionTime = Date.now() - startTime;
    console.log('✅ Stream connected in', connectionTime, 'ms\n');
    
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
              console.log('⚡ Time to first chunk:', firstChunkTime, 'ms\n');
            }
            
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
    console.log('Time to first token:', firstChunkTime, 'ms');
    console.log('Complete response:', completeResponse);
    
    if (chunks.length > 1) {
      console.log('\nChunk timing analysis:');
      for (let i = 1; i < Math.min(chunks.length, 10); i++) {
        const diff = chunks[i].elapsed - chunks[i-1].elapsed;
        console.log(`  Chunk ${i}: +${diff}ms`);
      }
      if (chunks.length > 10) {
        console.log(`  ... (${chunks.length - 10} more chunks)`);
      }
    }
    
  } catch (error) {
    const elapsed = Date.now() - startTime;
    console.error('\n❌ Error after', elapsed, 'ms:', error.message);
    if (error.response) {
      console.error('Status:', error.response.status);
      console.error('Data:', error.response.data);
    }
  }
}

testLocalBackend();

/**
 * GLM-5 Chat Service
 * Integrates with Bedrock Mantle API for live chat responses
 */

const axios = require('axios');
require('dotenv').config();

// API Configuration - loaded from environment variables
const BEDROCK_MANTLE_API_KEY = process.env.BEDROCK_MANTLE_API_KEY;
const BEDROCK_MANTLE_ENDPOINT = process.env.BEDROCK_MANTLE_ENDPOINT || 'https://bedrock-mantle.ap-south-1.api.aws/v1';
const BEDROCK_MODEL = process.env.BEDROCK_MODEL || 'zai.glm-5';

/**
 * Chat with GLM-5 model
 * @param {string} userMessage - User's message
 * @param {Array} conversationHistory - Previous messages for context
 * @returns {Promise<string>} - AI response
 */
async function chatWithGLM(userMessage, conversationHistory = []) {
  try {
    // Validate API key
    if (!BEDROCK_MANTLE_API_KEY) {
      throw new Error('BEDROCK_MANTLE_API_KEY not found in environment variables. Please check .env file.');
    }

    // Prepare messages with conversation history
    // Validate and filter conversation history to ensure correct format
    const validatedHistory = conversationHistory.filter(msg => {
      if (!msg || typeof msg !== 'object') {
        console.warn('⚠️ Invalid message in history:', msg);
        return false;
      }
      if (!msg.role || !msg.content) {
        console.warn('⚠️ Message missing role/content:', msg);
        return false;
      }
      return true;
    });

    const messages = [
      ...validatedHistory,
      { role: 'user', content: userMessage }
    ];

    console.log('🤖 Sending request to GLM-5...');
    console.log('📝 Message:', userMessage);
    console.log('📚 History length:', conversationHistory.length);
    console.log('💬 Full messages array:', JSON.stringify(messages, null, 2));

    // Call Bedrock Mantle API
    const response = await axios.post(
      `${BEDROCK_MANTLE_ENDPOINT}/chat/completions`,
      {
        model: BEDROCK_MODEL,
        messages: messages,
        temperature: 0.7,
        max_tokens: 2000,
        stream: false
      },
      {
        headers: {
          'Authorization': `Bearer ${BEDROCK_MANTLE_API_KEY}`,
          'Content-Type': 'application/json'
        },
        timeout: 30000 // 30 second timeout
      }
    );

    // Extract response
    const aiMessage = response.data.choices[0].message.content;
    
    console.log('✅ GLM-5 Response received:', aiMessage.substring(0, 100) + '...');

    return aiMessage;

  } catch (error) {
    console.error('❌ GLM-5 API Error:', error.message);
    
    // Provide helpful error messages
    if (error.response) {
      // API responded with error
      const status = error.response.status;
      const data = error.response.data;
      
      console.error('📡 Status:', status);
      console.error('📄 Response data:', JSON.stringify(data, null, 2));
      
      if (status === 401) {
        throw new Error('Invalid API key. Please check your BEDROCK_MANTLE_API_KEY in .env file.');
      } else if (status === 429) {
        throw new Error('Rate limit exceeded. Please wait a moment and try again.');
      } else if (status === 400) {
        const errorMsg = data.error?.message || data.message || JSON.stringify(data);
        throw new Error(`Bad Request (400): ${errorMsg}`);
      } else {
        throw new Error(`API Error (${status}): ${JSON.stringify(data)}`);
      }
    } else if (error.code === 'ECONNABORTED') {
      throw new Error('Request timeout. Please check your internet connection and try again.');
    } else if (error.code === 'ENOTFOUND') {
      throw new Error('Cannot connect to API endpoint. Please check your internet connection.');
    } else {
      throw new Error(`Failed to communicate with GLM-5: ${error.message}`);
    }
  }
}

/**
 * Test GLM-5 API connection
 * @returns {Promise<boolean>} - True if connection successful
 */
async function testConnection() {
  try {
    console.log('🔍 Testing GLM-5 API connection...');
    
    const response = await chatWithGLM('Hello, can you hear me?', []);
    
    if (response && response.length > 0) {
      console.log('✅ GLM-5 API connection successful!');
      return true;
    } else {
      console.log('⚠️ GLM-5 API returned empty response');
      return false;
    }
  } catch (error) {
    console.error('❌ GLM-5 API connection failed:', error.message);
    return false;
  }
}

/**
 * Chat with streaming response (for future implementation)
 * @param {string} userMessage - User's message
 * @param {Function} onChunk - Callback for each chunk of response
 * @param {Array} conversationHistory - Previous messages for context
 */
async function chatWithGLMStream(userMessage, onChunk, conversationHistory = []) {
  // Streaming not implemented yet
  // For now, just use regular chat
  const response = await chatWithGLM(userMessage, conversationHistory);
  onChunk(response);
}

module.exports = {
  chatWithGLM,
  testConnection,
  chatWithGLMStream
};

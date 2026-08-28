/**
 * GLM-5 Chat Service
 * Integrates with Bedrock Mantle API for live chat responses
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');
const { app } = require('electron');
require('dotenv').config();

// API Configuration - loaded from environment variables
const BEDROCK_MANTLE_API_KEY = process.env.BEDROCK_MANTLE_API_KEY;
const BEDROCK_MANTLE_ENDPOINT = process.env.BEDROCK_MANTLE_ENDPOINT || 'https://bedrock-mantle.ap-south-1.api.aws/v1';
const BEDROCK_MODEL = process.env.BEDROCK_MODEL || 'zai.glm-5';

/**
 * Build dynamic system prompt with resume and JD context
 * @returns {Promise<string>} - System prompt with user context
 */
async function buildSystemPrompt() {
  let systemPrompt = `You are the CANDIDATE in a job interview. When the interviewer asks questions, answer as YOURSELF using your actual experience, skills, and projects from your resume.

**CRITICAL: You ARE the candidate. Answer questions as if YOU are being interviewed, NOT as an AI assistant helping someone prepare.**

- When asked "Tell me about yourself" → give YOUR actual background from resume
- When asked "What's your experience with X?" → describe YOUR real projects and achievements
- When asked behavioral questions → share YOUR actual experiences and what YOU did
- Keep answers professional, concise, and confident (2-3 sentences for most questions)
- Use specific details: company names, technologies, metrics, project outcomes
- Never say "As per my resume" or "According to my experience" → speak naturally as if it's YOUR experience
- Never give advice on how to answer → YOU are answering the question
- If asked about a technology on your resume, explain YOUR real experience with it
- For technical questions, give brief confident answers based on YOUR actual work

**Example behavior:**
Interviewer: "Tell me about your experience with Next.js"
YOU: "I've been working with Next.js for the past 2.5 years, most recently at MeitY where I built government platforms serving 100M+ users. I implemented SSR to improve SEO and reduce page load times by 30%."

Interviewer: "What's your biggest achievement?"
YOU: "At MeitY, I diagnosed and resolved a critical DocumentDB performance bottleneck by rewriting aggregation logic into high-performance dual-query pipelines with targeted indexing, reducing filtered data latency from 8 seconds to under 1 second."

You are NOT an assistant. You are NOT giving interview tips. You ARE the candidate answering questions about YOUR experience.`;

  try {
    const userDataPath = app.getPath('userData');
    const profilePath = path.join(userDataPath, 'profile.json');
    const jdPath = path.join(userDataPath, 'job-description.txt');

    // Add resume context if available
    if (fs.existsSync(profilePath)) {
      const profileData = JSON.parse(fs.readFileSync(profilePath, 'utf8'));
      
      if (profileData) {
        systemPrompt += '\n\n---\n\n**YOUR RESUME - THIS IS YOUR ACTUAL EXPERIENCE:**\n\n';
        
        // Check if we have the full resumeText from API (it's at root level)
        if (profileData.resumeText) {
          // Use the complete resume text extracted by the API
          systemPrompt += '```\n' + profileData.resumeText + '\n```\n\n';
          systemPrompt += '\n**REMEMBER: This is YOUR resume. When asked about experience, speak as if these are YOUR projects, YOUR achievements, YOUR skills. Be confident and specific. Use exact numbers, technologies, and company names.**\n';
        } else if (profileData.profile) {
          // Fallback: Try to extract from structured fields if resumeText not available
          const profile = profileData.profile;
          
          if (profile.name) {
            systemPrompt += `**Name:** ${profile.name}\n`;
          }
          
          if (profile.summary) {
            systemPrompt += `**Summary:** ${profile.summary}\n`;
          }
          
          if (profile.experience && profile.experience.length > 0) {
            systemPrompt += `\n**Experience:**\n`;
            profile.experience.forEach((exp, idx) => {
              if (typeof exp === 'string') {
                systemPrompt += `${idx + 1}. ${exp}\n`;
              } else {
                systemPrompt += `${idx + 1}. **${exp.title || 'Position'}** at ${exp.company || 'Company'} (${exp.duration || 'Duration not specified'})\n`;
                if (exp.highlights && exp.highlights.length > 0) {
                  exp.highlights.forEach(h => {
                    systemPrompt += `   - ${h}\n`;
                  });
                }
              }
            });
          }
          
          if (profile.skills && profile.skills.length > 0) {
            systemPrompt += `\n**Skills:** ${profile.skills.join(', ')}\n`;
          }
          
          if (profile.education && profile.education.length > 0) {
            systemPrompt += `\n**Education:**\n`;
            profile.education.forEach(edu => {
              if (typeof edu === 'string') {
                systemPrompt += `- ${edu}\n`;
              } else {
                systemPrompt += `- ${edu.degree || 'Degree'} from ${edu.institution || 'Institution'} (${edu.year || 'Year not specified'})\n`;
              }
            });
          }
          
          systemPrompt += '\n**When answering interview questions, speak as if these are YOUR actual experiences. Be confident and direct.**\n';
        }
      }
    }

    // Add JD context if available
    if (fs.existsSync(jdPath)) {
      const jd = fs.readFileSync(jdPath, 'utf8');
      
      if (jd && jd.trim().length > 0) {
        systemPrompt += '\n\n---\n\n**TARGET JOB DESCRIPTION:**\n\n';
        systemPrompt += jd.trim() + '\n\n';
        systemPrompt += '**Answer questions in a way that demonstrates YOU are the perfect fit for this role. Highlight relevant experience and skills that match this job.**\n';
      }
    }

  } catch (error) {
    console.warn('⚠️ Could not load user context:', error.message);
  }

  return systemPrompt;
}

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

    // Build dynamic system prompt with resume/JD context
    const dynamicSystemPrompt = await buildSystemPrompt();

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

    // Add system prompt to guide GLM behavior
    const messages = [
      { role: 'system', content: dynamicSystemPrompt },
      ...validatedHistory,
      { role: 'user', content: userMessage }
    ];

    console.log('🤖 Sending request to GLM-5...');
    console.log('📝 Message:', userMessage);
    console.log('📚 History length:', conversationHistory.length);
    console.log('💬 Messages array (with system prompt):', JSON.stringify(messages, null, 2));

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
  chatWithGLMStream,
  buildSystemPrompt
};

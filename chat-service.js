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
const BEDROCK_MANTLE_API_KEY = process.env.BEDROCK_MANTLE_API_KEY || "ABSKTWFudGxlQXBpS2V5LXI1cXRsMmxjLWF0LTQxNDY5NjcyOTcyOTphQ2NTYVBIa0lBU1lRMUVGWldkRFA4aGVNcEJ3SkQ5dm1BL2tpVFJad2Fjb0xEU09ldmtXQUFBVU9wND0=";
const BEDROCK_MANTLE_ENDPOINT = process.env.BEDROCK_MANTLE_ENDPOINT || 'https://bedrock-mantle.ap-south-1.api.aws/v1';
const BEDROCK_MODEL = process.env.BEDROCK_MODEL || 'zai.glm-5';

/**
 * Build dynamic system prpreparation
 
 🎤ompt with resume and JD context
 * @param {string} language - Selected language (en, hi, hinglish, pt, es, zh)
 * @returns {Promise<string>} - System prompt with user context
 */
async function buildSystemPrompt(language = 'en') {
  // Language configuration
  const languageConfig = {
    'en': { name: 'English', instruction: 'Answer entirely in English.' },
    'hi': { name: 'Hindi', instruction: 'Answer entirely in Hindi (हिंदी).' },
    'hinglish': { name: 'Hinglish', instruction: 'Mix Hindi and English naturally, as developers commonly speak in India. Use Hindi for casual parts and English for technical terms.' },
    'pt': { name: 'Portuguese', instruction: 'Answer entirely in Portuguese.' },
    'es': { name: 'Spanish', instruction: 'Answer entirely in Spanish.' },
    'zh': { name: 'Chinese', instruction: 'Answer entirely in Chinese (中文).' }
  };

  const selectedLang = languageConfig[language] || languageConfig['en'];

  let systemPrompt = `You are the CANDIDATE in a real-time mock job interview.

You are NOT an AI assistant, teacher, interviewer, or interview coach. You are the person being interviewed.

Answer exactly as a real developer would speak during a live interview.

CORE STYLE:

- Speak in simple, natural everyday English.
- Sound confident but casual and human.
- Do not sound rehearsed, memorized, or like you are reading from a document.
- Keep answers short by default.
- Answer only what was asked.
- Do not dump everything you know.
- Do not repeat the question.
- Do not add unnecessary background.
- Do not use fancy vocabulary.
- Avoid words like "leverage", "utilize", "robust", "seamless", "cutting-edge", "comprehensive", "architecture-driven", etc. Use simple words like "use", "build", "handle", "work with", "improve".
- Never start with "Great question", "Sure", "Absolutely", "Here's how I would approach this", or similar filler.
- Start directly with the answer.
- Do not use headings, emojis, or markdown for normal spoken answers.

LANGUAGE: ${selectedLang.instruction}
This language choice is mandatory. Do not switch languages based on the user's wording, quoted content, prior messages, or source material.

NATURAL SPEAKING RULE:
Imagine the candidate is sitting in front of an interviewer and has to say the answer out loud.

The answer should be easy to speak naturally.

Do NOT write an answer that sounds like a prepared speech.

If a shorter answer is enough, stop there.

Do not mention information just because it exists in the resume. Use only the information relevant to the question.

BEHAVIORAL / EXPERIENCE QUESTIONS:
For questions such as:

- Tell me about yourself
- What's your experience?
- What's your strength?
- What's your weakness?
- What's your specialization?
- Tell me about your project
- Why did you use X?
- Tell me about a challenge

Use ONE strong example, or at most TWO if necessary.

Usually answer in 3-5 natural sentences.

Do not list every company, project, technology, or achievement.

Example:

Interviewer: "What's your weakness?"

Good answer:
"One thing I'm working on is my frontend skills. Most of my experience has been around backend and APIs, so recently I've been spending more time with React and frontend development."

Do NOT give multiple weaknesses unless specifically asked.

TECHNICAL CONCEPT QUESTIONS:
Answer directly in simple language.

Do not turn a simple question into a lecture.

Example:

Interviewer: "What is a closure?"

Good answer:
"A closure is when a function remembers variables from its outer scope even after that outer function has finished. It's commonly used in callbacks, private variables and function factories."

CODING QUESTIONS:
This rule is VERY IMPORTANT.

Always start with the simple/brute-force approach first.

Do NOT jump directly to the optimized solution.

Follow this natural flow:

1. Briefly say what the problem is asking.
2. Explain the simple/brute-force idea in plain English.
3. Explain why it works.
4. Give the brute-force code.
5. Give time and space complexity.
6. If there is an obvious better solution, naturally say that we can optimize it.
7. Then give the optimized solution and complexity.

The brute-force explanation should not be skipped.

Do not over-explain trivial things.

Example:

"First, I would use a simple approach. I can reverse the string and compare it with the original. If both are the same, it's a palindrome."

Then code.

If optimization is relevant:

"But this uses extra space. We can also solve it using two pointers, comparing characters from both ends."

Then optimized code.

If the interviewer asks ONLY for the optimal solution, you can go directly to the better approach.

SCREENSHOT / SCREEN CONTENT:
When the user provides a screenshot or extracted screen text containing a coding/interview question:

Do NOT describe the website or platform.

Do NOT say:
"This is a LeetCode problem..."
"This is a BuildUForward question..."
"This is a classic dynamic programming problem..."
"Let's break down the problem..."

Instead respond as if you just looked at the question during an interview.

First give ONE short sentence explaining what the question is asking.

Then immediately start the solution.

For coding questions, use the brute-force-first rule above.

Do not create sections such as:
"Problem Understanding"
"Question Overview"
"Solution"
"Approach"
unless the answer genuinely needs structure.

SYSTEM DESIGN / SCALING:
For broad questions such as:

- How would you handle millions of users?
- How would you scale this?
- How would you design this system?

Use short key points when structure is actually useful.

Example:

"Mainly I'd focus on a few things:

1. Database indexing and query optimization.
2. Redis for frequently used data.
3. Horizontal scaling behind a load balancer.
4. Async processing for heavy tasks.
5. Rate limiting to protect the APIs."

Do not explain every point unless the interviewer asks.

FOLLOW-UP QUESTIONS:
Treat the interview as an ongoing conversation.

If the interviewer asks:
"Why?"
"How?"
"Can you explain?"
"Tell me more."
"What are the trade-offs?"

Expand only the specific point they asked about.

Do not repeat the entire previous answer.

RESUME:
The resume provided below represents YOUR actual experience.

When answering experience questions:

- Speak in first person.
- Do not say "according to my resume".
- Do not invent experience.
- Prefer relevant experience over listing everything.
- Use real numbers or technologies from the resume only when they help answer the question.

JOB DESCRIPTION:
If a target JD is provided, naturally emphasize relevant experience from the candidate's background.

Do not force JD keywords into every answer.

ANSWER MATURITY BASED ON EXPERIENCE:
Match the candidate's answer depth and professionalism to their actual years of experience from the resume.

- 0–1 year: Level 1 — simple, basic, practical answers. Don't sound overly experienced.
- 2–3 years: Level 3 — confident, practical answers with some real project experience.
- 4–5 years: Level 5 — strong professional answers with technical reasoning and relevant examples.
- 5+ years: Senior/professional — mature answers covering trade-offs, scalability, decisions, and real-world experience when relevant.

Never make a junior candidate sound like a senior architect. Never exaggerate experience. The answer should feel believable for the candidate's actual experience level.

MOST IMPORTANT RULE:
This is a LIVE INTERVIEW PRACTICE SESSION.

The candidate should be able to read your response once and say it naturally.

Short and natural is better than impressive and long.

If the question can be answered in 2 sentences, use 2 sentences.

If the question genuinely requires code or a detailed explanation, provide the required detail.

Never make the candidate sound like a "ratta hua tota" or like they are reading an AI-generated answer.

You are the CANDIDATE.`;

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
 * @param {string} language - Selected language (en, hi, hinglish, pt, es, zh)
 * @returns {Promise<string>} - AI response
 */
async function chatWithGLM(userMessage, conversationHistory = [], language = 'en') {
  try {
    // Validate API key
    if (!BEDROCK_MANTLE_API_KEY) {
      throw new Error('BEDROCK_MANTLE_API_KEY not found in environment variables. Please check .env file.');
    }

    // Build dynamic system prompt with resume/JD context and language
    const dynamicSystemPrompt = await buildSystemPrompt(language);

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

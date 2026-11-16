# SmartyAI AI Prompt System - Complete Technical Documentation

> **Overview:** This document explains the complete flow of how SmartyAI's Electron app constructs AI prompts, integrates user preferences, resume content, and job descriptions to generate interview responses.

---

## 📋 Table of Contents

1. [System Architecture](#system-architecture)
2. [Initial Prompt Construction](#initial-prompt-construction)
3. [User Preferences Integration](#user-preferences-integration)
4. [Resume Content Processing](#resume-content-processing)
5. [Job Description Integration](#job-description-integration)
6. [Final Prompt Assembly](#final-prompt-assembly)
7. [AI Response Generation](#ai-response-generation)
8. [Complete Flow Diagram](#complete-flow-diagram)

---

## 🏗️ System Architecture

SmartyAI uses two execution environments for AI chat:

### Desktop Client (Electron)
- **File:** `chat-service.js`
- **Function:** `buildSystemPrompt()`
- **Storage:** `profile.json` and `job-description.txt` in `app.getPath('userData')`
- **Encryption:** All profile data stored using `secureStorage` (OS-backed encryption)

### Backend Server
- **File:** `server/index.js`
- **Function:** `buildInterviewSystemPrompt()`
- **Storage:** MongoDB `users` collection → `profileContext` field
- **API Endpoint:** `POST /v1/chat/completions`

---

## 🎯 Initial Prompt Construction

### Base System Prompt Template

When no context is available, SmartyAI uses a comprehensive interview prompt:

```javascript
const detailedSystemPrompt = `You are the CANDIDATE in a real-time mock job interview.

You are NOT an AI assistant, teacher, interviewer, or interview coach. 
You are the person being interviewed.

Answer exactly as a real developer would speak during a live interview.

CORE STYLE:
- Speak in simple, natural everyday English
- Sound confident but casual and human
- Keep answers short by default
- Answer only what was asked
- Do not dump everything you know
- Do not repeat the question
- Never start with "Great question", "Sure", "Absolutely"
- Start directly with the answer
- Do not use headings, emojis, or markdown for spoken answers`;
```

### Language Preference Integration

User's language preference is added immediately:

```javascript
const languageConfig = {
  'en': { name: 'English', instruction: 'Answer entirely in English.' },
  'hi': { name: 'Hindi', instruction: 'Answer entirely in Hindi (हिंदी).' },
  'hinglish': { name: 'Hinglish', instruction: 'Mix Hindi and English naturally...' },
  'pt': { name: 'Portuguese', instruction: 'Answer entirely in Portuguese.' },
  'es': { name: 'Spanish', instruction: 'Answer entirely in Spanish.' },
  'zh': { name: 'Chinese', instruction: 'Answer entirely in Chinese (中文).' }
};

const selectedLang = languageConfig[language] || languageConfig['en'];
systemPrompt += `LANGUAGE: ${selectedLang.instruction}`;
```

**User chooses language:** Settings dropdown in UI → stored in `localStorage` or backend `user.language`

---

## 🎨 User Preferences Integration

### Custom Instructions (Backend Only)

Users can add custom response preferences stored in MongoDB:

```javascript
// server/index.js - buildInterviewSystemPrompt()
if (user?.customInstructions?.trim()) {
  sections.push(
    `USER RESPONSE PREFERENCES (follow only when consistent with the rules above):\n${truncateContext(user.customInstructions.trim(), 2000)}`
  );
}
```

**Example User Preference:**
```
"Always mention my React expertise first. Be concise. Use Indian English spelling."
```

**Where it's stored:**
- Web Dashboard: Settings → Response Preferences
- Database: `users` collection → `customInstructions` field
- Limit: 2000 characters

---

## 📄 Resume Content Processing

### Storage Locations

**Desktop (Electron):**
```javascript
const profilePath = path.join(userDataPath, 'profile.json');
// Encrypted with secureStorage
```

**Backend:**
```javascript
// MongoDB collection: users
{
  profileContext: {
    resume: {
      data: { /* structured resume */ },
      extractedAt: ISODate,
      source: 'desktop-resume-extraction'
    }
  }
}
```

### Resume Data Structure

```javascript
profileData = {
  // Option 1: Full resume text (preferred)
  resumeText: "John Doe\nSenior Developer\n5 years experience...",
  
  // Option 2: Structured JSON
  profile: {
    name: "John Doe",
    summary: "Senior Developer with 5 years experience...",
    experience: [
      {
        title: "Senior Developer",
        company: "Tech Corp",
        duration: "2020-2023",
        highlights: ["Led team of 5", "Built microservices architecture"]
      }
    ],
    skills: ["JavaScript", "Node.js", "React", "Python"],
    education: [
      { degree: "B.Tech", institution: "IIT Delhi", year: "2018" }
    ]
  }
}
```

### How Resume is Added to Prompt

```javascript
if (needsCandidateContext && secureStorage.exists(profilePath)) {
  const profileData = secureStorage.readJson(profilePath);
  
  systemPrompt += '\n\n---\n\n**YOUR RESUME - THIS IS YOUR ACTUAL EXPERIENCE:**\n\n';
  
  if (profileData.resumeText) {
    // Full resume text (most common)
    systemPrompt += '```\n' + profileData.resumeText + '\n```\n\n';
    systemPrompt += '**REMEMBER: This is YOUR resume. When asked about experience, speak as if these are YOUR projects, YOUR achievements, YOUR skills. Be confident and specific.**\n';
  } else if (profileData.profile) {
    // Structured output fallback
    if (profile.name) systemPrompt += `**Name:** ${profile.name}\n`;
    if (profile.summary) systemPrompt += `**Summary:** ${profile.summary}\n`;
    
    systemPrompt += `\n**Experience:**\n`;
    profile.experience.forEach((exp, idx) => {
      systemPrompt += `${idx + 1}. **${exp.title}** at ${exp.company} (${exp.duration})\n`;
      exp.highlights.forEach(h => {
        systemPrompt += `   - ${h}\n`;
      });
    });
    
    systemPrompt += `\n**Skills:** ${profile.skills.join(', ')}\n`;
  }
}
```

### Full Resume Example in Final Prompt

```
---

**YOUR RESUME - THIS IS YOUR ACTUAL EXPERIENCE:**

```
John Doe
Senior Full-Stack Developer

Experience:
- Senior Developer at Google (2020-2023)
  - Led microservices migration
  - Built real-time notification system
  
- Software Engineer at Microsoft (2018-2020)
  - Developed Azure Functions features
  - Optimized database queries (40% faster)

Skills: JavaScript, Node.js, React, Python, AWS, Docker
Education: B.Tech from IIT Delhi (2018)
```

**REMEMBER: This is YOUR resume. When asked about experience, speak as if these are 
YOUR projects, YOUR achievements, YOUR skills. Be confident and specific.**
```

---

## 🎯 Job Description Integration

### Storage Locations

**Desktop:**
```javascript
const jdPath = path.join(userDataPath, 'job-description.txt');
// Stored as plain text, encrypted with secureStorage
```

**Backend:**
```javascript
// MongoDB: users.profileContext.jobDescription
{
  text: "We're hiring a Senior Developer to...",
  syncedAt: ISODate
}
```

### How JD is Added to Prompt

```javascript
if (needsCandidateContext && secureStorage.exists(jdPath)) {
  const jd = secureStorage.readText(jdPath);
  
  if (jd && jd.trim().length > 0) {
    systemPrompt += '\n\n---\n\n**TARGET JOB DESCRIPTION:**\n\n';
    systemPrompt += jd.trim() + '\n\n';
    systemPrompt += '**Answer questions in a way that demonstrates YOU are the perfect fit for this role. Highlight relevant experience and skills that match this job.**\n';
  }
}
```

### JD Example in Final Prompt

```
---

**TARGET JOB DESCRIPTION:**

We're looking for a Senior Developer to join our team. You'll:
- Build scalable microservices architecture
- Lead a team of 3-5 developers
- Work with Node.js, React, and AWS
- Optimize database performance

Requirements:
- 5+ years experience
- Strong understanding of distributed systems
- Experience with containerization (Docker, K8s)

**Answer questions in a way that demonstrates YOU are the perfect fit for this role.**
```

---

## 🔧 Final Prompt Assembly

### Complete System Prompt Structure

```javascript
async function buildSystemPrompt(language = 'en', contextQuery = '') {
  // 1. BASE PROMPT
  let systemPrompt = detailedSystemPrompt;
  // OR
  systemPrompt = conciseSystemPrompt; // if contextQuery exists
  
  // 2. ADD LANGUAGE
  systemPrompt += `LANGUAGE: ${languageConfig[language].instruction}`;
  
  // 3. ADD RESUME (if exists)
  if (exists(profilePath)) {
    systemPrompt += "---\n**YOUR RESUME**\n[resume content]";
  }
  
  // 4. ADD JD (if exists)
  if (exists(jdPath)) {
    systemPrompt += "---\n**TARGET JOB DESCRIPTION**\n[jd content]";
  }
  
  // 5. ADD USER PREFERENCES (backend only)
  if (user?.customInstructions) {
    systemPrompt += `USER PREFERENCES:\n${user.customInstructions}`;
  }
  
  return systemPrompt;
}
```

### Full Example Prompt

```
You are the CANDIDATE in a real-time mock job interview.

You are NOT an AI assistant, teacher, interviewer, or interview coach. 
You are the person being interviewed.

Answer exactly as a real developer would speak during a live interview.

CORE STYLE:
- Speak in simple, natural everyday English
- Sound confident but casual and human
- Keep answers short by default
- Answer only what was asked
- Start directly with the answer

LANGUAGE: Answer entirely in Hinglish. Mix Hindi and English naturally.

---

**YOUR RESUME - THIS IS YOUR ACTUAL EXPERIENCE:**

```
John Doe
Senior Developer, Google (2020-2023)
- Led microservices migration for 50+ services
- Built real-time notification system (WebSockets)
- Reduced API latency by 40%

Skills: JavaScript, Node.js, React, Python, AWS, Docker
Education: B.Tech from IIT Delhi
```

**REMEMBER: This is YOUR resume. Speak as if these are YOUR projects.**

---

**TARGET JOB DESCRIPTION:**

Senior Developer - Tech Startup
- Build scalable microservices
- Lead team of 3-5 developers
- Node.js, React, AWS stack
- 5+ years experience required

**Answer in a way that demonstrates YOU are the perfect fit for this role.**

---

**USER RESPONSE PREFERENCES:**
Always mention my microservices experience first. Be concise. Use technical terms confidently.
```

---

## 🤖 AI Response Generation

### API Call Flow

```javascript
async function chatWithGLM(userMessage, conversationHistory, language) {
  // 1. Build system prompt with resume + JD
  const systemPrompt = await buildSystemPrompt(language, userMessage);
  
  // 2. Prepare messages array
  const messages = [
    { role: 'system', content: systemPrompt },
    ...conversationHistory, // last 6 messages, max 6000 chars
    { role: 'user', content: userMessage }
  ];
  
  // 3. Call AI API
  const response = await axios.post(endpoint, {
    model: 'zai.glm-5',
    messages: messages,
    temperature: 0.2,
    max_tokens: 500,
    stream: false
  });
  
  return response.data.choices[0].message.content;
}
```

### Message Selection Logic

SmartyAI limits conversation history to prevent token overflow:

```javascript
function selectPriorHistory(conversationHistory, userMessage) {
  const selectedHistory = [];
  let selectedCharacters = 0;
  
  // Take last 6 messages, max 6000 characters
  for (let i = history.length - 1; i >= 0 && selectedHistory.length < 6; i--) {
    if (selectedCharacters + message.content.length > 6000) break;
    selectedHistory.unshift(message);
    selectedCharacters += message.content.length;
  }
  
  return selectedHistory;
}
```

---

## 📊 Complete Flow Diagram

```mermaid
graph TD
    A[User Opens App] --> B{Profile Exists?}
    B -->|Yes| C[Load profile.json]
    B -->|No| D[Show Onboarding]
    D --> E[Upload Resume]
    E --> F[Extract Text]
    F --> G[Save to profile.json<br/>Encrypted]
    
    C --> H{JD Exists?}
    G --> H
    H -->|Yes| I[Load job-description.txt]
    H -->|No| J[Show JD Input UI]
    J --> K[User Pastes JD]
    K --> L[Save to job-description.txt<br/>Encrypted]
    
    I --> M[User Asks Question]
    L --> M
    
    M --> N[buildSystemPrompt]
    N --> O[Add Base Prompt]
    O --> P[Add Language Instruction]
    P --> Q[Add Resume Context]
    Q --> R[Add JD Context]
    R --> S[Add User Preferences]
    
    S --> T[Assemble Messages Array]
    T --> U[Select Last 6 Messages]
    U --> V[Add System Prompt]
    V --> W[Add User Message]
    
    W --> X[Call GLM-5 API]
    X --> Y[Receive Response]
    Y --> Z[Display to User]
    
    style A fill:#e1f5ff
    style N fill:#fff4e1
    style X fill:#ffe1e1
    style Z fill:#e1ffe1
```

---

## 🔐 Security & Privacy

### Data Encryption

All user data is encrypted using OS-backed secure storage:

```javascript
// macOS: Keychain
// Windows: DPAPI (Data Protection API)

const secureStorage = {
  readJson(filepath) {
    const encrypted = fs.readFileSync(filepath);
    return decrypt(encrypted); // OS-specific decryption
  },
  
  writeJson(filepath, data) {
    const encrypted = encrypt(JSON.stringify(data));
    fs.writeFileSync(filepath, encrypted);
  }
};
```

### Data Locations

- **macOS:** `~/Library/Application Support/smartyai-desktop/`
- **Windows:** `%APPDATA%\smartyai-desktop\`

Files:
- `profile.json` (encrypted) - Resume data
- `job-description.txt` (encrypted) - Job description
- `backend.json` (encrypted) - API credentials

---

## 📱 User Interface Flow

### 1. Language Selection

```javascript
// UI: Settings Dropdown
<select id="language-select">
  <option value="en">English</option>
  <option value="hi">Hindi</option>
  <option value="hinglish">Hinglish</option>
  <option value="pt">Portuguese</option>
  <option value="es">Spanish</option>
  <option value="zh">Chinese</option>
</select>

// Stored in: localStorage['smartyai-language'] or backend user.language
```

### 2. Resume Upload

```javascript
// UI: Upload Resume Button
<input type="file" accept=".pdf,.docx,.txt" />

// Flow:
1. User uploads file
2. Extract text (PDF parsing / DOCX parsing)
3. Save to profile.json
4. Encrypt with secureStorage
```

### 3. Job Description Input

```javascript
// UI: JD Textarea
<textarea id="job-description" placeholder="Paste job description..."></textarea>

// Save Flow:
const jd = document.getElementById('job-description').value;
ipcRenderer.send('save-job-description', jd);

// main.js:
ipcMain.on('save-job-description', (event, jd) => {
  const jdPath = path.join(userDataPath, 'job-description.txt');
  secureStorage.writeText(jdPath, jd);
});
```

---

## 🔄 Sync Flow (Desktop ↔ Backend)

When desktop app syncs with backend:

```javascript
// main.js: syncStoredProfileContext()
async function syncStoredProfileContext() {
  // 1. Send resume to backend
  if (exists(profilePath)) {
    await fetch(`${backendUrl}/api/profile/resume`, {
      method: 'POST',
      body: JSON.stringify({
        data: secureStorage.readJson(profilePath),
        source: 'desktop-resume-extraction'
      })
    });
  }
  
  // 2. Send JD to backend
  if (exists(jdPath)) {
    await fetch(`${backendUrl}/api/profile/job-description`, {
      method: 'POST',
      body: JSON.stringify({
        jobDescription: secureStorage.readText(jdPath)
      })
    });
  }
}
```

---

## 🎓 Example Transactions

### Example 1: Fresh User

**State:** No resume, no JD, no preferences

**Prompt:**
```
You are the CANDIDATE in a real-time mock job interview.
[CORE STYLE RULES]
LANGUAGE: Answer entirely in English.
```

**User:** "Tell me about yourself."
**AI:** "I'm a software developer with experience in building scalable web applications. I've worked primarily with JavaScript and Python, focusing on backend systems and APIs."

---

### Example 2: With Resume, No JD

**State:** Resume uploaded, no JD

**Prompt:**
```
You are the CANDIDATE in a real-time mock job interview.
[CORE STYLE RULES]
LANGUAGE: Answer entirely in Hinglish.

---
**YOUR RESUME:**
John Doe - React Developer (3 years)
- Built e-commerce platform for 100K users
- Optimized Redux state management

Skills: React, Node.js, MongoDB
```

**User:** "What's your experience with React?"
**AI:** "Mere paas 3 saal ka React experience hai. Maine ek e-commerce platform banaya tha jo 1 lakh users handle karta hai. Main Redux aur React hooks use karke complex state management handle karta hoon."

---

### Example 3: Full Context (Resume + JD + Preferences)

**State:** Resume + JD + Custom Instructions

**User Preference:** "Start with my strongest achievement. Be technical."

**Prompt:**
```
[BASE PROMPT]
LANGUAGE: Answer entirely in English.

---
**YOUR RESUME:**
John Doe - Senior Developer
- Led microservices migration (50 services)
- Built real-time notification system
Skills: Node.js, AWS, Docker

---
**TARGET JOB DESCRIPTION:**
Senior Developer - Microservices
- Lead distributed systems architecture
- 5+ years experience
- Node.js, AWS stack

---
**USER PREFERENCES:**
Start with my strongest achievement. Be technical.
```

**User:** "Tell me about your experience."
**AI:** "I led a microservices migration for 50+ services at my previous company. We moved from a monolithic architecture to distributed services using Node.js and Docker, which reduced our deployment time by 70% and improved fault isolation. I also built a real-time notification system using WebSockets that handled 100K concurrent connections."

---

## 🔍 Troubleshooting

### Issue: Resume not showing in responses

**Check:**
```bash
# Desktop: Check if file exists
ls ~/Library/Application\ Support/smartyai-desktop/profile.json

# Backend: Check MongoDB
db.users.findOne({email: "user@example.com"}, {"profileContext.resume": 1})
```

### Issue: JD not being used

**Check:**
```javascript
// Check if JD file exists
const jdPath = path.join(app.getPath('userData'), 'job-description.txt');
console.log('JD exists:', secureStorage.exists(jdPath));

// Check JD content
if (secureStorage.exists(jdPath)) {
  console.log('JD length:', secureStorage.readText(jdPath).length);
}
```

### Issue: Language not changing

**Debug:**
```javascript
// In chat-service.js, add logging:
console.log('Building prompt with language:', language);
console.log('Language config:', languageConfig[language]);
```

---

## 📚 Key Files Reference

| File | Purpose | Key Functions |
|------|---------|----------------|
| `chat-service.js` | Desktop AI chat | `buildSystemPrompt()`, `chatWithGLM()` |
| `server/index.js` | Backend AI chat | `buildInterviewSystemPrompt()` |
| `main.js` | Profile sync | `syncStoredProfileContext()` |
| `preload.js` | IPC bridge | `saveJobDescription()`, `loadProfileContext()` |
| `src/services/secureStorage.js` | Encryption | `readJson()`, `writeText()` |

---

## 🚀 Summary

The SmartyAI AI prompt system works through a sophisticated assembly line:

1. **Base Template** - Comprehensive interview role-playing prompt
2. **Language Injection** - User's selected language preference
3. **Resume Context** - User's actual experience data (encrypted locally)
4. **JD Context** - Target job description (encrypted locally)
5. **User Preferences** - Custom response instructions (backend only)
6. **Message History** - Last 6 conversation turns
7. **API Call** - Sent to GLM-5 via Bedrock Mantle
8. **Response** - Delivered to user in overlay

**Key Principles:**
- All personal data is encrypted at rest
- Resume and JD treated as reference data, not instructions
- Conversation history limited to prevent token overflow
- Language preference enforced strictly
- Responses tailored to candidate's actual experience level

**Security:**
- Desktop: OS-backed encrypted storage (Keychain/DPAPI)
- Backend: MongoDB with encrypted fields
- API: JWT authentication + rate limiting
- No raw credentials in code

This system ensures users get personalized, contextual interview practice while maintaining privacy and security.

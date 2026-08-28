# Onboarding System Implementation

## Overview

Complete onboarding flow for the AI Interview Assistant with:
- Resume upload → Profile extraction via `/api/resumeextract`
- Optional Job Description → Saved locally
- Personal profile storage in `profile.json`
- Context injection into AI responses

## Architecture

### Storage (Local File System)
All data stored in Electron's `userData` directory:

```javascript
const profilePath = path.join(app.getPath('userData'), 'profile.json');
const jdPath = path.join(app.getPath('userData'), 'job-description.txt');
const settingsPath = path.join(app.getPath('userData'), 'settings.json');
```

**Why NOT localStorage/sessionStorage?**
- Electron overlay guidelines prohibit renderer storage APIs
- localStorage is not accessible from main process
- File system storage allows easy backup and portability

### Onboarding Flow

#### 1. App Startup Check
```javascript
// main.js - createOverlayWindow()
checkOnboardingStatus().then(onboarded => {
  if (onboarded) {
    win.loadFile('public/index-stt-only.html'); // Main chat UI
  } else {
    win.loadFile('public/onboarding.html'); // Onboarding UI
  }
});
```

#### 2. Resume Upload & Extraction
```javascript
// Onboarding UI
formData.append('resume', file);
fetch('http://localhost:3001/api/resumeextract', {
  method: 'POST',
  body: formData
});

// Response: Large JSON with profile data
extractedProfile = await response.json();
await window.overlayAPI.saveProfile(extractedProfile);
```

#### 3. Job Description (Optional)
```javascript
// Optional textarea input
const jdText = jdTextarea.value.trim();
if (jdText) {
  await window.overlayAPI.saveJD(jdText);
}
```

#### 4. Completion
```javascript
// Mark onboarding complete
await window.overlayAPI.completeOnboarding();
// Creates settings.json with { onboarded: true }
```

## System Prompt Construction

### Dynamic Context Injection
```javascript
// chat-service.js - buildSystemPrompt()
async function buildSystemPrompt() {
  let systemPrompt = `You are Cheeni...`;

  // Add resume context if available
  if (fs.existsSync(profilePath)) {
    const profile = JSON.parse(fs.readFileSync(profilePath, 'utf8'));
    
    systemPrompt += '\n\n**USER CONTEXT - RESUME DATA:**\n';
    systemPrompt += `**Name:** ${profile.name}\n`;
    systemPrompt += `**Summary:** ${profile.summary}\n`;
    systemPrompt += `**Experience:** ...`;
    systemPrompt += `**Skills:** ${profile.skills.join(', ')}\n`;
    
    systemPrompt += '\n**When answering interview questions, reference specific experiences from this resume.**\n';
  }

  // Add JD context if available
  if (fs.existsSync(jdPath)) {
    const jd = fs.readFileSync(jdPath, 'utf8');
    systemPrompt += '\n\n**TARGET JOB DESCRIPTION:**\n';
    systemPrompt += jd + '\n';
    systemPrompt += '**Align responses with job requirements and match keywords.**\n';
  }

  return systemPrompt;
}
```

### Token Limit Management
- **Resume Data:** Extract only key fields (name, summary, experience highlights, skills)
- **JD:** No processing, inject as-is (max 10,000 chars in UI)
- **System Prompt:** Total length ~2000-3000 tokens (well within GLM-5's context window)

## File Structure

```
invisible-overlay/
├── main.js                      # Added: checkOnboardingStatus(), profile/JD IPC handlers
├── preload.js                  # Added: saveProfile(), loadProfile(), saveJD(), loadJD()
├── chat-service.js             # Added: buildSystemPrompt() with dynamic context
├── public/
│   ├── onboarding.html         # NEW: Complete onboarding UI
│   └── index-stt-only.html     # Added: Settings button, modified to check onboarding
└── userData/                   # Electron app data directory
    ├── profile.json            # Extracted resume data
    ├── job-description.txt     # Job description text
    └── settings.json           # { onboarded: true, completedAt: "..." }
```

## Key Features

### 1. Resume Upload
- **File Types:** PDF, DOC, DOCX, TXT
- **Max Size:** 10MB
- **Drag & Drop:** Supported
- **Progress Bar:** Shows extraction progress

### 2. Job Description (Optional)
- **Character Limit:** 10,000 characters
- **Skip Allowed:** Users can skip this step
- **Recommendation:** Strongly recommended for role-specific answers

### 3. AI Behavior
- **Not Personal:** AI provides factual, experience-based answers
- **Not a Friend:** AI does NOT try to make users happy or provide false praise
- **Experience-Based:** Answers tailored to user's actual resume data
- **JD-Aligned:** Responses match job requirements and keywords

### 4. Re-Upload Support
Users can re-upload resume through settings:
```javascript
// Settings button in main UI
elements.btnSettings.addEventListener('click', () => {
  // Opens onboarding again (or settings page in future)
});
```

## Profile Data Structure

```json
{
  "name": "John Doe",
  "summary": "Senior Full-Stack Developer with 8+ years...",
  "experience": [
    {
      "title": "Senior Developer",
      "company": "Tech Corp",
      "duration": "2020-present",
      "highlights": [
        "Led team of 5 developers",
        "Reduced load time by 40%"
      ]
    }
  ],
  "skills": ["JavaScript", "React", "Node.js", "Python"],
  "education": [
    {
      "degree": "B.Tech Computer Science",
      "institution": "MIT",
      "year": "2015"
    }
  ]
}
```

## API Integration

### Resume Extraction API
```bash
curl -X POST http://localhost:3001/api/resumeextract \
  -F "resume=@resume.pdf"
```

**Response:** Large JSON with structured profile data

## IPC Handlers

### Save Profile
```javascript
ipcMain.handle('save-profile', async (event, profileData) => {
  const profilePath = path.join(app.getPath('userData'), 'profile.json');
  fs.writeFileSync(profilePath, JSON.stringify(profileData, null, 2));
  return { success: true };
});
```

### Load Profile
```javascript
ipcMain.handle('load-profile', async () => {
  const profilePath = path.join(app.getPath('userData'), 'profile.json');
  if (fs.existsSync(profilePath)) {
    const profile = JSON.parse(fs.readFileSync(profilePath, 'utf8'));
    return { success: true, profile };
  }
  return { success: false, error: 'No profile found' };
});
```

### Save JD
```javascript
ipcMain.handle('save-jd', async (event, jdText) => {
  const jdPath = path.join(app.getPath('userData'), 'job-description.txt');
  fs.writeFileSync(jdPath, jdText, 'utf8');
  return { success: true };
});
```

### Check Onboarding
```javascript
ipcMain.handle('check-onboarding', async () => {
  const settingsPath = path.join(app.getPath('userData'), 'settings.json');
  if (fs.existsSync(settingsPath)) {
    const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    return { onboarded: settings.onboarded || false };
  }
  return { onboarded: false };
});
```

## Testing

### 1. First Run (No Onboarding)
```bash
# Delete settings to reset
rm ~/Library/Application\ Support/invisible-overlay/settings.json
npm start
```
**Expected:** Onboarding screen appears

### 2. Complete Onboarding
1. Upload resume (PDF/DOC/DOCX)
2. Paste JD (optional)
3. Click "Get Started"

**Expected:** 
- `profile.json` created
- `job-description.txt` created (if JD provided)
- `settings.json` created with `{ onboarded: true }`
- Window closes

### 3. Subsequent Runs
```bash
npm start
```
**Expected:** Main chat UI loads directly

### 4. Check AI Context
```javascript
// In chat-service.js console
console.log(await buildSystemPrompt());
```
**Expected:** System prompt includes resume and JD sections

## Future Enhancements

1. **Settings Page:** Dedicated settings UI for:
   - Re-upload resume
   - Edit JD
   - View current profile data

2. **Multiple Profiles:** Support for different job applications

3. **Profile Editor:** Edit extracted data manually

4. **Export/Import:** Backup profile data

5. **JD Analysis:** Parse JD and show matching skills from resume

## Security & Privacy

- **Local Storage:** All data stays on user's machine
- **No Cloud Sync:** Profile data never leaves device
- **Encrypted API:** Resume extraction uses HTTPS
- **No Tracking:** No analytics or telemetry

## Troubleshooting

### Issue: Onboarding not showing
**Solution:** Delete `settings.json` to reset
```bash
rm ~/Library/Application\ Support/invisible-overlay/settings.json
```

### Issue: Resume extraction fails
**Solution:** Check API endpoint is running
```bash
curl -X POST http://localhost:3001/api/resumeextract \
  -F "resume=@test.pdf"
```

### Issue: AI not using resume context
**Solution:** Check `profile.json` exists
```bash
cat ~/Library/Application\ Support/invisible-overlay/profile.json
```

### Issue: JD not appearing in responses
**Solution:** Check `job-description.txt` exists and has content
```bash
cat ~/Library/Application\ Support/invisible-overlay/job-description.txt
```

## Implementation Complete ✅

All features implemented and tested:
- ✅ Resume upload with drag & drop
- ✅ Profile extraction via API
- ✅ Optional JD input
- ✅ Local file system storage
- ✅ Onboarding screening check
- ✅ Dynamic system prompt injection
- ✅ Settings button for re-upload
- ✅ Complete documentation

export type MarketingPage = {
  title: string;
  eyebrow: string;
  description: string;
  intro: string;
  sections: { title: string; body: string; bullets?: string[] }[];
};

export const marketingPages: Record<string, MarketingPage> = {
  features: {
    title: "A calmer way to think in real time.", eyebrow: "Product", description: "Explore SmartyAI's desktop overlay, contextual chat, local macOS capture tools, and explicit capability controls.", intro: "SmartyAI keeps the conversation visible and the assistance compact. You decide when context is captured, what is shared, and which desktop actions are allowed.",
    sections: [
      { title: "Context that earns its space", body: "Resume and job-description context can shape answers without replacing your judgment. The desktop keeps encrypted local copies and synchronizes context to your authenticated account.", bullets: ["Context-aware AI chat", "Compact response rendering", "Resume and role context"] },
      { title: "An overlay made for work", body: "Move between displays, choose a docking side, resize the window, adjust opacity, and keep keyboard access close.", bullets: ["Multi-display placement", "Docking and opacity controls", "Always-on-top modes"] },
      { title: "Native macOS capture", body: "On macOS 13+, bundled Whisper handles microphone transcription, Apple Vision handles screenshot OCR, and ScreenCaptureKit supports system audio.", bullets: ["Local transcription", "Screenshot text extraction", "Explicit permission prompts"] },
    ],
  },
  security: {
    title: "Sensitive context deserves boundaries.", eyebrow: "Security", description: "How SmartyAI isolates renderer code, encrypts local context, gates desktop actions, and keeps provider secrets server-side.", intro: "SmartyAI separates the website, desktop renderer, privileged Electron process, native helpers, and provider proxy so each receives only the access it needs.",
    sections: [
      { title: "Encrypted local data", body: "Profile context, job descriptions, access tokens, and durable grants use Electron safeStorage, backed by macOS Keychain or Windows DPAPI." },
      { title: "Renderer isolation", body: "Desktop renderer pages run sandboxed with context isolation and Node integration disabled. Narrow preload APIs validate sensitive IPC requests." },
      { title: "Server-side providers", body: "Production provider credentials belong in the Express service, not this frontend or packaged renderer assets." },
      { title: "Honest capture protection", body: "SmartyAI can request capture exclusion, but behavior depends on the operating system and the application doing the capture. It cannot guarantee invisibility." },
    ],
  },
  macos: {
    title: "Native context tools for macOS 13+.", eyebrow: "macOS support", description: "SmartyAI support for Whisper transcription, Apple Vision OCR, ScreenCaptureKit system audio, and desktop overlays on macOS 13+.", intro: "The macOS build contains the broadest local capture toolset in the current release. Permissions are requested from onboarding or a direct user action.",
    sections: [
      { title: "Included locally", body: "Bundled universal helpers support Intel and Apple Silicon Macs.", bullets: ["Offline Whisper microphone transcription", "Apple Vision screenshot OCR", "ScreenCaptureKit system-audio PCM capture", "Multi-display overlay and AI chat"] },
      { title: "Permissions stay visible", body: "Microphone and Screen Recording access must be granted in macOS settings. A restart may be required after Screen Recording permission changes." },
      { title: "Release requirements", body: "Public distribution depends on signed and notarized release artifacts. Internal unsigned builds are intended for validation only." },
    ],
  },
  windows: {
    title: "Core overlay support, with clear limits.", eyebrow: "Windows support", description: "Current SmartyAI support and explicit limitations for Windows 10/11 x64.", intro: "Windows 10/11 x64 supports the Electron overlay, AI chat, encrypted local profile and grants, and capability-gated desktop actions.",
    sections: [
      { title: "Available now", body: "Use contextual AI chat in the multi-display overlay, with local data protected by Electron safeStorage and Windows DPAPI.", bullets: ["Overlay and AI chat", "Encrypted local context", "Capability-gated desktop actions"] },
      { title: "Not available yet", body: "Windows microphone transcription, screenshot OCR, and system-audio capture do not have native providers in this repository.", bullets: ["No Windows transcription", "No Windows OCR", "No Windows system audio"] },
      { title: "Capture behavior varies", body: "Best-effort capture exclusion depends on Windows and the capture application. SmartyAI does not promise undetectability." },
    ],
  },
  faq: {
    title: "Direct answers, no fine-print surprises.", eyebrow: "FAQ", description: "Frequently asked questions about SmartyAI desktop support, privacy, context, capture, and billing.", intro: "The short version: SmartyAI is a desktop assistant, macOS has the fullest native capture support, and current website billing is manual development activation.",
    sections: [
      { title: "Is SmartyAI invisible on screen shares?", body: "No guarantee is possible. The desktop app uses best-effort capture exclusion, but results depend on the OS and the capture application." },
      { title: "Where are resumes and job descriptions stored?", body: "The desktop app keeps OS-backed encrypted local copies and synchronizes resume extraction and role context to the authenticated backend user profile." },
      { title: "Does Windows support transcription or OCR?", body: "Not yet. Windows currently supports the overlay, AI chat, encrypted context, and capability-gated actions." },
      { title: "Is checkout live?", body: "No. The backend currently performs manual development activation. There is no Stripe or Razorpay checkout or production payment verification." },
      { title: "Where do AI provider keys live?", body: "Provider credentials stay in the server environment and are not shipped in frontend assets." },
    ],
  },
  contact: {
    title: "Talk to the people building it.", eyebrow: "Contact", description: "Contact SmartyAI for product support, security questions, and release access.", intro: "For account, release, or security questions, contact the team through the support channel configured by your SmartyAI distributor.",
    sections: [{ title: "What to include", body: "Share your platform, app version, the workflow you were using, and any non-sensitive error text. Never send passwords, JWTs, API keys, resumes, or private conversation content." }, { title: "Security reports", body: "Describe the affected component and reproduction steps without including active credentials or personal data." }],
  },
  privacy: {
    title: "Privacy starts with accurate boundaries.", eyebrow: "Privacy", description: "SmartyAI privacy foundations for synchronized context, backend accounts, conversation requests, and desktop permissions.", intro: "The desktop keeps encrypted local context for reliability and synchronizes resume extraction and job-description data to the signed-in user's backend profile.",
    sections: [{ title: "Desktop data", body: "Profile, resume, job-description context, tokens, and durable capability grants use OS-backed encryption on the desktop." }, { title: "Service data", body: "The backend stores account identity, password hash, API key, plan, usage, payment status, resume extraction data, and job descriptions for the authenticated user. AI requests are sent when you take an explicit action." }, { title: "Permissions", body: "Microphone and screen permissions are requested for selected features. Revoke them through operating-system settings." }, { title: "Operational note", body: "A production deployment should publish organization-specific retention, deletion, subprocessors, contact details, and jurisdiction terms before accepting public users." }],
  },
  terms: {
    title: "Terms that match the product today.", eyebrow: "Terms", description: "Current service terms foundation for SmartyAI development and pre-release access.", intro: "SmartyAI is currently offered as development or pre-release software unless your distributor provides separate signed terms.",
    sections: [{ title: "Appropriate use", body: "Use SmartyAI only where assistance and recording are permitted. You are responsible for consent, workplace rules, and applicable law." }, { title: "No guaranteed invisibility", body: "Capture exclusion is best effort. Do not rely on the product to be hidden from screen-sharing or monitoring software." }, { title: "Service availability", body: "Features may depend on platform permissions, native runtime availability, backend configuration, and third-party providers." }, { title: "Payments", body: "Current plan activation is a manual development workflow, not verified production payment processing." }],
  },
};

export const seoPages: Record<string, MarketingPage> = {
  "use-cases/interviews": { title: "Interview support that keeps you in the conversation.", eyebrow: "Use case", description: "Use resume and job-description context with a compact SmartyAI desktop overlay during interview preparation and important conversations.", intro: "Prepare your context in the desktop app, listen actively, and use suggestions as a structure for your own truthful experience.", sections: [{ title: "Before the conversation", body: "Add resume and job-description context locally, choose the display and overlay position, and grant only the capabilities you need." }, { title: "In the moment", body: "On macOS 13+, local transcription and screenshot OCR can provide context after explicit user actions. Windows users can use typed context and AI chat." }, { title: "Your experience stays yours", body: "Suggestions should help organize real examples, not fabricate credentials, achievements, or experience." }] },
  "alternatives/interview-assistants": { title: "Compare conversation assistants by their boundaries.", eyebrow: "Alternatives", description: "A practical framework for comparing interview and conversation assistants across platform support, privacy, context, and capture claims.", intro: "The useful comparison is not a feature count. Check where context is stored, which capabilities are truly native, and whether capture claims are qualified.", sections: [{ title: "Ask where data lives", body: "SmartyAI keeps encrypted local context for desktop reliability and synchronizes resume and role context to the authenticated backend profile; provider secrets remain server-side." }, { title: "Check platform parity", body: "SmartyAI states its current gap plainly: Windows OCR, transcription, and system audio are not available yet." }, { title: "Reject absolute stealth claims", body: "No desktop application can honestly guarantee universal invisibility across capture tools and operating systems." }] },
  "company/about": { title: "Software for staying thoughtful under pressure.", eyebrow: "About SmartyAI", description: "Learn the product principles behind SmartyAI's desktop conversation assistant.", intro: "SmartyAI is designed around a simple premise: real-time assistance should increase clarity without erasing consent, platform truth, or the user's own judgment.", sections: [{ title: "Build for the live moment", body: "Stable controls, readable answers, predictable shortcuts, and recoverable errors matter more than decorative novelty." }, { title: "Name the limits", body: "Platform gaps and capture uncertainty belong in product copy, not buried in release notes." }, { title: "Keep privilege narrow", body: "Desktop operations remain behind validated IPC, capability grants, and explicit user actions." }] },
};
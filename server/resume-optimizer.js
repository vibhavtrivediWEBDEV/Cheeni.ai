const PROMPT_VERSION = 'ats-resume-agent-v1';

function cleanJson(content) {
  return content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
}

function resumeText(resume) {
  return JSON.stringify(resume);
}

function numbers(value) {
  return new Set((value.match(/\d+(?:\.\d+)?/g) || []).map(Number));
}

function normalized(value) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function stringArray(value) {
  return Array.isArray(value) && value.every(item => typeof item === 'string');
}

function validResumeShape(resume) {
  const stringFields = ['name', 'email', 'phone', 'location', 'headline', 'summary'];
  const stringArrayFields = ['skills', 'experience', 'education', 'achievements', 'certifications', 'languages'];
  return stringFields.every(field => typeof resume[field] === 'string') &&
    stringArrayFields.every(field => stringArray(resume[field])) &&
    Array.isArray(resume.projects) && resume.projects.every(project =>
      project && typeof project === 'object' && typeof project.name === 'string' &&
      typeof project.description === 'string' && stringArray(project.technologies) && stringArray(project.links)
    ) &&
    Array.isArray(resume.links) && resume.links.every(link =>
      link && typeof link === 'object' && typeof link.platform === 'string' && typeof link.url === 'string'
    );
}

export function buildResumeOptimizerMessages(resume, jobDescription) {
  return [
    {
      role: 'system',
      content: `You are SmartyAI's dedicated ATS resume optimization agent. Optimize the complete resume for the supplied target job while preserving factual integrity.

Follow this process:
1. Identify the target role, required hard skills, tools, domain terms, qualifications, and responsibilities in the job description.
2. Map each requirement only to evidence already present in the resume.
3. Rewrite the headline and summary for role alignment. Rewrite experience, achievement, and project text as concise action + work + outcome statements where the source supports it.
4. Use exact job-description terminology naturally only when the resume already supports that skill or concept. Do not keyword-stuff.
5. Never invent employers, titles, dates, tools, credentials, scope, metrics, outcomes, or experience. Never create a number that is absent from the source resume.
6. Put unsupported or ambiguous requirements in missingEvidenceQuestions as direct questions for the user. Do not add them to optimizedResume.
7. Preserve the input JSON shape. Do not remove truthful details merely because they are not in the job description.
8. Make substantive improvements. If evidence is too weak for a meaningful rewrite, preserve the original text and explain what input is needed.

Return JSON only with this exact shape:
{"optimizedResume":<complete resume object>,"targetRole":"string","summary":"string","changes":[{"section":"string","before":"string","after":"string","reason":"string","keywordsAddressed":["string"]}],"missingEvidenceQuestions":["string"],"prioritizedKeywords":["string"]}`
    },
    {
      role: 'user',
      content: `SOURCE RESUME (the only allowed source of candidate facts):\n${JSON.stringify(resume)}\n\nTARGET JOB DESCRIPTION:\n${jobDescription.slice(0, 20_000)}`
    }
  ];
}

export function parseResumeOptimizerResponse(content, sourceResume) {
  let parsed;
  try {
    parsed = JSON.parse(cleanJson(content));
  } catch {
    throw new Error('RESUME_AGENT_INVALID_RESPONSE');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !parsed.optimizedResume || typeof parsed.optimizedResume !== 'object') {
    throw new Error('RESUME_AGENT_INVALID_RESPONSE');
  }

  const sourceKeys = Object.keys(sourceResume).sort();
  const optimizedKeys = Object.keys(parsed.optimizedResume).sort();
  if (JSON.stringify(sourceKeys) !== JSON.stringify(optimizedKeys) || !validResumeShape(parsed.optimizedResume)) {
    throw new Error('RESUME_AGENT_INVALID_RESPONSE');
  }

  const sourceNumbers = numbers(resumeText(sourceResume));
  const introducedNumber = [...numbers(resumeText(parsed.optimizedResume))].some(number => !sourceNumbers.has(number));
  if (introducedNumber) throw new Error('RESUME_AGENT_UNSUPPORTED_FACT');
  const sourceSkills = new Set(sourceResume.skills.map(normalized));
  if (parsed.optimizedResume.skills.some(skill => !sourceSkills.has(normalized(skill)))) {
    throw new Error('RESUME_AGENT_UNSUPPORTED_FACT');
  }

  const changes = Array.isArray(parsed.changes) ? parsed.changes.filter(change =>
    change && typeof change.section === 'string' && typeof change.before === 'string' &&
    typeof change.after === 'string' && typeof change.reason === 'string'
  ).map(change => ({
    section: change.section,
    before: change.before,
    after: change.after,
    reason: change.reason,
    keywordsAddressed: Array.isArray(change.keywordsAddressed) ? change.keywordsAddressed.filter(keyword => typeof keyword === 'string') : []
  })) : [];

  if (normalized(resumeText(sourceResume)) === normalized(resumeText(parsed.optimizedResume)) || !changes.some(change => normalized(change.before) !== normalized(change.after))) {
    throw new Error('RESUME_AGENT_NO_MEANINGFUL_CHANGE');
  }

  return {
    optimizedResume: parsed.optimizedResume,
    targetRole: typeof parsed.targetRole === 'string' ? parsed.targetRole.trim() : '',
    summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
    changes,
    missingEvidenceQuestions: Array.isArray(parsed.missingEvidenceQuestions) ? parsed.missingEvidenceQuestions.filter(question => typeof question === 'string') : [],
    prioritizedKeywords: Array.isArray(parsed.prioritizedKeywords) ? parsed.prioritizedKeywords.filter(keyword => typeof keyword === 'string') : [],
    promptVersion: PROMPT_VERSION
  };
}
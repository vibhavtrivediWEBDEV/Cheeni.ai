const PROMPT_VERSION = 'ats-resume-agent-v2';

function parseJson(content) {
  const trimmed = content.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  const embedded = firstBrace >= 0 && lastBrace > firstBrace ? trimmed.slice(firstBrace, lastBrace + 1) : '';
  for (const candidate of [trimmed, fenced, embedded]) {
    if (!candidate) continue;
    try {
      return JSON.parse(candidate);
    } catch {
      // Try the next provider formatting variant.
    }
  }
  throw new Error('RESUME_AGENT_INVALID_RESPONSE');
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

function resumeLinks(resume) {
  return [
    ...resume.links.map(link => link.url),
    ...resume.projects.flatMap(project => project.links)
  ].map(value => value.trim()).sort();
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

export function buildResumeOptimizerMessages(resume, jobDescription, focusField = '') {
  return [
    {
      role: 'system',
      content: `You are SmartyAI's dedicated ATS resume optimization agent. Optimize the complete resume for the supplied target job while preserving factual integrity.

Follow this process:
1. Identify the target role, required hard skills, tools, domain terms, qualifications, and responsibilities in the job description.
2. Map each requirement only to evidence already present in the resume.
3. Optimize for SmartyAI's deterministic ATS model: 45 points for exact job-term matching and prominent placement, 25 for action-led and job-relevant evidence with supported metrics, 15 for standard section completeness, and 15 for parseability and extractable contact details.
4. Use exact job-description terminology naturally only when the resume already supports that skill or concept. Do not keyword-stuff.
5. Never invent employers, titles, dates, tools, credentials, scope, metrics, outcomes, or experience. Never create a number that is absent from the source resume.
6. Put unsupported or ambiguous requirements in missingEvidenceQuestions as direct questions for the user. Do not add them to optimizedResume.
7. Preserve name, email, phone, and location exactly. Once present, their wording or formatting cannot improve this ATS score; never describe cosmetic contact formatting as an ATS gain.
8. Preserve the input JSON shape. Skills may be reordered or formatting-normalized, but every optimized skill must correspond to an existing source skill; never add an unsupported skill. Do not remove truthful details merely because they are not in the job description.
9. Make substantive improvements. If evidence is too weak for a measurable rewrite, preserve the original text and explain what input is needed.
${focusField ? `10. Focus this request on the "${focusField}" field. Change only that field, and make the strongest supported improvement against the scoring model above.` : ''}

Return JSON only with this exact shape:
{"optimizedResume":<complete resume object>,"targetRole":"string","summary":"string","changes":[{"section":"string","before":"string","after":"string","reason":"string","keywordsAddressed":["string"]}],"missingEvidenceQuestions":["string"],"prioritizedKeywords":["string"]}`
    },
    {
      role: 'user',
      content: `SOURCE RESUME (the only allowed source of candidate facts):\n${JSON.stringify(resume)}\n\nTARGET JOB DESCRIPTION:\n${jobDescription.slice(0, 20_000)}`
    }
  ];
}

export function buildResumeOptimizerRepairMessages(resume, jobDescription, rejectedContent, focusField = '') {
  return [
    ...buildResumeOptimizerMessages(resume, jobDescription, focusField),
    { role: 'assistant', content: rejectedContent },
    {
      role: 'user',
      content: `Your response failed validation. Return corrected JSON only, using the exact response shape requested. Include every optimizedResume field from SOURCE RESUME with the same data type. Every numeric value in optimizedResume must already occur in SOURCE RESUME, and every optimized skill must correspond to an existing source skill. Keep substantive, fact-supported wording improvements${focusField ? ` focused on "${focusField}"` : ''}.`
    }
  ];
}

export function parseResumeOptimizerResponse(content, sourceResume) {
  const parsed = parseJson(content);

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
  const identityChanged = ['name', 'email', 'phone', 'location'].some(field => parsed.optimizedResume[field] !== sourceResume[field]);
  const linksChanged = JSON.stringify(resumeLinks(parsed.optimizedResume)) !== JSON.stringify(resumeLinks(sourceResume));
  if (identityChanged || linksChanged) throw new Error('RESUME_AGENT_UNSUPPORTED_FACT');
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
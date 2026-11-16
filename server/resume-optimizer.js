import { readFileSync } from 'node:fs';

const PROMPT_VERSION = 'ats-resume-agent-v3';
const ATS_KEYWORD_TERMS = JSON.parse(readFileSync(new URL('../frontend/src/lib/ats-keywords.json', import.meta.url), 'utf8'));
const HIGH_RISK_CLAIM_TERMS = ['collaboration', 'collaborative', 'cross-functional', 'teamwork'];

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

function containsTerm(text, term) {
  const escaped = term.split(' ').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  return new RegExp(`(?:^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`, 'i').test(text);
}

export function extractResumeJobTerms(jobDescription) {
  const cleanText = String(jobDescription).replace(/```[\s\S]*?```/g, block => block.replace(/```[^\n]*\n?|```/g, ' ')).replace(/!?\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/^\s{0,3}#{1,6}\s*/gm, '').replace(/^\s{0,3}(?:[-+*]|\d+[.)])\s+/gm, '').replace(/^\s{0,3}>\s?/gm, '').replace(/\*{1,3}|_{1,3}|~~|`/g, '').replace(/\s+/g, ' ').trim();
  const occurrences = ATS_KEYWORD_TERMS.flatMap(term => {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(`(?:^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`, 'gi');
    return [...cleanText.matchAll(pattern)].map(match => {
      const offset = match.index || 0;
      const start = offset + match[0].length - term.length;
      return { term, start, end: start + term.length };
    });
  }).sort((left, right) => left.start - right.start || right.end - left.end);
  return occurrences.filter((occurrence, index) => !occurrences.some((candidate, candidateIndex) =>
    candidateIndex !== index && candidate.start <= occurrence.start && candidate.end >= occurrence.end &&
    (candidate.start < occurrence.start || candidate.end > occurrence.end)
  )).map(({ term }) => term);
}

function displayJobTerm(term, jobDescription) {
  const escaped = term.split(' ').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  return String(jobDescription).match(new RegExp(`(?:^|[^a-z0-9])(${escaped})(?=$|[^a-z0-9])`, 'i'))?.[1] || term;
}

export function buildMissingEvidenceQuestions(resume, jobDescription, answeredTerms = []) {
  const resumeTextValue = resumeText(resume);
  return extractResumeJobTerms(jobDescription)
    .filter(term => !containsTerm(resumeTextValue, term) && !answeredTerms.includes(term))
    .slice(0, 4)
    .map(term => {
      const label = displayJobTerm(term, jobDescription);
      return `JD asks for ${label}. Have you used ${label}? Where/how?`;
    });
}

export function buildUnchangedSummaryReview(resume, jobDescription, evidence = {}) {
  const sourceTerms = extractResumeJobTerms(resumeText(resume));
  const verifiedTerms = Array.isArray(evidence.confirmedTerms) ? evidence.confirmedTerms : [];
  const jobTerms = extractResumeJobTerms(jobDescription);
  return {
    optimizedResume: resume,
    revisedText: resume.summary,
    addedTerms: [],
    skippedTerms: jobTerms.filter(term => !sourceTerms.includes(term)).map(term => displayJobTerm(term, jobDescription)),
    verifiedTerms: verifiedTerms.map(term => displayJobTerm(term, jobDescription)),
    changeNotes: 'No changes were applied because the generated wording included details that could not be verified.',
    targetRole: '',
    summary: 'No changes were applied because the generated wording included details that could not be verified.',
    changes: [],
    missingEvidenceQuestions: buildMissingEvidenceQuestions(resume, jobDescription, Array.isArray(evidence.answeredTerms) ? evidence.answeredTerms : []),
    prioritizedKeywords: [],
    promptVersion: PROMPT_VERSION
  };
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

export function buildResumeOptimizerMessages(resume, jobDescription, focusField = '', evidence = {}, targetLine = '') {
  const confirmedEvidence = ['what', 'how', 'result']
    .map(key => [key, typeof evidence[key] === 'string' ? evidence[key].trim() : ''])
    .filter(([, value]) => value)
    .map(([key, value]) => `${key.toUpperCase()}: ${value}`)
    .join('\n');
  return [
    {
      role: 'system',
      content: `You are SmartyAI's dedicated ATS resume optimization agent. Optimize the resume for the target role without inventing candidate facts.

1. Map job requirements only to evidence in the resume or explicitly candidate-confirmed evidence.
2. Never invent employers, titles, dates, tools, credentials, scope, metrics, outcomes, or experience.
3. Preserve the candidate's existing resume structure, bullet markers, line style, and voice. Never turn paragraphs into bullets or bullets into paragraphs.
4. Keep identity and links exactly unchanged. Never add unsupported skills.
5. If evidence is insufficient, leave the source text unchanged and return direct questions in missingEvidenceQuestions. A question-only result is valid; changes may be empty.
${confirmedEvidence ? `The candidate explicitly confirmed these facts. Use only these exact details; do not infer any further metrics, scope, tools, or outcomes:\n${confirmedEvidence}` : ''}
${focusField ? `Focus on the "${focusField}" field.` : ''}
${targetLine ? `Review only this exact experience line: ${JSON.stringify(targetLine)}. If evidence is insufficient, leave it exactly unchanged and ask direct questions. If evidence is sufficient, change only this one line and preserve its bullet marker and style. Do not change any other field or line.` : ''}
${evidence.targetField === 'summary' ? `This is a Summary-only revision. Preserve every other resume field and all existing supported skills/experience. Do not add JD terms unless explicitly confirmed above. For each confirmed JD term whose evidence is relevant to the existing summary, produce an actual revised summary that incorporates that term and its supplied evidence naturally; do not return the unchanged summary merely because other questions remain. Never infer beyond the supplied evidence. If a confirmed term cannot truthfully fit the summary, leave it out and explain why in changeNotes. Ask at most four questions, each in the exact form "JD asks for <term>. Have you used <term>? Where/how?" Only ask about terms absent from the source resume and not already answered.` : ''}

Return JSON only with this exact shape:
{"optimizedResume":<complete resume object>,"revisedText":"string","addedTerms":["string"],"skippedTerms":["string"],"changeNotes":"string","targetRole":"string","summary":"string","changes":[{"section":"string","before":"string","after":"string","reason":"string","keywordsAddressed":["string"]}],"missingEvidenceQuestions":["string"],"prioritizedKeywords":["string"]}`
    },
    {
      role: 'user',
      content: `SOURCE RESUME (the only allowed source of candidate facts unless explicitly confirmed below):\n${JSON.stringify(resume)}\n\n${confirmedEvidence ? `CANDIDATE-CONFIRMED ADDITIONAL EVIDENCE:\n${confirmedEvidence}\n\n` : ''}TARGET JOB DESCRIPTION:\n${jobDescription.slice(0, 20_000)}`
    }
  ];
}

export function buildResumeOptimizerRepairMessages(resume, jobDescription, rejectedContent, focusField = '', evidence = {}, targetLine = '') {
  return [
    ...buildResumeOptimizerMessages(resume, jobDescription, focusField, evidence, targetLine),
    { role: 'assistant', content: rejectedContent },
    {
      role: 'user',
      content: `Your response failed validation. Return corrected JSON only and keep the exact source shape. Numbers and skills may only come from SOURCE RESUME or CANDIDATE-CONFIRMED ADDITIONAL EVIDENCE. Preserve structure and formatting.${targetLine ? ` Change only the selected experience line ${JSON.stringify(targetLine)}.` : ''}`
    }
  ];
}

export function parseResumeOptimizerResponse(content, sourceResume, evidence = {}, targetLine = '', targetLineIndex = -1) {
  const parsed = parseJson(content);

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || !parsed.optimizedResume || typeof parsed.optimizedResume !== 'object') {
    throw new Error('RESUME_AGENT_INVALID_RESPONSE');
  }

  const sourceKeys = Object.keys(sourceResume).sort();
  const optimizedKeys = Object.keys(parsed.optimizedResume).sort();
  if (JSON.stringify(sourceKeys) !== JSON.stringify(optimizedKeys) || !validResumeShape(parsed.optimizedResume)) {
    throw new Error('RESUME_AGENT_INVALID_RESPONSE');
  }

  const evidenceText = ['what', 'how', 'result'].map(key => typeof evidence[key] === 'string' ? evidence[key] : '').join(' ');
  const allowedNumbers = new Set([...numbers(resumeText(sourceResume)), ...numbers(evidenceText)]);
  const introducedNumber = [...numbers(resumeText(parsed.optimizedResume))].some(number => !allowedNumbers.has(number));
  if (introducedNumber) throw new Error('RESUME_AGENT_UNSUPPORTED_FACT');
  const identityChanged = ['name', 'email', 'phone', 'location'].some(field => parsed.optimizedResume[field] !== sourceResume[field]);
  const linksChanged = JSON.stringify(resumeLinks(parsed.optimizedResume)) !== JSON.stringify(resumeLinks(sourceResume));
  if (identityChanged || linksChanged) throw new Error('RESUME_AGENT_UNSUPPORTED_FACT');
  const sourceSkills = new Set(sourceResume.skills.map(normalized));
  const confirmedEvidence = normalized(evidenceText);
  if (parsed.optimizedResume.skills.some(skill => !sourceSkills.has(normalized(skill)) && !confirmedEvidence.includes(normalized(skill)))) {
    throw new Error('RESUME_AGENT_UNSUPPORTED_FACT');
  }

  const sourceText = resumeText(sourceResume);
  const optimizedText = resumeText(parsed.optimizedResume);
  const confirmedTerms = Array.isArray(evidence.confirmedTerms) ? evidence.confirmedTerms : [];
  const jobTerms = extractResumeJobTerms(evidence.jobDescription || '');
  const sourceTerms = extractResumeJobTerms(sourceText);
  const optimizedTerms = extractResumeJobTerms(optimizedText);
  const removedTerms = sourceTerms.filter(term => !optimizedTerms.includes(term));
  const unverifiedTerms = jobTerms.filter(term => !sourceTerms.includes(term) && optimizedTerms.includes(term) && !confirmedTerms.includes(term));
  const sourceClaims = HIGH_RISK_CLAIM_TERMS.filter(term => containsTerm(sourceText, term));
  const unverifiedClaims = HIGH_RISK_CLAIM_TERMS.filter(term => containsTerm(evidence.jobDescription || '', term) && !sourceClaims.includes(term) && containsTerm(optimizedText, term) && !containsTerm(evidenceText, term));
  if (removedTerms.length || unverifiedTerms.length || unverifiedClaims.length) throw new Error('RESUME_AGENT_UNSUPPORTED_FACT');
  if (evidence.targetField && Object.keys(sourceResume).some(key => key !== evidence.targetField && JSON.stringify(parsed.optimizedResume[key]) !== JSON.stringify(sourceResume[key]))) {
    throw new Error('RESUME_AGENT_INVALID_RESPONSE');
  }

  if (targetLine) {
    const targetIndex = targetLineIndex >= 0 ? targetLineIndex : sourceResume.experience.indexOf(targetLine);
    const changedOutsideTarget = targetIndex < 0 || targetIndex >= sourceResume.experience.length || sourceResume.experience[targetIndex] !== targetLine ||
      Object.keys(sourceResume).some(key => key !== 'experience' && JSON.stringify(parsed.optimizedResume[key]) !== JSON.stringify(sourceResume[key])) ||
      parsed.optimizedResume.experience.length !== sourceResume.experience.length ||
      parsed.optimizedResume.experience.some((line, index) => index !== targetIndex && line !== sourceResume.experience[index]);
    if (changedOutsideTarget) throw new Error('RESUME_AGENT_INVALID_RESPONSE');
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

  const missingEvidenceQuestions = Array.isArray(parsed.missingEvidenceQuestions) ? parsed.missingEvidenceQuestions.filter(question => typeof question === 'string').slice(0, 4) : [];
  const hasMeaningfulChange = changes.some(change => normalized(change.before) !== normalized(change.after));
  if ((!hasMeaningfulChange || normalized(resumeText(sourceResume)) === normalized(resumeText(parsed.optimizedResume))) && !missingEvidenceQuestions.length) {
    throw new Error('RESUME_AGENT_NO_MEANINGFUL_CHANGE');
  }

  const addedTerms = jobTerms.filter(term => !sourceTerms.includes(term) && optimizedTerms.includes(term) && confirmedTerms.some(confirmed => normalized(confirmed) === normalized(term))).map(term => displayJobTerm(term, evidence.jobDescription || ''));
  const skippedTerms = jobTerms.filter(term => !sourceTerms.includes(term) && !addedTerms.some(added => normalized(added) === normalized(term))).map(term => displayJobTerm(term, evidence.jobDescription || ''));
  const reportedQuestions = evidence.targetField === 'summary'
    ? buildMissingEvidenceQuestions(sourceResume, evidence.jobDescription || '', Array.isArray(evidence.answeredTerms) ? evidence.answeredTerms : [])
    : missingEvidenceQuestions;
  return {
    optimizedResume: parsed.optimizedResume,
    revisedText: typeof parsed.revisedText === 'string' ? parsed.revisedText : parsed.optimizedResume.summary,
    addedTerms,
    skippedTerms,
    verifiedTerms: confirmedTerms.map(term => displayJobTerm(term, evidence.jobDescription || '')),
    changeNotes: typeof parsed.changeNotes === 'string' ? parsed.changeNotes : typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
    targetRole: typeof parsed.targetRole === 'string' ? parsed.targetRole.trim() : '',
    summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
    changes,
    missingEvidenceQuestions: reportedQuestions,
    prioritizedKeywords: Array.isArray(parsed.prioritizedKeywords) ? parsed.prioritizedKeywords.filter(keyword => typeof keyword === 'string') : [],
    promptVersion: PROMPT_VERSION
  };
}
const HALLUCINATION_PATTERNS = [
  /^thank you(?: for watching)?[.!?]*$/i,
  /^thanks(?: for watching)?[.!?]*$/i,
  /^(?:you|bye|okay|ok|yes|yeah|yep|right|correct|sure|alright|fine|mm[ -]?hmm|hmm+|uh+|um+|aha|got it)[.!?]*$/i,
  /^\[.*\]$/,
  /^\(.*\)$/,
  /^subscribe[.!?]*$/i
];

function evaluateTranscript(text) {
  const normalizedText = String(text || '').trim();
  const reasons = [];

  if (!normalizedText) reasons.push('empty');
  if (normalizedText && /^[.\s!?,'"-]+$/.test(normalizedText)) reasons.push('punctuation_only');
  if (HALLUCINATION_PATTERNS.some(pattern => pattern.test(normalizedText))) reasons.push('hallucination');

  return { ok: reasons.length === 0, reasons, text: normalizedText };
}

module.exports = { evaluateTranscript, HALLUCINATION_PATTERNS };
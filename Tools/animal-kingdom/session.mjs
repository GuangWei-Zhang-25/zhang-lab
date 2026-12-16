export const SESSION_STORAGE_KEY = 'animal-kingdom.grading-session.v1';

export function normalizeAnnotatorName(value) {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f]/u.test(value)) {
    throw new Error('Enter your name using letters, spaces, or punctuation.');
  }
  const name = value.trim().replace(/\s+/gu, ' ');
  if (!name) throw new Error('Enter your name before starting a grading session.');
  if ([...name].length > 100) throw new Error('Use a name of 100 characters or fewer.');
  return name;
}

export function validatePortalUrl(value) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('The grading portal is not connected yet.');
  }
  let url;
  try { url = new URL(value); }
  catch { throw new Error('The grading portal address is not valid.'); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('The grading portal must use a web address without embedded credentials.');
  }
  return url;
}

export function createGradingSession(annotator, { now = new Date(), randomUUID = () => globalThis.crypto.randomUUID() } = {}) {
  return Object.freeze({
    schema_version: 1,
    project: 'animal-kingdom',
    annotator: normalizeAnnotatorName(annotator),
    session_id: randomUUID(),
    session_started_at: now.toISOString(),
  });
}

export function buildPortalUrl(portalUrl, session) {
  const url = validatePortalUrl(portalUrl);
  url.searchParams.set('project', session.project);
  url.searchParams.set('annotator', session.annotator);
  url.searchParams.set('session_id', session.session_id);
  url.searchParams.set('session_started_at', session.session_started_at);
  return url.href;
}

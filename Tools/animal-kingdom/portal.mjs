import { portalConfig } from './portal-config.mjs';
import { SESSION_STORAGE_KEY, normalizeAnnotatorName, validatePortalUrl, createGradingSession, buildPortalUrl } from './session.mjs';

const form = document.getElementById('annotator-form');
const nameInput = document.getElementById('annotator-name');
const startButton = document.getElementById('start-grading');
const status = document.getElementById('portal-status');
const comingSoon = 'Grading portal coming soon. The launch link will be added here when it is ready.';
let connected = false;

// A previous session never signs someone in or skips name confirmation.
nameInput.value = portalConfig.defaultAnnotator;
try {
  validatePortalUrl(portalConfig.portalUrl);
  connected = true;
  startButton.disabled = false;
  status.textContent = 'Confirm your name to start a new grading session.';
} catch {
  startButton.disabled = true;
  status.textContent = comingSoon;
}

nameInput.addEventListener('input', () => nameInput.setCustomValidity(''));
window.addEventListener('pageshow', event => {
  startButton.disabled = !connected;
  if (event.persisted) {
    nameInput.value = portalConfig.defaultAnnotator;
    nameInput.setCustomValidity('');
    status.textContent = connected ? 'Confirm your name to start a new grading session.' : comingSoon;
  }
});

form.addEventListener('submit', event => {
  event.preventDefault();
  if (!connected) {
    status.textContent = comingSoon;
    return;
  }
  let session;
  try {
    nameInput.value = normalizeAnnotatorName(nameInput.value);
    session = createGradingSession(nameInput.value);
  } catch (error) {
    nameInput.setCustomValidity(error.message);
    nameInput.reportValidity();
    return;
  }
  const destination = buildPortalUrl(portalConfig.portalUrl, session);
  try {
    // Retain the handoff record for this tab; grading records belong to the
    // receiving portal and must include these same session fields.
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch {
    status.textContent = 'Your browser could not save this session. Allow site storage, then try again.';
    return;
  }
  startButton.disabled = true;
  status.textContent = `Opening a grading session for ${session.annotator}…`;
  window.location.assign(destination);
});

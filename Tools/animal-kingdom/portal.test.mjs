import test from 'node:test';
import assert from 'node:assert/strict';

test('unconnected portal neither launches nor records a session, and resets a cached page', async () => {
  const handlers = new Map();
  const windowHandlers = new Map();
  const input = { value: 'Previous Reviewer', validity: '', setCustomValidity(value) { this.validity = value; } };
  const button = { disabled: false };
  const status = { textContent: '' };
  const form = { addEventListener(type, handler) { handlers.set(type, handler); } };
  input.addEventListener = (type, handler) => handlers.set(`name:${type}`, handler);
  const elements = { 'annotator-form': form, 'annotator-name': input, 'start-grading': button, 'portal-status': status };
  let navigationCount = 0;
  let storageCount = 0;
  const originals = new Map(['document', 'window', 'sessionStorage'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  try {
    Object.defineProperty(globalThis, 'document', { configurable: true, value: { getElementById: id => elements[id] } });
    Object.defineProperty(globalThis, 'window', { configurable: true, value: {
      addEventListener: (type, handler) => windowHandlers.set(type, handler),
      location: { assign() { navigationCount += 1; } },
    } });
    Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
      setItem() { storageCount += 1; },
      getItem() { throw new Error('Old identities must not be restored'); },
    } });
    await import('./portal.mjs');
    assert.equal(input.value, 'Siara Shah');
    assert.equal(button.disabled, true);
    assert.match(status.textContent, /coming soon/i);
    let prevented = false;
    handlers.get('submit')({ preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(navigationCount, 0);
    assert.equal(storageCount, 0);
    input.value = 'Previous Reviewer';
    input.validity = 'Stale error';
    status.textContent = 'Opening a grading session…';
    windowHandlers.get('pageshow')({ persisted: true });
    assert.equal(input.value, 'Siara Shah');
    assert.equal(input.validity, '');
    assert.equal(button.disabled, true);
    assert.match(status.textContent, /coming soon/i);
  } finally {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});

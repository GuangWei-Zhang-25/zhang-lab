import test from 'node:test';
import assert from 'node:assert/strict';
import { portalConfig } from './portal-config.mjs';
import { SESSION_STORAGE_KEY } from './session.mjs';

test('opens the configured hub without unsupported identity parameters and confirms each visit', async () => {
  const handlers = new Map();
  const windowHandlers = new Map();
  const input = {
    value: 'Previous Reviewer', validity: '',
    setCustomValidity(value) { this.validity = value; },
    reportValidity() {},
    addEventListener(type, handler) { handlers.set(`name:${type}`, handler); },
  };
  const button = { disabled: true };
  const status = { textContent: '' };
  const form = { addEventListener(type, handler) { handlers.set(type, handler); } };
  const elements = { 'annotator-form': form, 'annotator-name': input, 'start-grading': button, 'portal-status': status };
  const destinations = [];
  const records = [];
  let storageBlocked = false;
  const originals = new Map(['document', 'window', 'sessionStorage'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  try {
    Object.defineProperty(globalThis, 'document', { configurable: true, value: { getElementById: id => elements[id] } });
    Object.defineProperty(globalThis, 'window', { configurable: true, value: {
      addEventListener: (type, handler) => windowHandlers.set(type, handler),
      location: { assign(url) { destinations.push(url); } },
    } });
    Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, value: {
      setItem(key, value) {
        if (storageBlocked) throw new Error('Storage blocked');
        assert.equal(key, SESSION_STORAGE_KEY);
        records.push(JSON.parse(value));
      },
      getItem() { throw new Error('Old identities must not be restored'); },
    } });
    await import('./portal.mjs');
    assert.equal(portalConfig.portalUrl, 'http://172.31.149.142:8888/');
    assert.equal(portalConfig.supportsSessionHandoff, false);
    assert.equal(input.value, '');
    assert.equal(button.disabled, false);
    assert.match(status.textContent, /VCU network/);
    assert.match(status.textContent, /own study account/);
    const submit = () => {
      let prevented = false;
      handlers.get('submit')({ preventDefault() { prevented = true; } });
      assert.equal(prevented, true);
    };

    input.value = '   ';
    submit();
    assert.match(input.validity, /Enter your name/);
    assert.equal(destinations.length, 0);
    assert.equal(records.length, 0);

    input.value = '  Reviewer   One  ';
    handlers.get('name:input')();
    assert.equal(input.validity, '');
    submit();
    assert.equal(records[0].annotator, 'Reviewer One');
    assert.equal(records[0].project, 'animal-kingdom');
    assert.equal(button.disabled, true);
    assert.deepEqual(destinations, ['http://172.31.149.142:8888/']);

    input.value = 'Previous Reviewer';
    input.validity = 'Stale error';
    windowHandlers.get('pageshow')({ persisted: true });
    assert.equal(input.value, '');
    assert.equal(input.validity, '');
    assert.equal(button.disabled, false);
    assert.match(status.textContent, /own study account/);
    submit();
    assert.match(input.validity, /Enter your name/);
    assert.equal(destinations.length, 1);
    assert.equal(records.length, 1);
    input.value = 'Reviewer Two';
    handlers.get('name:input')();
    submit();
    assert.equal(records[1].annotator, 'Reviewer Two');
    assert.notEqual(records[0].session_id, records[1].session_id);
    assert.deepEqual(destinations, [portalConfig.portalUrl, portalConfig.portalUrl]);

    windowHandlers.get('pageshow')({ persisted: true });
    assert.equal(input.value, '');
    input.value = 'Reviewer One';
    handlers.get('name:input')();
    storageBlocked = true;
    submit();
    assert.match(status.textContent, /could not save this session/);
    assert.equal(destinations.length, 2);
    assert.equal(records.length, 2);
    assert.equal(button.disabled, false);
  } finally {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});

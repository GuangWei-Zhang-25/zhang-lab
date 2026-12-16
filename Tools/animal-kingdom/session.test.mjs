import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { normalizeAnnotatorName, validatePortalUrl, createGradingSession, buildPortalUrl } from './session.mjs';

test('keeps real names and normalizes surrounding/repeated spaces', () => {
  assert.equal(normalizeAnnotatorName('  Siara   Shah  '), 'Siara Shah');
  assert.equal(normalizeAnnotatorName('Zoë O’Neil-张'), 'Zoë O’Neil-张');
});

test('requires a valid name for each session', () => {
  for (const name of ['', '   ', undefined, 'x'.repeat(101), 'Name\u0000Other']) {
    assert.throws(() => createGradingSession(name));
  }
});

test('new sessions preserve each annotator and have independent identifiers', () => {
  const first = createGradingSession('Siara Shah', { randomUUID });
  const second = createGradingSession('Another Reviewer', { randomUUID });
  const third = createGradingSession('Siara Shah', { randomUUID });
  assert.equal(first.annotator, 'Siara Shah');
  assert.equal(second.annotator, 'Another Reviewer');
  assert.equal(first.project, 'animal-kingdom');
  assert.equal(new Set([first.session_id, second.session_id, third.session_id]).size, 3);
  assert.ok(Number.isFinite(Date.parse(first.session_started_at)));
});

test('handoff encodes attribution without injecting or losing query parameters', () => {
  const session = createGradingSession('Siara & Shah', {
    now: new Date('2026-12-16T16:00:00Z'), randomUUID: () => 'test-session',
  });
  const url = new URL(buildPortalUrl('https://example.test/grade?view=video&annotator=Old#review', session));
  assert.equal(url.searchParams.get('view'), 'video');
  assert.deepEqual(url.searchParams.getAll('annotator'), ['Siara & Shah']);
  assert.equal(url.searchParams.get('project'), 'animal-kingdom');
  assert.equal(url.searchParams.get('session_id'), 'test-session');
  assert.equal(url.searchParams.get('session_started_at'), '2026-12-16T16:00:00.000Z');
  assert.equal(url.hash, '#review');
});

test('rejects missing, non-web, relative, and credential-bearing destinations', () => {
  for (const url of ['', undefined, '/grade', 'javascript:alert(1)', 'data:text/html,test', 'file:///grade', 'https://name:secret@example.test/grade']) {
    assert.throws(() => validatePortalUrl(url));
  }
  assert.equal(validatePortalUrl('http://192.0.2.1:8000/grade').hostname, '192.0.2.1');
});

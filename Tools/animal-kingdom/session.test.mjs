import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { normalizeAnnotatorName, validatePortalUrl, createGradingSession, buildPortalUrl } from './session.mjs';

test('keeps real names and normalizes surrounding/repeated spaces', () => {
  assert.equal(normalizeAnnotatorName('  Reviewer   One  '), 'Reviewer One');
  assert.equal(normalizeAnnotatorName('Zoë O’Neil-张'), 'Zoë O’Neil-张');
});

test('requires a valid name for each session', () => {
  for (const name of ['', '   ', undefined, 'x'.repeat(101), 'Name\u0000Other']) {
    assert.throws(() => createGradingSession(name));
  }
});

test('new sessions preserve each annotator and have independent identifiers', () => {
  const first = createGradingSession('Reviewer One', { randomUUID });
  const second = createGradingSession('Reviewer Two', { randomUUID });
  const third = createGradingSession('Reviewer One', { randomUUID });
  assert.equal(first.annotator, 'Reviewer One');
  assert.equal(second.annotator, 'Reviewer Two');
  assert.equal(first.project, 'animal-kingdom');
  assert.equal(new Set([first.session_id, second.session_id, third.session_id]).size, 3);
  assert.ok(Number.isFinite(Date.parse(first.session_started_at)));
});

test('handoff encodes attribution without injecting or losing query parameters', () => {
  const session = createGradingSession('Reviewer & One', {
    now: new Date('2026-12-16T16:00:00Z'), randomUUID: () => 'test-session',
  });
  const url = new URL(buildPortalUrl('https://example.test/grade?view=video&annotator=Old#review', session));
  assert.equal(url.searchParams.get('view'), 'video');
  assert.deepEqual(url.searchParams.getAll('annotator'), ['Reviewer & One']);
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

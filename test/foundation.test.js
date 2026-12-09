import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import app from '../server.js';
import { readSaves, SAVE_KEY, writeSaves } from '../public/js/saves.js';

test('serves the homepage, artwork and health API with explicit error responses', async (t) => {
  const server = app.listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;

  const home = await fetch(origin);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /BUILD YOUR <em>LEGACY\./);

  for (const [path, type] of [
    ['/assets/arena.jpg', 'image/jpeg'],
    ['/styles.css', 'text/css'],
    ['/js/home.js', 'text/javascript'],
  ]) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200);
    assert.ok(response.headers.get('content-type').startsWith(type));
    assert.ok((await response.arrayBuffer()).byteLength > 0);
  }

  const health = await fetch(origin + '/api/health');
  assert.equal(health.status, 200);
  assert.deepEqual(await health.json(), { status: 'ok' });

  for (const [path, status, method] of [
    ['/api/health?unknown=1', 400, 'GET'],
    ['/api/health', 405, 'POST'],
    ['/api/missing', 404, 'GET'],
    ['/missing', 404, 'GET'],
  ]) {
    const response = await fetch(origin + path, { method });
    assert.equal(response.status, status);
    assert.ok(await response.text());
  }
});

test('reads empty storage and persists and orders valid save records', () => {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  assert.deepEqual(readSaves(storage), []);

  const first = { id: '1', name: 'First', mode: 'mycareer', updatedAt: '2026-12-08T00:00:00Z', state: {} };
  const second = { ...first, id: '2', updatedAt: '2026-12-09T00:00:00Z' };
  writeSaves(storage, [first, second]);
  assert.deepEqual(readSaves(storage), [second, first]);

  assert.throws(() => writeSaves(storage, [first, first]), /Invalid save collection/);
  assert.deepEqual(readSaves(storage), [second, first]);
  values.set(SAVE_KEY, '{');
  assert.throws(() => readSaves(storage), SyntaxError);
  values.set(SAVE_KEY, '{"version":2,"saves":[]}');
  assert.throws(() => readSaves(storage), /Unsupported save format/);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {parseApiJsonResponse} from './safeFetchJson.ts';

test('parseApiJsonResponse parses valid JSON response cleanly', async () => {
  const res = new Response(JSON.stringify({ok: true, videoTitle: 'Test'}), {
    status: 200,
    headers: {'Content-Type': 'application/json'},
  });
  const data = await parseApiJsonResponse<{ok: boolean; videoTitle: string}>(
    res,
    'Hata',
  );
  assert.equal(data.ok, true);
  assert.equal(data.videoTitle, 'Test');
});

test('parseApiJsonResponse throws readable Turkish error when server returns <!doctype html>', async () => {
  const res = new Response('<!doctype html><html><body>502 Bad Gateway</body></html>', {
    status: 502,
    headers: {'Content-Type': 'text/html'},
  });
  await assert.rejects(
    () => parseApiJsonResponse(res, 'Senaryo üretilemedi.'),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.ok(!err.message.includes('Unexpected token'));
      assert.match(err.message, /HTTP 502/);
      return true;
    },
  );
});

test('parseApiJsonResponse handles SPA HTML fallback with 200 status without Unexpected token', async () => {
  const res = new Response('<!doctype html><html><div id="root"></div></html>', {
    status: 200,
    headers: {'Content-Type': 'text/html'},
  });
  await assert.rejects(
    () => parseApiJsonResponse(res, 'Canlı gündem alınamadı.'),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.ok(!err.message.includes('Unexpected token'));
      assert.match(err.message, /HTTP 200/);
      return true;
    },
  );
});

test('parseApiJsonResponse handles JSON error payload on non-2xx responses', async () => {
  const res = new Response(
    JSON.stringify({error: 'Model geçici olarak yoğun.'}),
    {
      status: 503,
      headers: {'Content-Type': 'application/json'},
    },
  );
  const data = await parseApiJsonResponse<{error?: string}>(
    res,
    'Senaryo üretilemedi.',
  );
  assert.equal(data.error, 'Model geçici olarak yoğun.');
});

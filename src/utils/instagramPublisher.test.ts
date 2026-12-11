import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_INSTAGRAM_CAPTION_CHARS,
  decodeAndValidateCarouselJpegs,
  isTrustedOAuthOrigin,
  isValidStagedMediaFilename,
  normalizeInstagramCaption,
  parseMetaGraphError,
} from './instagramPublisher';
import {
  consumeOAuthState,
  createOAuthState,
  deleteOAuthSession,
  getOAuthSession,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveOAuthSession,
  updateSelectedInstagramAccount,
} from '../../server/oauthHelpers';

test('isValidStagedMediaFilename accepts 48-hex jpg/mp4 and blocks traversal', () => {
  const validHex = 'a'.repeat(48);
  assert.equal(isValidStagedMediaFilename(`${validHex}.jpg`), true);
  assert.equal(isValidStagedMediaFilename(`${validHex}.mp4`), true);
  assert.equal(isValidStagedMediaFilename(`${validHex}.png`), false);
  assert.equal(isValidStagedMediaFilename(`../${validHex}.jpg`), false);
  assert.equal(isValidStagedMediaFilename('short.jpg'), false);
  assert.equal(isValidStagedMediaFilename(`${'A'.repeat(48)}.mp4`), false);
});

test('isTrustedOAuthOrigin enforces exact origin match without wildcards', () => {
  const expected = 'https://ais-dev-example.europe-west2.run.app';
  assert.equal(isTrustedOAuthOrigin(expected, expected), true);
  assert.equal(
    isTrustedOAuthOrigin('https://evil.europe-west2.run.app', expected),
    false,
  );
  assert.equal(isTrustedOAuthOrigin('http://localhost:3000', expected), false);
});

test('normalizeInstagramCaption combines caption & hashtags and enforces 2200 char & 5 hashtag caps', () => {
  const manyTags = Array.from({length: 12}, (_, i) => `#etiket${i + 1}`).join(' ');
  const combined = normalizeInstagramCaption('Kintsugi üzerine kısa not.', manyTags);
  const tagMatches = combined.match(/#\S+/g) ?? [];
  assert.equal(tagMatches.length, 5);

  const brandStripped = normalizeInstagramCaption(
    'Not.',
    '#zamansizi #zamansiz #felsefe #kişiselgelişim',
  );
  assert.ok(!brandStripped.includes('#zamansizi'));
  assert.ok(brandStripped.includes('#felsefe'));

  const hugeCaption = 'kelime '.repeat(500);
  const clamped = normalizeInstagramCaption(hugeCaption, '#felsefe');
  assert.ok(clamped.length <= MAX_INSTAGRAM_CAPTION_CHARS);
  assert.ok(clamped.endsWith('…'));
});

test('decodeAndValidateCarouselJpegs verifies JPEG SOI header and slide bounds', () => {
  const fakeJpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
  const validDataUrl = `data:image/jpeg;base64,${fakeJpegBytes.toString('base64')}`;

  const okResult = decodeAndValidateCarouselJpegs([validDataUrl, validDataUrl]);
  assert.equal(okResult.ok, true);
  if (okResult.ok) {
    assert.equal(okResult.buffers.length, 2);
  }

  const tooFew = decodeAndValidateCarouselJpegs([validDataUrl]);
  assert.equal(tooFew.ok, false);

  const badMagic = `data:image/jpeg;base64,${Buffer.from('PNG_NOT_JPEG').toString('base64')}`;
  const badResult = decodeAndValidateCarouselJpegs([validDataUrl, badMagic]);
  assert.equal(badResult.ok, false);
});

test('parseMetaGraphError translates expired token and media fetch failures into Turkish guidance', () => {
  assert.match(
    parseMetaGraphError({error: {code: 190, message: 'Session has expired'}}),
    /süresi dolmuş/i,
  );
  assert.match(
    parseMetaGraphError({error: {code: 9004, message: 'Media download has failed'}}),
    /Shared App URL/i,
  );
});

test('OAuth state is browser-bound, single-use, and session store supports account switching', () => {
  const {state, nonce} = createOAuthState();
  // Wrong nonce fails AND consumes state so replay is impossible
  assert.equal(consumeOAuthState(state, 'wrong-nonce'), false);
  assert.equal(consumeOAuthState(state, nonce), false);

  const valid = createOAuthState();
  assert.equal(consumeOAuthState(valid.state, valid.nonce), true);
  // Single-use: second call fails
  assert.equal(consumeOAuthState(valid.state, valid.nonce), false);

  const sid = 'test-session-id-123';
  saveOAuthSession(sid, {
    accessToken: 'secret-token',
    accounts: [
      {
        igUserId: 'ig-1',
        username: 'zamansiz.i',
        name: "Zamansız'ı",
        pageId: 'page-1',
        pageName: 'Zamansız Page',
      },
      {
        igUserId: 'ig-2',
        username: 'ikinci.hesap',
        name: 'İkinci Hesap',
        pageId: 'page-2',
        pageName: 'İkinci Page',
      },
    ],
    selectedAccountId: 'ig-1',
  });
  assert.equal(getOAuthSession(sid)?.selectedAccountId, 'ig-1');
  assert.equal(updateSelectedInstagramAccount(sid, 'ig-2'), true);
  assert.equal(updateSelectedInstagramAccount(sid, 'ig-unknown'), false);
  assert.equal(getOAuthSession(sid)?.selectedAccountId, 'ig-2');
  deleteOAuthSession(sid);
  assert.equal(getOAuthSession(sid), null);

  // Origin check and safe HTML escaping
  const prevAppUrl = process.env['APP_URL'];
  process.env['APP_URL'] = 'https://ais-dev-demo.europe-west2.run.app/';
  assert.equal(
    isAllowedRequestOrigin('https://ais-dev-demo.europe-west2.run.app'),
    true,
  );
  assert.equal(isAllowedRequestOrigin('https://evil.example.com'), false);
  if (prevAppUrl === undefined) {
    delete process.env['APP_URL'];
  } else {
    process.env['APP_URL'] = prevAppUrl;
  }

  const html = renderOAuthCallbackHtml(false, '<script>alert(1)</script>');
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('\\u003cscript>alert(1)\\u003c/script>'));
});

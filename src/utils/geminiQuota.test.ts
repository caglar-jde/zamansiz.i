import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isDailyQuotaErrorMessage,
  isRateLimitErrorMessage,
  isTransientErrorMessage,
  parseRetryDelayMs,
} from './geminiQuota';

test('classifies Free Tier per-day quota exhaustion as daily quota, not transient', () => {
  const realRpdError =
    '429 {"error":{"code":429,"message":"You exceeded your current quota... Generate content requests per day limit exceeded on Free Tier. Please retry in 13h31m34.136s.","status":"RESOURCE_EXHAUSTED"}}';
  assert.equal(isDailyQuotaErrorMessage(realRpdError), true);
  assert.equal(isRateLimitErrorMessage(realRpdError), false);
  assert.equal(isTransientErrorMessage(realRpdError), false);
  assert.equal(parseRetryDelayMs(realRpdError), null);
});

test('classifies per-minute RPM RESOURCE_EXHAUSTED as transient rate limit, not daily quota', () => {
  const rpmError =
    '429 {"error":{"code":429,"message":"You exceeded your current quota... RequestsPerMinute limit exceeded. Please retry in 12.5s.","status":"RESOURCE_EXHAUSTED"}}';
  assert.equal(isDailyQuotaErrorMessage(rpmError), false);
  assert.equal(isRateLimitErrorMessage(rpmError), true);
  assert.equal(isTransientErrorMessage(rpmError), true);
  assert.equal(parseRetryDelayMs(rpmError), 12800);
});

test('classifies generic burst 429 RESOURCE_EXHAUSTED without daily phrasing as transient', () => {
  const burstError =
    '429 {"error":{"code":429,"message":"Resource has been exhausted (e.g. check quota).","status":"RESOURCE_EXHAUSTED"}}';
  assert.equal(isDailyQuotaErrorMessage(burstError), false);
  assert.equal(isRateLimitErrorMessage(burstError), true);
  assert.equal(isTransientErrorMessage(burstError), true);
});

test('classifies limit: 0 errors as daily/hard quota errors', () => {
  const zeroLimitError =
    '429 Quota exceeded for metric: generate_content_free_tier_requests, limit: 0';
  assert.equal(isDailyQuotaErrorMessage(zeroLimitError), true);
  assert.equal(isTransientErrorMessage(zeroLimitError), false);
});

test('parses JSON retryDelay strings cleanly within bounds', () => {
  assert.equal(
    parseRetryDelayMs('{"details":[{"retryDelay":"8s"}]}'),
    8300,
  );
  assert.equal(
    parseRetryDelayMs('{"details":[{"retryDelay":"120s"}]}'),
    null,
  );
});

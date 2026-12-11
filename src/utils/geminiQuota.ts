export function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

/**
 * Parses short retry delays (in seconds) returned by Gemini 429 responses,
 * e.g. "Please retry in 14.2s" or `"retryDelay":"12s"`.
 * Returns null if no short-seconds delay is present (e.g. "13h31m...").
 */
export function parseRetryDelayMs(
  errorMessage: string,
  maxAllowedMs = 25000,
): number | null {
  // Ignore multi-hour daily reset hints like "13h31m34s"
  if (/retry in\s+\d+h/i.test(errorMessage)) {
    return null;
  }
  const inlineMatch = errorMessage.match(/retry in\s+(\d+(?:\.\d+)?)s\b/i);
  if (inlineMatch) {
    const ms = Math.ceil(Number(inlineMatch[1]) * 1000) + 300;
    if (Number.isFinite(ms) && ms > 0 && ms <= maxAllowedMs) {
      return Math.max(1000, ms);
    }
  }
  const jsonMatch = errorMessage.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i);
  if (jsonMatch) {
    const ms = Math.ceil(Number(jsonMatch[1]) * 1000) + 300;
    if (Number.isFinite(ms) && ms > 0 && ms <= maxAllowedMs) {
      return Math.max(1000, ms);
    }
  }
  return null;
}

/**
 * Distinguishes true daily / hard quota exhaustion (RPD / Free Tier daily cap)
 * from transient per-minute rate limits (RPM) or burst concurrency 429s.
 */
export function isDailyQuotaErrorMessage(errorMessage: string): boolean {
  const msg = errorMessage || '';
  if (
    /PerDay|per\s+day|GenerateRequestsPerDay|retry in\s+\d+h/i.test(msg) ||
    /limit:\s*0\b/i.test(msg)
  ) {
    return true;
  }

  // Explicit per-minute / burst rate limits are transient, not daily exhaustion.
  if (
    /PerMinute|per\s+minute|RequestsPerMinute|TokensPerMinute/i.test(msg) ||
    parseRetryDelayMs(msg) !== null
  ) {
    return false;
  }

  // Generic "exceeded your current quota" without a per-minute hint or short retry delay
  return /exceeded your current quota/i.test(msg);
}

export function isRateLimitErrorMessage(errorMessage: string): boolean {
  const msg = errorMessage || '';
  if (isDailyQuotaErrorMessage(msg)) {
    return false;
  }
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    /PerMinute|per\s+minute|rate\s*limit/i.test(msg)
  );
}

export function isTransientErrorMessage(errorMessage: string): boolean {
  if (isDailyQuotaErrorMessage(errorMessage)) {
    return false;
  }
  if (isRateLimitErrorMessage(errorMessage)) {
    return true;
  }
  const msg = errorMessage || '';
  return (
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('500') ||
    msg.includes('INTERNAL')
  );
}

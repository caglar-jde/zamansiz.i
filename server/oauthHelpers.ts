import crypto from 'node:crypto';

const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const MAX_SESSIONS = 5000;

export interface InstagramAccountInfo {
  igUserId: string;
  username: string;
  name: string;
  profilePictureUrl?: string;
  pageId: string;
  pageName: string;
}

interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
}

export interface OAuthSessionEntry {
  accessToken: string;
  tokenExpiresAt?: number;
  accounts: InstagramAccountInfo[];
  selectedAccountId: string | null;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __zamansizOAuthPendingStates?: Map<string, PendingStateEntry>;
  __zamansizOAuthSessions?: Map<string, OAuthSessionEntry>;
};

const pendingStates = (globalStore.__zamansizOAuthPendingStates ??= new Map());
const sessions = (globalStore.__zamansizOAuthSessions ??= new Map());

export const STATE_COOKIE_NAME = 'oauth_state_nonce';
export const SESSION_COOKIE_NAME = 'oauth_session';

export function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

export function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  try {
    return new URL(originHeader).origin === getExpectedOrigin();
  } catch {
    return false;
  }
}

export function getRedirectUri(callbackPath = '/auth/callback'): string {
  return `${getAppUrl()}${callbackPath}`;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function createOAuthState(): {state: string; nonce: string} {
  const now = Date.now();
  for (const [key, entry] of pendingStates.entries()) {
    if (entry.expiresAt <= now) pendingStates.delete(key);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldestKey = pendingStates.keys().next().value;
    if (!oldestKey) break;
    pendingStates.delete(oldestKey);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return {state, nonce};
}

export function consumeOAuthState(
  incomingState: string | undefined,
  cookieNonce: string | undefined,
): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState); // Single-use
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return (
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)
  );
}

export function saveOAuthSession(
  sessionId: string,
  data: Omit<OAuthSessionEntry, 'expiresAt'>,
): void {
  const now = Date.now();
  for (const [key, entry] of sessions.entries()) {
    if (entry.expiresAt <= now) sessions.delete(key);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldestKey = sessions.keys().next().value;
    if (!oldestKey) break;
    sessions.delete(oldestKey);
  }
  sessions.set(sessionId, {
    ...data,
    expiresAt: now + SESSION_TTL_MS,
  });
}

export function getOAuthSession(
  sessionId: string | undefined,
): OAuthSessionEntry | null {
  if (!sessionId) return null;
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return entry;
}

export function updateSelectedInstagramAccount(
  sessionId: string | undefined,
  igUserId: string,
): boolean {
  const session = getOAuthSession(sessionId);
  if (!session) return false;
  const exists = session.accounts.some((acc) => acc.igUserId === igUserId);
  if (!exists) return false;
  session.selectedAccountId = igUserId;
  return true;
}

export function deleteOAuthSession(sessionId: string | undefined): void {
  if (sessionId) sessions.delete(sessionId);
}

export function renderOAuthCallbackHtml(
  success: boolean,
  errorMessage?: string,
): string {
  const payload = success
    ? {type: 'OAUTH_AUTH_SUCCESS'}
    : {
        type: 'OAUTH_AUTH_ERROR',
        error: errorMessage || 'Instagram bağlantısı tamamlanamadı.',
      };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'Instagram hesabı bağlandı. Bu pencere otomatik olarak kapanacaktır.'
    : 'Instagram bağlantısı tamamlanamadı. Bu pencereyi kapatıp tekrar deneyebilirsiniz.';

  return `<!doctype html>
<html lang="tr">
  <head>
    <meta charset="utf-8" />
    <title>Instagram Bağlantısı</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #FAF7F0; color: #1C1917; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; text-align: center; }
      p { max-width: 360px; line-height: 1.5; font-size: 14px; }
    </style>
  </head>
  <body>
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}

import crypto from 'node:crypto';
import {execFile} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {promisify} from 'node:util';
import express, {type Express, type Request, type Response} from 'express';
import {
  buildInstagramMp4Args,
  resolveFfmpegBinary,
  transcodeVideoBufferToInstagramMp4,
  unpackDeterministicAvBundle,
} from './mp4Transcoder.ts';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteOAuthSession,
  getAppUrl,
  getOAuthSession,
  getRedirectUri,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveOAuthSession,
  updateSelectedInstagramAccount,
  type InstagramAccountInfo,
} from './oauthHelpers.ts';
import {
  decodeAndValidateCarouselJpegs,
  isValidStagedMediaFilename,
  normalizeInstagramCaption,
  parseMetaGraphError,
} from '../src/utils/instagramPublisher.ts';

const execFileAsync = promisify(execFile);

const META_GRAPH_VERSION = 'v22.0';
const META_GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_VERSION}`;
const META_OAUTH_AUTHORIZE_URL = `https://www.facebook.com/${META_GRAPH_VERSION}/dialog/oauth`;
const META_OAUTH_SCOPES = [
  'instagram_basic',
  'instagram_content_publish',
  'pages_show_list',
  'pages_read_engagement',
].join(',');

const IG_MEDIA_DIR = path.resolve(os.tmpdir(), 'zamansiz-ig-media');
const STAGED_MEDIA_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_STAGED_FILES = 100;

interface StagedMediaEntry {
  filename: string;
  filePath: string;
  mimeType: 'image/jpeg' | 'video/mp4';
  sessionId: string;
  expiresAt: number;
}

const globalMediaStore = globalThis as typeof globalThis & {
  __zamansizIgStagedMedia?: Map<string, StagedMediaEntry>;
};
const stagedMediaMap = (globalMediaStore.__zamansizIgStagedMedia ??= new Map());

const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

function ensureMediaDir(): void {
  try {
    fs.mkdirSync(IG_MEDIA_DIR, {recursive: true});
  } catch {
    // ignore mkdir race
  }
}

function removeStagedFile(filename: string): void {
  const entry = stagedMediaMap.get(filename);
  stagedMediaMap.delete(filename);
  const candidatePath = entry?.filePath ?? path.resolve(IG_MEDIA_DIR, filename);
  if (candidatePath.startsWith(IG_MEDIA_DIR + path.sep)) {
    try {
      if (fs.existsSync(candidatePath)) {
        fs.unlinkSync(candidatePath);
      }
    } catch {
      // ignore cleanup error
    }
  }
}

function pruneStagedMedia(): void {
  const now = Date.now();
  for (const [key, entry] of stagedMediaMap.entries()) {
    if (entry.expiresAt <= now) {
      removeStagedFile(key);
    }
  }
  while (stagedMediaMap.size >= MAX_STAGED_FILES) {
    const oldestKey = stagedMediaMap.keys().next().value;
    if (!oldestKey) break;
    removeStagedFile(oldestKey);
  }
}

function registerStagedMedia(
  filename: string,
  mimeType: 'image/jpeg' | 'video/mp4',
  sessionId: string,
): StagedMediaEntry {
  pruneStagedMedia();
  const resolvedPath = path.resolve(IG_MEDIA_DIR, filename);
  if (!resolvedPath.startsWith(IG_MEDIA_DIR + path.sep)) {
    throw new Error('Geçersiz medya yolu.');
  }
  const entry: StagedMediaEntry = {
    filename,
    filePath: resolvedPath,
    mimeType,
    sessionId,
    expiresAt: Date.now() + STAGED_MEDIA_TTL_MS,
  };
  stagedMediaMap.set(filename, entry);
  return entry;
}

function resolveMetaCredentials(): {appId: string; appSecret: string} {
  return {
    appId: (process.env['META_APP_ID'] ?? '').trim(),
    appSecret: (process.env['META_APP_SECRET'] ?? '').trim(),
  };
}

function getValidatedSession(req: Request, res: Response) {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const session = getOAuthSession(sid);
  if (!sid || !session) {
    res.status(401).json({
      error: 'Instagram hesabınız bağlı değil. Lütfen önce hesabınızı bağlayın.',
    });
    return null;
  }
  return {sid, session};
}

async function metaGraphRequest<T = Record<string, unknown>>(
  endpointPath: string,
  options: {
    method?: 'GET' | 'POST';
    accessToken: string;
    params?: Record<string, string>;
  },
): Promise<T> {
  const method = options.method ?? 'GET';
  const cleanPath = endpointPath.replace(/^\/+/, '');

  if (method === 'GET') {
    const search = new URLSearchParams({
      ...(options.params ?? {}),
      access_token: options.accessToken,
    });
    const resp = await fetch(`${META_GRAPH_BASE}/${cleanPath}?${search.toString()}`, {
      method: 'GET',
      headers: {Accept: 'application/json'},
      signal: AbortSignal.timeout(20_000),
    });
    const data = (await resp.json().catch(() => ({}))) as T & {error?: unknown};
    if (!resp.ok || data.error) {
      throw new Error(parseMetaGraphError(data));
    }
    return data;
  }

  const form = new URLSearchParams({
    ...(options.params ?? {}),
    access_token: options.accessToken,
  });
  const resp = await fetch(`${META_GRAPH_BASE}/${cleanPath}`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form,
    signal: AbortSignal.timeout(30_000),
  });
  const data = (await resp.json().catch(() => ({}))) as T & {error?: unknown};
  if (!resp.ok || data.error) {
    throw new Error(parseMetaGraphError(data));
  }
  return data;
}

async function waitForContainerReady(
  creationId: string,
  accessToken: string,
  maxWaitMs = 95_000,
): Promise<void> {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    const statusData = await metaGraphRequest<{
      status_code?: string;
      status?: string;
    }>(creationId, {
      method: 'GET',
      accessToken,
      params: {fields: 'status_code,status'},
    });

    const code = String(statusData.status_code ?? '').toUpperCase();
    if (code === 'FINISHED' || code === 'PUBLISHED') {
      return;
    }
    if (code === 'ERROR' || code === 'EXPIRED') {
      throw new Error(
        statusData.status
          ? `Instagram medya işleme hatası: ${statusData.status}`
          : 'Instagram medya dosyası işlenemedi. Paylaşılan URL (Shared App URL) üzerinden tekrar deneyin.',
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 2500));
  }
  throw new Error(
    'Instagram medya işleme süresi zaman aşımına uğradı. Bir dakika sonra tekrar deneyin.',
  );
}

async function fetchConnectedInstagramAccounts(
  accessToken: string,
): Promise<InstagramAccountInfo[]> {
  const pagesData = await metaGraphRequest<{
    data?: Array<{
      id?: string;
      name?: string;
      instagram_business_account?: {
        id?: string;
        username?: string;
        name?: string;
        profile_picture_url?: string;
      };
    }>;
  }>('me/accounts', {
    method: 'GET',
    accessToken,
    params: {
      fields:
        'id,name,instagram_business_account{id,username,name,profile_picture_url}',
      limit: '50',
    },
  });

  const accounts: InstagramAccountInfo[] = [];
  for (const page of pagesData.data ?? []) {
    const ig = page.instagram_business_account;
    if (ig?.id) {
      accounts.push({
        igUserId: String(ig.id),
        username: String(ig.username || ig.name || ig.id),
        name: String(ig.name || ig.username || 'Instagram Hesabı'),
        profilePictureUrl: ig.profile_picture_url
          ? String(ig.profile_picture_url)
          : undefined,
        pageId: String(page.id || ''),
        pageName: String(page.name || ''),
      });
    }
  }
  return accounts;
}

async function fetchPublishedPermalink(
  publishedMediaId: string,
  accessToken: string,
): Promise<string | undefined> {
  try {
    const info = await metaGraphRequest<{permalink?: string}>(
      publishedMediaId,
      {
        method: 'GET',
        accessToken,
        params: {fields: 'permalink'},
      },
    );
    return typeof info.permalink === 'string' && info.permalink.startsWith('https://')
      ? info.permalink
      : undefined;
  } catch {
    return undefined;
  }
}

export function registerInstagramRoutes(app: Express): void {
  ensureMediaDir();

  // 1. OAuth Authorization URL endpoint
  app.get('/api/auth/url', (_req, res) => {
    const {appId, appSecret} = resolveMetaCredentials();
    if (!appId || !appSecret) {
      res.status(400).json({
        code: 'MISSING_META_SECRETS',
        error:
          'META_APP_ID ve META_APP_SECRET henüz Settings > Secrets bölümüne eklenmemiş.',
      });
      return;
    }

    const {state, nonce} = createOAuthState();
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...STATE_COOKIE_OPTIONS,
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: appId,
      redirect_uri: getRedirectUri('/auth/callback'),
      response_type: 'code',
      scope: META_OAUTH_SCOPES,
      state,
    });

    res.json({url: `${META_OAUTH_AUTHORIZE_URL}?${params.toString()}`});
  });

  // 2. OAuth Callback Handler (both with and without trailing slash)
  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const error =
      typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const errorDescription =
      typeof req.query['error_description'] === 'string'
        ? req.query['error_description']
        : undefined;
    const code =
      typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state =
      typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_OPTIONS);

    if (error || !code || !consumeOAuthState(state, stateNonce)) {
      res
        .status(400)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            false,
            errorDescription || error || 'Geçersiz veya süresi dolmuş OAuth oturumu.',
          ),
        );
      return;
    }

    const {appId, appSecret} = resolveMetaCredentials();
    if (!appId || !appSecret) {
      res
        .status(500)
        .type('html')
        .send(
          renderOAuthCallbackHtml(
            false,
            'META_APP_ID veya META_APP_SECRET yapılandırılmamış.',
          ),
        );
      return;
    }

    try {
      const tokenParams = new URLSearchParams({
        client_id: appId,
        client_secret: appSecret,
        redirect_uri: getRedirectUri('/auth/callback'),
        code,
      });

      const tokenResp = await fetch(
        `${META_GRAPH_BASE}/oauth/access_token?${tokenParams.toString()}`,
        {
          method: 'GET',
          headers: {Accept: 'application/json'},
          signal: AbortSignal.timeout(20_000),
        },
      );
      const tokenData = (await tokenResp.json().catch(() => ({}))) as {
        access_token?: string;
        expires_in?: number;
        error?: unknown;
      };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(parseMetaGraphError(tokenData));
      }

      // Exchange for a 60-day long-lived token (best effort)
      let finalToken = tokenData.access_token;
      let tokenExpiresAt = tokenData.expires_in
        ? Date.now() + tokenData.expires_in * 1000
        : undefined;
      try {
        const longParams = new URLSearchParams({
          grant_type: 'fb_exchange_token',
          client_id: appId,
          client_secret: appSecret,
          fb_exchange_token: tokenData.access_token,
        });
        const longResp = await fetch(
          `${META_GRAPH_BASE}/oauth/access_token?${longParams.toString()}`,
          {
            method: 'GET',
            headers: {Accept: 'application/json'},
            signal: AbortSignal.timeout(15_000),
          },
        );
        const longData = (await longResp.json().catch(() => ({}))) as {
          access_token?: string;
          expires_in?: number;
        };
        if (longResp.ok && longData.access_token) {
          finalToken = longData.access_token;
          tokenExpiresAt = longData.expires_in
            ? Date.now() + longData.expires_in * 1000
            : undefined;
        }
      } catch {
        // Keep initial access token if long-lived exchange is skipped
      }

      const accounts = await fetchConnectedInstagramAccounts(finalToken);
      if (accounts.length === 0) {
        res
          .status(400)
          .type('html')
          .send(
            renderOAuthCallbackHtml(
              false,
              'Facebook Sayfanıza bağlı Profesyonel (İşletme/İçerik Üretici) Instagram hesabı bulunamadı.',
            ),
          );
        return;
      }

      const sessionId = crypto.randomBytes(32).toString('hex');
      saveOAuthSession(sessionId, {
        accessToken: finalToken,
        tokenExpiresAt,
        accounts,
        selectedAccountId: accounts[0].igUserId,
      });

      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...SESSION_COOKIE_OPTIONS,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Instagram bağlantısı kurulamadı.';
      console.error('Instagram OAuth callback error:', msg);
      // Avoid 502/503/504: AI Studio Nginx intercepts those with warmup.html
      res.status(500).type('html').send(renderOAuthCallbackHtml(false, msg));
    }
  });

  // 3. Connection status (never exposes access tokens or secrets)
  app.get('/api/auth/status', (req, res) => {
    const {appId, appSecret} = resolveMetaCredentials();
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    const session = getOAuthSession(sid);
    res.json({
      configured: Boolean(appId && appSecret),
      connected: Boolean(session),
      accounts: session?.accounts ?? [],
      selectedAccountId: session?.selectedAccountId ?? null,
      callbackUrl: getRedirectUri('/auth/callback'),
      appUrl: getAppUrl(),
    });
  });

  // 4. Switch active Instagram account (CSRF Origin protected)
  app.post('/api/auth/select-account', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(400).json({error: 'Geçersiz istek kaynağı.'});
      return;
    }
    const auth = getValidatedSession(req, res);
    if (!auth) return;

    const igUserId =
      typeof req.body?.igUserId === 'string' ? req.body.igUserId.trim() : '';
    if (!igUserId || !updateSelectedInstagramAccount(auth.sid, igUserId)) {
      res.status(400).json({error: 'Seçilen Instagram hesabı bu oturumda bulunamadı.'});
      return;
    }
    res.json({ok: true, selectedAccountId: igUserId});
  });

  // 5. Disconnect Instagram session (CSRF Origin protected)
  app.post('/api/auth/logout', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(400).json({error: 'Geçersiz istek kaynağı.'});
      return;
    }
    const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    deleteOAuthSession(sid);
    res.clearCookie(SESSION_COOKIE_NAME, SESSION_COOKIE_OPTIONS);
    res.json({ok: true});
  });

  // 6. Temporary public media endpoint for Meta's crawler (strictly confined & token-gated)
  app.get('/api/instagram/media/:filename', (req, res) => {
    const filename = String(req.params['filename'] ?? '');
    if (!isValidStagedMediaFilename(filename)) {
      res.status(400).end();
      return;
    }

    const entry = stagedMediaMap.get(filename);
    if (!entry || entry.expiresAt <= Date.now()) {
      removeStagedFile(filename);
      res.status(404).end();
      return;
    }

    const resolvedPath = path.resolve(IG_MEDIA_DIR, filename);
    if (
      !resolvedPath.startsWith(IG_MEDIA_DIR + path.sep) ||
      !fs.existsSync(resolvedPath)
    ) {
      res.status(404).end();
      return;
    }

    const stat = fs.statSync(resolvedPath);
    const total = stat.size;
    res.setHeader('Content-Type', entry.mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=300');

    const range = req.headers.range;
    if (range && entry.mimeType === 'video/mp4') {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      if (match) {
        const start = Number(match[1]);
        const end = match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
        if (start >= 0 && start <= end && end < total) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(end - start + 1));
          fs.createReadStream(resolvedPath, {start, end}).pipe(res);
          return;
        }
      }
    }

    res.setHeader('Content-Length', String(total));
    fs.createReadStream(resolvedPath).pipe(res);
  });

  // 7A. Studio WebM / Deterministic A+V Bundle -> High-Resolution Instagram-Ready MP4 Transcode
  app.post(
    '/api/export-mp4',
    express.raw({
      type: [
        'video/webm',
        'video/mp4',
        'application/x-zamansiz-av',
        'application/octet-stream',
      ],
      limit: '160mb',
    }),
    async (req, res) => {
      const rawBody = req.body;
      if (!Buffer.isBuffer(rawBody) || rawBody.length < 1024) {
        res.status(400).json({error: 'Geçerli bir video verisi alınamadı.'});
        return;
      }

      const contentType = String(req.headers['content-type'] ?? '').toLowerCase();
      const rawDurHeader = Number(req.headers['x-video-duration-sec'] ?? 0);
      const headerDurationSec =
        Number.isFinite(rawDurHeader) && rawDurHeader > 0 ? rawDurHeader : undefined;

      try {
        let mp4Buffer: Buffer;
        if (contentType.includes('application/x-zamansiz-av')) {
          const bundle = unpackDeterministicAvBundle(rawBody);
          mp4Buffer = await transcodeVideoBufferToInstagramMp4({
            inputBuffer: bundle.videoBuffer,
            inputExt: bundle.meta.videoExt,
            audioBuffer: bundle.audioBuffer,
            durationSec: bundle.meta.durationSec ?? headerDurationSec,
          });
        } else {
          const inputExt = contentType.includes('mp4') ? 'mp4' : 'webm';
          mp4Buffer = await transcodeVideoBufferToInstagramMp4({
            inputBuffer: rawBody,
            inputExt,
            durationSec: headerDurationSec,
          });
        }
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Length', String(mp4Buffer.length));
        res.send(mp4Buffer);
      } catch (err) {
        console.error('MP4 export transcode error:', err);
        res.status(500).json({
          error:
            'Video yüksek çözünürlüklü Instagram MP4 formatına dönüştürülürken bir hata oluştu.',
        });
      }
    },
  );

  // 7B. Stage & ensure Instagram H.264/AAC .mp4 via FFmpeg
  app.post(
    '/api/instagram/stage-video',
    express.raw({
      type: ['video/webm', 'video/mp4', 'application/octet-stream'],
      limit: '120mb',
    }),
    async (req, res) => {
      if (!isAllowedRequestOrigin(req.headers.origin)) {
        res.status(400).json({error: 'Geçersiz istek kaynağı.'});
        return;
      }
      const auth = getValidatedSession(req, res);
      if (!auth) return;

      const rawBody = req.body;
      if (!Buffer.isBuffer(rawBody) || rawBody.length < 1024) {
        res.status(400).json({error: 'Geçerli bir video dosyası alınamadı.'});
        return;
      }

      ensureMediaDir();
      const contentType = String(req.headers['content-type'] ?? '').toLowerCase();
      const inputExt = contentType.includes('mp4') ? 'mp4' : 'webm';
      const inputHex = crypto.randomBytes(24).toString('hex');
      const outputHex = crypto.randomBytes(24).toString('hex');
      const inputPath = path.resolve(IG_MEDIA_DIR, `${inputHex}.${inputExt}`);
      const outputFilename = `${outputHex}.mp4`;
      const outputPath = path.resolve(IG_MEDIA_DIR, outputFilename);

      if (
        !inputPath.startsWith(IG_MEDIA_DIR + path.sep) ||
        !outputPath.startsWith(IG_MEDIA_DIR + path.sep)
      ) {
        res.status(500).json({error: 'Geçici medya dizini doğrulanamadı.'});
        return;
      }

      try {
        fs.writeFileSync(inputPath, rawBody);
        const ffmpegBin = resolveFfmpegBinary();

        try {
          await execFileAsync(
            ffmpegBin,
            buildInstagramMp4Args(inputPath, outputPath, inputExt === 'mp4'),
            {timeout: 120_000, maxBuffer: 10 * 1024 * 1024},
          );
        } catch (remuxErr) {
          if (inputExt !== 'mp4') throw remuxErr;
          await execFileAsync(
            ffmpegBin,
            buildInstagramMp4Args(inputPath, outputPath, false),
            {timeout: 120_000, maxBuffer: 10 * 1024 * 1024},
          );
        }

        const stat = fs.statSync(outputPath);
        registerStagedMedia(outputFilename, 'video/mp4', auth.sid);
        res.json({mediaId: outputFilename, sizeBytes: stat.size});
      } catch (err) {
        try {
          if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
        } catch {
          // ignore
        }
        console.error('FFmpeg Reels transcode error:', err);
        res.status(500).json({
          error: 'Video Instagram MP4 formatına dönüştürülürken hata oluştu.',
        });
      } finally {
        try {
          if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
        } catch {
          // ignore
        }
      }
    },
  );

  // 8. Publish staged MP4 as Instagram Reel
  app.post('/api/instagram/publish-reels', async (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(400).json({error: 'Geçersiz istek kaynağı.'});
      return;
    }
    const auth = getValidatedSession(req, res);
    if (!auth) return;

    const igUserId = auth.session.selectedAccountId;
    if (!igUserId) {
      res.status(400).json({error: 'Paylaşım için aktif bir Instagram hesabı seçilmemiş.'});
      return;
    }

    const mediaId =
      typeof req.body?.mediaId === 'string' ? req.body.mediaId.trim() : '';
    if (!isValidStagedMediaFilename(mediaId) || !mediaId.endsWith('.mp4')) {
      res.status(400).json({error: 'Geçersiz veya eksik video medya kimliği.'});
      return;
    }

    const staged = stagedMediaMap.get(mediaId);
    if (!staged || staged.sessionId !== auth.sid) {
      res.status(404).json({
        error: 'Hazırlanan video bulunamadı veya süresi doldu. Lütfen tekrar deneyin.',
      });
      return;
    }

    const caption = normalizeInstagramCaption(
      typeof req.body?.caption === 'string' ? req.body.caption : '',
      typeof req.body?.hashtags === 'string' ? req.body.hashtags : '',
    );
    const shareToFeed = req.body?.shareToFeed !== false;

    try {
      const publicVideoUrl = `${getAppUrl()}/api/instagram/media/${mediaId}`;

      const createResp = await metaGraphRequest<{id?: string}>(
        `${igUserId}/media`,
        {
          method: 'POST',
          accessToken: auth.session.accessToken,
          params: {
            media_type: 'REELS',
            video_url: publicVideoUrl,
            caption,
            share_to_feed: shareToFeed ? 'true' : 'false',
          },
        },
      );
      const creationId = String(createResp.id ?? '');
      if (!creationId) {
        throw new Error('Instagram Reels konteyneri oluşturulamadı.');
      }

      await waitForContainerReady(creationId, auth.session.accessToken, 95_000);

      const publishResp = await metaGraphRequest<{id?: string}>(
        `${igUserId}/media_publish`,
        {
          method: 'POST',
          accessToken: auth.session.accessToken,
          params: {creation_id: creationId},
        },
      );
      const publishedId = String(publishResp.id ?? '');
      const permalink = publishedId
        ? await fetchPublishedPermalink(publishedId, auth.session.accessToken)
        : undefined;

      res.json({ok: true, id: publishedId, permalink});
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Reels Instagram’da yayınlanamadı.';
      console.error('Instagram Reels publish error:', msg);
      res.status(500).json({error: msg});
    } finally {
      removeStagedFile(mediaId);
    }
  });

  // 9. Publish 2–10 JPEG slides as Instagram Carousel
  app.post('/api/instagram/publish-carousel', async (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(400).json({error: 'Geçersiz istek kaynağı.'});
      return;
    }
    const auth = getValidatedSession(req, res);
    if (!auth) return;

    const igUserId = auth.session.selectedAccountId;
    if (!igUserId) {
      res.status(400).json({error: 'Paylaşım için aktif bir Instagram hesabı seçilmemiş.'});
      return;
    }

    const decoded = decodeAndValidateCarouselJpegs(req.body?.slides);
    if (!decoded.ok) {
      res.status(400).json({error: decoded.error});
      return;
    }

    const caption = normalizeInstagramCaption(
      typeof req.body?.caption === 'string' ? req.body.caption : '',
      typeof req.body?.hashtags === 'string' ? req.body.hashtags : '',
    );

    ensureMediaDir();
    const stagedFilenames: string[] = [];

    try {
      const childIds: string[] = [];
      for (const buf of decoded.buffers) {
        const filename = `${crypto.randomBytes(24).toString('hex')}.jpg`;
        const entry = registerStagedMedia(filename, 'image/jpeg', auth.sid);
        fs.writeFileSync(entry.filePath, buf);
        stagedFilenames.push(filename);

        const publicImageUrl = `${getAppUrl()}/api/instagram/media/${filename}`;
        const childResp = await metaGraphRequest<{id?: string}>(
          `${igUserId}/media`,
          {
            method: 'POST',
            accessToken: auth.session.accessToken,
            params: {
              image_url: publicImageUrl,
              is_carousel_item: 'true',
            },
          },
        );
        if (!childResp.id) {
          throw new Error('Kaydırmalı post slayt konteyneri oluşturulamadı.');
        }
        childIds.push(String(childResp.id));
      }

      const parentResp = await metaGraphRequest<{id?: string}>(
        `${igUserId}/media`,
        {
          method: 'POST',
          accessToken: auth.session.accessToken,
          params: {
            media_type: 'CAROUSEL',
            children: childIds.join(','),
            caption,
          },
        },
      );
      const parentCreationId = String(parentResp.id ?? '');
      if (!parentCreationId) {
        throw new Error('Kaydırmalı post ana konteyneri oluşturulamadı.');
      }

      await waitForContainerReady(
        parentCreationId,
        auth.session.accessToken,
        60_000,
      );

      const publishResp = await metaGraphRequest<{id?: string}>(
        `${igUserId}/media_publish`,
        {
          method: 'POST',
          accessToken: auth.session.accessToken,
          params: {creation_id: parentCreationId},
        },
      );
      const publishedId = String(publishResp.id ?? '');
      const permalink = publishedId
        ? await fetchPublishedPermalink(publishedId, auth.session.accessToken)
        : undefined;

      res.json({ok: true, id: publishedId, permalink});
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Kaydırmalı post Instagram’da yayınlanamadı.';
      console.error('Instagram Carousel publish error:', msg);
      res.status(500).json({error: msg});
    } finally {
      for (const fn of stagedFilenames) {
        removeStagedFile(fn);
      }
    }
  });
}

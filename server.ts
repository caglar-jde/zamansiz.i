import 'dotenv/config';
import crypto from 'crypto';
import cookieParser from 'cookie-parser';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import {fileURLToPath} from 'url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {registerInstagramRoutes} from './server/instagramRoutes.ts';
import {resolveFfmpegBinary} from './server/mp4Transcoder.ts';
import {GoogleGenAI, ThinkingLevel, Type} from '@google/genai';
import {
  extractErrorMessage,
  isDailyQuotaErrorMessage,
  isRateLimitErrorMessage,
  isTransientErrorMessage,
  parseRetryDelayMs,
} from './src/utils/geminiQuota.ts';
import {MsEdgeTTS, OUTPUT_FORMAT} from 'msedge-tts';
import {
  CURATED_POPULAR_ONLINE_TRACKS,
  isValidOnlineMusicFilename,
  searchOnlineMusicCatalog,
  type OnlineMusicCategory,
  type RawIncompetechPiece,
} from './src/utils/onlineMusicCatalog.ts';
import {
  adjustRateForFinalWhisper,
  normalizeVoiceEngineMode,
  resolveNeuralVoiceProfile,
  sanitizeNeuralTtsText,
  type NeuralVoiceProfile,
  type ResolvedVoiceEngine,
} from './src/utils/neuralTtsConfig.ts';
import {
  buildFinalWhisperStylePrompt,
  buildGeminiDirectorPrompt,
  buildNaturalFlowFinalWhisperPrompt,
  buildPronunciationStyleHint,
  buildPureWhisperTailStylePrompt,
  containsForeignPronunciationTerm,
  normalizeSpeechPronunciation,
  prepareFinalWhisperSpeechText,
  splitFinalWhisperClause,
  type SpeechLanguage,
} from './src/utils/pronunciationNormalizer.ts';
import {
  float32ToInt16Buffer,
  int16BufferToFloat32,
  spliceLeadAndNaturalWhisperPcm,
  synthesizeNaturalWhisperPcm,
} from './src/utils/whisperDsp.ts';
import {sanitizeAlternativeTitles} from './src/utils/trendingTitles.ts';
import {
  buildBatchedTtsScript,
  ensureWavBuffer,
  splitWavIntoScenes,
} from './src/utils/wavSplitter.ts';
import {
  applyGeminiTtsExhaustedToState,
  applyGeminiTtsSuccessToState,
  computeTtsQuotaSnapshot,
  createEmptyQuotaState,
  normalizeQuotaStateForNow,
  type PersistedTtsQuotaState,
  type TtsQuotaSnapshot,
} from './src/utils/ttsQuotaTracker.ts';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const DISK_CACHE_DIR = path.join(os.tmpdir(), 'kasvet-tts-cache');
const TTS_QUOTA_STATE_PATH = path.join(DISK_CACHE_DIR, 'tts-quota-state-v1.json');
const SCRIPT_CACHE_DIR = path.join(os.tmpdir(), 'kasvet-script-cache');
const TRENDING_CACHE_DIR = path.join(os.tmpdir(), 'kasvet-trends-cache');
const MUSIC_CACHE_DIR = path.join(os.tmpdir(), 'kasvet-music-cache');
try {
  fs.mkdirSync(DISK_CACHE_DIR, {recursive: true});
  fs.mkdirSync(SCRIPT_CACHE_DIR, {recursive: true});
  fs.mkdirSync(TRENDING_CACHE_DIR, {recursive: true});
  fs.mkdirSync(MUSIC_CACHE_DIR, {recursive: true});
} catch {
  // ignore tmp mkdir errors
}

function loadPersistedTtsQuotaState(): PersistedTtsQuotaState {
  try {
    if (fs.existsSync(TTS_QUOTA_STATE_PATH)) {
      const parsed = JSON.parse(
        fs.readFileSync(TTS_QUOTA_STATE_PATH, 'utf-8'),
      ) as PersistedTtsQuotaState;
      return normalizeQuotaStateForNow(parsed);
    }
  } catch {
    // ignore corrupt quota file
  }
  return createEmptyQuotaState();
}

let ttsQuotaState: PersistedTtsQuotaState = loadPersistedTtsQuotaState();

function persistTtsQuotaState(nextState: PersistedTtsQuotaState): void {
  ttsQuotaState = normalizeQuotaStateForNow(nextState);
  try {
    fs.writeFileSync(
      TTS_QUOTA_STATE_PATH,
      JSON.stringify(ttsQuotaState),
      'utf-8',
    );
  } catch {
    // ignore tmp write errors
  }
}

function getTtsQuotaSnapshot(): TtsQuotaSnapshot {
  const normalized = normalizeQuotaStateForNow(ttsQuotaState);
  if (normalized.dayKey !== ttsQuotaState.dayKey) {
    persistTtsQuotaState(normalized);
  } else {
    ttsQuotaState = normalized;
  }
  return computeTtsQuotaSnapshot(ttsQuotaState);
}

const INCOMPETECH_CATALOG_URL =
  'https://incompetech.com/music/royalty-free/pieces.json';
const INCOMPETECH_MP3_BASE_URL =
  'https://incompetech.com/music/royalty-free/mp3-royaltyfree/';
const ONLINE_CATALOG_TTL_MS = 60 * 60 * 1000;
const MAX_PROXY_AUDIO_BYTES = 15 * 1024 * 1024;

let onlineCatalogCache: {
  expiresAt: number;
  pieces: RawIncompetechPiece[];
  validFilenames: Set<string>;
} | null = null;

async function getOnlineMusicCatalog(): Promise<{
  pieces: RawIncompetechPiece[];
  validFilenames: Set<string>;
}> {
  if (onlineCatalogCache && onlineCatalogCache.expiresAt > Date.now()) {
    return {
      pieces: onlineCatalogCache.pieces,
      validFilenames: onlineCatalogCache.validFilenames,
    };
  }

  const validFilenames = new Set<string>(
    CURATED_POPULAR_ONLINE_TRACKS.map((t) => t.filename),
  );
  let pieces: RawIncompetechPiece[] = [];
  try {
    const resp = await fetch(INCOMPETECH_CATALOG_URL, {
      headers: {'User-Agent': 'ZamansizStudio/1.0'},
      signal: AbortSignal.timeout(8000),
    });
    if (resp.ok) {
      const json = (await resp.json()) as unknown;
      if (Array.isArray(json)) {
        pieces = json as RawIncompetechPiece[];
        for (const p of pieces) {
          const fn = String(p?.filename ?? '').trim();
          if (isValidOnlineMusicFilename(fn)) {
            validFilenames.add(fn);
          }
        }
      }
    }
  } catch (err) {
    console.warn('Online music catalog fetch fallback to curated tracks:', getErrorMessage(err));
  }

  onlineCatalogCache = {
    expiresAt: Date.now() + ONLINE_CATALOG_TTL_MS,
    pieces,
    validFilenames,
  };
  return {pieces, validFilenames};
}

interface VoiceoverClip {
  id: number;
  audioBase64: string;
  mimeType: string;
}

interface TrendingTopicItem {
  id: string;
  topic: string;
  shortLabel: string;
  category: 'hayat_dersi' | 'filozof' | 'psikoloji' | 'iliskiler';
  trendReason: string;
  trendTag: string;
  alternativeTitles: string[];
}

interface TrendingSourceItem {
  title: string;
  uri: string;
}

interface TrendingTopicsPayload {
  pulseSummary: string;
  topics: TrendingTopicItem[];
  sources: TrendingSourceItem[];
  updatedAt: string;
  grounded: boolean;
}

const TRENDING_TTL_MS = 60 * 60 * 1000;
const voiceoverCache = new Map<string, VoiceoverClip[]>();
const scriptCache = new Map<string, Record<string, unknown>>();
const trendingCache = new Map<string, {expiresAt: number; payload: TrendingTopicsPayload}>();

function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const startIdx = cleaned.indexOf('{');
    const endIdx = cleaned.lastIndexOf('}');
    if (startIdx >= 0 && endIdx > startIdx) {
      try {
        return JSON.parse(cleaned.slice(startIdx, endIdx + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

let cachedClientApiKey: string | null = null;
let cachedAiClient: GoogleGenAI | null = null;
let cachedTtsAiClient: GoogleGenAI | null = null;
const TTS_DAILY_COOLDOWN_MS = 15 * 60 * 1000;
const ttsModelCooldownUntil = new Map<string, number>();
const TEXT_PRIMARY_MODEL = 'gemini-4-hydrogen';
const TEXT_FALLBACK_MODEL = 'gemini-3.5-flash-lite';
const TEXT_PRIMARY_COOLDOWN_MS = 90 * 1000;
let primaryTextModelCooldownUntil = 0;

function getClients() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY bulunamadı. Lütfen Settings > Secrets panelinden API anahtarınızı kontrol edin.',
    );
  }

  if (cachedClientApiKey !== apiKey || !cachedAiClient || !cachedTtsAiClient) {
    cachedClientApiKey = apiKey;
    ttsModelCooldownUntil.clear();
    primaryTextModelCooldownUntil = 0;
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    // speechMetadata and speechConfig require v1beta on @google/genai >= 3.0.0
    cachedTtsAiClient = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  return {ai: cachedAiClient, ttsAi: cachedTtsAiClient};
}

function getErrorMessage(error: unknown): string {
  return extractErrorMessage(error);
}

function isDailyQuotaError(error: unknown): boolean {
  return isDailyQuotaErrorMessage(getErrorMessage(error));
}

function isRateLimitError(error: unknown): boolean {
  return isRateLimitErrorMessage(getErrorMessage(error));
}

function isTransientError(error: unknown): boolean {
  return isTransientErrorMessage(getErrorMessage(error));
}

async function withRetry<T>(
  fn: () => Promise<T>,
  maxAttempts = 3,
  maxWaitMs = 4500,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (!isTransientError(error) || attempt === maxAttempts - 1) {
        throw error;
      }
      const msg = getErrorMessage(error);
      const parsedDelay = parseRetryDelayMs(msg, maxWaitMs);
      const jitter = Math.floor(Math.random() * 250);
      const baseDelay = isRateLimitError(error)
        ? 1800 * Math.pow(2, attempt) + jitter
        : 750 * Math.pow(2, attempt) + jitter;
      const waitMs = Math.min(maxWaitMs, parsedDelay ?? baseDelay);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
  throw lastError;
}

async function generateTextWithFallback(
  ai: GoogleGenAI,
  params: {
    contents: unknown;
    config: Record<string, unknown>;
    useThinkingLow?: boolean;
    fallbackAttempts?: number;
  },
) {
  if (Date.now() >= primaryTextModelCooldownUntil) {
    try {
      const primaryConfig = params.useThinkingLow
        ? {...params.config, thinkingConfig: {thinkingLevel: ThinkingLevel.LOW}}
        : params.config;
      return await withRetry(
        () =>
          ai.models.generateContent({
            model: TEXT_PRIMARY_MODEL,
            contents: params.contents as never,
            config: primaryConfig as never,
          }),
        1,
        2500,
      );
    } catch (primaryErr) {
      if (!isTransientError(primaryErr) && !isDailyQuotaError(primaryErr)) {
        throw primaryErr;
      }
      primaryTextModelCooldownUntil = Date.now() + TEXT_PRIMARY_COOLDOWN_MS;
    }
  }

  return await withRetry(
    () =>
      ai.models.generateContent({
        model: TEXT_FALLBACK_MODEL,
        contents: params.contents as never,
        config: params.config as never,
      }),
    params.fallbackAttempts ?? 3,
    2500,
  );
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(cookieParser());
  app.use(express.json({limit: '45mb'}));
  registerInstagramRoutes(app);

  app.post('/api/trending-topics', async (req, res) => {
    try {
      const {ai} = getClients();
      const body = (req.body ?? {}) as {
        categoryFilter?: string;
        languageMode?: 'tr' | 'en' | 'bilingual';
        excludeTopics?: string[];
        forceRefresh?: boolean;
      };

      const allowedCategories = new Set([
        'hayat_dersi',
        'filozof',
        'psikoloji',
        'iliskiler',
      ]);
      const categoryFilter =
        body.categoryFilter && allowedCategories.has(body.categoryFilter)
          ? body.categoryFilter
          : 'all';
      const languageMode = body.languageMode ?? 'tr';
      const excludeTopics = Array.isArray(body.excludeTopics)
        ? body.excludeTopics.map((t) => String(t).trim()).filter(Boolean).slice(0, 24)
        : [];
      const forceRefresh = Boolean(body.forceRefresh);

      const cacheKey = `v2:${languageMode}:${categoryFilter}`;
      const diskCachePath = path.join(
        TRENDING_CACHE_DIR,
        `${crypto.createHash('sha256').update(cacheKey).digest('hex')}.json`,
      );

      if (!forceRefresh) {
        const memCached = trendingCache.get(cacheKey);
        if (memCached && memCached.expiresAt > Date.now()) {
          res.json({...memCached.payload, fromCache: true});
          return;
        }
        try {
          if (fs.existsSync(diskCachePath)) {
            const diskEntry = JSON.parse(
              fs.readFileSync(diskCachePath, 'utf8'),
            ) as {expiresAt: number; payload: TrendingTopicsPayload};
            if (diskEntry?.expiresAt > Date.now() && diskEntry?.payload?.topics?.length) {
              trendingCache.set(cacheKey, diskEntry);
              res.json({...diskEntry.payload, fromCache: true});
              return;
            }
          }
        } catch {
          // ignore disk cache read errors
        }
      }

      const todayIso = new Date().toISOString().slice(0, 10);
      const isEnglish = languageMode === 'en';
      const categoryLabelMap: Record<string, string> = {
        all: 'Hayat Dersleri, Filozof Hikâyeleri, Psikoloji & Deneyler ve İlişkiler & Duygular kategorilerinin tamamından dengeli dağılım',
        hayat_dersi: 'Sadece "hayat_dersi" (Hayat Dersleri, bilgelik, anlam arayışı, Japon/Doğu kavramları, zaman ve farkındalık)',
        filozof: 'Sadece "filozof" (Filozof Hikâyeleri, Stoacılık, varoluşçuluk, Camus, Nietzsche, Schopenhauer, Seneca, Jung)',
        psikoloji: 'Sadece "psikoloji" (Psikoloji & Deneyler, dijital tükenmişlik, aşırı düşünme, dopamin, sessiz yorgunluk, bilişsel tuzaklar)',
        iliskiler: 'Sadece "iliskiler" (İlişkiler & Duygular, modern yalnızlık, bağlanma biçimleri, sınır koyma, duygusal mesafe)',
      };

      const excludeClause =
        excludeTopics.length > 0
          ? `Şu konuları KESİNLİKLE tekrar etme, tamamen yeni ve taze konular bul:\n- ${excludeTopics.join('\n- ')}`
          : '';

      const promptText = [
        `Bugünün tarihi: ${todayIso}.`,
        'Sen Instagram Reels, TikTok ve YouTube Shorts üzerinde yüksek kaydetme, paylaşım ve yorum alan "Zamansız\'ı (@zamansiz.i)" kanalı için minimalist felsefe, psikoloji, ilişkiler ve hayat dersi içeriklerinin canlı gündem editörüsün.',
        'Google Arama verilerini kullanarak şu an sosyal medyada, popüler psikoloji/felsefe topluluklarında ve modern insanın gündeminde en çok yankı uyandıran, insanların "tam beni anlatıyor" diyerek kaydedeceği ve paylaşacağı tam 5 adet güncel, derin ve vurucu video konusu belirle. Kintsugi konusunu önerme.',
        `Kategori Odağı: ${categoryLabelMap[categoryFilter]}`,
        isEnglish
          ? 'Dil: Tüm başlıkları (topic, shortLabel), pulseSummary, trendReason ve trendTag alanlarını doğal, edebi İNGİLİZCE yaz.'
          : 'Dil: Tüm başlıkları (topic, shortLabel), pulseSummary, trendReason ve trendTag alanlarını doğal, çarpıcı TÜRKÇE yaz.',
        excludeClause,
        'Kurallar:',
        '- Konular klişe olmasın; günümüz insanının (tükenmişlik, sürekli kıyaslama, geç kalmışlık hissi, yapaylık çağında samimiyet arayışı, dikkat ekonomisi, duygusal sınırlar, modern stoacılık, sessiz kopuşlar vb.) gerçek ruh haline veya güncel viral tartışmalara dokunsun.',
        '- Her topic başlığı video başlığı olacak netlikte ve şiirsel vuruculukta olsun (ör. "Sürekli Bir Şeylere Geç Kalmış Gibi Hissetmek").',
        '- shortLabel 2-4 kelimelik kısa etiket olsun.',
        '- category alanı kesinlikle sadece şu 4 değerden biri olsun: "hayat_dersi", "filozof", "psikoloji", "iliskiler".',
        '- trendReason 1 kısa cümleyle bu konunun şu an sosyal medyada neden çok talep gördüğünü / paylaşıldığını açıklasın.',
        '- trendTag 1-2 kelimelik kısa vurgu olsun (ör. "Yüksek Kaydetme", "Viral Kanca", "Gündem", "Derin Etki" veya İngilizce ise "High Saves", "Viral Hook", "Trending", "Deep Resonance").',
        '- alternativeTitles dizisi: Bu konuyla aynı fikri anlatan, Reels/Shorts/TikTok algoritmasında şu an en çok tıklanan ve kaydedilen 3 adet EN POPÜLER alternatif başlık/kanca ver (merak uyandıran, vurucu 4-8 kelimelik farklı açılar).',
        '- Yanıt olarak SADECE geçerli bir JSON nesnesi döndür. Markdown kod bloğu veya açıklama yazma.',
        'JSON şeması:',
        '{"pulseSummary":"...","topics":[{"topic":"...","shortLabel":"...","category":"hayat_dersi|filozof|psikoloji|iliskiler","trendReason":"...","trendTag":"...","alternativeTitles":["...","...","..."]}]}',
      ]
        .filter(Boolean)
        .join('\n');

      let parsed: Record<string, unknown> | null = null;
      let sources: TrendingSourceItem[] = [];
      let grounded = false;
      let searchFailedWithQuota = false;

      // Primary: Live Google Search Grounding (skip if primary model is in overload cooldown)
      if (Date.now() >= primaryTextModelCooldownUntil) {
        try {
          const searchResp = await withRetry(
            () =>
              ai.models.generateContent({
                model: TEXT_PRIMARY_MODEL,
                contents: promptText,
                config: {
                  tools: [{googleSearch: {}}],
                  thinkingConfig: {thinkingLevel: ThinkingLevel.LOW},
                },
              }),
            1,
            2500,
          );
          const raw = (searchResp.text ?? '').trim();
          parsed = extractJsonObject(raw);
          const chunks =
            searchResp.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
          const seenUris = new Set<string>();
          sources = chunks
            .map((c) => c.web)
            .filter((w): w is {uri: string; title?: string} => Boolean(w?.uri))
            .filter((w) => {
              if (seenUris.has(w.uri)) return false;
              seenUris.add(w.uri);
              return true;
            })
            .slice(0, 4)
            .map((w) => ({
              title: (w.title || 'Kaynak').trim(),
              uri: w.uri,
            }));
          grounded = Boolean(parsed && Array.isArray(parsed.topics));
        } catch (searchErr) {
          searchFailedWithQuota = isDailyQuotaError(searchErr);
          if (searchFailedWithQuota || isTransientError(searchErr)) {
            primaryTextModelCooldownUntil = Date.now() + TEXT_PRIMARY_COOLDOWN_MS;
          } else {
            console.log('Search-grounded trends skipped, falling back to structured JSON.');
          }
        }
      }

      // Fallback: Structured JSON without googleSearch if search failed or returned non-JSON
      if (!parsed || !Array.isArray(parsed.topics) || parsed.topics.length === 0) {
        const schemaConfig = {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              pulseSummary: {type: Type.STRING},
              topics: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    topic: {type: Type.STRING},
                    shortLabel: {type: Type.STRING},
                    category: {type: Type.STRING},
                    trendReason: {type: Type.STRING},
                    trendTag: {type: Type.STRING},
                    alternativeTitles: {
                      type: Type.ARRAY,
                      items: {type: Type.STRING},
                    },
                  },
                  required: [
                    'topic',
                    'shortLabel',
                    'category',
                    'trendReason',
                    'trendTag',
                    'alternativeTitles',
                  ],
                },
              },
            },
            required: ['pulseSummary', 'topics'],
          },
        };

        const fallbackResp = await generateTextWithFallback(ai, {
          contents: promptText,
          config: schemaConfig,
          useThinkingLow: !searchFailedWithQuota,
          fallbackAttempts: 3,
        });
        parsed = extractJsonObject((fallbackResp.text ?? '').trim());
      }

      const rawTopics = Array.isArray(parsed?.topics)
        ? (parsed.topics as Array<Record<string, unknown>>)
        : [];

      const normalizedTopics: TrendingTopicItem[] = rawTopics
        .map((item, idx): TrendingTopicItem | null => {
          const topic = String(item.topic ?? '').trim();
          if (!topic) return null;
          const rawCat = String(item.category ?? '').trim();
          const validCat = allowedCategories.has(rawCat)
            ? (rawCat as TrendingTopicItem['category'])
            : categoryFilter !== 'all'
              ? (categoryFilter as TrendingTopicItem['category'])
              : 'hayat_dersi';
          return {
            id: `trend-${Date.now()}-${idx}`,
            topic,
            shortLabel: String(item.shortLabel ?? topic.split(':')[0]).trim(),
            category: validCat,
            trendReason: String(
              item.trendReason ??
                (isEnglish
                  ? 'Resonating across short-form philosophy & psychology feeds.'
                  : 'Sosyal medyada yüksek kaydetme ve paylaşım potansiyeli taşıyor.'),
            ).trim(),
            trendTag: String(
              item.trendTag ?? (isEnglish ? 'Trending' : 'Gündem'),
            ).trim(),
            alternativeTitles: sanitizeAlternativeTitles(
              item.alternativeTitles,
              topic,
              languageMode,
            ),
          };
        })
        .filter((item): item is TrendingTopicItem => item !== null)
        .slice(0, 6);

      if (normalizedTopics.length === 0) {
        throw new Error('Canlı gündem konuları ayrıştırılamadı.');
      }

      const payload: TrendingTopicsPayload = {
        pulseSummary: String(
          parsed?.pulseSummary ??
            (isEnglish
              ? 'Live social media themes focused on emotional clarity and modern reflection.'
              : 'Sosyal medyada içsel farkındalık, modern yalnızlık ve anlam arayışı temaları öne çıkıyor.'),
        ).trim(),
        topics: normalizedTopics,
        sources,
        updatedAt: new Date().toISOString(),
        grounded,
      };

      const entry = {expiresAt: Date.now() + TRENDING_TTL_MS, payload};
      trendingCache.set(cacheKey, entry);
      try {
        fs.writeFileSync(diskCachePath, JSON.stringify(entry), 'utf8');
      } catch {
        // ignore disk cache write errors
      }

      res.json({...payload, fromCache: false});
    } catch (error) {
      if (isDailyQuotaError(error)) {
        res.status(429).json({
          code: 'QUOTA_EXCEEDED',
          error:
            'Günlük Gemini API kotası doldu. Kendi konunuzu yazabilir, önerilen konu başlıklarıyla devam edebilir veya Settings > Secrets panelinden faturalandırması açık bir API anahtarı seçebilirsiniz.',
        });
        return;
      }
      console.error('Trending topics error:', getErrorMessage(error));
      res.status(500).json({
        error: `Canlı gündem konuları alınamadı: ${getErrorMessage(error)}`,
      });
    }
  });

  app.post('/api/analyze-voice', async (req, res) => {
    try {
      const {ai} = getClients();
      const body = (req.body ?? {}) as {
        audioBase64?: string;
        mimeType?: string;
      };

      const audioBase64 = String(body.audioBase64 ?? '').trim();
      const mimeType = String(body.mimeType ?? 'audio/webm').trim() || 'audio/webm';

      if (!audioBase64) {
        res.status(400).json({error: 'Lütfen önce ses kaydı yapın veya ses dosyası yükleyin.'});
        return;
      }

      const audioPart = {
        inlineData: {
          mimeType,
          data: audioBase64,
        },
      };

      const promptPart = {
        text: [
          'Listen carefully to the uploaded/recorded speaker voice sample.',
          'Analyze pitch register, warmth, speaking pace, cadence, breathiness, and emotional delivery.',
          'Select the single closest matching narrator voice from: Kore (crystal-clear clean warm studio storyteller), Charon (deep calm baritone), Fenrir (resonant weighty documentary), Puck (clear youthful brisk storyteller).',
          'Return JSON with:',
          '- matchedVoice: exact name from [Kore, Charon, Fenrir, Puck]',
          '- profileSummary: 1 concise Turkish sentence describing the detected voice tone and pace (e.g. "Kalın bariton tını, ağır tempolu ve yakın mikrofon anlatım")',
          '- stylePrompt: detailed English Voice Design instruction for Gemini TTS so it mirrors this speaker’s pace, pitch energy, pauses, and warmth when speaking Turkish.',
        ].join('\n'),
      };

      const schemaConfig = {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            matchedVoice: {type: Type.STRING},
            profileSummary: {type: Type.STRING},
            stylePrompt: {type: Type.STRING},
          },
          required: ['matchedVoice', 'profileSummary', 'stylePrompt'],
        },
      };

      const response = await generateTextWithFallback(ai, {
        contents: {parts: [audioPart, promptPart]},
        config: schemaConfig,
        useThinkingLow: true,
        fallbackAttempts: 2,
      });

      const raw = (response.text ?? '').trim();
      const parsed = (extractJsonObject(raw) ?? {}) as {
        matchedVoice?: string;
        profileSummary?: string;
        stylePrompt?: string;
      };

      const allowed = new Set(['Kore', 'Charon', 'Fenrir', 'Puck']);
      const matchedVoice =
        parsed.matchedVoice && allowed.has(parsed.matchedVoice)
          ? parsed.matchedVoice
          : 'Kore';

      res.json({
        matchedVoice,
        profileSummary:
          parsed.profileSummary || 'Doğal ritimli kişisel anlatım profili',
        stylePrompt:
          parsed.stylePrompt ||
          'Speak in natural Turkish mirroring the speaker’s calm, intimate close-mic cadence and thoughtful pauses.',
      });
    } catch (error) {
      if (isDailyQuotaError(error)) {
        res.status(429).json({
          code: 'QUOTA_EXCEEDED',
          error:
            'Günlük Gemini API kotası doldu. Ses profili analizi için Settings > Secrets panelinden faturalandırması açık bir API anahtarı seçebilirsiniz.',
        });
        return;
      }
      console.error('Analyze voice error:', getErrorMessage(error));
      res.status(500).json({
        error: `Ses profili analiz edilemedi: ${getErrorMessage(error)}`,
      });
    }
  });

  app.post('/api/generate-script', async (req, res) => {
    try {
      const {ai} = getClients();
      const body = (req.body ?? {}) as {
        topic?: string;
        customScript?: string;
        fileBase64?: string;
        fileMimeType?: string;
        fileName?: string;
        category?: string;
        tone?: string;
        hookStyle?: 'question' | 'philosopher_quote' | 'confrontation';
        visualDensity?:
          | 'dynamic'
          | 'single'
          | 'lino_woodcut'
          | 'cinematic_horizon';
        languageMode?: 'tr' | 'en' | 'bilingual';
      };

      const topic = String(body.topic ?? '').trim();
      const customScript = String(body.customScript ?? '').trim();
      const fileBase64 = String(body.fileBase64 ?? '').trim();
      const fileMimeType = String(body.fileMimeType ?? '').trim();
      const fileName = String(body.fileName ?? '').trim();

      if (!topic && !customScript && !fileBase64) {
        res.status(400).json({
          error: 'Lütfen bir konu yazın, senaryo metni girin veya dosya ekleyin.',
        });
        return;
      }

      const category = String(body.category ?? 'hayat_dersi');
      const tone = String(body.tone ?? 'melankolik ve düşündürücü');
      const hookStyle = body.hookStyle ?? 'question';
      const visualDensity = body.visualDensity ?? 'dynamic';
      const languageMode = body.languageMode ?? 'tr';

      const hookInstruction =
        hookStyle === 'philosopher_quote'
          ? 'Sahne 1 GİRİŞ KANCASI: Tam olarak seçilen konuyla ve Sahne 2 akışıyla doğrudan bağlantılı ünlü bir filozof/düşünür (Seneca, Marcus Aurelius, Nietzsche, Camus, Schopenhauer, Epiktetos, Jung vb.) alıntısıyla açıl ve Sahne 2 metnine doğal köprü kur.'
          : hookStyle === 'confrontation'
            ? 'Sahne 1 GİRİŞ KANCASI: Konunun tam kalbine dokunan, izleyicinin konfor alanını sarsan sert ama empatik bir yüzleşme cümlesiyle açıl ve Sahne 2 metnine doğal köprü kur.'
            : 'Sahne 1 GİRİŞ KANCASI: Tam olarak bu konuyla bağlantılı, izleyiciyi hemen düşündüren güçlü bir soru ile açıl ve Sahne 2 metnine doğal köprü kur.';

      const densityInstruction =
        'Görsel yönetim: Sabit tek bir arka plan kullanma. Her sahnenin ortamını (setting), sembolik objesini (prop), ikinci karakter varlığını (companion) ve ışık duygusunu (mood) o sahnenin kendi senaryosu ve video konusuyla birebir bağlantılı seç.';

      const languageInstruction =
        languageMode === 'en'
          ? 'Dil: videoTitle, subtitle, title, caption, voiceover, carouselHeadline, carouselSummary, socialCopy, motionNote ve hookOptions alanlarının tamamını akıcı, edebi İNGİLİZCE yaz. Tüm captionSecondary alanlarını boş string ("") bırak.'
          : languageMode === 'bilingual'
            ? 'Dil: videoTitle, subtitle, title, caption, voiceover, carouselHeadline, carouselSummary, socialCopy ve hookOptions içindeki metinleri doğal TÜRKÇE yaz; AYRICA her sahnenin ve hookOption öğesinin "captionSecondary" alanına "caption" cümlesinin kısa, edebi İNGİLİZCE çevirisini yaz.'
            : 'Dil: Tüm metinleri doğal, edebi TÜRKÇE yaz. Tüm captionSecondary alanlarını boş string ("") bırak.';

      const sourceInstruction = customScript
        ? [
            'KAYNAK SENARYO METNİ (KULLANICININ YAZDIĞI / YÜKLEDİĞİ SENARYO):',
            `"""\n${customScript.slice(0, 12000)}\n"""`,
            'ÖNEMLİ: Kullanıcının verdiği bu senaryonun özünü, cümle yapısını ve anlamını koruyarak 5 sahneye böl. Eğer metin çok kısaysa anlamı bozmadan 5 sahnelik dış ses akışına uyarla; uzunsa en vurucu 5 sahnelik Reels akışına damıt.',
          ].join('\n')
        : fileBase64
          ? `Ekteki dosyadaki (${fileName || 'senaryo dosyası'}) metni/senaryoyu oku. İçeriğin özünü ve mesajını koruyarak tam olarak 5 sahnelik bir Reels/Shorts video kurgusuna böl.`
          : `Konu: "${topic}"`;

      const promptText = [
        'Sen "Zamansız\'ı (@zamansiz.i)" Instagram kanalı tarzında kısa dikey (Reels/Shorts) felsefe, psikoloji ve hayat dersi videoları yazan bir senaristsin.',
        sourceInstruction,
        topic && (customScript || fileBase64) ? `Başlık / Bağlam Notu: "${topic}"` : '',
        `Kategori: ${category}`,
        `Anlatım Tonu: ${tone}`,
        hookInstruction,
        densityInstruction,
        languageInstruction,
        'Bu içerik için tam olarak 5 sahnelik, akıcı, vurucu ve kendi içinde tutarlı bir video senaryosu üret.',
        'AYRICA "hookOptions" dizisinde bu KONUYA ve SAHNE 2-5 AKIŞINA %100 BAĞLI 3 farklı Sahne-1 giriş kancası alternatifi üret (style değerleri sırasıyla: "question", "philosopher_quote", "confrontation"). Her biri Sahne 2 dış sesine doğal bir geçiş yapmalı; alakasız genel klişe cümleler YAZMA.',
        'Kurallar:',
        '- ÇOK ÖNEMLİ — BİREBİR SENKRON METİN: Her sahnede ve her hookOption öğesinde "caption" ve "voiceover" BİREBİR AYNI CÜMLE OLMAK ZORUNDADIR (10-16 kelimelik akıcı, tek nefeste okunan vurucu metin). İzleyici ekranda okuduğu kelimeleri harfi harfine anlatıcıdan duymalıdır; asla farklı veya özet bir metin yazma.',
        '- KAYDIRMALI POST (CAROUSEL) EDEBİ DERİNLİK KURALLARI — ÇOK ÖNEMLİ: Her sahnede "carouselHeadline" (2-5 kelimelik şiirsel, çarpıcı başlık) ve "carouselSummary" (15-24 kelimelik, 1-2 kısa cümlelik, kalbe dokunan, edebi, duygu ve hissiyat dolu özlü metin) üret. Bu metin Reels "caption" / "voiceover" cümlelerinin BİREBİR KOPYASI OLMAMALI; aynı zamanda kuru, soğuk kişisel gelişim sloganı gibi de olmamalı — Zamansız\'ı (@zamansiz.i) üslubunda az sözle derin bir his bırakan, okuyanı duraksatan edebi cümleler yaz.',
        '- PAYLAŞIM AÇIKLAMASI & HASHTAGLER ("socialCopy"): Konuyla %100 bağlantılı olarak "reelsCaption" (kısa kanca + 2-3 satırlık düşündürücü özet + kaydet/yorum CTA + @zamansiz.i), "carouselCaption" (kaydırmaya ve kaydetmeye davet eden ayrı edebi açıklama + soru + @zamansiz.i) ve "hashtags" (TAM OLARAK 5 ADET konuyla doğrudan ilgili, popüler ve viral keşfet odaklı #hashtag — #zamansizi veya #zamansiz.i EKLEME; Türkçe karakterli ve ASCII yazımlardan hangisi Instagram keşfet ve doğru hedef kitle için daha güçlüyse onu seç, aynı kelimenin hem Türkçe hem ASCII halini tekrarlama) üret.',
        '- hookOptions içindeki seçili style ("' +
          hookStyle +
          '") ile Sahne 1 aynı olmalı; kullanıcı başka bir kancaya geçtiğinde Sahne 1 sorunsuzca Sahne 2 ile bağlanabilmeli.',
        '- "setting" alanı her sahnenin konusuna göre değişmeli (5 sahne boyunca çeşitlilik sağla): minimal_paper, tea_room, mountain_path, arch_study, city_dusk, quiet_water, misty_forest.',
        '- "pose" alanı şu değerlerden biri olmalı: standing_holding, sitting_looking, kneeling_mending, desk_creating, walking_contemplating, looking_up_light.',
        '- "prop" alanı sahnenin sembolik objesi olarak şu değerlerden biri olmalı: bowl_whole, bowl_broken, bowl_gold, boulder_hill, lantern_light, sun_leaves, mirror_reflection, book_pages, hourglass, flower_bloom, tea_bowl, candle_flame, phone_glow, bridge_path, compass_needle, lighthouse_beam, balance_scale, key_threshold, paper_boat, mask_truth, mountain_flag, heart_thread.',
        '- "companion" alanı: sahnede iki kişi (sohbet, ilişki, çay seremonisi, empati) varsa true, tek karakter ise false olmalı.',
        '- "mood" alanı sahnenin duygusuna göre: quiet, tense, melancholic veya luminous olmalı.',
        '- İlk sahne kanca (hook) ile giriş, 2-3. sahneler çatışma/sorgulama, 4. sahne kavrayış/dönüşüm olmalı.',
        '- SAHNE 5 (KALP KIRAN SON BİTİŞ CÜMLESİ — ÇOK ÖNEMLİ): 5. sahne sıradan bir özet veya teselli olmasın; dinleyicide "öyle bir şey söyledi ki kalbim parçalandı" hissi uyandıran sarsıcı bir patlama etkisi yaratsın. İlk cümle veya ilk kısım yumuşak bir kurulum olsun; ardından nokta (.) veya uzun tire (—) ile ayrılan SON KRİTİK CÜMLE az sözle, alçak sesle fısıldandığında nefesi kesen, çıplak ve unutulmaz bir vuruşla bitsin.',
      ]
        .filter(Boolean)
        .join('\n');

      const contentsPayload = fileBase64
        ? {
            parts: [
              {
                inlineData: {
                  mimeType: fileMimeType || 'application/pdf',
                  data: fileBase64,
                },
              },
              {text: promptText},
            ],
          }
        : promptText;

      const schemaConfig = {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            videoTitle: {
              type: Type.STRING,
              description: 'Kısa, edebi video başlığı.',
            },
            subtitle: {
              type: Type.STRING,
              description: 'Duygusal, şiirsel 8-12 kelimelik kapak alt başlığı.',
            },
            socialCopy: {
              type: Type.OBJECT,
              properties: {
                reelsCaption: {
                  type: Type.STRING,
                  description:
                    'Reels videosu için konuyla bağlantılı, kaydetme/yorum çağrılı açıklama metni.',
                },
                carouselCaption: {
                  type: Type.STRING,
                  description:
                    'Kaydırmalı post (Carousel) için kaydırmaya davet eden, ayrı açıklama metni.',
                },
                hashtags: {
                  type: Type.ARRAY,
                  items: {type: Type.STRING},
                  description: 'Konuyla ilgili popüler ve viral tam olarak 5 adet #hashtag (#zamansizi hariç).',
                },
              },
              required: ['reelsCaption', 'carouselCaption', 'hashtags'],
            },
            hookOptions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  style: {type: Type.STRING},
                  caption: {type: Type.STRING},
                  captionSecondary: {type: Type.STRING},
                  voiceover: {type: Type.STRING},
                },
                required: ['style', 'caption', 'captionSecondary', 'voiceover'],
              },
            },
            scenes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: {type: Type.INTEGER},
                  title: {type: Type.STRING},
                  caption: {type: Type.STRING},
                  captionSecondary: {type: Type.STRING},
                  voiceover: {type: Type.STRING},
                  carouselHeadline: {
                    type: Type.STRING,
                    description:
                      'Kaydırmalı post kartı için 2-5 kelimelik, şiirsel ve çarpıcı başlık.',
                  },
                  carouselSummary: {
                    type: Type.STRING,
                    description:
                      'Kaydırmalı post kartı için 15-24 kelimelik, Reels metninin kopyası olmayan, duygu ve edebi derinlik taşıyan 1-2 kısa cümle.',
                  },
                  motionNote: {type: Type.STRING},
                  setting: {type: Type.STRING},
                  pose: {type: Type.STRING},
                  prop: {type: Type.STRING},
                  companion: {type: Type.BOOLEAN},
                  mood: {type: Type.STRING},
                },
                required: [
                  'id',
                  'title',
                  'caption',
                  'captionSecondary',
                  'voiceover',
                  'carouselHeadline',
                  'carouselSummary',
                  'motionNote',
                  'setting',
                  'pose',
                  'prop',
                  'companion',
                  'mood',
                ],
              },
            },
          },
          required: [
            'videoTitle',
            'subtitle',
            'socialCopy',
            'hookOptions',
            'scenes',
          ],
        },
      };

      const scriptCacheKey = crypto
        .createHash('sha256')
        .update(
          JSON.stringify({
            v: 6,
            topic,
            customScript,
            fileHash: fileBase64
              ? crypto.createHash('sha256').update(fileBase64).digest('hex')
              : '',
            category,
            tone,
            hookStyle,
            visualDensity,
            languageMode,
          }),
        )
        .digest('hex');

      const diskScriptPath = path.join(
        SCRIPT_CACHE_DIR,
        `${scriptCacheKey}.json`,
      );
      let cachedScript = scriptCache.get(scriptCacheKey);
      if (!cachedScript) {
        try {
          if (fs.existsSync(diskScriptPath)) {
            cachedScript = JSON.parse(
              fs.readFileSync(diskScriptPath, 'utf8'),
            ) as Record<string, unknown>;
            scriptCache.set(scriptCacheKey, cachedScript);
          }
        } catch {
          // ignore disk read errors
        }
      }
      if (cachedScript) {
        res.json(cachedScript);
        return;
      }

      const response = await generateTextWithFallback(ai, {
        contents: contentsPayload,
        config: schemaConfig,
        useThinkingLow: true,
        fallbackAttempts: 3,
      });

      const raw = (response.text ?? '').trim();
      if (!raw) {
        res.status(500).json({error: 'Senaryo modeli boş yanıt döndürdü.'});
        return;
      }

      const parsed = extractJsonObject(raw);
      if (!parsed) {
        res.status(500).json({
          error: 'Senaryo modeli geçersiz JSON formatında yanıt döndürdü. Lütfen tekrar deneyin.',
        });
        return;
      }
      // Enforce exact caption === voiceover sync across all scenes & hooks + 5-hashtag cap
      if (Array.isArray(parsed.scenes)) {
        parsed.scenes = (parsed.scenes as Array<Record<string, unknown>>).map((sc) => {
          const synced = String(sc.voiceover ?? sc.caption ?? '').trim();
          return {...sc, caption: synced, voiceover: synced};
        });
      }
      if (Array.isArray(parsed.hookOptions)) {
        parsed.hookOptions = (parsed.hookOptions as Array<Record<string, unknown>>).map((h) => {
          const synced = String(h.voiceover ?? h.caption ?? '').trim();
          return {...h, caption: synced, voiceover: synced};
        });
      }
      if (parsed.socialCopy && typeof parsed.socialCopy === 'object') {
        const scCopy = parsed.socialCopy as Record<string, unknown>;
        if (typeof scCopy.reelsCaption === 'string') {
          scCopy.reelsCaption = scCopy.reelsCaption.replace(/@Zamansiz\.i/gi, '@zamansiz.i');
        }
        if (typeof scCopy.carouselCaption === 'string') {
          scCopy.carouselCaption = scCopy.carouselCaption.replace(/@Zamansiz\.i/gi, '@zamansiz.i');
        }
        if (Array.isArray(scCopy.hashtags)) {
          scCopy.hashtags = (scCopy.hashtags as unknown[])
            .map((t) => String(t ?? '').trim())
            .filter((t) => {
              const lower = t.toLowerCase();
              return lower && !lower.includes('zamansiz');
            })
            .slice(0, 5);
        }
      }
      scriptCache.set(scriptCacheKey, parsed);
      try {
        fs.writeFileSync(diskScriptPath, JSON.stringify(parsed), 'utf8');
      } catch {
        // ignore disk write errors
      }
      res.json(parsed);
    } catch (error) {
      const rawMsg = getErrorMessage(error);
      if (isDailyQuotaError(error)) {
        res.status(429).json({
          code: 'QUOTA_EXCEEDED',
          error:
            'Ücretsiz günlük Gemini API senaryo kotası doldu. "Senaryo Yaz" veya "Senaryo Dosyası Ekle" sekmesinden kendi metninizi kota harcamadan 5 sahneye bölebilir ya da Settings > Secrets panelinden faturalandırması açık bir API anahtarı seçebilirsiniz.',
        });
        return;
      }
      console.error('Generate script error:', rawMsg);
      if (isTransientError(error)) {
        res.status(429).json({
          code: 'TEMPORARY_OVERLOAD',
          error:
            'Yapay zekâ modelinde geçici bir yoğunluk yaşanıyor. Birkaç saniye bekleyip tekrar deneyin.',
        });
        return;
      }
      res.status(500).json({
        error: `Senaryo üretilemedi: ${rawMsg}`,
      });
    }
  });

  app.post('/api/generate-hooks', async (req, res) => {
    try {
      const {ai} = getClients();
      const body = (req.body ?? {}) as {
        topic?: string;
        scenes?: Array<{id: number; caption?: string; voiceover?: string}>;
        tone?: string;
        languageMode?: 'tr' | 'en' | 'bilingual';
      };

      const topic = String(body.topic ?? '').trim();
      const scenes = Array.isArray(body.scenes) ? body.scenes : [];
      const tone = String(body.tone ?? 'Melankolik ve Düşündürücü').trim();
      const languageMode = body.languageMode ?? 'tr';

      if (!topic && scenes.length === 0) {
        res.status(400).json({error: 'Kanca üretmek için konu veya senaryo metni gerekli.'});
        return;
      }

      const scriptDigest = scenes
        .map(
          (s) =>
            `Sahne ${s.id}: Ekran="${String(s.caption ?? '').trim()}" | Ses="${String(s.voiceover ?? '').trim()}"`,
        )
        .join('\n');

      const languageInstruction =
        languageMode === 'en'
          ? 'Dil: Tüm caption ve voiceover alanlarını akıcı, edebi İNGİLİZCE yaz. captionSecondary alanını "" bırak.'
          : languageMode === 'bilingual'
            ? 'Dil: Tüm caption ve voiceover alanlarını doğal TÜRKÇE yaz; AYRICA captionSecondary alanına caption cümlesinin kısa İNGİLİZCE çevirisini yaz.'
            : 'Dil: Tüm caption ve voiceover alanlarını doğal, çarpıcı TÜRKÇE yaz. captionSecondary alanını "" bırak.';

      const promptText = [
        'Sen "Zamansız\'ı (@zamansiz.i)" kanalı tarzında dikey (Reels/Shorts) felsefe ve psikoloji videoları için giriş kancası (Hook) uzmanısın.',
        `Video Konusu: "${topic || 'Kişisel Farkındalık'}"`,
        `Anlatım Tonu: ${tone}`,
        'Mevcut Senaryo Sahneleri:',
        scriptDigest,
        languageInstruction,
        'Görev: Yukarıdaki konu ve özellikle Sahne 2-5 akışıyla doğrudan bağlantılı 3 adet Sahne-1 giriş kancası (hook) üret:',
        '1. style: "question" -> İzleyiciyi konunun içine çeken, Sahne 2 dış sesine doğal bağlanan merak uyandırıcı soru.',
        '2. style: "philosopher_quote" -> Bu konuyla birebir örtüşen gerçek bir filozof/düşünür alıntısı (Seneca, Camus, Schopenhauer, Marcus Aurelius, Jung, Nietzsche, Epiktetos, Rumi vb.) ve Sahne 2 ile uyumlu kısa yorum.',
        '3. style: "confrontation" -> Konunun tam kalbine dokunan, Sahne 2 ile bütünleşen sarsıcı ama gerçekçi yüzleşme cümlesi.',
        'Kurallar:',
        '- Her hookOption doğrudan Sahne 2 metnine akmalı; konuyla ilgisiz genel klişeler yazma.',
        '- ÇOK ÖNEMLİ: "caption" ve "voiceover" BİREBİR AYNI CÜMLE OLMAK ZORUNDADIR (10-16 kelimelik hem ekranda okunan hem seslendirilen senkron kanca metni).',
      ].join('\n');

      const schemaConfig = {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            hookOptions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  style: {type: Type.STRING},
                  caption: {type: Type.STRING},
                  captionSecondary: {type: Type.STRING},
                  voiceover: {type: Type.STRING},
                },
                required: ['style', 'caption', 'captionSecondary', 'voiceover'],
              },
            },
          },
          required: ['hookOptions'],
        },
      };

      const response = await generateTextWithFallback(ai, {
        contents: promptText,
        config: schemaConfig,
        useThinkingLow: true,
        fallbackAttempts: 2,
      });

      const parsed = (extractJsonObject((response.text ?? '').trim()) ?? {}) as {
        hookOptions?: Array<{
          style: string;
          caption: string;
          captionSecondary: string;
          voiceover: string;
        }>;
      };
      const syncedHooks = (parsed.hookOptions ?? []).map((h) => {
        const synced = String(h.voiceover || h.caption || '').trim();
        return {...h, caption: synced, voiceover: synced};
      });
      res.json({hookOptions: syncedHooks});
    } catch (error) {
      if (isDailyQuotaError(error)) {
        res.status(429).json({
          code: 'QUOTA_EXCEEDED',
          error:
            'Günlük Gemini API kotası doldu. Kanca üretimi için Settings > Secrets panelinden faturalandırması açık bir API anahtarı seçebilirsiniz.',
        });
        return;
      }
      console.error('Generate hooks error:', getErrorMessage(error));
      res.status(500).json({
        error: `Konuya özel kancalar üretilemedi: ${getErrorMessage(error)}`,
      });
    }
  });

  app.post('/api/recommend-music', async (req, res) => {
    try {
      const {ai} = getClients();
      const body = (req.body ?? {}) as {
        topic?: string;
        category?: string;
        visualDensity?: string;
        hookStyle?: string;
        languageMode?: string;
      };

      const topic = String(body.topic ?? '').trim() || 'Felsefi Hayat Dersi';
      const category = String(body.category ?? 'hayat_dersi').trim();
      const visualDensity = String(body.visualDensity ?? 'single').trim();
      const hookStyle = String(body.hookStyle ?? 'question').trim();
      const isEnglish = body.languageMode === 'en';

      const availableGenres = [
        'darkwave (Darkwave Synth - Jakuzi tarzı, 135 BPM analog post-punk/synth)',
        'lofi_piano (Lo-Fi Melankolik Piyano, 76 BPM sıcak keçe piyano)',
        'cello_drone (Sinematik Çello & Yaylı, 70 BPM derin hüzün)',
        'vinyl_guitar (Gece Elektro & Dream Pop, 92 BPM yankılı arpej)',
        'ambient_pad (Ambient Meditatif Pad, 64 BPM davulsuz derin atmosfer)',
        'rain_piano (Gece Yağmuru & Keçe Piyano, 68 BPM yağmur sesi ve sakin piyano)',
        'ney_ambient (Doğu & Ney Esintili Meditatif Dem, 62 BPM nefesli ve mistik)',
        'noir_rhodes (Loş Gece Rhodes & Sub Bas, 80 BPM şehir gecesi ve melankoli)',
        'fireplace_strings (Şömine Çıtırtısı & Yumuşak Yaylı, 66 BPM sıcak iyileşme)',
      ];

      const promptText = [
        'Sen dikey felsefe ve psikoloji videoları için telifsiz ses tasarımı seçen bir müzik küratörüsün.',
        `Konu: "${topic}"`,
        `Kategori: ${category}`,
        `Görsel Konsept: ${visualDensity}`,
        `Kanca Stili: ${hookStyle}`,
        'Mevcut telifsiz müzik ve atmosfer havuzu:',
        ...availableGenres.map((g) => `- ${g}`),
        isEnglish
          ? 'Select the best 3 genres from the list above for this topic and visual concept. Write a concise 1-sentence reason in English for each.'
          : 'Yukarıdaki listeden bu konu ve görsel konseptle en güçlü duygu uyumu yakalayan 3 türü seç. Her biri için 1 kısa Türkçe cümleyle neden uyduğunu açıkla.',
        'Kural: genre alanı SADECE şu kimliklerden biri olmalı: darkwave, lofi_piano, cello_drone, vinyl_guitar, ambient_pad, rain_piano, ney_ambient, noir_rhodes, fireplace_strings.',
      ].join('\n');

      const schemaConfig = {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recommendations: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  genre: {type: Type.STRING},
                  reason: {type: Type.STRING},
                },
                required: ['genre', 'reason'],
              },
            },
          },
          required: ['recommendations'],
        },
      };

      const response = await generateTextWithFallback(ai, {
        contents: promptText,
        config: schemaConfig,
        useThinkingLow: true,
        fallbackAttempts: 2,
      });

      const allowedGenres = new Set([
        'darkwave',
        'lofi_piano',
        'cello_drone',
        'vinyl_guitar',
        'ambient_pad',
        'rain_piano',
        'ney_ambient',
        'noir_rhodes',
        'fireplace_strings',
      ]);
      const parsed = (extractJsonObject((response.text ?? '').trim()) ?? {}) as {
        recommendations?: Array<{genre?: string; reason?: string}>;
      };
      const recs = (parsed.recommendations ?? [])
        .filter((r) => r.genre && allowedGenres.has(r.genre))
        .slice(0, 3);

      res.json({recommendations: recs});
    } catch (error) {
      if (isDailyQuotaError(error)) {
        res.status(429).json({
          code: 'QUOTA_EXCEEDED',
          error:
            'Günlük Gemini API kotası doldu. Telifsiz müzik listesinden doğrudan seçim yapabilir veya Settings > Secrets panelinden faturalandırması açık bir API anahtarı seçebilirsiniz.',
        });
        return;
      }
      console.error('Recommend music error:', getErrorMessage(error));
      res.status(500).json({
        error: `Müzik önerisi alınamadı: ${getErrorMessage(error)}`,
      });
    }
  });

  async function decodeMp3ToFloat32Pcm(mp3Buf: Buffer): Promise<Float32Array> {
    const id = crypto.randomBytes(10).toString('hex');
    const inPath = path.join(os.tmpdir(), `zamansiz-dec-${id}.mp3`);
    const pcmPath = path.join(os.tmpdir(), `zamansiz-dec-${id}.pcm`);
    try {
      fs.writeFileSync(inPath, mp3Buf);
      const ffmpegBin = resolveFfmpegBinary();
      await execFileAsync(
        ffmpegBin,
        [
          '-y',
          '-i',
          inPath,
          '-ar',
          '24000',
          '-ac',
          '1',
          '-f',
          's16le',
          pcmPath,
        ],
        {timeout: 20_000, maxBuffer: 8 * 1024 * 1024},
      );
      return int16BufferToFloat32(fs.readFileSync(pcmPath));
    } finally {
      for (const p of [inPath, pcmPath]) {
        try {
          if (fs.existsSync(p)) fs.unlinkSync(p);
        } catch {
          // ignore cleanup
        }
      }
    }
  }

  async function encodeFloat32PcmToMp3(samples: Float32Array): Promise<Buffer> {
    const id = crypto.randomBytes(10).toString('hex');
    const pcmPath = path.join(os.tmpdir(), `zamansiz-enc-${id}.pcm`);
    const outPath = path.join(os.tmpdir(), `zamansiz-enc-${id}.mp3`);
    try {
      fs.writeFileSync(pcmPath, float32ToInt16Buffer(samples));
      const ffmpegBin = resolveFfmpegBinary();
      await execFileAsync(
        ffmpegBin,
        [
          '-y',
          '-f',
          's16le',
          '-ar',
          '24000',
          '-ac',
          '1',
          '-i',
          pcmPath,
          '-c:a',
          'libmp3lame',
          '-b:a',
          '96k',
          outPath,
        ],
        {timeout: 20_000, maxBuffer: 8 * 1024 * 1024},
      );
      return fs.readFileSync(outPath);
    } finally {
      for (const p of [pcmPath, outPath]) {
        try {
          if (fs.existsSync(p)) fs.unlinkSync(p);
        } catch {
          // ignore cleanup
        }
      }
    }
  }

  async function spliceNeuralLeadAndWhisperMp3(
    leadMp3: Buffer,
    whisperMp3: Buffer,
    breathPauseSec = 0.075,
  ): Promise<Buffer> {
    const [leadPcm, whisperPcm] = await Promise.all([
      decodeMp3ToFloat32Pcm(leadMp3),
      decodeMp3ToFloat32Pcm(whisperMp3),
    ]);
    const mergedPcm = spliceLeadAndNaturalWhisperPcm(
      leadPcm,
      whisperPcm,
      24000,
      breathPauseSec,
    );
    return encodeFloat32PcmToMp3(mergedPcm);
  }

  async function applyNaturalWhisperToSingleMp3(whisperMp3: Buffer): Promise<Buffer> {
    const pcm = await decodeMp3ToFloat32Pcm(whisperMp3);
    const whispered = synthesizeNaturalWhisperPcm(pcm, 24000, {
      targetRmsRatio: 0.58,
      breathMix: 0.88,
    });
    return encodeFloat32PcmToMp3(whispered);
  }

  async function synthesizeSingleNeuralClip(
    text: string,
    profile: NeuralVoiceProfile,
    language: SpeechLanguage = 'tr',
    isFinalPunch = false,
  ): Promise<{audioBase64: string; mimeType: string}> {
    const pronouncedText = normalizeSpeechPronunciation(text, language);
    const clauseSplit = isFinalPunch
      ? splitFinalWhisperClause(pronouncedText, language)
      : null;
    const hasTwoPartSplit = Boolean(
      clauseSplit && clauseSplit.leadText && clauseSplit.whisperText,
    );
    const cleanFullText = sanitizeNeuralTtsText(
      isFinalPunch
        ? prepareFinalWhisperSpeechText(pronouncedText, language)
        : pronouncedText,
    );
    const whisperRate = adjustRateForFinalWhisper(profile.rate);
    const clipHash = crypto
      .createHash('sha256')
      .update(
        `neural-v12|${language}|${profile.voice}|${profile.rate}|${whisperRate}|${isFinalPunch ? 'acoustic-formant-whisper' : 'std'}|${pronouncedText}`,
      )
      .digest('hex');
    const diskCachePath = path.join(DISK_CACHE_DIR, `${clipHash}.json`);

    try {
      if (fs.existsSync(diskCachePath)) {
        const cachedClip = JSON.parse(
          fs.readFileSync(diskCachePath, 'utf-8'),
        ) as {audioBase64?: string; mimeType?: string};
        if (cachedClip?.audioBase64) {
          return {
            audioBase64: cachedClip.audioBase64,
            mimeType: cachedClip.mimeType || 'audio/mpeg',
          };
        }
      }
    } catch {
      // ignore corrupt cache read
    }

    const synthesizeRawMp3 = async (
      segmentText: string,
      rateStr: string,
    ): Promise<Buffer> => {
      const attemptSynthesis = async (voiceShortName: string): Promise<Buffer> => {
        const tts = new MsEdgeTTS();
        try {
          await tts.setMetadata(
            voiceShortName,
            OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3,
          );
          const {audioStream} = tts.toStream(segmentText, {
            rate: rateStr,
          });

          return await new Promise<Buffer>((resolve, reject) => {
            const chunks: Buffer[] = [];
            const timer = setTimeout(() => {
              reject(new Error('Neural TTS synthesis timed out.'));
            }, 20000);

            audioStream.on('data', (chunk: Buffer | Uint8Array) => {
              chunks.push(Buffer.from(chunk));
            });
            audioStream.on('end', () => {
              clearTimeout(timer);
              const merged = Buffer.concat(chunks);
              if (!merged.length) {
                reject(new Error('Neural TTS returned empty audio stream.'));
                return;
              }
              resolve(merged);
            });
            audioStream.on('error', (err: unknown) => {
              clearTimeout(timer);
              reject(err);
            });
          });
        } finally {
          try {
            tts.close();
          } catch {
            // ignore close errors
          }
        }
      };

      const candidates = [
        profile.voice,
        profile.voice,
        profile.fallbackVoice,
      ];
      let lastErr: unknown = null;
      for (let i = 0; i < candidates.length; i++) {
        try {
          return await attemptSynthesis(candidates[i]);
        } catch (err) {
          lastErr = err;
          await new Promise((r) => setTimeout(r, 250 * (i + 1)));
        }
      }
      throw lastErr ?? new Error('Neural TTS synthesis failed.');
    };

    let audioBuffer: Buffer;
    if (hasTwoPartSplit && clauseSplit) {
      const leadClean = sanitizeNeuralTtsText(clauseSplit.leadText);
      const whisperClean = sanitizeNeuralTtsText(clauseSplit.whisperText);
      const [leadMp3, whisperMp3] = await Promise.all([
        synthesizeRawMp3(leadClean, profile.rate),
        synthesizeRawMp3(whisperClean, whisperRate),
      ]);
      try {
        audioBuffer = await spliceNeuralLeadAndWhisperMp3(leadMp3, whisperMp3, 0.075);
      } catch (spliceErr) {
        console.warn(
          'Neural whisper splice fallback to single clip:',
          getErrorMessage(spliceErr),
        );
        audioBuffer = await synthesizeRawMp3(cleanFullText, whisperRate);
      }
    } else if (isFinalPunch) {
      const rawWhisper = await synthesizeRawMp3(cleanFullText, whisperRate);
      try {
        audioBuffer = await applyNaturalWhisperToSingleMp3(rawWhisper);
      } catch {
        audioBuffer = rawWhisper;
      }
    } else {
      audioBuffer = await synthesizeRawMp3(cleanFullText, profile.rate);
    }

    const payload = {
      audioBase64: audioBuffer.toString('base64'),
      mimeType: 'audio/mpeg',
    };
    try {
      fs.writeFileSync(diskCachePath, JSON.stringify(payload), 'utf-8');
    } catch {
      // ignore disk cache write errors
    }
    return payload;
  }

  async function synthesizeScenesWithNeuralFree(
    validScenes: Array<{id: number; text: string; isFinalPunch?: boolean}>,
    profile: NeuralVoiceProfile,
    language: SpeechLanguage = 'tr',
  ): Promise<VoiceoverClip[]> {
    // Synthesize in parallel (max 5 scenes -> finishes in ~1.2s total!)
    return Promise.all(
      validScenes.map(async (scene) => {
        const clip = await synthesizeSingleNeuralClip(
          scene.text,
          profile,
          language,
          Boolean(scene.isFinalPunch),
        );
        return {
          id: scene.id,
          audioBase64: clip.audioBase64,
          mimeType: clip.mimeType,
        };
      }),
    );
  }

  app.get('/api/tts-quota', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    res.json({
      dayKey: ttsQuotaState.dayKey,
      quota: getTtsQuotaSnapshot(),
    });
  });

  app.post('/api/generate-voiceover', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        scenes?: Array<{id: number; text: string; isFinalPunch?: boolean}>;
        stylePrompt?: string;
        voiceName?: string;
        presetId?: string;
        language?: 'tr' | 'en' | 'bilingual';
        voiceEngine?: string;
        whisperFinalScene?: boolean;
        isSamplePreview?: boolean;
      };

      const scenes = body.scenes;
      if (!Array.isArray(scenes) || scenes.length === 0) {
        res.status(400).json({error: 'En az bir sahne metni gereklidir.'});
        return;
      }

      const whisperFinalScene = body.whisperFinalScene !== false;
      const validScenes = scenes
        .map((s) => ({
          id: s.id,
          text: String(s.text ?? '').trim(),
          isFinalPunch: Boolean(whisperFinalScene && s.isFinalPunch),
        }))
        .filter((s) => Boolean(s.text));

      if (validScenes.length === 0) {
        res.status(400).json({error: 'Seslendirilecek geçerli metin bulunamadı.'});
        return;
      }

      const allowedVoices = new Set([
        'Enceladus',
        'Orus',
        'Algenib',
        'Iapetus',
        'Schedar',
        'Achird',
        'Aoede',
        'Sulafat',
        'Charon',
        'Fenrir',
        'Puck',
        'Kore',
        'Zephyr',
      ]);
      const voiceName =
        body.voiceName && allowedVoices.has(body.voiceName)
          ? body.voiceName
          : 'Enceladus';

      const mapVoiceForGemini38 = (v: string): string => {
        if (['Charon', 'Fenrir', 'Puck', 'Kore', 'Zephyr'].includes(v)) return v;
        if (v === 'Enceladus' || v === 'Algenib') return 'Charon';
        if (v === 'Orus' || v === 'Schedar') return 'Fenrir';
        if (v === 'Iapetus' || v === 'Achird') return 'Puck';
        if (v === 'Aoede') return 'Kore';
        if (v === 'Sulafat') return 'Zephyr';
        return 'Charon';
      };

      const speechLanguage: SpeechLanguage =
        body.language === 'en' || body.language === 'bilingual'
          ? body.language
          : 'tr';

      const baseStylePrompt =
        body.stylePrompt?.trim() ||
        'Speak in natural, warm, heartfelt Turkish like a close friend telling a quiet story late at night — relaxed human rhythm, genuine emotion, and unhurried natural pauses.';
      const combinedRawText = validScenes.map((s) => s.text).join(' ');
      const stylePrompt = containsForeignPronunciationTerm(combinedRawText)
        ? `${baseStylePrompt} ${buildPronunciationStyleHint(speechLanguage)}`
        : baseStylePrompt;
      const finalWhisperStylePrompt = buildFinalWhisperStylePrompt(
        stylePrompt,
        speechLanguage,
      );
      void buildPureWhisperTailStylePrompt;

      const spokenScenes = validScenes.map((s) => {
        const normalized = normalizeSpeechPronunciation(s.text, speechLanguage);
        return {
          id: s.id,
          isFinalPunch: s.isFinalPunch,
          text: normalized,
        };
      });

      const voiceEngineMode = normalizeVoiceEngineMode(body.voiceEngine);
      const neuralProfile = resolveNeuralVoiceProfile({
        presetId: body.presetId,
        voiceName,
        language: speechLanguage,
        stylePrompt: baseStylePrompt,
      });

      const cacheKey = JSON.stringify({
        v: 8,
        voiceEngineMode,
        voiceName,
        presetId: body.presetId ?? '',
        language: speechLanguage,
        stylePrompt,
        whisperFinalScene,
        scenes: spokenScenes,
      });

      // Mode 1: Explicit Unlimited Free Neural TTS (zero Gemini quota used)
      if (voiceEngineMode === 'neural_free') {
        const clips = await synthesizeScenesWithNeuralFree(
          validScenes,
          neuralProfile,
          speechLanguage,
        );
        res.json({
          clips,
          voiceName,
          engine: 'neural_free' as ResolvedVoiceEngine,
          engineLabel: neuralProfile.labelTr,
          fallbackUsed: false,
          batched: false,
          cached: false,
          quota: getTtsQuotaSnapshot(),
        });
        return;
      }

      // Check memory cache (only reuse when engine wasn't forced to neural_free)
      const cached = voiceoverCache.get(cacheKey);
      if (cached) {
        res.json({
          clips: cached,
          voiceName,
          engine: 'gemini' as ResolvedVoiceEngine,
          engineLabel: 'Gemini TTS (Önbellek)',
          fallbackUsed: false,
          batched: true,
          cached: true,
          quota: getTtsQuotaSnapshot(),
        });
        return;
      }

      const isModelInCooldown = (model: string) =>
        (ttsModelCooldownUntil.get(model) ?? 0) > Date.now();
      const markModelCooldown = (model: string) => {
        ttsModelCooldownUntil.set(model, Date.now() + TTS_DAILY_COOLDOWN_MS);
      };

      const getGeminiClipCachePath = (text: string, isFinalPunch: boolean) => {
        const clipHash = crypto
          .createHash('sha256')
          .update(
            `gemini-v8|${isFinalPunch ? '31-whisper-tag' : 'std'}|${speechLanguage}|${voiceName}|${text}`,
          )
          .digest('hex');
        return path.join(DISK_CACHE_DIR, `${clipHash}.json`);
      };

      const readGeminiDiskClip = (
        id: number,
        text: string,
        isFinalPunch: boolean,
      ): VoiceoverClip | null => {
        try {
          const p = getGeminiClipCachePath(text, isFinalPunch);
          if (fs.existsSync(p)) {
            const cachedClip = JSON.parse(fs.readFileSync(p, 'utf-8')) as {
              audioBase64?: string;
              mimeType?: string;
            };
            if (cachedClip?.audioBase64) {
              return {
                id,
                audioBase64: cachedClip.audioBase64,
                mimeType: cachedClip.mimeType || 'audio/wav',
              };
            }
          }
        } catch {
          // ignore corrupt cache read
        }
        return null;
      };

      const writeGeminiDiskClip = (
        text: string,
        isFinalPunch: boolean,
        audioBase64: string,
        mimeType: string,
      ) => {
        try {
          fs.writeFileSync(
            getGeminiClipCachePath(text, isFinalPunch),
            JSON.stringify({audioBase64, mimeType}),
            'utf-8',
          );
        } catch {
          // ignore disk cache write errors
        }
      };

      // Check per-scene Gemini disk cache first (keyed by pronunciation-normalized text + whisper mode)
      const resolvedById = new Map<number, VoiceoverClip>();
      const uncachedScenes: Array<{id: number; text: string; isFinalPunch: boolean}> = [];
      for (const scene of spokenScenes) {
        const hit = readGeminiDiskClip(scene.id, scene.text, scene.isFinalPunch);
        if (hit) {
          resolvedById.set(scene.id, hit);
        } else {
          uncachedScenes.push(scene);
        }
      }

      if (uncachedScenes.length === 0) {
        const clips = spokenScenes.map((s) => resolvedById.get(s.id)!);
        voiceoverCache.set(cacheKey, clips);
        res.json({
          clips,
          voiceName,
          engine: 'gemini' as ResolvedVoiceEngine,
          engineLabel: 'Gemini TTS (Önbellek)',
          fallbackUsed: false,
          batched: false,
          cached: true,
          quota: getTtsQuotaSnapshot(),
        });
        return;
      }

      // Try Gemini TTS using SINGLE-REQUEST batching (active Gemini 3.1 Studio TTS first!)
      let geminiError: unknown = null;
      let usedBatchedGemini = false;
      let usedGeminiModelName = 'gemini-3.1-flash-tts-preview';

      try {
        const {ttsAi} = getClients();
        // Prioritize gemini-3.1-flash-tts-preview (active studio-grade zero-accent
        // multilingual TTS with all 30 distinct voices + native [whispering] tag),
        // then fall through to 3.8 / 2.5 if needed.
        const candidateModels = [
          'gemini-3.1-flash-tts-preview',
          'gemini-3.8-flash-lite-tts',
          'gemini-3.8-flash-tts',
          'gemini-2.5-flash-preview-tts',
        ];

        const callGeminiTts = async (
          textPayload: string,
          style: string,
          whisperSplit?: {leadText: string; whisperText: string} | null,
        ) => {
          let ttsResponse;
          let lastModelError: unknown = null;

          for (const model of candidateModels) {
            if (isModelInCooldown(model)) {
              continue;
            }
            const isGemini31Tts = model.startsWith('gemini-3.1-');
            const isGemini25Tts = model.startsWith('gemini-2.5-');
            const effectiveVoiceName =
              isGemini31Tts || isGemini25Tts
                ? voiceName
                : mapVoiceForGemini38(voiceName);

            // Gemini 3.1 Flash TTS works best with PURE native spoken text (zero English
            // instruction wrappers that can bleed an English accent or return empty audio!)
            // and natively supports inline `[whispering]` tags right inside the sentence.
            const gemini31Transcript =
              whisperSplit && whisperSplit.whisperText
                ? whisperSplit.leadText
                  ? `${whisperSplit.leadText} [whispering] ${whisperSplit.whisperText}`
                  : `[whispering] ${whisperSplit.whisperText}`
                : textPayload;

            const contentsPayload = isGemini31Tts
              ? [
                  {
                    role: 'user',
                    parts: [{text: gemini31Transcript}],
                  },
                ]
              : isGemini25Tts
                ? [
                    {
                      role: 'user',
                      parts: [
                        {
                          text: buildGeminiDirectorPrompt({
                            textPayload,
                            style,
                            language: speechLanguage,
                            whisperSplit,
                          }),
                        },
                      ],
                    },
                  ]
                : [
                    {
                      role: 'user',
                      parts: [
                        {
                          text: textPayload,
                          speechMetadata: {
                            style,
                          },
                        },
                      ],
                    },
                  ];

            try {
              ttsResponse = await withRetry(
                () =>
                  ttsAi.models.generateContent({
                    model,
                    contents: contentsPayload,
                    config: {
                      responseModalities: ['AUDIO'],
                      speechConfig: {
                        voiceConfig: {
                          prebuiltVoiceConfig: {
                            voiceName: effectiveVoiceName,
                          },
                        },
                      },
                    },
                  }),
                2,
                isGemini31Tts ? 10_000 : 4500,
              );
              const candidateAudio =
                ttsResponse.candidates?.[0]?.content?.parts?.find((part) =>
                  Boolean(part.inlineData?.data),
                )?.inlineData?.data;
              if (!candidateAudio) {
                throw new Error(`${model} boş ses döndürdü.`);
              }
              usedGeminiModelName = model;
              persistTtsQuotaState(
                applyGeminiTtsSuccessToState(ttsQuotaState, model),
              );
              break;
            } catch (modelErr) {
              lastModelError = modelErr;
              if (isDailyQuotaError(modelErr)) {
                markModelCooldown(model);
                persistTtsQuotaState(
                  applyGeminiTtsExhaustedToState(
                    ttsQuotaState,
                    model,
                    getErrorMessage(modelErr),
                  ),
                );
                continue;
              }
              if (isTransientError(modelErr)) {
                continue;
              }
              throw modelErr;
            }
          }

          if (!ttsResponse) {
            throw (
              lastModelError ??
              new Error(
                'GenerateRequestsPerDay: Tüm Gemini TTS modellerinde günlük kota doldu.',
              )
            );
          }

          const audioPart = ttsResponse.candidates?.[0]?.content?.parts?.find(
            (part) => Boolean(part.inlineData?.data),
          );
          const rawAudioBase64 = audioPart?.inlineData?.data;
          if (!rawAudioBase64) {
            throw new Error('Gemini ses verisi boş döndü.');
          }
          const rawMime = audioPart?.inlineData?.mimeType || 'audio/wav';
          // Wrap raw L16 PCM from gemini-2.5-flash-preview-tts into standard RIFF WAV
          const wavBuffer = ensureWavBuffer(
            Buffer.from(rawAudioBase64, 'base64'),
            rawMime,
          );
          return {
            audioBase64: wavBuffer.toString('base64'),
            mimeType: 'audio/wav',
          };
        };

        const regularUncached = uncachedScenes.filter((s) => !s.isFinalPunch);
        const finalUncached = uncachedScenes.filter((s) => s.isFinalPunch);

        if (regularUncached.length > 1) {
          // Single-request batch for regular scenes -> 4x quota savings while reserving whisper delivery for final punch!
          const batchedText = buildBatchedTtsScript(
            regularUncached.map((s) => s.text),
          );
          const batchedStyle = `${stylePrompt} Leave a clear, calm 1.2-second silent pause at every ellipsis paragraph break without ever reading numbers, dots, or symbols aloud.`;
          const rawCombined = await callGeminiTts(batchedText, batchedStyle);
          const wavBuf = Buffer.from(rawCombined.audioBase64, 'base64');
          const splitResult = splitWavIntoScenes(
            wavBuf,
            regularUncached.map((s) => s.text),
          );

          if (
            splitResult &&
            splitResult.clips.length === regularUncached.length
          ) {
            usedBatchedGemini = true;
            for (let i = 0; i < regularUncached.length; i++) {
              const scene = regularUncached[i];
              const b64 = splitResult.clips[i].toString('base64');
              writeGeminiDiskClip(scene.text, false, b64, 'audio/wav');
              resolvedById.set(scene.id, {
                id: scene.id,
                audioBase64: b64,
                mimeType: 'audio/wav',
              });
            }
          } else {
            throw new Error(
              'Tek istekli ses bölme doğrulaması geçemedi; yedek motora geçiliyor.',
            );
          }
        } else if (regularUncached.length === 1) {
          const singleScene = regularUncached[0];
          const resClip = await callGeminiTts(singleScene.text, stylePrompt);
          writeGeminiDiskClip(
            singleScene.text,
            false,
            resClip.audioBase64,
            resClip.mimeType,
          );
          resolvedById.set(singleScene.id, {
            id: singleScene.id,
            audioBase64: resClip.audioBase64,
            mimeType: resClip.mimeType,
          });
        }

        // Single-breath natural Gemini TTS delivery for final punchline scene(s):
        // Never splices two separate recordings mid-sentence. Speaks the entire line in
        // ONE continuous human flow, naturally softening into an intimate whisper across
        // the full closing phrase (e.g. "yok olmaktır o.").
        for (const finalScene of finalUncached) {
          const split = splitFinalWhisperClause(finalScene.text, speechLanguage);
          const continuousLine =
            split.leadText && split.whisperText
              ? `${split.leadText} ${split.whisperText}`
              : split.whisperText || finalScene.text;
          const naturalWhisperPrompt = buildNaturalFlowFinalWhisperPrompt(
            stylePrompt,
            speechLanguage,
            split.leadText,
            split.whisperText,
          );
          const resClip = await callGeminiTts(
            continuousLine,
            naturalWhisperPrompt,
            split.whisperText
              ? {leadText: split.leadText, whisperText: split.whisperText}
              : null,
          );
          const finalAudioBase64 = resClip.audioBase64;
          const finalMimeType = resClip.mimeType;

          writeGeminiDiskClip(
            finalScene.text,
            true,
            finalAudioBase64,
            finalMimeType,
          );
          resolvedById.set(finalScene.id, {
            id: finalScene.id,
            audioBase64: finalAudioBase64,
            mimeType: finalMimeType,
          });
        }
      } catch (err) {
        geminiError = err;
      }

      if (!geminiError) {
        const clips = validScenes.map((s) => resolvedById.get(s.id)!);
        voiceoverCache.set(cacheKey, clips);
        const modelTag = usedGeminiModelName.includes('3.1')
          ? 'Gemini 3.1 Studio'
          : usedGeminiModelName.includes('3.8')
            ? 'Gemini 3.8 Studio'
            : 'Gemini 2.5 Studio';
        res.json({
          clips,
          voiceName,
          engine: 'gemini' as ResolvedVoiceEngine,
          engineLabel: usedBatchedGemini
            ? `${modelTag} · ${voiceName} (Tek İstek)`
            : `${modelTag} · ${voiceName}`,
          fallbackUsed: false,
          batched: usedBatchedGemini,
          cached: false,
          quota: getTtsQuotaSnapshot(),
        });
        return;
      }

      // Never silently play a copycat fallback voice during a voice-actor sample preview
      // OR during a brief 15-second per-minute (RPM) rate limit! Only fall back to
      // zero-accent Native Turkish Neural TTS when daily Gemini quota is truly exhausted
      // on full video synthesis.
      const quotaHit = isDailyQuotaError(geminiError);
      const rateLimitHit = isRateLimitError(geminiError);
      if (body.isSamplePreview && (rateLimitHit || !quotaHit)) {
        throw geminiError;
      }
      if (voiceEngineMode === 'auto' && !rateLimitHit) {
        const rawErr = getErrorMessage(geminiError);
        console.warn(
          `Gemini TTS unavailable (${quotaHit ? 'daily quota' : rawErr.slice(0, 140)}); falling back to native Turkish Neural TTS (${neuralProfile.voice}).`,
        );

        const neuralClips = await synthesizeScenesWithNeuralFree(
          validScenes,
          neuralProfile,
          speechLanguage,
        );
        res.json({
          clips: neuralClips,
          voiceName,
          engine: 'neural_free' as ResolvedVoiceEngine,
          engineLabel: neuralProfile.labelTr,
          fallbackUsed: true,
          fallbackReason: quotaHit
            ? 'Gemini günlük seslendirme kotası dolduğu için saf Türkçe yedek ses motoru devreye girdi.'
            : 'Gemini seslendirme servisi yoğun olduğu için saf Türkçe yedek ses motoru devreye girdi.',
          batched: false,
          cached: false,
          quota: getTtsQuotaSnapshot(),
        });
        return;
      }

      throw geminiError;
    } catch (error) {
      const rawMsg = getErrorMessage(error);
      if (isDailyQuotaError(error)) {
        console.warn('TTS daily quota exhausted:', rawMsg.slice(0, 300));
        res.status(429).json({
          code: 'QUOTA_EXCEEDED',
          error:
            'Günlük ücretsiz Gemini seslendirme kotası doldu. Sınırsız Neural Ses modunu seçebilir veya Settings > Secrets panelinden faturalandırması açık bir GEMINI_API_KEY tanımlayabilirsiniz.',
          quota: getTtsQuotaSnapshot(),
        });
        return;
      }
      if (isRateLimitError(error)) {
        console.warn('TTS per-minute rate limit hit:', rawMsg.slice(0, 300));
        res.status(429).json({
          code: 'RATE_LIMITED',
          error:
            'Dakikalık seslendirme hız sınırına ulaşıldı. Birkaç saniye bekleyip tekrar deneyin.',
          quota: getTtsQuotaSnapshot(),
        });
        return;
      }
      console.error('Generate voiceover error:', rawMsg);
      res.status(500).json({
        error: `Seslendirme üretilemedi: ${rawMsg}`,
      });
    }
  });

  app.get('/api/online-music', async (req, res) => {
    try {
      const rawQuery = typeof req.query.q === 'string' ? req.query.q.slice(0, 80) : '';
      const rawCat = typeof req.query.category === 'string' ? req.query.category : 'all';
      const allowedCats = new Set<OnlineMusicCategory>([
        'all',
        'piano',
        'cinematic',
        'synth',
        'lofi',
        'noir',
        'ambient',
      ]);
      const category: OnlineMusicCategory = allowedCats.has(rawCat as OnlineMusicCategory)
        ? (rawCat as OnlineMusicCategory)
        : 'all';

      const {pieces} = await getOnlineMusicCatalog();
      const tracks = searchOnlineMusicCatalog({
        rawPieces: pieces,
        query: rawQuery,
        category,
        limit: 12,
      });

      res.json({
        tracks,
        totalCatalogCount: pieces.length || CURATED_POPULAR_ONLINE_TRACKS.length,
        source: 'Incompetech CC-BY 4.0',
      });
    } catch (error) {
      console.error('Online music catalog error:', getErrorMessage(error));
      res.status(500).json({
        error: 'Online müzik kütüphanesi şu an yüklenemedi.',
      });
    }
  });

  app.get('/api/audio-proxy', async (req, res) => {
    try {
      const file = typeof req.query.file === 'string' ? req.query.file.trim() : '';
      if (!isValidOnlineMusicFilename(file)) {
        res.status(400).json({error: 'Geçersiz ses dosyası adı.'});
        return;
      }

      const {validFilenames} = await getOnlineMusicCatalog();
      if (!validFilenames.has(file)) {
        res.status(404).json({error: 'İstenen müzik parça kataloğunda bulunamadı.'});
        return;
      }

      const cacheHash = crypto.createHash('sha256').update(file).digest('hex');
      const cachePath = path.join(MUSIC_CACHE_DIR, `${cacheHash}.mp3`);
      if (fs.existsSync(cachePath)) {
        const cachedBytes = fs.readFileSync(cachePath);
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.send(cachedBytes);
        return;
      }

      const upstreamUrl = `${INCOMPETECH_MP3_BASE_URL}${encodeURIComponent(file)}`;
      const upstream = await fetch(upstreamUrl, {
        headers: {'User-Agent': 'ZamansizStudio/1.0'},
        signal: AbortSignal.timeout(15000),
      });
      if (!upstream.ok) {
        res.status(500).json({error: 'Müzik dosyası uzak sunucudan alınamadı.'});
        return;
      }

      const contentLen = Number(upstream.headers.get('content-length') || '0');
      if (contentLen > MAX_PROXY_AUDIO_BYTES) {
        res.status(413).json({error: 'Müzik dosyası boyut sınırını aşıyor.'});
        return;
      }

      const arrayBuffer = await upstream.arrayBuffer();
      if (arrayBuffer.byteLength > MAX_PROXY_AUDIO_BYTES) {
        res.status(413).json({error: 'Müzik dosyası boyut sınırını aşıyor.'});
        return;
      }

      const buffer = Buffer.from(arrayBuffer);
      try {
        fs.writeFileSync(cachePath, buffer);
      } catch {
        // ignore tmp cache write failure
      }

      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buffer);
    } catch (error) {
      console.error('Audio proxy error:', getErrorMessage(error));
      res.status(500).json({error: 'Müzik akışı alınırken bir hata oluştu.'});
    }
  });

  // Guarantee /api/* requests never fall through to Vite/SPA HTML fallback or Express HTML error pages
  app.use('/api', (_req, res) => {
    res.status(404).json({
      error: 'İstenen API uç noktası bulunamadı.',
    });
  });

  app.use(
    (
      err: unknown,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction,
    ) => {
      if (res.headersSent) {
        next(err);
        return;
      }
      const rawStatus =
        typeof (err as {status?: unknown})?.status === 'number'
          ? (err as {status: number}).status
          : typeof (err as {statusCode?: unknown})?.statusCode === 'number'
            ? (err as {statusCode: number}).statusCode
            : 500;
      // Avoid 403/502/503/504 which Nginx intercepts with HTML error pages
      const status =
        rawStatus === 403
          ? 400
          : rawStatus === 502 || rawStatus === 503 || rawStatus === 504
            ? 500
            : rawStatus;
      if (req.path.startsWith('/api/') || req.originalUrl.startsWith('/api/')) {
        res.status(status).json({
          error:
            status === 413
              ? 'Gönderilen dosya veya içerik boyutu sunucu sınırını aşıyor.'
              : `Sunucu isteği işlenirken hata oluştu: ${getErrorMessage(err)}`,
        });
        return;
      }
      next(err);
    },
  );

  if (process.env.NODE_ENV !== 'production') {
    const {createServer} = await import('vite');
    const vite = await createServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {Fragment, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Archive,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileText,
  Film,
  Images,
  Maximize2,
  Mic,
  Music,
  Pause,
  PenLine,
  Play,
  RefreshCw,
  Sparkles,
  RotateCcw,
  Search,
  Share2,
  Sliders,
  Square,
  TrendingUp,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  getDefaultBpmForGenre,
  LiveDarkwavePlayer,
  renderDarkwaveTrackWav,
  MUSIC_CLIP_DURATION_SEC,
  type MusicGenre,
} from './utils/darkwaveSynth';
import {
  deriveCarouselReflectionQuestion,
  renderCarouselSlides,
  type CarouselSlide,
  type OutputLanguageMode,
} from './utils/carouselRenderer';
import {
  generateSocialCopy,
  type AiSocialCopyPayload,
} from './utils/socialCopyGenerator';
import {getStaleVoiceSceneIds} from './utils/pronunciationNormalizer';
import {
  getPopularAlternativeHeadlines,
  sanitizeAlternativeTitles,
} from './utils/trendingTitles';
import {parseApiJsonResponse} from './utils/safeFetchJson';
import {CAROUSEL_ANGLES, type CarouselAngleId} from './utils/carouselAngles';
import {BrandCardCanvas} from './components/BrandCardCanvas';
import {SocialPublishCopyPanel} from './components/SocialPublishCopyPanel';
import {InstagramPublishPanel} from './components/InstagramPublishPanel';
import {GoogleDrivePanel} from './components/GoogleDrivePanel';
import {
  VideoArchiveSection,
  type ArchiveBusyAction,
} from './components/VideoArchiveSection';
import {OfflineIndicator, PWAInstallButton} from './components/PWAInstallButton';
import type {SavedDriveProjectPayload} from './utils/googleDriveUtils';
import type {User as FirebaseAuthUser} from 'firebase/auth';
import {
  DriveUnauthorizedError,
  clearGoogleDriveAccessToken,
  deleteDriveArchiveEntry,
  downloadDriveFileBlob,
  getCurrentGoogleDriveUser,
  getGoogleDriveAccessToken,
  googleDriveSignIn,
  initGoogleDriveAuth,
  listDriveArchiveEntries,
  loadDriveArchiveSnapshot,
  logoutGoogleDrive,
  saveArchiveEntryToDrive,
  subscribeGoogleDriveAuthChange,
} from './services/googleDriveAuth';
import {
  deleteFirestoreArchiveEntry,
  getFirestoreArchiveSnapshot,
  listFirestoreArchiveEntries,
  saveFirestoreArchiveEntry,
  updateFirestoreArchiveDriveSync,
} from './services/firestoreArchive';
import {
  deleteArchivedVideoRecord,
  getArchivedVideoRecord,
  mergeLocalAndDriveArchiveEntries,
  saveArchivedVideoRecord,
  triggerArchiveBlobDownload,
  type ArchivedTopicEntry,
  type ArchivedVideoSnapshot,
} from './utils/videoArchiveDb';
import {
  computeOutroSwellVolume,
  DEFAULT_INTRO_DURATION_SEC,
  DEFAULT_OUTRO_DURATION_SEC,
  INTRO_FADE_IN_SEC,
  OUTRO_FADE_OUT_SEC,
  OUTRO_SWELL_RAMP_SEC,
  resolvePlayStartState,
} from './utils/playbackTimeline';
import {
  drawAmbientParticles,
  drawAnimatedSketchScene,
  drawWatercolorGlow,
  isDarkVisualDensity,
  renderSketchFrameDataUrl,
  THEME_PALETTES,
  type ThemeCategory,
  type VisualDensity,
} from './utils/sketchRenderer';
import {
  deriveSceneVisualPlan,
  getRecommendedPropsForScene,
  SCENE_FLOW_PRESETS,
  SCENE_POSE_LABELS,
  SCENE_PROP_LABELS,
  SCENE_SETTING_LABELS,
  type SceneFlowPresetId,
  type SceneMood,
  type SceneSetting,
} from './utils/sceneVisuals';
import {
  CURATED_POPULAR_ONLINE_TRACKS,
  ONLINE_MUSIC_CATEGORIES,
  type OnlineMusicCategory,
  type OnlineMusicTrack,
} from './utils/onlineMusicCatalog';
import {
  exportVerticalMp4Video,
  getActiveSubtitleState,
  transcodeVideoBlobToMp4,
} from './utils/videoExporter';
import {
  buildWordTimingsFromAudioBuffer,
  type AudioSyncedWordTimeline,
} from './utils/subtitleTiming';
import {
  computeTtsQuotaSnapshot,
  createEmptyQuotaState,
  estimateVoiceoverQuotaCost,
  formatRemainingQuota,
  formatQuotaResetCountdownTr,
  getPacificDayKey,
  mergeTtsQuotaSnapshots,
  TTS_QUOTA_STORAGE_KEY,
  type StoredTtsQuotaRecord,
  type TtsQuotaSnapshot,
} from './utils/ttsQuotaTracker';
import {toEnglishAsciiSlug} from './utils/filenameUtils';
import {
  getFaceParams,
  inferSceneEmotion,
  type SceneEmotion,
} from './utils/characterEmotion';
import {
  estimateElevenLabsCredits,
  formatElevenLabsCredits,
} from './utils/elevenLabsTts';
import {
  buildCarouselZipFilename,
  buildScenesZipFilename,
  canUseNativeFileShare,
  downloadAssetsAsZip,
  triggerSingleBlobDownload,
  tryShareBatchFiles,
} from './utils/batchDownloader';

const ARCHIVED_TOPICS_STORAGE_KEY = 'zamansizi_archived_topics_v1';

type WorkspaceTabId =
  | 'wizard'
  | 'scenes'
  | 'preview'
  | 'carousel'
  | 'archive';

function normalizeTopicKey(topic: string): string {
  return topic.trim().toLocaleLowerCase('tr-TR');
}

function slugifyTopicFilename(title: string): string {
  return toEnglishAsciiSlug(title, 'zamansiz-video');
}

interface StoryScene {
  id: number;
  code: string;
  title: string;
  timecode: string;
  durationSec: number;
  image: string;
  caption: string;
  captionSecondary?: string;
  voiceover: string;
  carouselHeadline?: string;
  carouselSummary?: string;
  motionNote: string;
  moodColor: string;
  setting?: SceneSetting;
  pose?: string;
  prop?: string;
  companion?: boolean;
  mood?: SceneMood;
}

type HookStyle = 'question' | 'philosopher_quote' | 'confrontation';

interface TopicHookVariant {
  caption: string;
  captionSecondary?: string;
  voiceover: string;
}

const DEFAULT_KINTSUGI_HOOKS: Record<HookStyle, TopicHookVariant> = {
  question: {
    caption:
      'Bize hep sağlam kalmamız, hiç yara almamamız, kusursuz görünmemiz gerektiği öğretildi.',
    voiceover:
      'Bize hep sağlam kalmamız, hiç yara almamamız, kusursuz görünmemiz gerektiği öğretildi.',
  },
  philosopher_quote: {
    caption:
      'Rumi der ki: Yara, ışığın içeri sızdığı yerdir.',
    voiceover:
      'Rumi der ki: Yara, ışığın içeri sızdığı yerdir.',
  },
  confrontation: {
    caption:
      'Hiç kırılmamış gibi davranmak seni her gün tüketiyor.',
    voiceover:
      'Hiç kırılmamış gibi davranmak seni her gün tüketiyor.',
  },
};

const HOOK_STYLES: Array<{
  id: HookStyle;
  label: string;
  fallbackDesc: string;
}> = [
  {
    id: 'question',
    label: 'Merak Uyandıran Soru',
    fallbackDesc: 'Konuya özel merak uyandıran açılış sorusu',
  },
  {
    id: 'philosopher_quote',
    label: 'Ünlü Filozof Alıntısı',
    fallbackDesc: 'Konuyla örtüşen filozof veya düşünür alıntısı',
  },
  {
    id: 'confrontation',
    label: 'Sert Yüzleşme Cümlesi',
    fallbackDesc: 'Konunun kalbine dokunan doğrudan yüzleşme',
  },
];

function normalizeVisualDensity(value?: string): VisualDensity {
  if (
    value === 'dynamic' ||
    value === 'single' ||
    value === 'lino_woodcut' ||
    value === 'cinematic_horizon'
  ) {
    return value;
  }
  return 'dynamic';
}

const LANGUAGE_MODES: Array<{
  id: OutputLanguageMode;
  label: string;
  description: string;
}> = [
  {
    id: 'tr',
    label: 'Türkçe',
    description: 'Türkçe senaryo, seslendirme ve altyazı',
  },
  {
    id: 'en',
    label: 'İngilizce',
    description: 'Global Reels/Shorts için İngilizce akış',
  },
  {
    id: 'bilingual',
    label: 'Çift Dilli Altyazı',
    description: 'Türkçe anlatım + İngilizce alt satır',
  },
];

interface NarratorPreset {
  id: string;
  voiceName:
    | 'Enceladus'
    | 'Orus'
    | 'Algenib'
    | 'Iapetus'
    | 'Schedar'
    | 'Achird'
    | 'Aoede'
    | 'Sulafat'
    | 'Kore'
    | 'Zephyr'
    | 'Charon'
    | 'Fenrir'
    | 'Puck';
  label: string;
  toneTag: string;
  description: string;
  stylePrompt: string;
  sampleText: string;
  sampleTextEn: string;
  engineMode?: 'auto' | 'neural_free' | 'elevenlabs';
}

const DEFAULT_KINTSUGI_TOPIC = 'Kintsugi: Kırılan Yerlerinden Altınla Birleşmek';

const DEFAULT_SCENE_AUDIOS: Record<number, string> = {
  1: '/assets/audio/kintsugi_charon_1.wav',
  2: '/assets/audio/kintsugi_charon_2.wav',
  3: '/assets/audio/kintsugi_charon_3.wav',
  4: '/assets/audio/kintsugi_charon_4.wav',
  5: '/assets/audio/kintsugi_charon_5.wav',
};

interface TrendingTopicSuggestion {
  id: string;
  topic: string;
  shortLabel: string;
  category: ThemeCategory;
  trendReason: string;
  trendTag: string;
  alternativeTitles?: string[];
}

interface TrendingSourceLink {
  title: string;
  uri: string;
}

type TrendingFilterId = 'all' | 'japon' | ThemeCategory;

const TRENDING_FILTER_OPTIONS: Array<{
  id: TrendingFilterId;
  label: string;
}> = [
  {id: 'all', label: 'Tümü'},
  {id: 'hayat_dersi', label: 'Hayat'},
  {id: 'filozof', label: 'Filozof'},
  {id: 'psikoloji', label: 'Psikoloji'},
  {id: 'iliskiler', label: 'İlişkiler'},
  {id: 'japon', label: 'Japon Kavramları'},
];

function formatRelativeTimeTr(isoDate: string | null): string {
  if (!isoDate) return '';
  const diffSec = Math.max(
    0,
    Math.floor((Date.now() - new Date(isoDate).getTime()) / 1000),
  );
  if (diffSec < 60) return 'Az önce güncellendi';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} dk önce güncellendi`;
  const diffHour = Math.floor(diffMin / 60);
  return `${diffHour} sa önce güncellendi`;
}

const NARRATOR_PRESETS: NarratorPreset[] = [
  {
    id: 'enceladus_intimate',
    voiceName: 'Enceladus',
    label: 'Sıcak & Doğal Anlatıcı (Enceladus)',
    toneTag: 'Önerilen · İnsani & Samimi',
    description:
      'Yakın, içten, doğal nefesli ve duygusal derinliği yüksek erkek hikâyeci',
    stylePrompt:
      'Speak in natural, warm, heartfelt Turkish like a close friend telling a quiet story late at night — relaxed human rhythm, genuine emotion, and unhurried natural pauses.',
    sampleText:
      'Bazen en ağır sessizlik, kimseye anlatamadığın cümlelerin içinde saklıdır.',
    sampleTextEn:
      'Sometimes the heaviest silence hides inside the sentences you never told anyone.',
  },
  {
    id: 'orus_deep',
    voiceName: 'Orus',
    label: 'Derin & Tok Erkek (Orus)',
    toneTag: 'Ağırbaşlı & Güçlü',
    description:
      'Oturaklı, tok, güven veren ve belgesel sıcaklığında olgun erkek sesi',
    stylePrompt:
      'Speak in natural Turkish with a grounded, deep, resonant male storytelling voice — calm presence, unhurried pace, and sincere warmth.',
    sampleText:
      'Zamanı durduramazsın; ama attığın her adımı farkındalıkla derinleştirebilirsin.',
    sampleTextEn:
      'You cannot stop time, yet you can deepen every step you take with awareness.',
  },
  {
    id: 'algenib_night',
    voiceName: 'Algenib',
    label: 'Gece Anlatıcısı (Algenib)',
    toneTag: 'Gece Monoloğu · Karakterli',
    description:
      'Sakin, karakterli ve gece yarısı iç sesi hissi veren derin erkek anlatıcı',
    stylePrompt:
      'Speak in natural Turkish with an intimate, reflective late-night male voice — soft gravity, thoughtful pauses, and quiet emotional depth.',
    sampleText:
      'Günün sonunda herkes gitti, sessizce yok olmaktır o.',
    sampleTextEn:
      'At the end of the day everyone leaves, and quietly fading away is all that remains.',
  },
  {
    id: 'iapetus_modern',
    voiceName: 'Iapetus',
    label: 'Doğal Modern Erkek (Iapetus)',
    toneTag: 'Akıcı & Duru',
    description:
      'Zorlamasız, akıcı, modern ve güncel Reels temposuna doğal uyan erkek sesi',
    stylePrompt:
      'Speak in natural, conversational Turkish with a clear, modern, effortless male voice — fluent cadence and honest human delivery.',
    sampleText:
      'Her şeyi kontrol edemezsin. Sadece nasıl tepki vereceğini seçebilirsin.',
    sampleTextEn:
      'You cannot control everything. You can only choose how you respond.',
  },
  {
    id: 'schedar_wise',
    voiceName: 'Schedar',
    label: 'Dingin & Bilge Ses (Schedar)',
    toneTag: 'Huzurlu & Ölçülü',
    description:
      'Dengeli, dingin, felsefe ve farkındalık anlatımına yakışan bilge erkek tonu',
    stylePrompt:
      'Speak in natural Turkish with an even, serene, reassuring wise storyteller voice — measured rhythm and calm inner stillness.',
    sampleText:
      'Gerçek huzur dışarıdaki gürültüyü susturmakla değil, içindeki sesi duymakla başlar.',
    sampleTextEn:
      'True peace begins not by silencing outside noise, but by hearing the voice within.',
  },
  {
    id: 'achird_warm',
    voiceName: 'Achird',
    label: 'Samimi & Akıcı Erkek (Achird)',
    toneTag: 'Sohbet Havasında',
    description:
      'İnsani tonlamalı, sıcak, yapaylıktan uzak doğal sohbet anlatıcısı',
    stylePrompt:
      'Speak in natural Turkish with a friendly, warm, human storytelling voice — natural inflection, gentle empathy, and smooth conversational flow.',
    sampleText:
      'Acıdan kaçtığın sürece büyüyemezsin; yükünü omuzladığın an yönün değişir.',
    sampleTextEn:
      'As long as you run from pain, you stay small; the moment you shoulder it, your direction shifts.',
  },
  {
    id: 'eleven_george',
    voiceName: 'Charon',
    label: 'ElevenLabs · George',
    toneTag: 'Kredili · Hikâye Anlatıcısı',
    description:
      'Sıcak, sürükleyici hikâye anlatıcısı erkek ses; doğal fısıltı yapar',
    stylePrompt:
      'Speak in natural, warm Turkish with clear, unhurried human cadence.',
    sampleText:
      'Herkes bir şeyleri kaybeder; asıl mesele, ne kadar süre aradığındır.',
    sampleTextEn:
      'Everyone loses something; what matters is how long you keep searching.',
    engineMode: 'elevenlabs',
  },
  {
    id: 'eleven_adam',
    voiceName: 'Charon',
    label: 'ElevenLabs · Adam',
    toneTag: 'Kredili · Sert & Kararlı',
    description:
      'Baskın, kararlı ve güçlü erkek ses; vurucu girişlere uygun, doğal fısıltı yapar',
    stylePrompt:
      'Speak in natural, warm Turkish with clear, unhurried human cadence.',
    sampleText:
      'Korktuğun şey, çoğu zaman büyüdüğün yerdir.',
    sampleTextEn:
      'What you fear is often where you grow.',
    engineMode: 'elevenlabs',
  },
  {
    id: 'neural_multi_giuseppe',
    voiceName: 'Enceladus',
    label: 'Çok Dilli · Giuseppe (Kotasız)',
    toneTag: 'Sınırsız · Derin & Duygusal',
    description:
      'Derin, duygusal ve tiyatral erkek ses; Türkçeyi hafif yabancı aksanla okur',
    stylePrompt:
      'Speak in natural, warm Turkish with clear, unhurried human cadence.',
    sampleText:
      'Kırıldığın yer, ışığın içeri girdiği yerdir.',
    sampleTextEn:
      'The place where you broke is where the light gets in.',
    engineMode: 'neural_free',
  },
];

interface MusicGenreOption {
  id: MusicGenre | 'none';
  label: string;
  description: string;
  pinned?: boolean;
}

const MUSIC_GENRES: MusicGenreOption[] = [
  {
    id: 'darkwave',
    label: 'Jakuzi — Koca Bir Saçmalık Tarzı (Darkwave)',
    description:
      '135 BPM · Bb–C–Am / Gm · Düz 8’lik post-punk analog bas, kaset doygunluklu Juno-106 akorları, bariton coldwave synth melodisi ve LinnDrum davulları',
    pinned: true,
  },
  {
    id: 'rain_piano',
    label: 'Gece Yağmuru & Keçe Piyano',
    description: '64 BPM · Rubato · Stereo yağmur damlaları ve yalın Eb majör keçe piyano',
  },
  {
    id: 'ney_ambient',
    label: 'Doğu & Ney Esintili Meditatif Dem',
    description: '68 BPM · 7/8 Hicaz · Nefesli ney glissando, tanbur demi ve bendir ritmi',
  },
  {
    id: 'noir_rhodes',
    label: 'Loş Gece Rhodes & Sub Bas',
    description: '84 BPM · Swing · FM zil tınılı Fender Rhodes, fırçalı caz ride ve sub bas',
  },
  {
    id: 'fireplace_strings',
    label: 'Şömine Çıtırtısı & Oda Yaylıları',
    description: '72 BPM · 3/4 Vals · Şömine çıtırtısı, akustik arp arpeji ve viyola/çello',
  },
  {
    id: 'lofi_piano',
    label: 'Lo-Fi Melankolik Piyano',
    description: '78 BPM · Swing · Plak çıtırtısı, kaset dalgalı caz 9’lu akorlar ve boom-bap',
  },
  {
    id: 'cello_drone',
    label: 'Sinematik Çello & Yaylı',
    description: '66 BPM · Davulsuz · Vibratolu çello solo, kontrbas demi ve stereo yaylı orkestra',
  },
  {
    id: 'vinyl_guitar',
    label: 'Gece Elektro & Dream Pop',
    description: '96 BPM · 4/4 · Ping-pong yankılı chorus elektro gitar, fretless bas ve shaker',
  },
  {
    id: 'ambient_pad',
    label: 'Ambient Meditatif Pad',
    description: '58 BPM · Serbest · Davulsuz Lidyan armonik bulutlar ve kristal cam çanları',
  },
  {
    id: 'none',
    label: 'Müziksiz (Sadece Dış Ses)',
    description: 'Yalnızca anlatıcı seslendirmesi ve sessizlik',
  },
];

interface MusicRecommendation {
  genre: MusicGenre;
  reason: string;
}

function getContextualFallbackMusicRecommendations(
  topic: string,
  category: ThemeCategory,
): MusicRecommendation[] {
  const lower = topic.toLocaleLowerCase('tr-TR');
  if (
    lower.includes('kintsugi') ||
    lower.includes('komorebi') ||
    lower.includes('ichigo') ||
    lower.includes('rumi') ||
    lower.includes('mevlana') ||
    lower.includes('zen') ||
    lower.includes('tasavvuf')
  ) {
    return [
      {
        genre: 'ney_ambient',
        reason: 'Doğu bilgeliği ve içsel tefekkür temasına Hicaz makamında nefesli derinlik katar.',
      },
      {
        genre: 'fireplace_strings',
        reason: '3/4 vals arpı ve şömine sıcaklığıyla iyileşme hissini güçlendirir.',
      },
      {
        genre: 'rain_piano',
        reason: 'Yalın keçe piyano ve yağmur dokusuyla sakin düşünme alanı açar.',
      },
    ];
  }
  if (
    lower.includes('telefon') ||
    lower.includes('ekran') ||
    lower.includes('dopamin') ||
    lower.includes('şehir') ||
    lower.includes('hız') ||
    lower.includes('modern')
  ) {
    return [
      {
        genre: 'noir_rhodes',
        reason: 'Modern şehir yorgunluğuna gece cazı ve sıcak Fender Rhodes dengesi katar.',
      },
      {
        genre: 'darkwave',
        reason: "Zamansız'ı imzası olan retro analog synth nabzıyla yüksek kontrast kurar.",
      },
      {
        genre: 'lofi_piano',
        reason: 'Kaset dokulu piyano ve yumuşak ritimle dingin bir odak sağlar.',
      },
    ];
  }
  if (category === 'filozof') {
    return [
      {
        genre: 'cello_drone',
        reason: 'Filozof hikâyelerinin ağırbaşlı ve zamansız anlatımını çello solosuyla taşır.',
      },
      {
        genre: 'ambient_pad',
        reason: 'Düşüncenin önüne geçmeden Lidyan armonilerle derin boşluk bırakır.',
      },
      {
        genre: 'ney_ambient',
        reason: 'Bilgelik ve içe dönüş vurgusunu mistik bir tınıyla tamamlar.',
      },
    ];
  }
  if (category === 'iliskiler') {
    return [
      {
        genre: 'vinyl_guitar',
        reason: 'Gece geç saatlerde yazılmış bir mektup hissi veren yankılı elektro gitar sunar.',
      },
      {
        genre: 'rain_piano',
        reason: 'Duygusal bağlanma ve mesafe temalarına kırılgan bir melankoli katar.',
      },
      {
        genre: 'fireplace_strings',
        reason: 'Samimi sohbet ve şefkat temalarını sıcak oda yaylılarıyla sarar.',
      },
    ];
  }
  return [
    {
      genre: 'noir_rhodes',
      reason: 'Modern psikoloji ve farkındalık konularında anlatıcı sesini sıcaklıkla dengeler.',
    },
    {
      genre: 'rain_piano',
      reason: 'Sakin temposuyla izleyicinin videoda kalma süresini uzatır.',
    },
    {
      genre: 'darkwave',
      reason: "Zamansız'ı (@zamansiz.i) imzası olan retro analog synth enerjisini korur.",
    },
  ];
}

const DEFAULT_KINTSUGI_SCENES: StoryScene[] = [
  {
    id: 1,
    code: 'Sahne 01',
    title: 'Kusursuz Sandığımız Başlangıç',
    timecode: '0:00 – 0:06',
    durationSec: 6,
    image: '/src/assets/images/kintsugi_scene_one_1796898056380.jpg',
    caption:
      'Bize hep sağlam kalmamız, hiç yara almamamız, kusursuz görünmemiz gerektiği öğretildi.',
    voiceover:
      'Bize hep sağlam kalmamız, hiç yara almamamız, kusursuz görünmemiz gerektiği öğretildi.',
    carouselHeadline: 'Kusursuzluk Bir Zırhtı',
    carouselSummary:
      'Hiç yara almamak güç değil; hayata henüz dokunmamış olmaktır.',
    motionNote:
      'Çok yavaş dikey zoom-in (%100 → %104), kâse içinde hafif nefes alan kehribar parıltısı.',
    moodColor: 'Açık Kâğıt & Mat Altın',
    setting: 'minimal_paper',
    pose: 'standing_holding',
    prop: 'bowl_whole',
    companion: false,
    mood: 'quiet',
  },
  {
    id: 2,
    code: 'Sahne 02',
    title: 'Kaçınılmaz Kırılma',
    timecode: '0:06 – 0:13',
    durationSec: 7,
    image: '/src/assets/images/kintsugi_ref_two_1796899351752.jpg',
    caption:
      'Ama hayat bir gün mutlaka gelir ve en çok değer verdiğin şeyi elinden düşürür.',
    voiceover:
      'Ama hayat bir gün mutlaka gelir ve en çok değer verdiğin şeyi elinden düşürür.',
    carouselHeadline: 'Kırılma Anı',
    carouselSummary:
      'İnsanı sarsan düşmek değil, en sağlam sandığı yerden dağılmaktır.',
    motionNote:
      '2 saniyelik sessizlik ardından yumuşak geçiş; çöp adamda hafif omuz düşüşü efekti.',
    moodColor: 'Kâğıt Dokusu & Kırık Tozu',
    setting: 'quiet_water',
    pose: 'sitting_looking',
    prop: 'bowl_broken',
    companion: false,
    mood: 'tense',
  },
  {
    id: 3,
    code: 'Sahne 03',
    title: 'İzleri Saklama Çabası',
    timecode: '0:13 – 0:21',
    durationSec: 8,
    image: '/src/assets/images/kintsugi_ref_three_1796899352502.jpg',
    caption:
      'Çoğumuz parçaları kimse fark etmesin diye gizlice yapıştırmaya, hiçbir şey olmamış gibi davranmaya çalışırız.',
    voiceover:
      'Çoğumuz parçaları kimse fark etmesin diye gizlice yapıştırmaya, hiçbir şey olmamış gibi davranmaya çalışırız.',
    carouselHeadline: 'Saklanan Çatlaklar',
    carouselSummary:
      'Gizlenen acı geçmez; sadece karanlıkta daha ağır büyür.',
    motionNote:
      'Karanlık mürekkep gölgeleri etrafta hafifçe titrer (2 fps el çizimi hissi).',
    moodColor: 'Kömür Mürekkebi & Soluk Altın',
    setting: 'city_dusk',
    pose: 'kneeling_mending',
    prop: 'bowl_broken',
    companion: false,
    mood: 'melancholic',
  },
  {
    id: 4,
    code: 'Sahne 04',
    title: 'Kintsugi: Altınla Onarım',
    timecode: '0:21 – 0:30',
    durationSec: 9,
    image: '/src/assets/images/kintsugi_ref_four_1796899354484.jpg',
    caption:
      'Japon felsefesinde Kintsugi, kırılan bir nesneyi altın tozlu reçineyle onarmak demektir. Çatlağı saklamaz; onu görünür kılar.',
    voiceover:
      'Japon felsefesinde Kintsugi, kırılan bir nesneyi altın tozlu reçineyle onarmak demektir. Çatlağı saklamaz; onu görünür kılar.',
    carouselHeadline: 'Altınla Mühürlenen İz',
    carouselSummary:
      'Kintsugi çatlağı saklamaz; ona altınla bir hafıza kazandırır.',
    motionNote:
      'Fırça ucu ve altın çizgiler soldan sağa yavaşça belirginleşir, sıcak ışık artar.',
    moodColor: 'Sıcak Kâğıt & Mat Eskitilmiş Altın',
    setting: 'arch_study',
    pose: 'desk_creating',
    prop: 'bowl_gold',
    companion: false,
    mood: 'luminous',
  },
  {
    id: 5,
    code: 'Sahne 05',
    title: 'İzlerin Hikâyesi',
    timecode: '0:30 – 0:38',
    durationSec: 8,
    image: '/src/assets/images/kintsugi_ref_five_1796899356076.jpg',
    caption:
      'Çünkü bir şeyi değerli kılan, hiç kırılmamış olması değil; kırıldığı yerden yeniden nasıl birleştiğidir.',
    voiceover:
      'Çünkü bir şeyi değerli kılan, hiç kırılmamış olması değil; kırıldığı yerden yeniden nasıl birleştiğidir.',
    carouselHeadline: 'İzlerin Sessiz İmzası',
    carouselSummary:
      'Seni unutulmaz kılan hiç dağılmaman değil; parçalarını nasıl topladığındır.',
    motionNote:
      'Altın damarlı kâse çevresinde yumuşak hale, 1.5 sn sessiz kapanış.',
    moodColor: 'Parlak Mat Altın Halesi',
    setting: 'mountain_path',
    pose: 'standing_holding',
    prop: 'bowl_gold',
    companion: false,
    mood: 'luminous',
  },
];

// The app opens with an empty project: the 5-scene skeleton (timing and
// visuals) without any script text, so nothing from the Kintsugi demo is prefilled.
const BLANK_STARTER_SCENES: StoryScene[] = DEFAULT_KINTSUGI_SCENES.map((s) => ({
  ...s,
  title: '',
  caption: '',
  captionSecondary: undefined,
  voiceover: '',
  carouselHeadline: '',
  carouselSummary: '',
}));


function ReferenceImage({
  src,
  alt,
  className = '',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-[#F2ECE0] p-6 text-center text-stone-600 ${className}`}
      >
        <span className="font-display text-lg font-semibold text-stone-800">
          Referans Kare
        </span>
        <span className="mt-2 max-w-[20ch] text-xs text-stone-500">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

function AnimatedSceneCanvas({
  scene,
  category,
  density,
  sceneProgress,
  sceneIndex,
  animate = true,
  className = '',
}: {
  scene: StoryScene;
  category: ThemeCategory;
  density: VisualDensity;
  sceneProgress?: number;
  sceneIndex?: number;
  animate?: boolean;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const prevFrameCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const incomingCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const clockOriginRef = useRef<number>(
    typeof performance !== 'undefined' ? performance.now() : 0,
  );
  const activeSceneMetaRef = useRef<{
    sceneId: number;
    setting?: SceneSetting;
    pose?: string;
    prop?: string;
    companion?: boolean;
    mood?: SceneMood;
    category: ThemeCategory;
    density: VisualDensity;
    sceneIndex?: number;
    lastProgress: number;
    emotion?: SceneEmotion;
  } | null>(null);
  const outgoingSceneMetaRef = useRef<{
    sceneId: number;
    setting?: SceneSetting;
    pose?: string;
    prop?: string;
    companion?: boolean;
    mood?: SceneMood;
    category: ThemeCategory;
    density: VisualDensity;
    sceneIndex?: number;
    lastProgress: number;
    emotion?: SceneEmotion;
  } | null>(null);
  const transitionStartMsRef = useRef<number | null>(null);
  const sceneProgressRef = useRef<number | undefined>(sceneProgress);
  const sceneIndexRef = useRef<number | undefined>(sceneIndex);
  const [imgLoadedNonce, setImgLoadedNonce] = useState(0);

  useEffect(() => {
    sceneProgressRef.current = sceneProgress;
    if (activeSceneMetaRef.current && sceneProgress !== undefined) {
      activeSceneMetaRef.current.lastProgress = sceneProgress;
    }
  }, [sceneProgress]);

  useEffect(() => {
    sceneIndexRef.current = sceneIndex;
  }, [sceneIndex]);

  const useProceduralAnimation = Boolean(scene.pose && scene.prop);
  const needsFallbackImage = !useProceduralAnimation && scene.image.startsWith('/src/assets/images/');
  const palette = THEME_PALETTES[category] ?? THEME_PALETTES.hayat_dersi;
  const darkMode = isDarkVisualDensity(density);

  useEffect(() => {
    if (!needsFallbackImage) {
      imgRef.current = null;
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!cancelled) {
        imgRef.current = img;
        setImgLoadedNonce((n) => n + 1);
      }
    };
    img.src = scene.image;
    return () => {
      cancelled = true;
    };
  }, [scene.image, needsFallbackImage]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = 720;
    const height = 1280;
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!prevFrameCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      prevFrameCanvasRef.current = c;
    }
    if (!incomingCanvasRef.current) {
      const c = document.createElement('canvas');
      c.width = width;
      c.height = height;
      incomingCanvasRef.current = c;
    }

    const previousMeta = activeSceneMetaRef.current;
    const sceneChanged =
      previousMeta !== null &&
      (previousMeta.sceneId !== scene.id ||
        previousMeta.density !== density ||
        previousMeta.category !== category ||
        previousMeta.setting !== scene.setting ||
        previousMeta.pose !== scene.pose ||
        previousMeta.prop !== scene.prop ||
        previousMeta.companion !== scene.companion ||
        previousMeta.mood !== scene.mood);

    if (sceneChanged && animate && !reducedMotion) {
      outgoingSceneMetaRef.current = {
        ...previousMeta,
        lastProgress: Math.max(0.82, previousMeta.lastProgress),
      };
      transitionStartMsRef.current = performance.now();
    }

    activeSceneMetaRef.current = {
      sceneId: scene.id,
      setting: scene.setting,
      pose: scene.pose,
      prop: scene.prop,
      companion: scene.companion,
      mood: scene.mood,
      category,
      density,
      sceneIndex: sceneIndexRef.current,
      lastProgress: sceneProgressRef.current ?? 0.45,
      // the hero's feeling comes from what is narrated in this scene
      emotion: inferSceneEmotion({
        text: scene.voiceover || scene.caption || '',
        mood: scene.mood,
        isFinalScene: scene.id === 5 || sceneIndexRef.current === 4,
      }),
    };

    const drawLayerFromMeta = (
      targetCtx: CanvasRenderingContext2D,
      meta: {
        sceneId: number;
        setting?: SceneSetting;
        pose?: string;
        prop?: string;
        companion?: boolean;
        mood?: SceneMood;
        category: ThemeCategory;
        density: VisualDensity;
        sceneIndex?: number;
        lastProgress: number;
        emotion?: SceneEmotion;
      },
      liveProgress: number | undefined,
      timeSec: number,
      extraZoom = 1,
      extraPanY = 0,
    ) => {
      const layerProc = Boolean(meta.pose && meta.prop);
      const layerDark = isDarkVisualDensity(meta.density);
      const layerPalette = THEME_PALETTES[meta.category] ?? THEME_PALETTES.hayat_dersi;
      const progressVal =
        liveProgress !== undefined ? liveProgress : meta.lastProgress;

      targetCtx.clearRect(0, 0, width, height);
      if (layerProc) {
        targetCtx.save();
        const zoom =
          (1 +
            (liveProgress !== undefined
              ? progressVal * 0.042
              : Math.sin(timeSec * 0.45) * 0.018)) *
          extraZoom;
        const panX = Math.sin(timeSec * 0.35) * 6;
        targetCtx.translate(width / 2 + panX, height / 2 + extraPanY);
        targetCtx.scale(zoom, zoom);
        targetCtx.translate(-width / 2, -height / 2);

        drawAnimatedSketchScene(
          targetCtx,
          {
            sceneId: meta.sceneId,
            setting: meta.setting,
            pose: meta.pose || 'standing_holding',
            prop: meta.prop || 'bowl_gold',
            companion: meta.companion,
            mood: meta.mood,
            category: meta.category,
            density: meta.density,
            seedOffset: 42 + meta.sceneId * 7,
            width,
            height,
            sceneProgress: liveProgress,
            sceneIndex: meta.sceneIndex,
            face: meta.emotion
              ? getFaceParams(meta.emotion, progressVal, timeSec)
              : undefined,
          },
          timeSec,
        );
        targetCtx.restore();
      } else {
        targetCtx.fillStyle = layerDark ? '#141312' : '#F3ECE0';
        targetCtx.fillRect(0, 0, width, height);
        const img = imgRef.current;
        if (img) {
          const zoom = (1.03 + Math.sin(timeSec * 0.35) * 0.024) * extraZoom;
          const panX = Math.sin(timeSec * 0.28) * 9;
          const panY = Math.cos(timeSec * 0.24) * 6 + extraPanY;
          const dw = width * zoom;
          const dh = height * zoom;
          targetCtx.drawImage(img, (width - dw) / 2 + panX, (height - dh) / 2 + panY, dw, dh);
        }
        drawWatercolorGlow(
          targetCtx,
          width * 0.5,
          height * 0.65,
          135 + Math.sin(timeSec * 1.5) * 16,
          layerPalette.accentSoft,
        );
        drawAmbientParticles(
          targetCtx,
          width,
          height,
          timeSec,
          layerPalette.accentHex,
          layerDark,
          18,
        );
      }
    };

    const TRANSITION_MS = 1000;
    const smootherstep = (t: number) => {
      const c = Math.max(0, Math.min(1, t));
      return c * c * c * (c * (c * 6 - 15) + 10);
    };

    const drawAt = (timeSec: number, nowMs: number) => {
      const currentMeta = activeSceneMetaRef.current;
      if (!currentMeta) return;
      currentMeta.sceneIndex = sceneIndexRef.current;

      const transStart = transitionStartMsRef.current;
      const outMeta = outgoingSceneMetaRef.current;
      if (transStart !== null && outMeta) {
        const rawT = (nowMs - transStart) / TRANSITION_MS;
        if (rawT < 1) {
          const mix = smootherstep(rawT);
          const incCanvas = incomingCanvasRef.current;
          const prevCanvas = prevFrameCanvasRef.current;
          const incCtx = incCanvas?.getContext('2d');
          const prevCtx = prevCanvas?.getContext('2d');
          if (incCanvas && prevCanvas && incCtx && prevCtx) {
            drawLayerFromMeta(
              prevCtx,
              outMeta,
              outMeta.lastProgress,
              timeSec,
              1 + mix * 0.04,
              -mix * 9,
            );
            drawLayerFromMeta(
              incCtx,
              currentMeta,
              sceneProgressRef.current,
              timeSec,
              1.03 - mix * 0.03,
              (1 - mix) * 9,
            );
            ctx.clearRect(0, 0, width, height);
            ctx.globalAlpha = 1;
            ctx.drawImage(prevCanvas, 0, 0);
            ctx.globalAlpha = mix;
            ctx.drawImage(incCanvas, 0, 0);
            ctx.globalAlpha = 1;
            return;
          }
        } else {
          transitionStartMsRef.current = null;
          outgoingSceneMetaRef.current = null;
        }
      }

      drawLayerFromMeta(ctx, currentMeta, sceneProgressRef.current, timeSec, 1, 0);
    };

    let rafId = 0;
    const nowInit = performance.now();

    if (!animate || reducedMotion) {
      drawAt(0.1, nowInit);
      return;
    }

    let lastRender = 0;
    const tick = (now: number) => {
      if (now - lastRender >= 33) {
        lastRender = now;
        const timeSec = (now - clockOriginRef.current) / 1000;
        drawAt(timeSec, now);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [
    animate,
    category,
    darkMode,
    density,
    imgLoadedNonce,
    needsFallbackImage,
    palette.accentHex,
    palette.accentSoft,
    scene.id,
    scene.setting,
    scene.pose,
    scene.prop,
    scene.companion,
    scene.mood,
  ]);

  return (
    <canvas
      ref={canvasRef}
      width={720}
      height={1280}
      aria-label={scene.title}
      className={className}
    />
  );
}

/** Level used when a music track is played on its own (not mixed under the narrator) */
const MUSIC_SOLO_PREVIEW_VOLUME = 0.85;

export default function App() {
  // Active top-level workspace tab (zero-scroll single-tab rendering)
  const [activeTab, setActiveTab] = useState<WorkspaceTabId>('wizard');
  const openWorkspaceTab = useCallback((nextTab: WorkspaceTabId) => {
    setActiveTab(nextTab);
    if (typeof window !== 'undefined') {
      window.scrollTo({top: 0, behavior: 'smooth'});
    }
  }, []);

  // Wizard & Project State (Scenario-First 4-Step Flow)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  // When the wizard moves to another step, bring the step tabs (the start of the
  // new step) to the top of the screen instead of leaving the page scrolled down.
  const wizardNavRef = useRef<HTMLDivElement | null>(null);
  const previousWizardStepRef = useRef(wizardStep);
  useEffect(() => {
    if (previousWizardStepRef.current === wizardStep) return;
    previousWizardStepRef.current = wizardStep;
    const nav = wizardNavRef.current;
    if (!nav || typeof window === 'undefined') return;
    const stickyHeader = document.querySelector('header');
    const headerOffset =
      (stickyHeader?.getBoundingClientRect().height ?? 0) + 12;
    const navTop = nav.getBoundingClientRect().top + window.scrollY - headerOffset;
    window.scrollTo({top: Math.max(0, navTop), behavior: 'smooth'});
  }, [wizardStep]);
  const [scriptSourceMode, setScriptSourceMode] = useState<
    'topic' | 'write' | 'file'
  >('topic');
  const [topicInput, setTopicInput] = useState<string>('');
  const [customScriptInput, setCustomScriptInput] = useState<string>('');
  const [attachedScriptFile, setAttachedScriptFile] = useState<{
    name: string;
    mimeType: string;
    base64?: string;
    textContent?: string;
  } | null>(null);
  const [isGeneratingScriptOnly, setIsGeneratingScriptOnly] = useState(false);
  const [rewritingSceneIds, setRewritingSceneIds] = useState<
    Record<number, boolean>
  >({});
  const [scriptError, setScriptError] = useState<string | null>(null);
  const [scriptPreparedFlag, setScriptPreparedFlag] = useState(false);

  const [videoTitle, setVideoTitle] = useState<string>('');
  const [category, setCategory] = useState<ThemeCategory>('hayat_dersi');
  const [hookStyle, setHookStyle] = useState<HookStyle>('question');
  const [topicHooks, setTopicHooks] = useState<
    Record<HookStyle, TopicHookVariant> | null
  >(null);
  const [isGeneratingHooks, setIsGeneratingHooks] = useState<boolean>(false);
  const [hooksError, setHooksError] = useState<string | null>(null);
  const [visualDensity, setVisualDensity] = useState<VisualDensity>('dynamic');
  const [activeSceneFlowId, setActiveSceneFlowId] =
    useState<SceneFlowPresetId>('auto');
  const [activeStep2SceneIndex, setActiveStep2SceneIndex] = useState<number>(0);
  const [step2EditAllScenes, setStep2EditAllScenes] = useState<boolean>(false);
  const [startMusicAtPeak, setStartMusicAtPeak] = useState<boolean>(true);
  const [detectedMusicPeakSec, setDetectedMusicPeakSec] = useState<number | null>(
    null,
  );
  const [languageMode, setLanguageMode] = useState<OutputLanguageMode>('tr');
  const [scenes, setScenes] = useState<StoryScene[]>(BLANK_STARTER_SCENES);
  const [isBuildingVideo, setIsBuildingVideo] = useState(false);
  const [buildStatus, setBuildStatus] = useState<string>('');
  const [buildError, setBuildError] = useState<string | null>(null);

  // Live Trending Social Media Topics Engine State
  const [trendingTopics, setTrendingTopics] = useState<
    TrendingTopicSuggestion[]
  >([]);
  const [trendingPulseSummary, setTrendingPulseSummary] = useState<string>('');
  const [trendingSources, setTrendingSources] = useState<TrendingSourceLink[]>(
    [],
  );
  const [trendingUpdatedAt, setTrendingUpdatedAt] = useState<string | null>(
    null,
  );
  const [trendingGrounded, setTrendingGrounded] = useState<boolean>(false);
  const [trendingCategoryFilter, setTrendingCategoryFilter] =
    useState<TrendingFilterId>('all');
  const [isLoadingTrends, setIsLoadingTrends] = useState<boolean>(false);
  const [trendsError, setTrendsError] = useState<string | null>(null);
  const [, setClockTick] = useState<number>(0);

  // Archived Exported Topics (only populated after genuine .mp4 video export)
  const [archivedTopics, setArchivedTopics] = useState<ArchivedTopicEntry[]>(
    () => {
      if (typeof window === 'undefined') return [];
      try {
        const raw = window.localStorage.getItem(ARCHIVED_TOPICS_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? (parsed as ArchivedTopicEntry[]) : [];
      } catch {
        return [];
      }
    },
  );
  useEffect(() => {
    try {
      window.localStorage.setItem(
        ARCHIVED_TOPICS_STORAGE_KEY,
        JSON.stringify(archivedTopics),
      );
    } catch {
      // ignore storage quota errors
    }
  }, [archivedTopics]);

  // Preview & UI State (Intro -> 5 Scenes -> Outro with music swell)
  const [includeIntroOutro, setIncludeIntroOutro] = useState<boolean>(true);
  const [outroDurationSec, setOutroDurationSec] = useState<6 | 8.5 | 11>(
    DEFAULT_OUTRO_DURATION_SEC as 8.5,
  );
  const [previewPhase, setPreviewPhase] = useState<'intro' | 'scene' | 'outro'>(
    'intro',
  );
  const [activeSceneIndex, setActiveSceneIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasPlaybackCompleted, setHasPlaybackCompleted] = useState(false);
  const [scenePlaybackProgress, setScenePlaybackProgress] = useState(0);
  const [sceneAudioElapsedSec, setSceneAudioElapsedSec] = useState<
    number | undefined
  >(undefined);
  const [activeAudioTimeline, setActiveAudioTimeline] =
    useState<AudioSyncedWordTimeline | null>(null);
  const audioTimelineCacheRef = useRef<Map<string, AudioSyncedWordTimeline>>(
    new Map(),
  );
  const [showCaptions, setShowCaptions] = useState(true);
  const [lightboxScene, setLightboxScene] = useState<StoryScene | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Linked 4:5 Carousel Post State (Cover + 5 Concise Insight Slides + Reflection Question Ending)
  const [carouselSlides, setCarouselSlides] = useState<CarouselSlide[]>([]);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [isGeneratingCarousel, setIsGeneratingCarousel] = useState(false);
  const [customReflectionQuestion, setCustomReflectionQuestion] =
    useState<string>('');
  const [videoSubtitle, setVideoSubtitle] = useState<string>('');
  const [aiSocialCopy, setAiSocialCopy] = useState<AiSocialCopyPayload | null>(
    null,
  );
  const [customReelsCaption, setCustomReelsCaption] = useState<string>('');
  const [customCarouselCaption, setCustomCarouselCaption] =
    useState<string>('');
  const [customHashtagsText, setCustomHashtagsText] = useState<string>('');
  // Carousel written from a different angle than the Reels (same topic)
  const [carouselAngle, setCarouselAngle] = useState<CarouselAngleId>('deep_dive');
  const [appliedCarouselAngle, setAppliedCarouselAngle] =
    useState<CarouselAngleId | null>(null);
  const [isRewritingCarousel, setIsRewritingCarousel] = useState<boolean>(false);
  const [carouselAngleError, setCarouselAngleError] = useState<string | null>(null);
  const [carouselCoverOverride, setCarouselCoverOverride] = useState<{
    title: string;
    subtitle: string;
  } | null>(null);
  const [carouselOriginalBackup, setCarouselOriginalBackup] = useState<{
    fields: Array<{id: number; carouselHeadline?: string; carouselSummary?: string}>;
    reflectionQuestion: string;
    carouselCaption: string;
  } | null>(null);
  const resetCarouselAngleState = () => {
    setAppliedCarouselAngle(null);
    setCarouselAngleError(null);
    setCarouselCoverOverride(null);
    setCarouselOriginalBackup(null);
  };

  // Default to warm natural storytelling voiceover (Enceladus / Native Turkish fallback)
  const [selectedPreset, setSelectedPreset] = useState<NarratorPreset>(
    () =>
      NARRATOR_PRESETS.find((p) => p.id === 'enceladus_intimate') ??
      NARRATOR_PRESETS[0],
  );
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [whisperFinalScene, setWhisperFinalScene] = useState<boolean>(true);
  const whisperFinalSceneRef = useRef<boolean>(whisperFinalScene);
  whisperFinalSceneRef.current = whisperFinalScene;
  const [sceneAudios, setSceneAudios] = useState<Record<number, string>>({});
  const [voicedSceneTexts, setVoicedSceneTexts] = useState<
    Record<number, string>
  >({});
  const [isDownloadingBatch, setIsDownloadingBatch] = useState<boolean>(false);
  const [batchDownloadNote, setBatchDownloadNote] = useState<string | null>(
    null,
  );
  const [regeneratingSceneIds, setRegeneratingSceneIds] = useState<
    Record<number, boolean>
  >({});
  const sceneEditTimersRef = useRef<Record<number, number>>({});
  const sceneEditSeqRef = useRef<Record<number, number>>({});
  const scenesRef = useRef<StoryScene[]>(scenes);
  scenesRef.current = scenes;
  const selectedPresetRef = useRef<NarratorPreset>(selectedPreset);
  selectedPresetRef.current = selectedPreset;
  const languageModeRef = useRef<OutputLanguageMode>(languageMode);
  languageModeRef.current = languageMode;
  const [isGeneratingVoice, setIsGeneratingVoice] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceVolume, setVoiceVolume] = useState<number>(1.0);
  const [activeVoiceEngineInfo, setActiveVoiceEngineInfo] = useState<{
    engine: 'gemini' | 'neural_free' | 'elevenlabs';
    label: string;
    fallbackUsed?: boolean;
    fallbackReason?: string;
    batched?: boolean;
  } | null>(null);

  // Multi-Genre Synth, Online CC-BY Music Library & Custom Upload state
  const [musicGenre, setMusicGenre] = useState<MusicGenre>('darkwave');
  const [musicEnabled, setMusicEnabled] = useState<boolean>(true);
  const [musicPreviewPlaying, setMusicPreviewPlaying] = useState<boolean>(false);
  const [musicVolume, setMusicVolume] = useState<number>(0.13);
  const [synthBpm, setSynthBpm] = useState<number>(135);
  const [synthCutoff, setSynthCutoff] = useState<number>(980);
  const [includeDrums, setIncludeDrums] = useState<boolean>(true);
  const [isRenderingMusicWav, setIsRenderingMusicWav] = useState<boolean>(false);
  const [onlineMusicTracks, setOnlineMusicTracks] = useState<OnlineMusicTrack[]>(
    CURATED_POPULAR_ONLINE_TRACKS,
  );
  const [onlineMusicCategory, setOnlineMusicCategory] =
    useState<OnlineMusicCategory>('all');
  const [onlineMusicQuery, setOnlineMusicQuery] = useState<string>('');
  const [onlineMusicTotalCount, setOnlineMusicTotalCount] =
    useState<number>(1443);
  const [isLoadingOnlineMusic, setIsLoadingOnlineMusic] =
    useState<boolean>(false);
  const [selectedOnlineTrack, setSelectedOnlineTrack] =
    useState<OnlineMusicTrack | null>(null);
  const [customMusicTrack, setCustomMusicTrack] = useState<{
    name: string;
    url: string;
  } | null>(null);
  const [musicRecommendations, setMusicRecommendations] = useState<
    MusicRecommendation[]
  >(() =>
    getContextualFallbackMusicRecommendations(
      DEFAULT_KINTSUGI_TOPIC,
      'hayat_dersi',
    ),
  );
  const [isLoadingMusicRecs, setIsLoadingMusicRecs] = useState<boolean>(false);
  const lastMusicRecKeyRef = useRef<string>('');

  // Video Export state
  const [isExportingVideo, setIsExportingVideo] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | null>(null);
  const [archiveBusyEntryId, setArchiveBusyEntryId] = useState<string | null>(
    null,
  );
  const [archiveBusyAction, setArchiveBusyAction] =
    useState<ArchiveBusyAction>(null);
  const [archiveStatusNote, setArchiveStatusNote] = useState<string | null>(
    null,
  );
  const [archivePreviewVideo, setArchivePreviewVideo] = useState<{
    entry: ArchivedTopicEntry;
    url: string;
  } | null>(null);

  // Google Drive Video Archive sync state
  const [driveArchiveUser, setDriveArchiveUser] =
    useState<FirebaseAuthUser | null>(() => getCurrentGoogleDriveUser());
  const [driveArchiveConnected, setDriveArchiveConnected] = useState<boolean>(
    () => Boolean(getGoogleDriveAccessToken()),
  );
  const [driveArchiveFolderId, setDriveArchiveFolderId] = useState<
    string | null
  >(null);
  const [isDriveArchiveLoggingIn, setIsDriveArchiveLoggingIn] =
    useState<boolean>(false);
  const [isDriveArchiveSyncing, setIsDriveArchiveSyncing] =
    useState<boolean>(false);
  const [isUploadingAllArchiveToDrive, setIsUploadingAllArchiveToDrive] =
    useState<boolean>(false);
  const [driveArchiveError, setDriveArchiveError] = useState<string | null>(
    null,
  );

  // Narrator / Combined Preview state
  const [previewLoadingMode, setPreviewLoadingMode] = useState<
    'none' | 'narrator' | 'combo'
  >('none');
  const [previewPlayingMode, setPreviewPlayingMode] = useState<
    'none' | 'narrator' | 'combo'
  >('none');
  const [tonePreviewError, setTonePreviewError] = useState<string | null>(null);
  const readStoredTtsQuota = useCallback((): StoredTtsQuotaRecord | null => {
    try {
      const raw = window.localStorage.getItem(TTS_QUOTA_STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as StoredTtsQuotaRecord;
    } catch {
      return null;
    }
  }, []);

  const [ttsQuota, setTtsQuota] = useState<TtsQuotaSnapshot>(() => {
    try {
      const raw = window.localStorage.getItem(TTS_QUOTA_STORAGE_KEY);
      const stored = raw ? (JSON.parse(raw) as StoredTtsQuotaRecord) : null;
      return mergeTtsQuotaSnapshots(null, stored);
    } catch {
      return computeTtsQuotaSnapshot(createEmptyQuotaState());
    }
  });
  const [isCheckingQuota, setIsCheckingQuota] = useState(false);
  const [elevenLabsStatus, setElevenLabsStatus] = useState<{
    configured: boolean;
    remaining: number | null;
    limit: number | null;
    resetAtIso: string | null;
    error?: string;
  } | null>(null);
  const refreshElevenLabsStatus = useCallback(async () => {
    try {
      const r = await fetch('/api/elevenlabs-status', {cache: 'no-store'});
      if (r.ok) setElevenLabsStatus(await r.json());
    } catch {
      // offline: keep the last known value
    }
  }, []);
  useEffect(() => {
    void refreshElevenLabsStatus();
  }, [refreshElevenLabsStatus]);
  const elevenLabsQuotaText =
    elevenLabsStatus?.configured && elevenLabsStatus.remaining != null
      ? `ElevenLabs Kota: ${formatElevenLabsCredits(elevenLabsStatus.remaining)}`
      : null;
  const renderQuotaLines = () => (
    <span className="flex flex-col items-start leading-tight">
      <span>{formatRemainingQuota(ttsQuota.remainingToday)}</span>
      {elevenLabsQuotaText && <span>{elevenLabsQuotaText}</span>}
    </span>
  );
  const [pendingQuotaConfirm, setPendingQuotaConfirm] = useState<{
    kind: 'preview' | 'build' | 'scenes';
    mode?: 'narrator' | 'combo';
    anchor: 'step3-top' | 'step3-bottom' | 'scenes';
    quota: TtsQuotaSnapshot;
    sceneCount?: number;
  } | null>(null);

  const applyTtsQuotaUpdate = useCallback(
    (incoming: TtsQuotaSnapshot | null | undefined, dayKey?: string): TtsQuotaSnapshot => {
      const merged = mergeTtsQuotaSnapshots(incoming, readStoredTtsQuota());
      setTtsQuota(merged);
      try {
        const record: StoredTtsQuotaRecord = {
          dayKey: dayKey || getPacificDayKey(),
          snapshot: merged,
        };
        window.localStorage.setItem(
          TTS_QUOTA_STORAGE_KEY,
          JSON.stringify(record),
        );
      } catch {
        // ignore storage write errors
      }
      return merged;
    },
    [readStoredTtsQuota],
  );

  const refreshTtsQuota = useCallback(async (): Promise<TtsQuotaSnapshot> => {
    try {
      const res = await fetch('/api/tts-quota', {cache: 'no-store'});
      if (res.ok) {
        const data = (await res.json()) as {
          dayKey?: string;
          quota?: TtsQuotaSnapshot;
        };
        if (data?.quota) {
          return applyTtsQuotaUpdate(data.quota, data.dayKey);
        }
      }
    } catch {
      // keep latest synced snapshot if network transiently unavailable
    }
    return mergeTtsQuotaSnapshots(null, readStoredTtsQuota());
  }, [applyTtsQuotaUpdate, readStoredTtsQuota]);

  useEffect(() => {
    let active = true;
    let retryTimer: number | null = null;

    const loadQuota = async (attempt: number) => {
      try {
        const res = await fetch('/api/tts-quota', {cache: 'no-store'});
        if (!res.ok) throw new Error('quota fetch not ok');
        const data = (await res.json()) as {
          dayKey?: string;
          quota?: TtsQuotaSnapshot;
        };
        if (active && data?.quota) {
          applyTtsQuotaUpdate(data.quota, data.dayKey);
        }
      } catch {
        if (active && attempt < 3) {
          retryTimer = window.setTimeout(() => {
            void loadQuota(attempt + 1);
          }, 1500);
        }
      }
    };

    void loadQuota(1);
    const onWindowFocus = () => {
      void refreshTtsQuota();
    };
    window.addEventListener('focus', onWindowFocus);
    return () => {
      active = false;
      if (retryTimer !== null) window.clearTimeout(retryTimer);
      window.removeEventListener('focus', onWindowFocus);
    };
  }, [applyTtsQuotaUpdate, refreshTtsQuota]);

  useEffect(() => {
    setPendingQuotaConfirm(null);
    void refreshTtsQuota();
  }, [wizardStep, activeTab, refreshTtsQuota]);

  // Custom User Voice Recorder / Uploader & Style Profile state (Soru 4)
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [isAnalyzingCustomVoice, setIsAnalyzingCustomVoice] = useState(false);
  const [customVoiceAudioUrl, setCustomVoiceAudioUrl] = useState<string | null>(
    null,
  );
  const [customVoicePreset, setCustomVoicePreset] =
    useState<NarratorPreset | null>(null);
  const [customVoiceError, setCustomVoiceError] = useState<string | null>(null);

  const sharedAudioCtxRef = useRef<AudioContext | null>(null);
  const voiceGainRef = useRef<GainNode | null>(null);
  const voiceSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const toneSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const comboTailTimerRef = useRef<number | null>(null);
  const toneSampleCacheRef = useRef<Map<string, string>>(new Map());
  const decodedCacheRef = useRef<Map<string, AudioBuffer>>(new Map());
  const synthPlayerRef = useRef<LiveDarkwavePlayer | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const outroSwellTimerRef = useRef<number | null>(null);
  const outroFadeTimerRef = useRef<number | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordStreamRef = useRef<MediaStream | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const customMusicInputRef = useRef<HTMLInputElement | null>(null);
  const scriptFileInputRef = useRef<HTMLInputElement | null>(null);

  const activeScene = scenes[activeSceneIndex] ?? scenes[0];
  const generatedCount = Object.keys(sceneAudios).length;
  const activePalette = THEME_PALETTES[category];
  // Library tracks come as a short server-cut clip (peak or start), not the full song
  const activeExternalMusicUrl =
    customMusicTrack?.url ??
    (selectedOnlineTrack
      ? `${selectedOnlineTrack.proxyUrl}&clip=${startMusicAtPeak ? 'peak' : 'start'}`
      : undefined);

  // Built-in synth genres (e.g. Jakuzi-style darkwave) are rendered once in the background
  // as soon as they are chosen, so play starts instantly and never stutters.
  useEffect(() => {
    if (!musicEnabled || activeExternalMusicUrl) return;
    const id = window.setTimeout(() => {
      LiveDarkwavePlayer.prewarm(sharedAudioCtxRef.current?.sampleRate ?? 48000, {
        genre: musicGenre,
        bpm: synthBpm,
        filterCutoff: synthCutoff,
        includeDrums,
      });
    }, 1200);
    return () => window.clearTimeout(id);
  }, [musicEnabled, activeExternalMusicUrl, musicGenre, synthBpm, synthCutoff, includeDrums]);

  const activeMusicLabel = !musicEnabled
    ? 'Müziksiz'
    : customMusicTrack
      ? `Özel Ses: ${customMusicTrack.name}`
      : selectedOnlineTrack
        ? `${selectedOnlineTrack.title} · ${selectedOnlineTrack.subtitle}`
        : (MUSIC_GENRES.find((g) => g.id === musicGenre)?.label ??
          'Jakuzi — Koca Bir Saçmalık Tarzı');

  // Live topic- & script-driven scene thumbnails for Step 2 dynamic visual strip
  const dynamicSceneCards = useMemo(() => {
    return scenes.map((scene, idx) => {
      const plan = deriveSceneVisualPlan({
        topic: videoTitle || topicInput || DEFAULT_KINTSUGI_TOPIC,
        title: scene.title,
        caption: scene.caption,
        voiceover: scene.voiceover,
        category,
        sceneIndex: idx,
        explicitSetting: scene.setting,
        explicitPose: scene.pose,
        explicitProp: scene.prop,
        explicitCompanion: scene.companion,
        explicitMood: scene.mood,
      });
      const thumbnail = renderSketchFrameDataUrl({
        sceneId: scene.id,
        setting: plan.setting,
        pose: plan.pose,
        prop: plan.prop,
        companion: plan.companion,
        mood: plan.mood,
        category,
        density: 'dynamic',
        seedOffset: videoTitle.length * 13 + scene.id * 31,
        width: 240,
        height: 426,
      });
      return {
        scene,
        plan,
        thumbnail,
      };
    });
  }, [scenes, videoTitle, topicInput, category]);

  const activeStep2Card =
    dynamicSceneCards[activeStep2SceneIndex] ?? dynamicSceneCards[0];

  const topicFilenameSlug = useMemo(
    () => slugifyTopicFilename(videoTitle),
    [videoTitle],
  );

  const effectiveReflectionQuestion = useMemo(
    () =>
      customReflectionQuestion.trim() ||
      deriveCarouselReflectionQuestion({
        videoTitle,
        category,
        languageMode,
      }),
    [customReflectionQuestion, videoTitle, category, languageMode],
  );

  const generatedSocialCopy = useMemo(
    () =>
      generateSocialCopy({
        videoTitle,
        subtitle: videoSubtitle,
        category,
        scenes,
        reflectionQuestion: effectiveReflectionQuestion,
        languageMode,
        aiSocialCopy,
      }),
    [
      videoTitle,
      videoSubtitle,
      category,
      scenes,
      effectiveReflectionQuestion,
      languageMode,
      aiSocialCopy,
    ],
  );

  useEffect(() => {
    let cancelled = false;
    setIsGeneratingCarousel(true);
    void renderCarouselSlides({
      videoTitle: carouselCoverOverride?.title || videoTitle,
      coverSubtitle: carouselCoverOverride?.subtitle || videoSubtitle,
      category,
      density: visualDensity,
      languageMode,
      includeCoverAndOutro: true,
      reflectionQuestion: effectiveReflectionQuestion,
      scenes: scenes.map((s) => ({
        id: s.id,
        title: s.title,
        caption: s.caption,
        captionSecondary: s.captionSecondary,
        voiceover: s.voiceover,
        carouselHeadline: s.carouselHeadline,
        carouselSummary: s.carouselSummary,
        image: s.image,
      })),
    })
      .then((slides) => {
        if (cancelled) return;
        setCarouselSlides(slides);
        setActiveSlideIndex((prev) =>
          prev >= slides.length ? 0 : prev,
        );
      })
      .finally(() => {
        if (!cancelled) setIsGeneratingCarousel(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    scenes,
    videoTitle,
    videoSubtitle,
    category,
    visualDensity,
    languageMode,
    effectiveReflectionQuestion,
    carouselCoverOverride,
  ]);

  const fullScriptText = scenes
    .map(
      (scene) =>
        `[${scene.code} | ${scene.timecode}] ${scene.title}\nEkran Yazısı: "${scene.caption}"\nSeslendirme: ${scene.voiceover}\nHareket Notu: ${scene.motionNote}`,
    )
    .join('\n\n');

  const trendingTopicsRef = useRef<TrendingTopicSuggestion[]>([]);
  useEffect(() => {
    trendingTopicsRef.current = trendingTopics;
  }, [trendingTopics]);

  const archivedTopicsRef = useRef<ArchivedTopicEntry[]>([]);
  useEffect(() => {
    archivedTopicsRef.current = archivedTopics;
  }, [archivedTopics]);

  const archivedTopicKeys = useMemo(
    () => new Set(archivedTopics.map((item) => normalizeTopicKey(item.topic))),
    [archivedTopics],
  );

  const visibleTrendingTopics = useMemo(
    () =>
      trendingTopics
        .filter((item) => {
          const norm = normalizeTopicKey(item.topic);
          return !archivedTopicKeys.has(norm);
        })
        .map((item) => ({
          ...item,
          alternativeTitles: sanitizeAlternativeTitles(
            item.alternativeTitles,
            item.topic,
            languageMode,
          ),
        }))
        .slice(0, 5),
    [trendingTopics, archivedTopicKeys, languageMode],
  );

  const curatedPopularFallbackTopics = useMemo(
    () =>
      getPopularAlternativeHeadlines({
        categoryFilter: trendingCategoryFilter,
        languageMode,
        excludedTopicKeys: archivedTopicKeys,
      }),
    [trendingCategoryFilter, languageMode, archivedTopicKeys],
  );

  const fetchTrendingTopics = useCallback(
    async (options?: {
      forceRefresh?: boolean;
      categoryOverride?: TrendingFilterId;
      languageOverride?: OutputLanguageMode;
    }) => {
      const targetFilter =
        options?.categoryOverride ?? trendingCategoryFilter;
      const targetLang = options?.languageOverride ?? languageMode;
      const forceRefresh = Boolean(options?.forceRefresh);
      const archivedNames = archivedTopicsRef.current.map((item) => item.topic);
      const excludeTopics = Array.from(
        new Set([
          ...(forceRefresh
            ? trendingTopicsRef.current.map((item) => item.topic)
            : []),
          ...archivedNames,
        ]),
      );

      setIsLoadingTrends(true);
      setTrendsError(null);
      try {
        const res = await fetch('/api/trending-topics', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            categoryFilter: targetFilter,
            languageMode: targetLang,
            excludeTopics,
            forceRefresh,
          }),
        });
        const data = await parseApiJsonResponse<{
          error?: string;
          topics?: TrendingTopicSuggestion[];
          pulseSummary?: string;
          sources?: TrendingSourceLink[];
          updatedAt?: string;
          grounded?: boolean;
        }>(res, 'Canlı gündem konuları alınamadı.');
        if (!res.ok) {
          throw new Error(data.error || 'Canlı gündem konuları alınamadı.');
        }
        const archivedSet = new Set(
          archivedTopicsRef.current.map((a) => normalizeTopicKey(a.topic)),
        );
        const incoming = Array.isArray(data.topics)
          ? (data.topics as TrendingTopicSuggestion[]).filter(
              (item) => !archivedSet.has(normalizeTopicKey(item.topic)),
            )
          : [];
        setTrendingTopics(incoming);
        setTrendingPulseSummary(String(data.pulseSummary ?? ''));
        setTrendingSources(Array.isArray(data.sources) ? data.sources : []);
        setTrendingUpdatedAt(data.updatedAt || new Date().toISOString());
        setTrendingGrounded(Boolean(data.grounded));
      } catch (error) {
        setTrendsError(
          error instanceof Error ? error.message : String(error),
        );
      } finally {
        setIsLoadingTrends(false);
      }
    },
    [languageMode, trendingCategoryFilter],
  );

  // Initial load + automatic re-fetch when filter or language changes
  useEffect(() => {
    void fetchTrendingTopics({forceRefresh: false});
  }, [fetchTrendingTopics]);

  // Tick relative timestamp without burning API quota on idle intervals
  useEffect(() => {
    const tickTimer = window.setInterval(() => {
      setClockTick((t) => t + 1);
    }, 30 * 1000);
    return () => {
      window.clearInterval(tickTimer);
    };
  }, []);

  const ensureAudioContext = useCallback(() => {
    if (!sharedAudioCtxRef.current) {
      const ctx = new AudioContext();
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(voiceEnabled ? voiceVolume : 0, ctx.currentTime);
      gain.connect(ctx.destination);
      sharedAudioCtxRef.current = ctx;
      voiceGainRef.current = gain;
    }
    if (sharedAudioCtxRef.current.state === 'suspended') {
      void sharedAudioCtxRef.current.resume();
    }
    return sharedAudioCtxRef.current;
  }, [voiceEnabled, voiceVolume]);

  const stopTonePreview = useCallback(() => {
    if (comboTailTimerRef.current !== null) {
      window.clearTimeout(comboTailTimerRef.current);
      comboTailTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (toneSourceRef.current) {
      try {
        toneSourceRef.current.onended = null;
        toneSourceRef.current.stop();
      } catch {
        // ignore
      }
      toneSourceRef.current = null;
    }
    setPreviewPlayingMode('none');
  }, []);

  const playBrowserSpeechPreview = useCallback(
    (text: string, mode: 'narrator' | 'combo') => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setTonePreviewError('Tarayıcı ses sentezi bu cihazda desteklenmiyor.');
        return;
      }

      stopTonePreview();
      setIsPlaying(false);
      setMusicPreviewPlaying(false);
      ensureAudioContext();

      const targetLang = languageMode === 'en' ? 'en-US' : 'tr-TR';
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = targetLang;

      const voices = window.speechSynthesis.getVoices();
      const matchedLangVoice = voices.find((v) =>
        v.lang.toLowerCase().startsWith(languageMode === 'en' ? 'en' : 'tr'),
      );
      if (matchedLangVoice) {
        utterance.voice = matchedLangVoice;
      }

      if (selectedPreset.voiceName === 'Charon') {
        utterance.pitch = 0.78;
        utterance.rate = 0.86;
      } else if (selectedPreset.voiceName === 'Fenrir') {
        utterance.pitch = 0.84;
        utterance.rate = 0.91;
      } else {
        utterance.pitch = 0.94;
        utterance.rate = 0.98;
      }

      if (selectedPreset.id === 'punchy_modern') {
        utterance.rate = Math.min(1.08, utterance.rate + 0.06);
      } else if (
        selectedPreset.id === 'night_whisper' ||
        selectedPreset.id === 'poetic_melancholy'
      ) {
        utterance.rate = Math.max(0.78, utterance.rate - 0.06);
      }

      utterance.onend = () => {
        if (mode === 'combo') {
          comboTailTimerRef.current = window.setTimeout(() => {
            comboTailTimerRef.current = null;
            setPreviewPlayingMode((current) =>
              current === 'combo' ? 'none' : current,
            );
          }, 1000);
        } else {
          setPreviewPlayingMode('none');
        }
      };
      utterance.onerror = () => {
        setPreviewPlayingMode('none');
      };

      setPreviewPlayingMode(mode);
      window.speechSynthesis.speak(utterance);
    },
    [
      ensureAudioContext,
      languageMode,
      selectedPreset.id,
      selectedPreset.voiceName,
      stopTonePreview,
    ],
  );

  // Voice previews read each voice's own fixed sample sentence. The server keeps
  // that clip permanently, so every Gemini voice costs quota only on its very
  // first preview and is free afterwards.
  const activePreviewSample = useMemo(
    () => ({
      text:
        languageMode === 'en'
          ? selectedPreset.sampleTextEn
          : selectedPreset.sampleText,
      source: 'preset' as const,
    }),
    [selectedPreset.sampleText, selectedPreset.sampleTextEn, languageMode],
  );

  const getMatchingFreeNarratorPreset = useCallback(
    (preset: NarratorPreset): NarratorPreset => {
      // The only free narrator left is Giuseppe
      void preset;
      const targetId = 'neural_multi_giuseppe';
      return (
        NARRATOR_PRESETS.find((p) => p.id === targetId) ??
        NARRATOR_PRESETS.find((p) => p.engineMode === 'neural_free') ??
        preset
      );
    },
    [],
  );

  const handleToggleVoiceSamplePreview = useCallback(
    async (
      mode: 'narrator' | 'combo',
      options?: {skipQuotaConfirm?: boolean; presetOverride?: NarratorPreset},
    ) => {
      if (previewPlayingMode === mode && !options?.presetOverride) {
        stopTonePreview();
        return;
      }

      const activePreset = options?.presetOverride ?? selectedPreset;
      const samplePhrase =
        languageMode === 'en' ? activePreset.sampleTextEn : activePreset.sampleText;
      const effectiveStylePrompt =
        languageMode === 'en'
          ? activePreset.stylePrompt.replace(
              /natural Turkish/gi,
              'natural English',
            )
          : activePreset.stylePrompt;

      const effectiveVoiceEngine = activePreset.engineMode ?? 'auto';
      const cacheKey = `${effectiveVoiceEngine}:${languageMode}:${activePreset.id}:${activePreset.voiceName}:${samplePhrase.slice(0, 96)}`;
      const sampleRequestBody = {
        scenes: [{id: 1, text: samplePhrase}],
        stylePrompt: effectiveStylePrompt,
        voiceName: activePreset.voiceName,
        presetId: activePreset.id,
        language: languageMode,
        voiceEngine: effectiveVoiceEngine,
        isSamplePreview: true,
      };

      let audioDataUrl: string | undefined;
      if (
        effectiveVoiceEngine !== 'neural_free' &&
        languageMode !== 'en' &&
        activePreset.id === 'charon' &&
        samplePhrase === DEFAULT_KINTSUGI_SCENES[0].voiceover.trim()
      ) {
        audioDataUrl = DEFAULT_SCENE_AUDIOS[1];
      } else {
        audioDataUrl = toneSampleCacheRef.current.get(cacheKey);
      }

      // "Sesi Dinle" with music: once the script is voiced, play the real narration of
      // all scenes back to back (not the 3-second sample sentence). Costs nothing.
      const scriptIsVoiced =
        mode === 'combo' &&
        !options?.presetOverride &&
        scenes.length > 0 &&
        scenes.every((s) => Boolean(sceneAudios[s.id])) &&
        getStaleVoiceSceneIds(scenes, sceneAudios, voicedSceneTexts).length === 0;
      if (scriptIsVoiced) {
        const scriptKey = `script-narration:${scenes
          .map((s) => `${s.id}:${sceneAudios[s.id].length}:${sceneAudios[s.id].slice(-32)}`)
          .join('|')}`;
        if (!decodedCacheRef.current.has(scriptKey)) {
          try {
            setPreviewLoadingMode(mode);
            const joinCtx = ensureAudioContext();
            const parts: AudioBuffer[] = [];
            for (const s of scenes) {
              const url = sceneAudios[s.id];
              let b = decodedCacheRef.current.get(url);
              if (!b) {
                const ab = await (await fetch(url)).arrayBuffer();
                b = await joinCtx.decodeAudioData(ab);
                decodedCacheRef.current.set(url, b);
              }
              parts.push(b);
            }
            const sr = joinCtx.sampleRate;
            const gap = Math.round(0.45 * sr);
            const total =
              parts.reduce((n, b) => n + b.length, 0) + gap * (parts.length - 1);
            const joined = joinCtx.createBuffer(1, total, sr);
            const out = joined.getChannelData(0);
            let offset = 0;
            for (const b of parts) {
              const c0 = b.getChannelData(0);
              const c1 = b.numberOfChannels > 1 ? b.getChannelData(1) : null;
              for (let k = 0; k < b.length; k++) {
                out[offset + k] = c1 ? (c0[k] + c1[k]) / 2 : c0[k];
              }
              offset += b.length + gap;
            }
            decodedCacheRef.current.set(scriptKey, joined);
          } catch {
            // fall back to the sample sentence below
          } finally {
            setPreviewLoadingMode('none');
          }
        }
        if (decodedCacheRef.current.has(scriptKey)) {
          audioDataUrl = scriptKey;
        }
      }

      // Already saved on the server from an earlier preview? Then it costs no quota.
      if (!audioDataUrl && effectiveVoiceEngine !== 'neural_free') {
        try {
          const savedRes = await fetch('/api/generate-voiceover', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({...sampleRequestBody, cacheOnly: true}),
          });
          if (savedRes.ok) {
            const saved = (await savedRes.json()) as {
              clips?: Array<{id: number; audioBase64: string; mimeType: string}>;
            };
            const savedClip = saved.clips?.[0];
            if (savedClip?.audioBase64) {
              audioDataUrl = `data:${savedClip.mimeType};base64,${savedClip.audioBase64}`;
              toneSampleCacheRef.current.set(cacheKey, audioDataUrl);
            }
          }
        } catch {
          // not saved yet (or server unreachable): fall through to the quota check
        }
      }

      // Show live remaining/used quota BEFORE spending Gemini TTS quota
      if (
        !options?.skipQuotaConfirm &&
        effectiveVoiceEngine !== 'neural_free' &&
        !audioDataUrl
      ) {
        setIsCheckingQuota(true);
        try {
          const freshQuota = await refreshTtsQuota();
          setPendingQuotaConfirm({
            kind: 'preview',
            mode,
            anchor: mode === 'combo' ? 'step3-bottom' : 'step3-top',
            quota: freshQuota,
            sceneCount: 1,
          });
        } finally {
          setIsCheckingQuota(false);
        }
        return;
      }

      setPendingQuotaConfirm(null);
      stopTonePreview();
      setIsPlaying(false);
      setMusicPreviewPlaying(false);
      setTonePreviewError(null);

      const ctx = ensureAudioContext();

      try {
        if (!audioDataUrl) {
          setPreviewLoadingMode(mode);
          const ttsRes = await fetch('/api/generate-voiceover', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(sampleRequestBody),
          });
          const ttsData = await parseApiJsonResponse<{
            error?: string;
            clips?: Array<{id: number; audioBase64: string; mimeType: string}>;
            engine?: 'gemini' | 'neural_free' | 'elevenlabs';
            engineLabel?: string;
            fallbackUsed?: boolean;
            fallbackReason?: string;
            batched?: boolean;
            quota?: TtsQuotaSnapshot;
          }>(ttsRes, 'Ses önizlemesi üretilemedi.');
          if (ttsData.quota) {
            applyTtsQuotaUpdate(ttsData.quota);
          }
          if (!ttsRes.ok) {
            throw new Error(ttsData.error || 'Ses önizlemesi üretilemedi.');
          }
          const clip = (ttsData.clips ?? [])[0] as
            | {id: number; audioBase64: string; mimeType: string}
            | undefined;
          if (!clip?.audioBase64) {
            throw new Error('Ses önizlemesi verisi boş döndü.');
          }
          if (ttsData.engine && ttsData.engineLabel) {
            setActiveVoiceEngineInfo({
              engine: ttsData.engine,
              label: ttsData.engineLabel,
              fallbackUsed: Boolean(ttsData.fallbackUsed),
              fallbackReason: ttsData.fallbackReason,
              batched: Boolean(ttsData.batched),
            });
          }
          audioDataUrl = `data:${clip.mimeType};base64,${clip.audioBase64}`;
          toneSampleCacheRef.current.set(cacheKey, audioDataUrl);
        }

        let buffer = decodedCacheRef.current.get(audioDataUrl);
        if (!buffer) {
          const response = await fetch(audioDataUrl);
          const arrayBuf = await response.arrayBuffer();
          buffer = await ctx.decodeAudioData(arrayBuf);
          decodedCacheRef.current.set(audioDataUrl, buffer);
        }

        const previewGain = ctx.createGain();
        previewGain.gain.setValueAtTime(1.0, ctx.currentTime);
        previewGain.connect(ctx.destination);
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(previewGain);
        toneSourceRef.current = source;
        setPreviewPlayingMode(mode);

        source.onended = () => {
          if (toneSourceRef.current !== source) return;
          toneSourceRef.current = null;
          if (mode === 'combo') {
            // Let the music fade out gently instead of cutting off
            synthPlayerRef.current?.rampVolume(0.0001, 2.2);
            comboTailTimerRef.current = window.setTimeout(() => {
              comboTailTimerRef.current = null;
              setPreviewPlayingMode((current) =>
                current === 'combo' ? 'none' : current,
              );
            }, 2500);
          } else {
            setPreviewPlayingMode('none');
          }
        };

        source.start(ctx.currentTime + (mode === 'combo' ? 0.25 : 0.03));
      } catch (error) {
        setTonePreviewError(
          error instanceof Error ? error.message : String(error),
        );
        setPreviewPlayingMode('none');
      } finally {
        setPreviewLoadingMode('none');
      }
    },
    [
      applyTtsQuotaUpdate,
      ensureAudioContext,
      languageMode,
      previewPlayingMode,
      refreshTtsQuota,
      selectedPreset,
      stopTonePreview,
      scenes,
      sceneAudios,
      voicedSceneTexts,
    ],
  );

  const matchesDefaultKintsugiVoiceovers = useCallback(
    (targetScenes: StoryScene[]) =>
      targetScenes.length === DEFAULT_KINTSUGI_SCENES.length &&
      targetScenes.every(
        (sc, idx) =>
          sc.voiceover.trim() ===
          DEFAULT_KINTSUGI_SCENES[idx].voiceover.trim(),
      ),
    [],
  );

  const clearPendingSceneEditTimers = useCallback(() => {
    for (const key of Object.keys(sceneEditTimersRef.current)) {
      const id = Number(key);
      window.clearTimeout(sceneEditTimersRef.current[id]);
      delete sceneEditTimersRef.current[id];
    }
  }, []);

  useEffect(() => {
    return () => {
      clearPendingSceneEditTimers();
    };
  }, [clearPendingSceneEditTimers]);

  const staleVoiceSceneIds = useMemo(
    () => getStaleVoiceSceneIds(scenes, sceneAudios, voicedSceneTexts),
    [scenes, sceneAudios, voicedSceneTexts],
  );

  const generateVoiceForScenes = useCallback(
    async (
      targetScenes: StoryScene[],
      preset: NarratorPreset,
      isDefaultKintsugi: boolean,
      mergeIntoExisting = false,
    ) => {
      if (targetScenes.length === 0) return;
      const effectiveVoiceEngine = preset.engineMode ?? 'auto';
      if (
        !mergeIntoExisting &&
        effectiveVoiceEngine !== 'neural_free' &&
        (isDefaultKintsugi || matchesDefaultKintsugiVoiceovers(targetScenes)) &&
        preset.id === 'charon'
      ) {
        setSceneAudios(DEFAULT_SCENE_AUDIOS);
        setVoicedSceneTexts(
          Object.fromEntries(
            DEFAULT_KINTSUGI_SCENES.map((s) => [s.id, s.voiceover.trim()]),
          ),
        );
        setVoiceError(null);
        setVoiceEnabled(true);
        return;
      }

      setIsGeneratingVoice(true);
      setVoiceError(null);

      const effectiveStylePrompt =
        languageMode === 'en'
          ? preset.stylePrompt.replace(/natural Turkish/gi, 'natural English')
          : preset.stylePrompt;

      const lastTargetSceneId =
        targetScenes[targetScenes.length - 1]?.id ?? null;

      try {
        const ttsRes = await fetch('/api/generate-voiceover', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            scenes: targetScenes.map((s) => ({
              id: s.id,
              text: s.voiceover,
              isFinalPunch: Boolean(
                whisperFinalScene &&
                  lastTargetSceneId !== null &&
                  s.id === lastTargetSceneId &&
                  (!mergeIntoExisting ||
                    s.id ===
                      scenesRef.current[scenesRef.current.length - 1]?.id),
              ),
            })),
            stylePrompt: effectiveStylePrompt,
            voiceName: preset.voiceName,
            presetId: preset.id,
            language: languageMode,
            voiceEngine: effectiveVoiceEngine,
            whisperFinalScene,
          }),
        });
        const ttsData = await parseApiJsonResponse<{
          error?: string;
          clips?: Array<{id: number; audioBase64: string; mimeType: string}>;
          engine?: 'gemini' | 'neural_free' | 'elevenlabs';
          engineLabel?: string;
          fallbackUsed?: boolean;
          fallbackReason?: string;
          batched?: boolean;
          quota?: TtsQuotaSnapshot;
        }>(ttsRes, 'Hazır seslendirme yüklenemedi.');
        if (ttsData.quota) {
          applyTtsQuotaUpdate(ttsData.quota);
        }
        if (!ttsRes.ok) {
          throw new Error(ttsData.error || 'Hazır seslendirme yüklenemedi.');
        }

        const audioMap: Record<number, string> = {};
        const voicedMap: Record<number, string> = {};
        const textById = new Map(
          targetScenes.map((s) => [s.id, s.voiceover.trim()]),
        );
        for (const clip of ttsData.clips as Array<{
          id: number;
          audioBase64: string;
          mimeType: string;
        }>) {
          audioMap[clip.id] = `data:${clip.mimeType};base64,${clip.audioBase64}`;
          const t = textById.get(clip.id);
          if (t !== undefined) {
            voicedMap[clip.id] = t;
          }
        }
        if (ttsData.engine && ttsData.engineLabel) {
          setActiveVoiceEngineInfo({
            engine: ttsData.engine,
            label: ttsData.engineLabel,
            fallbackUsed: Boolean(ttsData.fallbackUsed),
            fallbackReason: ttsData.fallbackReason,
            batched: Boolean(ttsData.batched),
          });
        }
        setSceneAudios((prev) => {
          for (const idKey of Object.keys(audioMap)) {
            const oldUrl = prev[Number(idKey)];
            if (oldUrl && oldUrl !== audioMap[Number(idKey)]) {
              decodedCacheRef.current.delete(oldUrl);
            }
          }
          return mergeIntoExisting ? {...prev, ...audioMap} : audioMap;
        });
        setVoicedSceneTexts((prev) =>
          mergeIntoExisting ? {...prev, ...voicedMap} : voicedMap,
        );
        setVoiceEnabled(true);
      } catch (error) {
        setVoiceError(error instanceof Error ? error.message : String(error));
        throw error;
      } finally {
        setIsGeneratingVoice(false);
      }
    },
    [
      applyTtsQuotaUpdate,
      languageMode,
      matchesDefaultKintsugiVoiceovers,
      whisperFinalScene,
    ],
  );

  const regenerateSingleSceneVoice = useCallback(
    async (
      sceneId: number,
      textOverride?: string,
      options?: {forceRefresh?: boolean},
    ) => {
      if (sceneEditTimersRef.current[sceneId]) {
        window.clearTimeout(sceneEditTimersRef.current[sceneId]);
        delete sceneEditTimersRef.current[sceneId];
      }
      const latestScene = scenesRef.current.find((s) => s.id === sceneId);
      const trimmedText = (textOverride ?? latestScene?.voiceover ?? '').trim();
      if (!trimmedText) return false;

      const reqSeq = (sceneEditSeqRef.current[sceneId] ?? 0) + 1;
      sceneEditSeqRef.current[sceneId] = reqSeq;

      const preset = selectedPresetRef.current;
      const lang = languageModeRef.current;
      const effectiveVoiceEngine = preset.engineMode ?? 'auto';
      const effectiveStylePrompt =
        lang === 'en'
          ? preset.stylePrompt.replace(/natural Turkish/gi, 'natural English')
          : preset.stylePrompt;

      setRegeneratingSceneIds((prev) => ({...prev, [sceneId]: true}));
      setVoiceError(null);

      const lastSceneId =
        scenesRef.current[scenesRef.current.length - 1]?.id ?? null;
      const isFinalPunch = Boolean(
        whisperFinalSceneRef.current &&
          lastSceneId !== null &&
          sceneId === lastSceneId,
      );

      try {
        const ttsRes = await fetch('/api/generate-voiceover', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            scenes: [{id: sceneId, text: trimmedText, isFinalPunch}],
            stylePrompt: effectiveStylePrompt,
            voiceName: preset.voiceName,
            presetId: preset.id,
            language: lang,
            voiceEngine: effectiveVoiceEngine,
            whisperFinalScene: whisperFinalSceneRef.current,
            forceRefresh: Boolean(options?.forceRefresh),
          }),
        });
        const ttsData = await parseApiJsonResponse<{
          error?: string;
          clips?: Array<{id: number; audioBase64: string; mimeType: string}>;
          engine?: 'gemini' | 'neural_free' | 'elevenlabs';
          engineLabel?: string;
          fallbackUsed?: boolean;
          fallbackReason?: string;
          batched?: boolean;
          quota?: TtsQuotaSnapshot;
        }>(ttsRes, 'Sahne sesi güncellenemedi.');
        if (ttsData.quota) {
          applyTtsQuotaUpdate(ttsData.quota);
        }
        if (!ttsRes.ok) {
          throw new Error(ttsData.error || 'Sahne sesi güncellenemedi.');
        }

        // Ignore stale out-of-order response if user already typed newer text
        if (sceneEditSeqRef.current[sceneId] !== reqSeq) {
          return false;
        }

        const clip = (
          ttsData.clips as Array<{
            id: number;
            audioBase64: string;
            mimeType: string;
          }>
        )?.[0];
        if (!clip?.audioBase64) {
          throw new Error('Sahne ses verisi boş döndü.');
        }
        const nextUrl = `data:${clip.mimeType};base64,${clip.audioBase64}`;

        if (ttsData.engine && ttsData.engineLabel) {
          setActiveVoiceEngineInfo({
            engine: ttsData.engine,
            label: ttsData.engineLabel,
            fallbackUsed: Boolean(ttsData.fallbackUsed),
            fallbackReason: ttsData.fallbackReason,
            batched: Boolean(ttsData.batched),
          });
        }

        setSceneAudios((prev) => {
          const oldUrl = prev[sceneId];
          if (oldUrl && oldUrl !== nextUrl) {
            decodedCacheRef.current.delete(oldUrl);
          }
          return {...prev, [sceneId]: nextUrl};
        });
        setVoicedSceneTexts((prev) => ({...prev, [sceneId]: trimmedText}));
        setVoiceEnabled(true);
        return true;
      } catch (error) {
        if (sceneEditSeqRef.current[sceneId] === reqSeq) {
          setVoiceError(error instanceof Error ? error.message : String(error));
        }
        return false;
      } finally {
        if (sceneEditSeqRef.current[sceneId] === reqSeq) {
          setRegeneratingSceneIds((prev) => {
            const next = {...prev};
            delete next[sceneId];
            return next;
          });
        }
      }
    },
    [applyTtsQuotaUpdate],
  );

  const rerenderFramesWithVisuals = useCallback(
    (
      nextCategory: ThemeCategory,
      nextDensity: VisualDensity = 'dynamic',
      forceRederive = false,
    ) => {
      const effectiveTopic = videoTitle || topicInput || DEFAULT_KINTSUGI_TOPIC;
      setScenes((prev) =>
        prev.map((scene, idx) => {
          const plan = deriveSceneVisualPlan({
            topic: effectiveTopic,
            title: scene.title,
            caption: scene.caption,
            voiceover: scene.voiceover,
            category: nextCategory,
            sceneIndex: idx,
            explicitSetting: forceRederive ? undefined : scene.setting,
            explicitPose: forceRederive ? undefined : scene.pose,
            explicitProp: forceRederive ? undefined : scene.prop,
            explicitCompanion: forceRederive ? undefined : scene.companion,
            explicitMood: forceRederive ? undefined : scene.mood,
          });

          return {
            ...scene,
            setting: plan.setting,
            pose: plan.pose,
            prop: plan.prop,
            companion: plan.companion,
            mood: plan.mood,
            moodColor: THEME_PALETTES[nextCategory].accentName,
            image: renderSketchFrameDataUrl({
              sceneId: scene.id,
              setting: plan.setting,
              pose: plan.pose,
              prop: plan.prop,
              companion: plan.companion,
              mood: plan.mood,
              category: nextCategory,
              density: nextDensity,
              seedOffset: effectiveTopic.length * 13 + scene.id * 31,
            }),
          };
        }),
      );
    },
    [topicInput, videoTitle],
  );

  const handleApplySceneFlowPreset = useCallback(
    (flowId: SceneFlowPresetId) => {
      setActiveSceneFlowId(flowId);
      if (flowId === 'auto') {
        rerenderFramesWithVisuals(category, 'dynamic', true);
        return;
      }
      const preset = SCENE_FLOW_PRESETS.find((p) => p.id === flowId);
      if (!preset?.steps) return;
      const effectiveTopic = videoTitle || topicInput || DEFAULT_KINTSUGI_TOPIC;
      setScenes((prev) =>
        prev.map((scene, idx) => {
          const step = preset.steps![idx % preset.steps!.length];
          return {
            ...scene,
            setting: step.setting,
            pose: step.pose,
            prop: step.prop,
            companion: step.companion,
            mood: step.mood,
            image: renderSketchFrameDataUrl({
              sceneId: scene.id,
              setting: step.setting,
              pose: step.pose,
              prop: step.prop,
              companion: step.companion,
              mood: step.mood,
              category,
              density: 'dynamic',
              seedOffset: effectiveTopic.length * 13 + scene.id * 31,
            }),
          };
        }),
      );
    },
    [category, rerenderFramesWithVisuals, topicInput, videoTitle],
  );

  const handleUpdateSingleSceneVisual = useCallback(
    (
      sceneIdx: number | 'all',
      patch: Partial<
        Pick<StoryScene, 'setting' | 'pose' | 'prop' | 'companion' | 'mood'>
      >,
    ) => {
      const effectiveTopic = videoTitle || topicInput || DEFAULT_KINTSUGI_TOPIC;
      setScenes((prev) =>
        prev.map((scene, idx) => {
          if (sceneIdx !== 'all' && idx !== sceneIdx) return scene;
          const nextSetting = patch.setting ?? scene.setting ?? 'minimal_paper';
          const nextPose = patch.pose ?? scene.pose ?? 'standing_holding';
          const nextProp = patch.prop ?? scene.prop ?? 'compass_needle';
          const nextCompanion =
            patch.companion !== undefined
              ? patch.companion
              : Boolean(scene.companion);
          const nextMood = patch.mood ?? scene.mood ?? 'quiet';
          return {
            ...scene,
            setting: nextSetting,
            pose: nextPose,
            prop: nextProp,
            companion: nextCompanion,
            mood: nextMood,
            image: renderSketchFrameDataUrl({
              sceneId: scene.id,
              setting: nextSetting,
              pose: nextPose,
              prop: nextProp,
              companion: nextCompanion,
              mood: nextMood,
              category,
              density: 'dynamic',
              seedOffset: effectiveTopic.length * 13 + scene.id * 31,
            }),
          };
        }),
      );
    },
    [category, topicInput, videoTitle],
  );

  const handleScriptFileSelect = async (file: File) => {
    setScriptError(null);
    const lowerName = file.name.toLowerCase();
    const isTextLike =
      file.type.startsWith('text/') ||
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.md') ||
      lowerName.endsWith('.srt') ||
      lowerName.endsWith('.csv') ||
      lowerName.endsWith('.json');
    const isPdf =
      file.type === 'application/pdf' || lowerName.endsWith('.pdf');

    if (!isTextLike && !isPdf) {
      setScriptError(
        'Lütfen .txt, .md, .srt, .csv veya .pdf formatında bir senaryo dosyası ekleyin.',
      );
      return;
    }

    try {
      if (isTextLike) {
        const textContent = await file.text();
        if (!textContent.trim()) {
          setScriptError('Seçilen dosya boş görünüyor.');
          return;
        }
        setAttachedScriptFile({
          name: file.name,
          mimeType: file.type || 'text/plain',
          textContent,
        });
      } else {
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('PDF dosyası okunamadı.'));
          reader.readAsDataURL(file);
        });
        const base64 = dataUrl.split(',')[1] || '';
        if (!base64) {
          throw new Error('Dosya içeriği boş.');
        }
        setAttachedScriptFile({
          name: file.name,
          mimeType: 'application/pdf',
          base64,
        });
      }
    } catch (error) {
      setScriptError(error instanceof Error ? error.message : String(error));
    }
  };

  const prepareScriptFromPage1 = async (
    advanceToStep2 = false,
    options?: {forceNewAngle?: boolean},
  ): Promise<StoryScene[] | null> => {
    setScriptError(null);
    setBuildError(null);

    const forceNewAngle = Boolean(options?.forceNewAngle);
    const cleanTopic = (
      topicInput.trim() || (forceNewAngle ? videoTitle.trim() : '')
    ).trim();
    const cleanCustom = customScriptInput.trim();

    if (scriptSourceMode === 'topic' && !cleanTopic) {
      setScriptError('Lütfen önce bir video konusu yazın.');
      return null;
    }
    if (scriptSourceMode === 'write' && !cleanCustom && !forceNewAngle) {
      setScriptError('Lütfen video için kendi senaryo metninizi yazın.');
      return null;
    }
    if (scriptSourceMode === 'file' && !attachedScriptFile && !forceNewAngle) {
      setScriptError('Lütfen önce bir senaryo dosyası (.txt, .md, .pdf) ekleyin.');
      return null;
    }

    const isDefaultKintsugi =
      !forceNewAngle &&
      scriptSourceMode === 'topic' &&
      cleanTopic.toLowerCase() === DEFAULT_KINTSUGI_TOPIC.toLowerCase() &&
      category === 'hayat_dersi' &&
      hookStyle === 'question' &&
      languageMode === 'tr';

    if (isDefaultKintsugi) {
      setVideoTitle(DEFAULT_KINTSUGI_TOPIC);
      setScenes(DEFAULT_KINTSUGI_SCENES);
      setTopicHooks(DEFAULT_KINTSUGI_HOOKS);
      clearPendingSceneEditTimers();
      if (selectedPreset.id === 'charon') {
        setSceneAudios(DEFAULT_SCENE_AUDIOS);
        setVoicedSceneTexts(
          Object.fromEntries(
            DEFAULT_KINTSUGI_SCENES.map((s) => [s.id, s.voiceover.trim()]),
          ),
        );
      } else {
        setSceneAudios({});
        setVoicedSceneTexts({});
      }
      setActiveSceneIndex(0);
      setActiveStep2SceneIndex(0);
      setVideoSubtitle(
        'Bazen en derin parıltı, tam da kırıldığımız yerden sızar.',
      );
      setAiSocialCopy(null);
      setCustomReelsCaption('');
      setCustomCarouselCaption('');
      resetCarouselAngleState();
      setCustomHashtagsText('');
      setCustomReflectionQuestion('');
      setScriptPreparedFlag(false);
      if (advanceToStep2) {
        setWizardStep(2);
      }
      return DEFAULT_KINTSUGI_SCENES;
    }

    setIsGeneratingScriptOnly(true);
    try {
      const previousDraftSummary = forceNewAngle
        ? scenes
            .map(
              (sc, idx) =>
                `Sahne ${idx + 1}: ${(sc.voiceover || sc.caption || '').trim()}`,
            )
            .filter((line) => !line.endsWith(':'))
            .join('\n')
        : '';

      const payload: Record<string, unknown> = {
        topic: cleanTopic,
        category,
        tone: `${selectedPreset.label} (${selectedPreset.toneTag})`,
        hookStyle,
        visualDensity,
        languageMode,
        ...(forceNewAngle
          ? {forceNewAngle: true, previousDraftSummary}
          : {}),
      };

      if (scriptSourceMode === 'write' && cleanCustom) {
        payload.customScript = cleanCustom;
      } else if (scriptSourceMode === 'file' && attachedScriptFile) {
        payload.fileName = attachedScriptFile.name;
        if (attachedScriptFile.textContent) {
          payload.customScript = attachedScriptFile.textContent;
        } else if (attachedScriptFile.base64) {
          payload.fileBase64 = attachedScriptFile.base64;
          payload.fileMimeType = attachedScriptFile.mimeType;
        }
      }

      const sendScriptRequest = () =>
        fetch('/api/generate-script', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify(payload),
        });

      let scriptRes = await sendScriptRequest();
      let scriptData: Record<string, unknown>;
      try {
        scriptData = await parseApiJsonResponse<Record<string, unknown>>(
          scriptRes,
          'Senaryo üretilemedi.',
        );
      } catch (firstParseErr) {
        const msg =
          firstParseErr instanceof Error ? firstParseErr.message : '';
        if (
          scriptRes.status === 502 ||
          scriptRes.status === 503 ||
          scriptRes.status === 504 ||
          msg.includes('HTML') ||
          msg.includes('yeniden başlatılıyor')
        ) {
          await new Promise((resolve) => window.setTimeout(resolve, 1500));
          scriptRes = await sendScriptRequest();
          scriptData = await parseApiJsonResponse<Record<string, unknown>>(
            scriptRes,
            'Senaryo üretilemedi.',
          );
        } else {
          throw firstParseErr;
        }
      }

      if (
        !scriptRes.ok &&
        (scriptRes.status === 502 ||
          scriptRes.status === 503 ||
          scriptRes.status === 504 ||
          scriptData.code === 'TEMPORARY_OVERLOAD')
      ) {
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
        scriptRes = await sendScriptRequest();
        scriptData = await parseApiJsonResponse<Record<string, unknown>>(
          scriptRes,
          'Senaryo üretilemedi.',
        );
      }

      if (!scriptRes.ok) {
        throw new Error(
          (typeof scriptData.error === 'string' && scriptData.error) ||
            'Senaryo üretilemedi.',
        );
      }

      const rawScenes = (scriptData.scenes ?? []) as Array<{
        id: number;
        title: string;
        caption: string;
        captionSecondary?: string;
        voiceover: string;
        carouselHeadline?: string;
        carouselSummary?: string;
        motionNote: string;
        setting?: string;
        pose?: string;
        prop?: string;
        companion?: boolean;
        mood?: string;
      }>;

      if (rawScenes.length === 0) {
        throw new Error('Senaryo sahneleri oluşturulamadı.');
      }

      const rawHookOptions = (scriptData.hookOptions ?? []) as Array<{
        style: string;
        caption: string;
        captionSecondary?: string;
        voiceover: string;
      }>;
      let parsedHooksMap: Record<HookStyle, TopicHookVariant> | null = null;
      if (rawHookOptions.length > 0) {
        const tempMap: Partial<Record<HookStyle, TopicHookVariant>> = {};
        for (const h of rawHookOptions) {
          if (
            h.style === 'question' ||
            h.style === 'philosopher_quote' ||
            h.style === 'confrontation'
          ) {
            tempMap[h.style] = {
              caption: h.caption,
              captionSecondary: h.captionSecondary?.trim() || undefined,
              voiceover: h.voiceover,
            };
          }
        }
        if (tempMap.question || tempMap.philosopher_quote || tempMap.confrontation) {
          const fallbackVariant: TopicHookVariant = {
            caption: rawScenes[0].caption,
            captionSecondary: rawScenes[0].captionSecondary?.trim() || undefined,
            voiceover: rawScenes[0].voiceover,
          };
          parsedHooksMap = {
            question: tempMap.question ?? fallbackVariant,
            philosopher_quote: tempMap.philosopher_quote ?? fallbackVariant,
            confrontation: tempMap.confrontation ?? fallbackVariant,
          };
        }
      }

      const nextTitle =
        (typeof scriptData.videoTitle === 'string' &&
          scriptData.videoTitle.trim()) ||
        cleanTopic ||
        attachedScriptFile?.name.replace(/\.[^.]+$/, '') ||
        'Özel Senaryo';

      let elapsedSec = 0;
      const builtScenes: StoryScene[] = rawScenes.slice(0, 5).map((item, idx) => {
        const sceneNum = idx + 1;
        const selectedHookVariant =
          idx === 0 && parsedHooksMap ? parsedHooksMap[hookStyle] : null;
        const syncedLine = (
          selectedHookVariant?.voiceover ||
          selectedHookVariant?.caption ||
          item.voiceover ||
          item.caption
        ).trim();
        const effectiveCaption = syncedLine;
        const effectiveCaptionSecondary =
          selectedHookVariant?.captionSecondary ??
          (item.captionSecondary?.trim() || undefined);
        const effectiveVoiceover = syncedLine;

        const wordCount = effectiveVoiceover.split(/\s+/).filter(Boolean).length;
        const estimatedDur = Math.max(
          5,
          Math.min(12, Math.round(wordCount * 0.5)),
        );
        const startStr = `0:${String(elapsedSec).padStart(2, '0')}`;
        elapsedSec += estimatedDur;
        const endStr = `0:${String(elapsedSec).padStart(2, '0')}`;
        const visualPlan = deriveSceneVisualPlan({
          topic: nextTitle,
          title: item.title,
          caption: effectiveCaption,
          voiceover: effectiveVoiceover,
          category,
          sceneIndex: idx,
          explicitSetting: item.setting,
          explicitPose: item.pose,
          explicitProp: item.prop,
          explicitCompanion: item.companion,
          explicitMood: item.mood,
        });
        const imageDataUrl = renderSketchFrameDataUrl({
          sceneId: sceneNum,
          setting: visualPlan.setting,
          pose: visualPlan.pose,
          prop: visualPlan.prop,
          companion: visualPlan.companion,
          mood: visualPlan.mood,
          category,
          density: 'dynamic',
          seedOffset: nextTitle.length * 13 + sceneNum * 31,
        });

        return {
          id: sceneNum,
          code: `Sahne 0${sceneNum}`,
          title: item.title,
          timecode: `${startStr} – ${endStr}`,
          durationSec: estimatedDur,
          image: imageDataUrl,
          caption: effectiveCaption,
          captionSecondary: effectiveCaptionSecondary,
          voiceover: effectiveVoiceover,
          carouselHeadline: item.carouselHeadline?.trim() || undefined,
          carouselSummary: item.carouselSummary?.trim() || undefined,
          motionNote: item.motionNote,
          moodColor: THEME_PALETTES[category].accentName,
          setting: visualPlan.setting,
          pose: visualPlan.pose,
          prop: visualPlan.prop,
          companion: visualPlan.companion,
          mood: visualPlan.mood,
        };
      });

      const parsedSocialCopy =
        scriptData.socialCopy && typeof scriptData.socialCopy === 'object'
          ? (scriptData.socialCopy as AiSocialCopyPayload)
          : null;

      setVideoTitle(nextTitle);
      setVideoSubtitle(
        typeof scriptData.subtitle === 'string'
          ? scriptData.subtitle.trim()
          : '',
      );
      setAiSocialCopy(parsedSocialCopy);
      setCustomReelsCaption('');
      setCustomCarouselCaption('');
      resetCarouselAngleState();
      setCustomHashtagsText('');
      setCustomReflectionQuestion('');
      setScenes(builtScenes);
      setTopicHooks(parsedHooksMap);
      setHooksError(null);
      clearPendingSceneEditTimers();
      setSceneAudios({});
      setVoicedSceneTexts({});
      setActiveSceneIndex(0);
      setActiveStep2SceneIndex(0);
      setScriptPreparedFlag(true);
      if (advanceToStep2) {
        setWizardStep(2);
      }
      return builtScenes;
    } catch (error) {
      setScriptError(error instanceof Error ? error.message : String(error));
      return null;
    } finally {
      setIsGeneratingScriptOnly(false);
    }
  };

  const applyHookOptionToScene1 = useCallback(
    (
      nextStyle: HookStyle,
      overrideHooks?: Record<HookStyle, TopicHookVariant> | null,
    ) => {
      setHookStyle(nextStyle);
      const sourceHooks = overrideHooks ?? topicHooks;
      const chosen = sourceHooks?.[nextStyle];
      if (!chosen) return;

      setScenes((prev) =>
        prev.map((sc, idx) =>
          idx === 0
            ? {
                ...sc,
                caption: chosen.voiceover || chosen.caption,
                captionSecondary: chosen.captionSecondary,
                voiceover: chosen.voiceover || chosen.caption,
              }
            : sc,
        ),
      );
      setSceneAudios((prev) => {
        if (!prev[1]) return prev;
        const next = {...prev};
        delete next[1];
        return next;
      });
      setVoicedSceneTexts((prev) => {
        if (prev[1] === undefined) return prev;
        const next = {...prev};
        delete next[1];
        return next;
      });
    },
    [topicHooks],
  );

  const handleRewriteCarouselAngle = async () => {
    setIsRewritingCarousel(true);
    setCarouselAngleError(null);
    try {
      const res = await fetch('/api/generate-carousel-angle', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          topic: topicInput,
          videoTitle,
          angle: carouselAngle,
          languageMode,
          scenes: scenes.map((s) => ({
            id: s.id,
            caption: s.caption,
            voiceover: s.voiceover,
          })),
        }),
      });
      const data = await parseApiJsonResponse<{
        error?: string;
        coverTitle?: string;
        coverSubtitle?: string;
        slides?: Array<{carouselHeadline: string; carouselSummary: string}>;
        reflectionQuestion?: string;
        carouselCaption?: string;
      }>(res, 'Post farklı açıyla yazılamadı.');
      if (!res.ok || !data.slides || data.slides.length < scenes.length) {
        throw new Error(data.error || 'Post farklı açıyla yazılamadı.');
      }
      const slides = data.slides;
      // Keep the first version so the user can go back to it
      setCarouselOriginalBackup(
        (prev) =>
          prev ?? {
            fields: scenes.map((s) => ({
              id: s.id,
              carouselHeadline: s.carouselHeadline,
              carouselSummary: s.carouselSummary,
            })),
            reflectionQuestion: customReflectionQuestion,
            carouselCaption: customCarouselCaption,
          },
      );
      // Only the post fields change; Reels text and voiceover stay as they are
      setScenes((prev) =>
        prev.map((s, idx) =>
          slides[idx]
            ? {
                ...s,
                carouselHeadline: slides[idx].carouselHeadline,
                carouselSummary: slides[idx].carouselSummary,
              }
            : s,
        ),
      );
      setCarouselCoverOverride(
        data.coverTitle
          ? {title: data.coverTitle, subtitle: data.coverSubtitle ?? ''}
          : null,
      );
      if (data.reflectionQuestion) setCustomReflectionQuestion(data.reflectionQuestion);
      if (data.carouselCaption) setCustomCarouselCaption(data.carouselCaption);
      setAppliedCarouselAngle(carouselAngle);
      setActiveSlideIndex(0);
    } catch (error) {
      setCarouselAngleError(error instanceof Error ? error.message : String(error));
    } finally {
      setIsRewritingCarousel(false);
    }
  };

  const handleRestoreOriginalCarousel = () => {
    if (!carouselOriginalBackup) return;
    const backup = carouselOriginalBackup;
    setScenes((prev) =>
      prev.map((s) => {
        const saved = backup.fields.find((f) => f.id === s.id);
        return saved
          ? {...s, carouselHeadline: saved.carouselHeadline, carouselSummary: saved.carouselSummary}
          : s;
      }),
    );
    setCustomReflectionQuestion(backup.reflectionQuestion);
    setCustomCarouselCaption(backup.carouselCaption);
    resetCarouselAngleState();
    setActiveSlideIndex(0);
  };

  const handleRegenerateTopicHooks = useCallback(
    async (styleToApply?: HookStyle) => {
      setIsGeneratingHooks(true);
      setHooksError(null);
      try {
        const res = await fetch('/api/generate-hooks', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            topic: videoTitle || topicInput,
            scenes: scenes.map((s) => ({
              id: s.id,
              caption: s.caption,
              voiceover: s.voiceover,
            })),
            tone: `${selectedPreset.label} (${selectedPreset.toneTag})`,
            languageMode,
          }),
        });
        const data = await parseApiJsonResponse<{
          error?: string;
          hookOptions?: Array<{
            style: string;
            caption: string;
            captionSecondary?: string;
            voiceover: string;
          }>;
        }>(res, 'Kancalar üretilemedi.');
        if (!res.ok) {
          throw new Error(data.error || 'Kancalar üretilemedi.');
        }
        const rawList = (data.hookOptions ?? []) as Array<{
          style: string;
          caption: string;
          captionSecondary?: string;
          voiceover: string;
        }>;
        const tempMap: Partial<Record<HookStyle, TopicHookVariant>> = {};
        for (const h of rawList) {
          if (
            h.style === 'question' ||
            h.style === 'philosopher_quote' ||
            h.style === 'confrontation'
          ) {
            tempMap[h.style] = {
              caption: h.caption,
              captionSecondary: h.captionSecondary?.trim() || undefined,
              voiceover: h.voiceover,
            };
          }
        }
        const fallbackVariant: TopicHookVariant = {
          caption: scenes[0]?.caption ?? '',
          captionSecondary: scenes[0]?.captionSecondary,
          voiceover: scenes[0]?.voiceover ?? '',
        };
        const nextHooksMap: Record<HookStyle, TopicHookVariant> = {
          question: tempMap.question ?? fallbackVariant,
          philosopher_quote: tempMap.philosopher_quote ?? fallbackVariant,
          confrontation: tempMap.confrontation ?? fallbackVariant,
        };
        setTopicHooks(nextHooksMap);
        applyHookOptionToScene1(styleToApply ?? hookStyle, nextHooksMap);
      } catch (error) {
        setHooksError(
          error instanceof Error ? error.message : String(error),
        );
      } finally {
        setIsGeneratingHooks(false);
      }
    },
    [
      applyHookOptionToScene1,
      hookStyle,
      languageMode,
      scenes,
      selectedPreset.label,
      selectedPreset.toneTag,
      topicInput,
      videoTitle,
    ],
  );

  useEffect(() => {
    if (
      wizardStep === 2 &&
      topicHooks === null &&
      !isGeneratingHooks &&
      !isGeneratingScriptOnly &&
      !hooksError
    ) {
      void handleRegenerateTopicHooks();
    }
  }, [
    wizardStep,
    topicHooks,
    isGeneratingHooks,
    isGeneratingScriptOnly,
    hooksError,
    handleRegenerateTopicHooks,
  ]);

  const splitUserTextToFiveScenes = () => {
    const rawSource =
      scriptSourceMode === 'file'
        ? attachedScriptFile?.textContent?.trim() || ''
        : customScriptInput.trim();

    if (!rawSource) {
      setScriptError(
        'Önce "Senaryo Yaz" veya metin dosyası ile kendi metninizi ekleyin.',
      );
      return;
    }

    const rawChunks = rawSource
      .split(/\n+|(?<=[.!?…])\s+/)
      .map((c) => c.trim())
      .filter(Boolean);

    const grouped: string[] = [];
    if (rawChunks.length <= 5) {
      for (let i = 0; i < 5; i++) {
        grouped.push(rawChunks[i] || rawChunks[rawChunks.length - 1] || rawSource);
      }
    } else {
      const perScene = Math.ceil(rawChunks.length / 5);
      for (let i = 0; i < 5; i++) {
        const slice = rawChunks.slice(i * perScene, (i + 1) * perScene);
        grouped.push(
          slice.length > 0 ? slice.join(' ') : rawChunks[rawChunks.length - 1],
        );
      }
    }

    const defaultPoses = [
      'standing_holding',
      'walking_contemplating',
      'sitting_looking',
      'kneeling_mending',
      'looking_up_light',
    ];
    const defaultProps = [
      'lantern_light',
      'hourglass',
      'mirror_reflection',
      'bowl_gold',
      'flower_bloom',
    ];
    const sceneTitles = [
      'Giriş Kancası',
      'Sorgulama',
      'Derinleşme',
      'Kavrayış',
      'Final Dersi',
    ];

    const nextTitle =
      topicInput.trim() ||
      attachedScriptFile?.name.replace(/\.[^.]+$/, '') ||
      grouped[0].split(/\s+/).slice(0, 5).join(' ');

    let elapsedSec = 0;
    const builtScenes: StoryScene[] = grouped.map((voiceLine, idx) => {
      const sceneNum = idx + 1;
      const estimatedDur = Math.max(
        6,
        Math.min(11, Math.round(voiceLine.split(/\s+/).length * 0.45) + 2),
      );
      const startStr = `0:${String(elapsedSec).padStart(2, '0')}`;
      elapsedSec += estimatedDur;
      const endStr = `0:${String(elapsedSec).padStart(2, '0')}`;

      const visualPlan = deriveSceneVisualPlan({
        topic: nextTitle,
        title: sceneTitles[idx],
        caption: voiceLine,
        voiceover: voiceLine,
        category,
        sceneIndex: idx,
      });

      const imageDataUrl = renderSketchFrameDataUrl({
        sceneId: sceneNum,
        setting: visualPlan.setting,
        pose: visualPlan.pose,
        prop: visualPlan.prop,
        companion: visualPlan.companion,
        mood: visualPlan.mood,
        category,
        density: 'dynamic',
        seedOffset: nextTitle.length * 13 + sceneNum * 31,
      });

      return {
        id: sceneNum,
        code: `Sahne 0${sceneNum}`,
        title: sceneTitles[idx],
        timecode: `${startStr} – ${endStr}`,
        durationSec: estimatedDur,
        image: imageDataUrl,
        caption: voiceLine,
        voiceover: voiceLine,
        motionNote: 'Yavaş dikey zoom-in ve yumuşak kâğıt dokusu geçişi.',
        moodColor: THEME_PALETTES[category].accentName,
        setting: visualPlan.setting,
        pose: visualPlan.pose,
        prop: visualPlan.prop,
        companion: visualPlan.companion,
        mood: visualPlan.mood,
      };
    });

    const firstSceneVariant: TopicHookVariant = {
      caption: builtScenes[0]?.voiceover ?? nextTitle,
      voiceover: builtScenes[0]?.voiceover ?? rawSource,
    };
    setScriptError(null);
    setVideoTitle(nextTitle);
    setScenes(builtScenes);
    setTopicHooks({
      question: firstSceneVariant,
      philosopher_quote: firstSceneVariant,
      confrontation: firstSceneVariant,
    });
    setHooksError(null);
    setSceneAudios({});
    setActiveSceneIndex(0);
    setActiveStep2SceneIndex(0);
    setScriptPreparedFlag(true);
  };

  const handleBuildNewVideo = async (options?: {
    skipQuotaConfirm?: boolean;
    presetOverride?: NarratorPreset;
  }) => {
    const activePreset = options?.presetOverride ?? selectedPreset;
    const isDefaultKintsugi =
      scriptSourceMode === 'topic' &&
      !scriptPreparedFlag &&
      topicInput.trim().toLowerCase() === DEFAULT_KINTSUGI_TOPIC.toLowerCase();

    // Only scenes without a voice, or whose text changed since voicing, need (paid) voicing
    const scenesNeedingVoice = scenes.length > 0 ? staleVoiceSceneIds.length : 0;

    const willUseGeminiVoice =
      (scenes.length === 0 || scenesNeedingVoice > 0) &&
      (activePreset.engineMode ?? 'auto') !== 'neural_free' &&
      !(
        (isDefaultKintsugi || matchesDefaultKintsugiVoiceovers(scenes)) &&
        activePreset.id === 'charon'
      );

    // Show live remaining/used quota BEFORE starting video voiceover generation
    if (!options?.skipQuotaConfirm && willUseGeminiVoice) {
      setIsCheckingQuota(true);
      try {
        const freshQuota = await refreshTtsQuota();
        setPendingQuotaConfirm({
          kind: 'build',
          anchor: 'step3-bottom',
          quota: freshQuota,
          sceneCount: scenesNeedingVoice || scenes.length || 5,
        });
      } finally {
        setIsCheckingQuota(false);
      }
      return;
    }

    setPendingQuotaConfirm(null);
    stopTonePreview();
    setIsPlaying(false);
    setMusicPreviewPlaying(false);
    setBuildError(null);
    setVoiceError(null);

    let activeBuiltScenes = scenes;

    const scenesAlreadyWritten =
      scenes.length > 0 && scenes.every((sc) => sc.voiceover.trim().length > 0);

    const needsFreshScript =
      (scriptSourceMode === 'topic' &&
        !scriptPreparedFlag &&
        !(topicInput.trim() === '' && scenesAlreadyWritten) &&
        topicInput.trim().toLowerCase() !== DEFAULT_KINTSUGI_TOPIC.toLowerCase()) ||
      (scriptSourceMode === 'write' && !scriptPreparedFlag) ||
      (scriptSourceMode === 'file' && !scriptPreparedFlag);

    setIsBuildingVideo(true);
    try {
      if (needsFreshScript) {
        setBuildStatus('1/2 · Senaryo 5 sahneye bölünüyor ve sahneler konuya göre çiziliyor...');
        const prepared = await prepareScriptFromPage1(false);
        if (!prepared) {
          setBuildError(
            'Video başlatılamadı: önce senaryo hazır olmalı. 1. adımda bir video konusu yaz (ya da senaryonu ekle) veya Sahneler sekmesinde 5 sahnenin metnini doldur. Ayrıntı aşağıda.',
          );
          return;
        }
        activeBuiltScenes = prepared;
      }

      // Voice only what is missing or changed; finished scenes keep their voice (no new credits)
      const staleAfterPrep = getStaleVoiceSceneIds(
        activeBuiltScenes,
        sceneAudios,
        voicedSceneTexts,
      );
      const voiceEverything =
        staleAfterPrep.length === activeBuiltScenes.length;

      if (staleAfterPrep.length > 0) {
        setBuildStatus(`${activePreset.label} ile dış ses hazırlanıyor...`);
        try {
          clearPendingSceneEditTimers();
          await generateVoiceForScenes(
            voiceEverything
              ? activeBuiltScenes
              : activeBuiltScenes.filter((sc) => staleAfterPrep.includes(sc.id)),
            activePreset,
            voiceEverything && isDefaultKintsugi,
            !voiceEverything,
          );
        } catch (voiceFailure) {
          // Stop here and say why: no silent voiceless video
          const reason =
            voiceFailure instanceof Error ? voiceFailure.message : String(voiceFailure);
          setBuildError(
            `Seslendirme yapılamadı, video oluşturulmadı. ${reason} Ses listesinden Kotasız bir ses seçip tekrar deneyebilirsin.`,
          );
          return;
        }
      } else {
        setVoiceEnabled(true);
      }

      setWizardStep(4);
      openWorkspaceTab('preview');
    } catch (error) {
      setBuildError(error instanceof Error ? error.message : String(error));
    } finally {
      setIsBuildingVideo(false);
      setBuildStatus('');
    }
  };

  useEffect(() => {
    synthPlayerRef.current = new LiveDarkwavePlayer();
    return () => {
      synthPlayerRef.current?.stop();
      if (voiceSourceRef.current) {
        try {
          voiceSourceRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (toneSourceRef.current) {
        try {
          toneSourceRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (comboTailTimerRef.current !== null) {
        window.clearTimeout(comboTailTimerRef.current);
      }
      if (recordTimerRef.current !== null) {
        window.clearInterval(recordTimerRef.current);
      }
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== 'inactive'
      ) {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      recordStreamRef.current?.getTracks().forEach((track) => track.stop());
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
      }
      if (outroSwellTimerRef.current !== null) {
        window.clearTimeout(outroSwellTimerRef.current);
      }
      if (outroFadeTimerRef.current !== null) {
        window.clearTimeout(outroFadeTimerRef.current);
      }
    };
  }, []);

  // Listening to a track on its own (no narrator) plays it at a clear listening level;
  // the Müzik Seviyesi slider is the level UNDER the narrator in the video.
  const isSoloMusicPreview =
    musicPreviewPlaying && !isPlaying && previewPlayingMode !== 'combo';

  useEffect(() => {
    if (isSoloMusicPreview) {
      synthPlayerRef.current?.setVolume(MUSIC_SOLO_PREVIEW_VOLUME);
      return;
    }
    if (isPlaying && previewPhase === 'outro') {
      synthPlayerRef.current?.setVolume(
        musicEnabled ? computeOutroSwellVolume(musicVolume) : 0,
      );
      return;
    }
    synthPlayerRef.current?.setVolume(musicEnabled ? musicVolume : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [musicVolume, musicEnabled, isSoloMusicPreview]);

  useEffect(() => {
    if (sharedAudioCtxRef.current && voiceGainRef.current) {
      voiceGainRef.current.gain.setTargetAtTime(
        voiceEnabled ? voiceVolume : 0,
        sharedAudioCtxRef.current.currentTime,
        0.04,
      );
    }
  }, [voiceVolume, voiceEnabled]);

  // Continuous Background Loop (decoupled from activeSceneIndex)
  useEffect(() => {
    const shouldRunMusic =
      (isPlaying && musicEnabled) ||
      musicPreviewPlaying ||
      (previewPlayingMode === 'combo' && musicEnabled);
    if (!shouldRunMusic) {
      synthPlayerRef.current?.stop();
      return;
    }

    const ctx = ensureAudioContext();
    const isIntroStart = isPlaying && previewPhase === 'intro' && includeIntroOutro;
    const startTargetVolume = isSoloMusicPreview
      ? MUSIC_SOLO_PREVIEW_VOLUME
      : isIntroStart
        ? musicVolume * 0.72
        : musicVolume;
    synthPlayerRef.current?.start(
      startTargetVolume,
      {
        genre: musicGenre,
        bpm: synthBpm,
        filterCutoff: synthCutoff,
        includeDrums,
        externalAudioUrl: activeExternalMusicUrl,
        startAtPeak: startMusicAtPeak,
        fadeInSec: isIntroStart ? INTRO_FADE_IN_SEC : 0.45,
        onPeakOffsetDetected: (offsetSec) => {
          setDetectedMusicPeakSec(offsetSec > 0 ? offsetSec : null);
        },
      },
      ctx,
    );

    return () => {
      synthPlayerRef.current?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isPlaying,
    musicEnabled,
    musicPreviewPlaying,
    previewPlayingMode,
    musicGenre,
    synthBpm,
    synthCutoff,
    includeDrums,
    activeExternalMusicUrl,
    startMusicAtPeak,
  ]);

  // Synced Intro -> 5 Scenes -> Outro Playback & Automatic Outro Music Swell
  useEffect(() => {
    let cancelled = false;
    let progressRafId = 0;

    const clearPlaybackTimers = () => {
      if (progressRafId) {
        window.cancelAnimationFrame(progressRafId);
        progressRafId = 0;
      }
      if (fallbackTimerRef.current !== null) {
        window.clearTimeout(fallbackTimerRef.current);
        fallbackTimerRef.current = null;
      }
      if (outroSwellTimerRef.current !== null) {
        window.clearTimeout(outroSwellTimerRef.current);
        outroSwellTimerRef.current = null;
      }
      if (outroFadeTimerRef.current !== null) {
        window.clearTimeout(outroFadeTimerRef.current);
        outroFadeTimerRef.current = null;
      }
      if (voiceSourceRef.current) {
        try {
          voiceSourceRef.current.onended = null;
          voiceSourceRef.current.stop();
        } catch {
          // ignore
        }
        voiceSourceRef.current = null;
      }
    };

    clearPlaybackTimers();

    if (!isPlaying) {
      setScenePlaybackProgress(0);
      setSceneAudioElapsedSec(undefined);
      setActiveAudioTimeline(null);
      return;
    }

    setScenePlaybackProgress(0);
    setSceneAudioElapsedSec(undefined);
    setActiveAudioTimeline(null);
    const ctx = ensureAudioContext();

    const startProgressTracking = (durationSec: number) => {
      const startedAt = performance.now();
      const safeDur = Math.max(1.0, durationSec);
      const step = (now: number) => {
        if (cancelled) return;
        const pct = Math.min(1, Math.max(0, (now - startedAt) / (safeDur * 1000)));
        setScenePlaybackProgress(pct);
        if (pct < 1) {
          progressRafId = window.requestAnimationFrame(step);
        }
      };
      progressRafId = window.requestAnimationFrame(step);
    };

    const startAudioClockTracking = (
      scheduledStartCtxTime: number,
      durationSec: number,
    ) => {
      const safeDur = Math.max(0.5, durationSec);
      const step = () => {
        if (cancelled) return;
        const elapsed = Math.max(0, ctx.currentTime - scheduledStartCtxTime);
        setSceneAudioElapsedSec(elapsed);
        const pct = Math.min(1, elapsed / safeDur);
        setScenePlaybackProgress(pct);
        if (elapsed < safeDur + 0.08) {
          progressRafId = window.requestAnimationFrame(step);
        }
      };
      progressRafId = window.requestAnimationFrame(step);
    };

    // 1. INTRO PHASE: narrator completely silent, music smoothly fades in
    if (previewPhase === 'intro') {
      if (!includeIntroOutro) {
        setPreviewPhase('scene');
        setActiveSceneIndex(0);
        return;
      }
      if (musicEnabled && musicVolume > 0) {
        synthPlayerRef.current?.setVolumeImmediate(0.001, 0.02);
        outroSwellTimerRef.current = window.setTimeout(() => {
          if (!cancelled) {
            synthPlayerRef.current?.rampVolume(
              musicVolume * 0.72,
              INTRO_FADE_IN_SEC,
            );
          }
        }, 40);
      }
      startProgressTracking(DEFAULT_INTRO_DURATION_SEC);
      fallbackTimerRef.current = window.setTimeout(() => {
        if (cancelled) return;
        setScenePlaybackProgress(1);
        setActiveSceneIndex(0);
        setPreviewPhase('scene');
      }, DEFAULT_INTRO_DURATION_SEC * 1000);

      return () => {
        cancelled = true;
        clearPlaybackTimers();
      };
    }

    // 2. OUTRO PHASE: narrator stops completely; background music swells up and lingers, then fades out gently
    if (previewPhase === 'outro') {
      if (!includeIntroOutro) {
        setIsPlaying(false);
        return;
      }
      const dur = Math.max(2.5, outroDurationSec);
      if (musicEnabled && musicVolume > 0) {
        const swellTarget = computeOutroSwellVolume(musicVolume);
        const swellRamp = Math.min(OUTRO_SWELL_RAMP_SEC, dur * 0.38);
        const fadeOutDur = Math.min(OUTRO_FADE_OUT_SEC, dur * 0.35);
        const fadeStartDelayMs = Math.max(
          (swellRamp + 0.3) * 1000,
          (dur - fadeOutDur) * 1000,
        );

        outroSwellTimerRef.current = window.setTimeout(() => {
          if (!cancelled) {
            synthPlayerRef.current?.rampVolume(swellTarget, swellRamp);
          }
        }, 60);

        outroFadeTimerRef.current = window.setTimeout(() => {
          if (!cancelled) {
            synthPlayerRef.current?.rampVolume(0.001, fadeOutDur);
          }
        }, fadeStartDelayMs);
      }

      startProgressTracking(dur);
      fallbackTimerRef.current = window.setTimeout(() => {
        if (cancelled) return;
        setScenePlaybackProgress(1);
        setHasPlaybackCompleted(true);
        setIsPlaying(false);
      }, dur * 1000);

      return () => {
        cancelled = true;
        clearPlaybackTimers();
      };
    }

    // 3. STORY SCENES PHASE (01..05): narrator speaks, music stays ducked at base musicVolume
    if (!activeScene) {
      setIsPlaying(false);
      return;
    }

    if (musicEnabled) {
      // Keep background music steady at base musicVolume across all 5 scenes
      // (including Scene 05) without dipping during the whispered punch word.
      synthPlayerRef.current?.rampVolume(musicVolume, 0.35);
    }

    if (voiceGainRef.current) {
      const targetGain = voiceEnabled ? voiceVolume : 0;
      voiceGainRef.current.gain.cancelScheduledValues(ctx.currentTime);
      voiceGainRef.current.gain.setValueAtTime(targetGain, ctx.currentTime);
    }

    const advanceScene = () => {
      if (cancelled) return;
      setScenePlaybackProgress(1);
      if (activeSceneIndex >= scenes.length - 1) {
        if (includeIntroOutro) {
          setPreviewPhase('outro');
        } else {
          setHasPlaybackCompleted(true);
          setIsPlaying(false);
        }
      } else {
        setActiveSceneIndex((prev) => prev + 1);
      }
    };

    const currentClipUrl = sceneAudios[activeScene.id];
    if (voiceEnabled && currentClipUrl && voiceGainRef.current) {
      const playDecodedNarration = async () => {
        try {
          let buffer = decodedCacheRef.current.get(currentClipUrl);
          if (!buffer) {
            const response = await fetch(currentClipUrl);
            const arrayBuf = await response.arrayBuffer();
            buffer = await ctx.decodeAudioData(arrayBuf);
            decodedCacheRef.current.set(currentClipUrl, buffer);
          }
          if (cancelled || !voiceGainRef.current) return;

          const syncedText = (
            activeScene.voiceover ||
            activeScene.caption ||
            ''
          ).trim();
          const timelineCacheKey = `${currentClipUrl}|${syncedText}`;
          let wordTimeline = audioTimelineCacheRef.current.get(timelineCacheKey);
          if (!wordTimeline && syncedText) {
            wordTimeline = buildWordTimingsFromAudioBuffer(syncedText, buffer);
            audioTimelineCacheRef.current.set(timelineCacheKey, wordTimeline);
          }
          setActiveAudioTimeline(wordTimeline ?? null);

          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.connect(voiceGainRef.current);
          voiceSourceRef.current = source;
          source.onended = () => {
            if (!cancelled) {
              fallbackTimerRef.current = window.setTimeout(advanceScene, 450);
            }
          };
          const scheduledStart = ctx.currentTime + 0.05;
          source.start(scheduledStart);
          startAudioClockTracking(scheduledStart, buffer.duration);
        } catch {
          if (!cancelled) {
            startProgressTracking(activeScene.durationSec);
            fallbackTimerRef.current = window.setTimeout(
              advanceScene,
              activeScene.durationSec * 1000,
            );
          }
        }
      };

      void playDecodedNarration();
    } else {
      startProgressTracking(activeScene.durationSec);
      fallbackTimerRef.current = window.setTimeout(
        advanceScene,
        activeScene.durationSec * 1000,
      );
    }

    return () => {
      cancelled = true;
      clearPlaybackTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isPlaying,
    previewPhase,
    activeSceneIndex,
    includeIntroOutro,
    outroDurationSec,
    voiceEnabled,
    whisperFinalScene,
    sceneAudios,
    scenes,
  ]);

  useEffect(() => {
    if (!lightboxScene) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLightboxScene(null);
      } else if (event.key === 'ArrowRight') {
        const nextIdx = lightboxScene.id % scenes.length;
        setLightboxScene(scenes[nextIdx]);
      } else if (event.key === 'ArrowLeft') {
        const prevIdx = (lightboxScene.id - 2 + scenes.length) % scenes.length;
        setLightboxScene(scenes[prevIdx]);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxScene, scenes]);

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((current) => (current === id ? null : current));
      }, 2000);
    } catch {
      setCopiedId(null);
    }
  };

  const handleTogglePlay = async () => {
    ensureAudioContext();
    stopTonePreview();
    if (musicPreviewPlaying) {
      setMusicPreviewPlaying(false);
    }
    if (!isPlaying) {
      if (voiceEnabled && staleVoiceSceneIds.length > 0 && !isGeneratingVoice) {
        clearPendingSceneEditTimers();
        const staleTargets = scenes.filter((s) =>
          staleVoiceSceneIds.includes(s.id),
        );
        if (staleTargets.length > 0) {
          try {
            await generateVoiceForScenes(
              staleTargets,
              selectedPreset,
              false,
              true,
            );
          } catch {
            // Keep playback functional even if network TTS fails
          }
        }
      }
      const startDecision = resolvePlayStartState({
        previewPhase,
        activeSceneIndex,
        sceneCount: scenes.length,
        includeIntroOutro,
        hasPlaybackCompleted,
      });
      if (startDecision.nextPhase !== previewPhase) {
        setPreviewPhase(startDecision.nextPhase);
      }
      if (startDecision.nextSceneIndex !== activeSceneIndex) {
        setActiveSceneIndex(startDecision.nextSceneIndex);
      }
      if (startDecision.shouldResetCompletedFlag) {
        setHasPlaybackCompleted(false);
      }
    }
    setIsPlaying((prev) => !prev);
  };

  useEffect(() => {
    if (selectedPreset.engineMode !== 'elevenlabs') return;
    if (isGeneratingVoice || previewLoadingMode !== 'none') return;
    void refreshElevenLabsStatus();
  }, [
    selectedPreset.engineMode,
    isGeneratingVoice,
    previewLoadingMode,
    pendingQuotaConfirm,
    refreshElevenLabsStatus,
  ]);

  const handleToggleMusicPreview = () => {
    ensureAudioContext();
    stopTonePreview();
    setMusicPreviewPlaying((prev) => !prev);
  };

  const analyzeAndApplyCustomVoice = useCallback(
    async (blob: Blob, fallbackMime = 'audio/webm') => {
      stopTonePreview();
      setCustomVoiceError(null);

      if (customVoiceAudioUrl) {
        URL.revokeObjectURL(customVoiceAudioUrl);
      }
      const previewUrl = URL.createObjectURL(blob);
      setCustomVoiceAudioUrl(previewUrl);
      setIsAnalyzingCustomVoice(true);

      try {
        const mimeType = (blob.type || fallbackMime).split(';')[0] || 'audio/webm';
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Ses dosyası okunamadı.'));
          reader.readAsDataURL(blob);
        });
        const base64 = dataUrl.split(',')[1] || '';
        if (!base64) {
          throw new Error('Ses verisi boş.');
        }

        const res = await fetch('/api/analyze-voice', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({audioBase64: base64, mimeType}),
        });
        const data = await parseApiJsonResponse<{
          error?: string;
          matchedVoice?: NarratorPreset['voiceName'];
          profileSummary?: string;
          stylePrompt?: string;
        }>(res, 'Ses profili çıkarılamadı.');
        if (!res.ok) {
          throw new Error(data.error || 'Ses profili çıkarılamadı.');
        }

        const customPreset: NarratorPreset = {
          id: `custom-${Date.now()}`,
          voiceName: data.matchedVoice || 'Charon',
          label: `Kendi Ses Profilim (${data.matchedVoice || 'Charon'} Tabanlı)`,
          toneTag: 'Kişisel Ses Profili',
          description:
            data.profileSummary || 'Kişisel ses kaydınızdan çıkarılan stil profili',
          stylePrompt:
            data.stylePrompt ||
            'Speak in natural Turkish mirroring the speaker’s calm, intimate close-mic cadence and thoughtful pauses.',
          sampleText:
            'Kendi ses tarzınla bir hikâye anlatırken en küçük duraksama bile anlam taşır.',
          sampleTextEn:
            'When telling a story in your own vocal cadence, even the quietest pause carries weight.',
        };
        setCustomVoicePreset(customPreset);
        setSelectedPreset(customPreset);
      } catch (error) {
        setCustomVoiceError(
          error instanceof Error ? error.message : String(error),
        );
      } finally {
        setIsAnalyzingCustomVoice(false);
      }
    },
    [customVoiceAudioUrl, stopTonePreview],
  );

  const handleStopRecording = useCallback(() => {
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== 'inactive'
    ) {
      mediaRecorderRef.current.stop();
    }
    setIsRecordingVoice(false);
  }, []);

  const handleStartRecording = useCallback(async () => {
    stopTonePreview();
    setCustomVoiceError(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setCustomVoiceError(
        'Tarayıcı mikrofon kaydını desteklemiyor. Dosya yükleyebilirsiniz.',
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio: true});
      recordStreamRef.current = stream;
      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        recordStreamRef.current = null;
        const blob = new Blob(chunks, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size > 0) {
          void analyzeAndApplyCustomVoice(
            blob,
            recorder.mimeType || 'audio/webm',
          );
        }
      };

      recorder.start();
      setIsRecordingVoice(true);
      setRecordingSec(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSec((prev) => prev + 1);
      }, 1000);
    } catch {
      setCustomVoiceError(
        'Mikrofon izni alınamadı. Tarayıcı izni verin veya ses dosyası yükleyin.',
      );
    }
  }, [analyzeAndApplyCustomVoice, stopTonePreview]);

  const handleSelectGenre = (genreId: MusicGenre | 'none') => {
    setSelectedOnlineTrack(null);
    setCustomMusicTrack(null);
    if (genreId === 'none') {
      setMusicEnabled(false);
      setMusicPreviewPlaying(false);
      return;
    }
    setMusicEnabled(true);
    setMusicGenre(genreId);
    setSynthBpm(getDefaultBpmForGenre(genreId));
    setIncludeDrums(
      genreId !== 'ambient_pad' &&
        genreId !== 'cello_drone' &&
        genreId !== 'rain_piano' &&
        genreId !== 'fireplace_strings',
    );
  };

  const handleSelectOnlineTrack = (track: OnlineMusicTrack) => {
    setCustomMusicTrack(null);
    setSelectedOnlineTrack(track);
    setMusicEnabled(true);
    if (previewPlayingMode === 'combo') {
      stopTonePreview();
    }
  };

  const handleCustomMusicFileSelect = (file: File) => {
    if (customMusicTrack?.url) {
      URL.revokeObjectURL(customMusicTrack.url);
    }
    const url = URL.createObjectURL(file);
    setSelectedOnlineTrack(null);
    setCustomMusicTrack({name: file.name, url});
    setMusicEnabled(true);
    if (previewPlayingMode === 'combo') {
      stopTonePreview();
    }
  };

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setIsLoadingOnlineMusic(true);
      try {
        const params = new URLSearchParams({
          category: onlineMusicCategory,
          q: onlineMusicQuery.trim(),
        });
        const res = await fetch(`/api/online-music?${params.toString()}`);
        if (!res.ok) return;
        const data = await parseApiJsonResponse<{
          tracks?: OnlineMusicTrack[];
          totalCatalogCount?: number;
        }>(res, 'Online müzik listesi okunamadı.');
        if (!cancelled && Array.isArray(data.tracks)) {
          setOnlineMusicTracks(data.tracks);
          if (typeof data.totalCatalogCount === 'number') {
            setOnlineMusicTotalCount(data.totalCatalogCount);
          }
        }
      } catch {
        // Keep curated fallback tracks
      } finally {
        if (!cancelled) {
          setIsLoadingOnlineMusic(false);
        }
      }
    }, onlineMusicQuery.trim() ? 220 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [onlineMusicCategory, onlineMusicQuery]);

  const fetchMusicRecommendations = useCallback(
    async (force = false) => {
      const effectiveTopic = videoTitle || topicInput || DEFAULT_KINTSUGI_TOPIC;
      const contextKey = `${effectiveTopic}|${category}|${hookStyle}|${languageMode}`;
      if (!force && lastMusicRecKeyRef.current === contextKey) {
        return;
      }
      lastMusicRecKeyRef.current = contextKey;

      // Instant baseline recommendations while AI refines
      setMusicRecommendations(
        getContextualFallbackMusicRecommendations(effectiveTopic, category),
      );
      setIsLoadingMusicRecs(true);
      try {
        const res = await fetch('/api/recommend-music', {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify({
            topic: effectiveTopic,
            category,
            visualDensity,
            hookStyle,
            languageMode,
          }),
        });
        const data = await parseApiJsonResponse<{
          recommendations?: MusicRecommendation[];
        }>(res, 'Müzik önerileri okunamadı.');
        if (res.ok && Array.isArray(data.recommendations) && data.recommendations.length > 0) {
          setMusicRecommendations(data.recommendations as MusicRecommendation[]);
        }
      } catch {
        // Keep contextual fallback recommendations cleanly
      } finally {
        setIsLoadingMusicRecs(false);
      }
    },
    [category, hookStyle, languageMode, topicInput, videoTitle, visualDensity],
  );

  useEffect(() => {
    if (wizardStep === 3) {
      void fetchMusicRecommendations(false);
    }
  }, [wizardStep, fetchMusicRecommendations]);

  const handleDownloadMusicWav = async () => {
    setIsRenderingMusicWav(true);
    try {
      const baseScenesSec = scenes.reduce((acc, s) => acc + s.durationSec, 0) || 38;
      const totalSec =
        baseScenesSec +
        (includeIntroOutro ? DEFAULT_INTRO_DURATION_SEC + outroDurationSec : 0);
      const blob = await renderDarkwaveTrackWav(totalSec, {
        genre: musicGenre,
        bpm: synthBpm,
        filterCutoff: synthCutoff,
        includeDrums,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${topicFilenameSlug}-${musicGenre}.wav`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    } finally {
      setIsRenderingMusicWav(false);
    }
  };

  const buildReelsVideoBlob = (onProgress?: (pct: number) => void) =>
    exportVerticalMp4Video({
      scenes: scenes.map((s) => ({
        id: s.id,
        image: s.image,
        caption: s.caption,
        captionSecondary: s.captionSecondary,
        voiceover: s.voiceover,
        durationSec: s.durationSec,
        audioDataUrl: sceneAudios[s.id],
        setting: s.setting,
        pose: s.pose,
        prop: s.prop,
        companion: s.companion,
        mood: s.mood,
      })),
      voiceMode: voiceEnabled ? 'ai' : 'none',
      voiceVolume,
      musicEnabled,
      musicVolume,
      synthOptions: {
        genre: musicGenre,
        bpm: synthBpm,
        filterCutoff: synthCutoff,
        includeDrums,
        externalAudioUrl: activeExternalMusicUrl,
        startAtPeak: startMusicAtPeak,
      },
      showCaptions,
      category,
      visualDensity: 'dynamic',
      languageMode,
      videoTitle,
      brandHandle: '@zamansiz.i',
      includeIntroOutro,
      introDurationSec: DEFAULT_INTRO_DURATION_SEC,
      outroDurationSec,
      whisperFinalScene,
      onProgress,
    });

  const handleExportVideo = async () => {
    setIsPlaying(false);
    setMusicPreviewPlaying(false);
    synthPlayerRef.current?.stop();
    setExportError(null);
    setIsExportingVideo(true);
    setExportProgress(0);

    try {
      const videoBlob = await buildReelsVideoBlob((pct) =>
        setExportProgress(pct),
      );

      if (exportedVideoUrl) {
        URL.revokeObjectURL(exportedVideoUrl);
      }
      const url = URL.createObjectURL(videoBlob);
      setExportedVideoUrl(url);

      const link = document.createElement('a');
      link.href = url;
      link.download = `${topicFilenameSlug}.mp4`;
      link.click();

      // Archive this topic with full snapshot + rendered video blob
      const exportedTopicTitle = (
        videoTitle ||
        topicInput ||
        DEFAULT_KINTSUGI_TOPIC
      ).trim();
      if (exportedTopicTitle) {
        const exportedKey = normalizeTopicKey(exportedTopicTitle);
        const entryId = `${Date.now()}`;
        const exportedAtIso = new Date().toISOString();
        const supersededLocalOnlyIds = archivedTopics
          .filter(
            (item) =>
              normalizeTopicKey(item.topic) === exportedKey &&
              !item.syncedToDrive,
          )
          .map((item) => item.id);

        const snapshot: ArchivedVideoSnapshot = {
          topic: topicInput.trim() || exportedTopicTitle,
          videoTitle: exportedTopicTitle,
          videoSubtitle,
          category,
          visualDensity,
          languageMode,
          includeIntroOutro,
          outroDurationSec,
          musicGenre,
          musicEnabled,
          musicVolume,
          synthBpm,
          synthCutoff,
          includeDrums,
          selectedPresetId: selectedPreset.id,
          voiceEnabled,
          voiceVolume,
          whisperFinalScene,
          customReelsCaption,
          customCarouselCaption,
          customHashtagsText,
          customReflectionQuestion,
          carouselCoverTitle: carouselCoverOverride?.title,
          carouselCoverSubtitle: carouselCoverOverride?.subtitle,
          scenes: scenes.map((s) => ({
            id: s.id,
            code: s.code,
            title: s.title,
            timecode: s.timecode,
            durationSec: s.durationSec,
            caption: s.caption,
            captionSecondary: s.captionSecondary,
            voiceover: s.voiceover,
            carouselHeadline: s.carouselHeadline,
            carouselSummary: s.carouselSummary,
            motionNote: s.motionNote,
            moodColor: s.moodColor,
            setting: s.setting,
            pose: s.pose,
            prop: s.prop,
            companion: s.companion,
            mood: s.mood,
          })),
          sceneAudios: {...sceneAudios},
        };

        for (const oldId of supersededLocalOnlyIds) {
          void deleteArchivedVideoRecord(oldId);
        }
        const savedDb = await saveArchivedVideoRecord({
          id: entryId,
          savedAt: exportedAtIso,
          videoBlob,
          snapshot,
        });

        const baseEntry: ArchivedTopicEntry = {
          id: entryId,
          topic: snapshot.topic,
          videoTitle: exportedTopicTitle,
          category,
          visualDensity,
          exportedAt: exportedAtIso,
          hasVideoBlob: savedDb,
          hasSnapshot: savedDb,
          videoSizeBytes: videoBlob.size,
          syncedToCloud: false,
          syncedToDrive: false,
        };

        setArchivedTopics((prev) => {
          const filtered = prev.filter(
            (item) =>
              !(
                normalizeTopicKey(item.topic) === exportedKey &&
                !item.syncedToDrive &&
                !item.syncedToCloud
              ),
          );
          return [baseEntry, ...filtered];
        });

        // 1. Always persist permanently to Firebase Cloud Archive whenever signed in
        // (persisted Firebase Auth session survives page reloads with zero re-login)
        const currentCloudUid = getCurrentGoogleDriveUser()?.uid ?? null;
        if (currentCloudUid) {
          try {
            await saveFirestoreArchiveEntry(
              currentCloudUid,
              baseEntry,
              snapshot,
            );
            baseEntry.syncedToCloud = true;
            setArchivedTopics((prev) =>
              prev.map((item) =>
                item.id === entryId ? {...item, syncedToCloud: true} : item,
              ),
            );
          } catch (cloudErr) {
            setDriveArchiveError(
              cloudErr instanceof Error
                ? `Bulut arşivine kayıt sırasında sorun oluştu: ${cloudErr.message}`
                : 'Bulut arşivine kaydedilemedi.',
            );
          }
        }

        // 2. Also back up the raw .mp4 + full snapshot to Google Drive if connected
        const activeDriveToken = getGoogleDriveAccessToken();
        if (activeDriveToken) {
          setArchiveStatusNote(
            `"${exportedTopicTitle}" Google Drive Arşiv klasörüne otomatik yedekleniyor...`,
          );
          try {
            const syncedEntry = await saveArchiveEntryToDrive(
              activeDriveToken,
              {
                entry: baseEntry,
                snapshot,
                videoBlob,
              },
            );
            setDriveArchiveFolderId(
              (prev) => syncedEntry.driveFolderId ?? prev,
            );
            setArchivedTopics((prev) =>
              prev.map((item) =>
                item.id === entryId
                  ? {
                      ...item,
                      ...syncedEntry,
                      syncedToCloud: Boolean(
                        item.syncedToCloud || baseEntry.syncedToCloud,
                      ),
                      hasVideoBlob: item.hasVideoBlob,
                    }
                  : item,
              ),
            );
            if (currentCloudUid) {
              void updateFirestoreArchiveDriveSync(
                currentCloudUid,
                syncedEntry,
                snapshot,
              ).catch(() => {
                // ignore secondary metadata sync errors
              });
            }
            setArchiveStatusNote(
              `"${exportedTopicTitle}" hem bulut arşivine hem de Google Drive'daki "Zamansız'ı Stüdyo / Arşiv" klasörüne kaydedildi.`,
            );
          } catch (driveErr) {
            if (driveErr instanceof DriveUnauthorizedError) {
              clearGoogleDriveAccessToken();
              setDriveArchiveConnected(false);
            }
            setDriveArchiveError(
              driveErr instanceof Error
                ? `Google Drive yedeklemesi tamamlanamadı: ${driveErr.message}`
                : "Video cihaza kaydedildi ancak Google Drive'a yedeklenemedi.",
            );
          }
        } else if (baseEntry.syncedToCloud) {
          setArchiveStatusNote(
            `"${exportedTopicTitle}" kalıcı bulut arşivine kaydedildi.`,
          );
        }
      }
    } catch (error) {
      setExportError(error instanceof Error ? error.message : String(error));
    } finally {
      setIsExportingVideo(false);
    }
  };

  const restoreArchivedSnapshot = useCallback(
    (snapshot: ArchivedVideoSnapshot) => {
      const normalizedDensity = normalizeVisualDensity(snapshot.visualDensity);
      const renderedScenes: StoryScene[] = snapshot.scenes.map((sc, idx) => {
        const seed =
          (snapshot.videoTitle || snapshot.topic).length * 13 +
          (sc.id || idx + 1) * 31;
        return {
          ...sc,
          id: sc.id || idx + 1,
          image: renderSketchFrameDataUrl({
            sceneId: sc.id || idx + 1,
            setting: sc.setting ?? 'minimal_paper',
            pose: sc.pose ?? 'standing_holding',
            prop: sc.prop ?? 'compass_needle',
            companion: Boolean(sc.companion),
            mood: sc.mood ?? 'quiet',
            category: snapshot.category,
            density: 'dynamic',
            seedOffset: seed,
          }),
        };
      });

      setTopicInput(snapshot.topic);
      setVideoTitle(snapshot.videoTitle);
      setVideoSubtitle(snapshot.videoSubtitle);
      setCategory(snapshot.category);
      setVisualDensity(normalizedDensity);
      setLanguageMode(snapshot.languageMode);
      setIncludeIntroOutro(snapshot.includeIntroOutro);
      setOutroDurationSec(snapshot.outroDurationSec);
      setMusicGenre(snapshot.musicGenre);
      setMusicEnabled(snapshot.musicEnabled);
      setMusicVolume(snapshot.musicVolume);
      setSynthBpm(snapshot.synthBpm);
      setSynthCutoff(snapshot.synthCutoff);
      setIncludeDrums(snapshot.includeDrums);
      setVoiceEnabled(snapshot.voiceEnabled);
      setVoiceVolume(snapshot.voiceVolume);
      setWhisperFinalScene(snapshot.whisperFinalScene ?? true);
      setCustomReelsCaption(snapshot.customReelsCaption);
      setCustomCarouselCaption(snapshot.customCarouselCaption);
      setCustomHashtagsText(snapshot.customHashtagsText);
      setCustomReflectionQuestion(snapshot.customReflectionQuestion);
      setAppliedCarouselAngle(null);
      setCarouselOriginalBackup(null);
      setCarouselAngleError(null);
      setCarouselCoverOverride(
        snapshot.carouselCoverTitle
          ? {
              title: snapshot.carouselCoverTitle,
              subtitle: snapshot.carouselCoverSubtitle ?? '',
            }
          : null,
      );

      const matchedPreset = NARRATOR_PRESETS.find(
        (p) => p.id === snapshot.selectedPresetId,
      );
      if (matchedPreset) {
        setSelectedPreset(matchedPreset);
      }

      setScenes(renderedScenes);
      setActiveSceneIndex(0);
      setActiveStep2SceneIndex(0);
      setScriptPreparedFlag(true);
      clearPendingSceneEditTimers();

      if (snapshot.sceneAudios && Object.keys(snapshot.sceneAudios).length > 0) {
        setSceneAudios(snapshot.sceneAudios);
        setVoicedSceneTexts(
          Object.fromEntries(
            renderedScenes
              .filter((sc) => Boolean(snapshot.sceneAudios?.[sc.id]))
              .map((sc) => [sc.id, sc.voiceover.trim()]),
          ),
        );
      } else {
        setSceneAudios({});
        setVoicedSceneTexts({});
      }

      return renderedScenes;
    },
    [clearPendingSceneEditTimers],
  );

  const syncArchiveFromCloud = useCallback(async (uid: string) => {
    setIsDriveArchiveSyncing(true);
    setDriveArchiveError(null);
    try {
      const {entries, snapshots} = await listFirestoreArchiveEntries(uid);
      if (entries.length > 0) {
        for (const entry of entries) {
          const cloudSnap = snapshots[entry.id];
          if (cloudSnap) {
            const existingLocal = await getArchivedVideoRecord(entry.id);
            if (!existingLocal?.snapshot) {
              await saveArchivedVideoRecord({
                id: entry.id,
                savedAt: entry.exportedAt,
                videoBlob: existingLocal?.videoBlob,
                snapshot: cloudSnap,
              });
            }
          }
        }
        const firstFolderId = entries.find((e) => e.driveFolderId)?.driveFolderId;
        if (firstFolderId) {
          setDriveArchiveFolderId((prev) => prev ?? firstFolderId);
        }
        setArchivedTopics((prev) =>
          mergeLocalAndDriveArchiveEntries(prev, entries),
        );
      }
    } catch (err) {
      setDriveArchiveError(
        err instanceof Error
          ? err.message
          : 'Bulut arşivi yüklenirken bir sorun oluştu.',
      );
    } finally {
      setIsDriveArchiveSyncing(false);
    }
  }, []);

  const syncArchiveFromDrive = useCallback(
    async (explicitToken?: string | null) => {
      const token = explicitToken ?? getGoogleDriveAccessToken();
      const cloudUid = getCurrentGoogleDriveUser()?.uid ?? null;

      if (!token) {
        setDriveArchiveConnected(false);
        if (cloudUid) {
          await syncArchiveFromCloud(cloudUid);
        }
        return;
      }

      setIsDriveArchiveSyncing(true);
      setDriveArchiveError(null);
      try {
        const [{archiveFolderId, entries: driveEntries}, cloudResult] =
          await Promise.all([
            listDriveArchiveEntries(token),
            cloudUid
              ? listFirestoreArchiveEntries(cloudUid).catch(() => ({
                  entries: [] as ArchivedTopicEntry[],
                  snapshots: {} as Record<string, ArchivedVideoSnapshot>,
                }))
              : Promise.resolve({
                  entries: [] as ArchivedTopicEntry[],
                  snapshots: {} as Record<string, ArchivedVideoSnapshot>,
                }),
          ]);

        if (archiveFolderId) {
          setDriveArchiveFolderId(archiveFolderId);
        }
        setDriveArchiveConnected(true);

        if (cloudResult.entries.length > 0) {
          for (const entry of cloudResult.entries) {
            const cloudSnap = cloudResult.snapshots[entry.id];
            if (cloudSnap) {
              const existingLocal = await getArchivedVideoRecord(entry.id);
              if (!existingLocal?.snapshot) {
                await saveArchivedVideoRecord({
                  id: entry.id,
                  savedAt: entry.exportedAt,
                  videoBlob: existingLocal?.videoBlob,
                  snapshot: cloudSnap,
                });
              }
            }
          }
        }

        // Mirror Drive-only archive entries into Firestore so they remain visible on future reloads without Drive login
        if (cloudUid && driveEntries.length > 0) {
          const cloudIds = new Set(cloudResult.entries.map((e) => e.id));
          for (const driveEntry of driveEntries) {
            if (!cloudIds.has(driveEntry.id)) {
              void updateFirestoreArchiveDriveSync(cloudUid, driveEntry).catch(
                () => {
                  // ignore best-effort mirror failure
                },
              );
            }
          }
        }

        const combinedRemote = mergeLocalAndDriveArchiveEntries(
          cloudResult.entries,
          driveEntries,
        );
        if (combinedRemote.length > 0) {
          setArchivedTopics((prev) =>
            mergeLocalAndDriveArchiveEntries(prev, combinedRemote),
          );
        }
      } catch (err) {
        if (err instanceof DriveUnauthorizedError) {
          clearGoogleDriveAccessToken();
          setDriveArchiveConnected(false);
        }
        setDriveArchiveError(
          err instanceof Error
            ? err.message
            : 'Google Drive arşivi senkronize edilemedi.',
        );
      } finally {
        setIsDriveArchiveSyncing(false);
      }
    },
    [syncArchiveFromCloud],
  );

  useEffect(() => {
    const unsubscribeAuth = initGoogleDriveAuth(
      (authedUser, token) => {
        setDriveArchiveUser(authedUser);
        setDriveArchiveConnected(true);
        void syncArchiveFromDrive(token);
      },
      (maybeUser) => {
        setDriveArchiveUser(maybeUser);
        setDriveArchiveConnected(false);
        // Firebase Auth persists the signed-in user automatically across reloads:
        // immediately load the permanent cloud archive with ZERO login prompt!
        if (maybeUser?.uid) {
          void syncArchiveFromCloud(maybeUser.uid);
        }
      },
    );
    const unsubscribeShared = subscribeGoogleDriveAuthChange(
      ({user: nextUser, accessToken}) => {
        setDriveArchiveUser(nextUser);
        if (nextUser && accessToken) {
          setDriveArchiveConnected(true);
          void syncArchiveFromDrive(accessToken);
        } else {
          setDriveArchiveConnected(false);
        }
      },
    );
    return () => {
      unsubscribeAuth();
      unsubscribeShared();
    };
  }, [syncArchiveFromCloud, syncArchiveFromDrive]);

  const handleDriveArchiveSignIn = async (): Promise<string | null> => {
    setIsDriveArchiveLoggingIn(true);
    setDriveArchiveError(null);
    setArchiveStatusNote(null);
    try {
      const result = await googleDriveSignIn();
      setDriveArchiveUser(result.user);
      setDriveArchiveConnected(true);
      await syncArchiveFromDrive(result.accessToken);
      return result.accessToken;
    } catch (err) {
      setDriveArchiveError(
        err instanceof Error
          ? err.message
          : 'Google ile giriş tamamlanamadı.',
      );
      return null;
    } finally {
      setIsDriveArchiveLoggingIn(false);
    }
  };

  const handleDriveArchiveSignOut = async () => {
    setDriveArchiveError(null);
    setArchiveStatusNote(null);
    await logoutGoogleDrive();
    setDriveArchiveUser(null);
    setDriveArchiveConnected(false);
    setDriveArchiveFolderId(null);
  };

  const handleArchiveUploadToDrive = async (entry: ArchivedTopicEntry) => {
    setArchiveStatusNote(null);
    setDriveArchiveError(null);
    let token = getGoogleDriveAccessToken();
    if (!token) {
      token = await handleDriveArchiveSignIn();
      if (!token) return;
    }

    setArchiveBusyEntryId(entry.id);
    setArchiveBusyAction('upload');
    try {
      const record = await getArchivedVideoRecord(entry.id);
      setArchiveStatusNote(
        `"${entry.videoTitle || entry.topic}" Google Drive Arşiv klasörüne yükleniyor...`,
      );
      const syncedEntry = await saveArchiveEntryToDrive(token, {
        entry,
        snapshot: record?.snapshot,
        videoBlob: record?.videoBlob,
      });
      setDriveArchiveFolderId((prev) => syncedEntry.driveFolderId ?? prev);

      const cloudUid = getCurrentGoogleDriveUser()?.uid ?? null;
      if (cloudUid) {
        await updateFirestoreArchiveDriveSync(
          cloudUid,
          syncedEntry,
          record?.snapshot,
        ).catch(() => {
          // ignore secondary sync failure
        });
      }

      setArchivedTopics((prev) =>
        prev.map((item) =>
          item.id === entry.id
            ? {
                ...item,
                ...syncedEntry,
                syncedToCloud: Boolean(item.syncedToCloud || cloudUid),
                hasVideoBlob: item.hasVideoBlob,
              }
            : item,
        ),
      );
      setArchiveStatusNote(
        `"${entry.videoTitle || entry.topic}" Google Drive Arşiv klasörüne yedeklendi.`,
      );
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) {
        clearGoogleDriveAccessToken();
        setDriveArchiveConnected(false);
      }
      setDriveArchiveError(
        err instanceof Error
          ? err.message
          : "Video Google Drive'a yüklenemedi.",
      );
    } finally {
      setArchiveBusyEntryId(null);
      setArchiveBusyAction(null);
    }
  };

  const handleUploadAllLocalArchiveToDrive = async () => {
    const localOnlyEntries = archivedTopics.filter((e) => !e.syncedToDrive);
    if (localOnlyEntries.length === 0) return;
    let token = getGoogleDriveAccessToken();
    if (!token) {
      token = await handleDriveArchiveSignIn();
      if (!token) return;
    }

    setIsUploadingAllArchiveToDrive(true);
    setDriveArchiveError(null);
    let uploadedCount = 0;
    const cloudUid = getCurrentGoogleDriveUser()?.uid ?? null;
    try {
      for (const entry of localOnlyEntries) {
        setArchiveStatusNote(
          `Drive'a yedekleniyor (${uploadedCount + 1}/${localOnlyEntries.length}): "${entry.videoTitle || entry.topic}"...`,
        );
        const record = await getArchivedVideoRecord(entry.id);
        const syncedEntry = await saveArchiveEntryToDrive(token, {
          entry,
          snapshot: record?.snapshot,
          videoBlob: record?.videoBlob,
        });
        setDriveArchiveFolderId((prev) => syncedEntry.driveFolderId ?? prev);
        if (cloudUid) {
          await updateFirestoreArchiveDriveSync(
            cloudUid,
            syncedEntry,
            record?.snapshot,
          ).catch(() => {
            // ignore secondary sync failure
          });
        }
        setArchivedTopics((prev) =>
          prev.map((item) =>
            item.id === entry.id
              ? {
                  ...item,
                  ...syncedEntry,
                  syncedToCloud: Boolean(item.syncedToCloud || cloudUid),
                  hasVideoBlob: item.hasVideoBlob,
                }
              : item,
          ),
        );
        uploadedCount += 1;
      }
      setArchiveStatusNote(
        `${uploadedCount} video Google Drive'daki "Zamansız'ı Stüdyo / Arşiv" klasörüne yedeklendi.`,
      );
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) {
        clearGoogleDriveAccessToken();
        setDriveArchiveConnected(false);
      }
      setDriveArchiveError(
        err instanceof Error
          ? err.message
          : "Bazı videolar Google Drive'a yedeklenemedi.",
      );
    } finally {
      setIsUploadingAllArchiveToDrive(false);
    }
  };

  const handleArchiveEdit = async (entry: ArchivedTopicEntry) => {
    setArchiveStatusNote(null);
    setDriveArchiveError(null);
    setArchiveBusyEntryId(entry.id);
    setArchiveBusyAction('edit');

    try {
      let record = await getArchivedVideoRecord(entry.id);
      // Prefer Firestore Cloud Archive first — works immediately with ZERO Drive re-login!
      if (!record?.snapshot && getCurrentGoogleDriveUser()?.uid) {
        const cloudSnap = await getFirestoreArchiveSnapshot(entry.id).catch(
          () => null,
        );
        if (cloudSnap) {
          await saveArchivedVideoRecord({
            id: entry.id,
            savedAt: entry.exportedAt,
            videoBlob: record?.videoBlob,
            snapshot: cloudSnap,
          });
          record = {
            id: entry.id,
            savedAt: entry.exportedAt,
            videoBlob: record?.videoBlob,
            snapshot: cloudSnap,
          };
        }
      }

      if (!record?.snapshot && entry.driveSnapshotFileId) {
        let token = getGoogleDriveAccessToken();
        if (!token) {
          token = await handleDriveArchiveSignIn();
        }
        if (token) {
          setArchiveStatusNote(
            `"${entry.videoTitle || entry.topic}" sahne kurgusu Google Drive'dan indiriliyor...`,
          );
          const drivePayload = await loadDriveArchiveSnapshot(
            token,
            entry.driveSnapshotFileId,
          );
          if (drivePayload?.snapshot) {
            await saveArchivedVideoRecord({
              id: entry.id,
              savedAt: entry.exportedAt,
              videoBlob: record?.videoBlob,
              snapshot: drivePayload.snapshot,
            });
            record = {
              id: entry.id,
              savedAt: entry.exportedAt,
              videoBlob: record?.videoBlob,
              snapshot: drivePayload.snapshot,
            };
          }
        }
      }

      if (record?.snapshot) {
        restoreArchivedSnapshot(record.snapshot);
        setArchiveStatusNote(
          `"${entry.videoTitle || entry.topic}" projesi tüm sahne ve ses ayarlarıyla düzenleme alanına yüklendi.`,
        );
        openWorkspaceTab('scenes');
      } else {
        const normalizedDensity = normalizeVisualDensity(entry.visualDensity);
        setTopicInput(entry.topic);
        setCategory(entry.category);
        setVisualDensity(normalizedDensity);
        setScriptPreparedFlag(false);
        setWizardStep(1);
        rerenderFramesWithVisuals(entry.category, normalizedDensity, true);
        setArchiveStatusNote(
          `"${entry.topic}" konusu sihirbaza yüklendi. Sahneleri oluşturup yeniden düzenleyebilirsiniz.`,
        );
        openWorkspaceTab('wizard');
      }
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) {
        clearGoogleDriveAccessToken();
        setDriveArchiveConnected(false);
      }
      setDriveArchiveError(
        err instanceof Error
          ? err.message
          : "Proje Google Drive'dan yüklenemedi.",
      );
    } finally {
      setArchiveBusyEntryId(null);
      setArchiveBusyAction(null);
    }
  };

  const handleArchiveDownload = async (entry: ArchivedTopicEntry) => {
    setArchiveStatusNote(null);
    setDriveArchiveError(null);
    setArchiveBusyEntryId(entry.id);
    setArchiveBusyAction('download');

    try {
      let record = await getArchivedVideoRecord(entry.id);

      // If not cached locally AND Drive is already connected, download the .mp4 directly from Drive
      const activeDownloadToken = getGoogleDriveAccessToken();
      if (!record?.videoBlob && entry.driveVideoFileId && activeDownloadToken) {
        setArchiveStatusNote(
          `"${entry.videoTitle || entry.topic}" Google Drive'dan indiriliyor...`,
        );
        const driveBlob = await downloadDriveFileBlob(
          activeDownloadToken,
          entry.driveVideoFileId,
        );
        await saveArchivedVideoRecord({
          id: entry.id,
          savedAt: entry.exportedAt,
          videoBlob: driveBlob,
          snapshot: record?.snapshot,
        });
        record = {
          id: entry.id,
          savedAt: entry.exportedAt,
          videoBlob: driveBlob,
          snapshot: record?.snapshot,
        };
        setArchivedTopics((prev) =>
          prev.map((item) =>
            item.id === entry.id
              ? {
                  ...item,
                  hasVideoBlob: true,
                  videoSizeBytes: driveBlob.size,
                }
              : item,
          ),
        );
      }

      if (record?.videoBlob) {
        const isLegacyWebm = record.videoBlob.type
          .toLowerCase()
          .includes('webm');
        if (isLegacyWebm) {
          setArchiveStatusNote(
            `"${entry.videoTitle || entry.topic}" Instagram uyumlu Full HD MP4 (1080×1920) formatına dönüştürülüyor...`,
          );
          const mp4Blob = await transcodeVideoBlobToMp4(record.videoBlob);
          await saveArchivedVideoRecord({
            id: entry.id,
            savedAt: record.savedAt || new Date().toISOString(),
            videoBlob: mp4Blob,
            snapshot: record.snapshot,
          });
          setArchivedTopics((prev) =>
            prev.map((item) =>
              item.id === entry.id
                ? {
                    ...item,
                    hasVideoBlob: true,
                    videoSizeBytes: mp4Blob.size,
                  }
                : item,
            ),
          );
          triggerArchiveBlobDownload(
            mp4Blob,
            entry.videoTitle || entry.topic,
            'mp4',
          );
          setArchiveStatusNote(null);
          return;
        }

        triggerArchiveBlobDownload(
          record.videoBlob,
          entry.videoTitle || entry.topic,
          'mp4',
        );
        setArchiveStatusNote(null);
        return;
      }

      // Next, try loading lightweight snapshot from Firestore Cloud Archive (zero re-login!)
      if (!record?.snapshot && getCurrentGoogleDriveUser()?.uid) {
        const cloudSnap = await getFirestoreArchiveSnapshot(entry.id).catch(
          () => null,
        );
        if (cloudSnap) {
          record = {
            id: entry.id,
            savedAt: entry.exportedAt,
            snapshot: cloudSnap,
          };
        }
      }

      // If still missing locally and in cloud, fall back to Google Drive MP4 or snapshot
      if (!record?.snapshot && (entry.driveVideoFileId || entry.driveSnapshotFileId)) {
        let token = getGoogleDriveAccessToken();
        if (!token) {
          token = await handleDriveArchiveSignIn();
        }
        if (token) {
          if (entry.driveVideoFileId) {
            setArchiveStatusNote(
              `"${entry.videoTitle || entry.topic}" Google Drive'dan indiriliyor...`,
            );
            const driveBlob = await downloadDriveFileBlob(
              token,
              entry.driveVideoFileId,
            );
            await saveArchivedVideoRecord({
              id: entry.id,
              savedAt: entry.exportedAt,
              videoBlob: driveBlob,
              snapshot: record?.snapshot,
            });
            triggerArchiveBlobDownload(
              driveBlob,
              entry.videoTitle || entry.topic,
              'mp4',
            );
            setArchiveStatusNote(null);
            return;
          }
          if (entry.driveSnapshotFileId) {
            const drivePayload = await loadDriveArchiveSnapshot(
              token,
              entry.driveSnapshotFileId,
            );
            if (drivePayload?.snapshot) {
              record = {
                id: entry.id,
                savedAt: entry.exportedAt,
                snapshot: drivePayload.snapshot,
              };
            }
          }
        }
      }

      if (record?.snapshot) {
        const restoredScenes = restoreArchivedSnapshot(record.snapshot);
        setArchiveStatusNote(
          `"${entry.videoTitle || entry.topic}" için Full HD MP4 (1080×1920) video dosyası hazırlanıyor...`,
        );
        const snap = record.snapshot;
        const videoBlob = await exportVerticalMp4Video({
          scenes: restoredScenes.map((s) => ({
            id: s.id,
            image: s.image,
            caption: s.caption,
            captionSecondary: s.captionSecondary,
            voiceover: s.voiceover,
            durationSec: s.durationSec,
            audioDataUrl: snap.sceneAudios?.[s.id],
            setting: s.setting,
            pose: s.pose,
            prop: s.prop,
            companion: s.companion,
            mood: s.mood,
          })),
          voiceMode: snap.voiceEnabled ? 'ai' : 'none',
          voiceVolume: snap.voiceVolume,
          musicEnabled: snap.musicEnabled,
          musicVolume: snap.musicVolume,
          synthOptions: {
            genre: snap.musicGenre,
            bpm: snap.synthBpm,
            filterCutoff: snap.synthCutoff,
            includeDrums: snap.includeDrums,
            startAtPeak: startMusicAtPeak,
          },
          showCaptions,
          category: snap.category,
          visualDensity: 'dynamic',
          languageMode: snap.languageMode,
          videoTitle: snap.videoTitle,
          brandHandle: '@zamansiz.i',
          includeIntroOutro: snap.includeIntroOutro,
          introDurationSec: DEFAULT_INTRO_DURATION_SEC,
          outroDurationSec: snap.outroDurationSec,
          whisperFinalScene: snap.whisperFinalScene ?? true,
        });

        await saveArchivedVideoRecord({
          id: entry.id,
          savedAt: new Date().toISOString(),
          videoBlob,
          snapshot: snap,
        });
        setArchivedTopics((prev) =>
          prev.map((item) =>
            item.id === entry.id
              ? {...item, hasVideoBlob: true, videoSizeBytes: videoBlob.size}
              : item,
          ),
        );
        triggerArchiveBlobDownload(
          videoBlob,
          entry.videoTitle || entry.topic,
          'mp4',
        );
        setArchiveStatusNote(null);
        return;
      }

      // Legacy entry without stored blob or snapshot
      const normalizedDensity = normalizeVisualDensity(entry.visualDensity);
      setTopicInput(entry.topic);
      setCategory(entry.category);
      setVisualDensity(normalizedDensity);
      setScriptPreparedFlag(false);
      setWizardStep(1);
      rerenderFramesWithVisuals(entry.category, normalizedDensity, true);
      setArchiveStatusNote(
        `"${entry.topic}" önceki sürümden kalan konu kaydı olduğu için düzenleyicide açıldı; videoyu oluşturup indirebilirsiniz.`,
      );
      openWorkspaceTab('wizard');
    } catch (error) {
      if (error instanceof DriveUnauthorizedError) {
        clearGoogleDriveAccessToken();
        setDriveArchiveConnected(false);
      }
      setArchiveStatusNote(
        error instanceof Error
          ? `Arşiv videosu indirilemedi: ${error.message}`
          : 'Arşiv videosu indirilemedi.',
      );
    } finally {
      setArchiveBusyEntryId(null);
      setArchiveBusyAction(null);
    }
  };

  const handleArchivePreview = async (entry: ArchivedTopicEntry) => {
    setArchiveStatusNote(null);
    setDriveArchiveError(null);
    setArchiveBusyEntryId(entry.id);
    setArchiveBusyAction('preview');
    try {
      let record = await getArchivedVideoRecord(entry.id);
      if (!record?.videoBlob && entry.driveVideoFileId) {
        let token = getGoogleDriveAccessToken();
        if (!token) {
          token = await handleDriveArchiveSignIn();
        }
        if (!token) {
          return;
        }
        setArchiveStatusNote(
          `"${entry.videoTitle || entry.topic}" önizleme için Google Drive'dan yükleniyor...`,
        );
        const driveBlob = await downloadDriveFileBlob(
          token,
          entry.driveVideoFileId,
        );
        await saveArchivedVideoRecord({
          id: entry.id,
          savedAt: entry.exportedAt,
          videoBlob: driveBlob,
          snapshot: record?.snapshot,
        });
        record = {
          id: entry.id,
          savedAt: entry.exportedAt,
          videoBlob: driveBlob,
          snapshot: record?.snapshot,
        };
        setArchivedTopics((prev) =>
          prev.map((item) =>
            item.id === entry.id
              ? {
                  ...item,
                  hasVideoBlob: true,
                  videoSizeBytes: driveBlob.size,
                }
              : item,
          ),
        );
        setArchiveStatusNote(null);
      }

      if (!record?.videoBlob) {
        setArchiveStatusNote(
          'Kayıtlı video dosyası bulunamadı; İndir veya Düzenle seçeneğiyle yeniden oluşturabilirsiniz.',
        );
        return;
      }
      if (archivePreviewVideo?.url) {
        URL.revokeObjectURL(archivePreviewVideo.url);
      }
      setArchivePreviewVideo({
        entry,
        url: URL.createObjectURL(record.videoBlob),
      });
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) {
        clearGoogleDriveAccessToken();
        setDriveArchiveConnected(false);
      }
      setDriveArchiveError(
        err instanceof Error
          ? err.message
          : "Video Google Drive'dan açılamadı.",
      );
    } finally {
      setArchiveBusyEntryId(null);
      setArchiveBusyAction(null);
    }
  };

  const handleArchiveRemove = async (entry: ArchivedTopicEntry) => {
    setArchiveStatusNote(null);
    setDriveArchiveError(null);
    setArchiveBusyEntryId(entry.id);
    setArchiveBusyAction('delete');
    try {
      if (
        entry.syncedToDrive &&
        (entry.driveSnapshotFileId || entry.driveVideoFileId)
      ) {
        let token = getGoogleDriveAccessToken();
        if (!token) {
          token = await handleDriveArchiveSignIn();
        }
        if (!token) {
          setDriveArchiveError(
            "Drive'daki kopyayı silmek için önce Google hesabınızla giriş yapmalısınız.",
          );
          return;
        }
        await deleteDriveArchiveEntry(token, entry);
      }

      if (entry.syncedToCloud && getCurrentGoogleDriveUser()?.uid) {
        await deleteFirestoreArchiveEntry(entry.id);
      }

      if (archivePreviewVideo?.entry.id === entry.id) {
        URL.revokeObjectURL(archivePreviewVideo.url);
        setArchivePreviewVideo(null);
      }
      await deleteArchivedVideoRecord(entry.id);
      setArchivedTopics((prev) => prev.filter((a) => a.id !== entry.id));
      setArchiveStatusNote(
        entry.syncedToDrive
          ? `"${entry.videoTitle || entry.topic}" bulut arşivinden ve Google Drive'dan silindi.`
          : entry.syncedToCloud
            ? `"${entry.videoTitle || entry.topic}" bulut arşivinden silindi.`
            : `"${entry.videoTitle || entry.topic}" arşivden çıkarıldı.`,
      );
    } catch (err) {
      if (err instanceof DriveUnauthorizedError) {
        clearGoogleDriveAccessToken();
        setDriveArchiveConnected(false);
      }
      setDriveArchiveError(
        err instanceof Error
          ? err.message
          : "Video Google Drive'dan silinemedi.",
      );
    } finally {
      setArchiveBusyEntryId(null);
      setArchiveBusyAction(null);
    }
  };

  const handleDownloadSlidePng = async (slide: CarouselSlide) => {
    setBatchDownloadNote(null);
    const asciiSlideId = toEnglishAsciiSlug(String(slide.id), 'slayt');
    await triggerSingleBlobDownload(
      slide.dataUrl,
      `${topicFilenameSlug}-${asciiSlideId}.png`,
    );
  };

  const handleDownloadAllCarouselPngs = async () => {
    if (carouselSlides.length === 0 || isDownloadingBatch) return;
    setIsDownloadingBatch(true);
    setBatchDownloadNote(null);
    try {
      const zipName = buildCarouselZipFilename(topicFilenameSlug);
      await downloadAssetsAsZip({
        assets: carouselSlides.map((slide, idx) => ({
          filename: `${String(idx + 1).padStart(2, '0')}-${toEnglishAsciiSlug(String(slide.id), `slayt-${idx + 1}`)}.png`,
          source: slide.dataUrl,
        })),
        zipFilename: zipName,
      });
      setBatchDownloadNote(
        `${carouselSlides.length} slayt tek seferde "${zipName}" dosyası olarak indirildi.`,
      );
    } catch (error) {
      setBatchDownloadNote(
        error instanceof Error
          ? error.message
          : 'Toplu ZIP indirme oluşturulamadı.',
      );
    } finally {
      setIsDownloadingBatch(false);
    }
  };

  const handleShareAllCarouselPngs = async () => {
    if (carouselSlides.length === 0 || isDownloadingBatch) return;
    setIsDownloadingBatch(true);
    setBatchDownloadNote(null);
    try {
      const shared = await tryShareBatchFiles({
        assets: carouselSlides.map((slide, idx) => ({
          filename: `${topicFilenameSlug}-${String(idx + 1).padStart(2, '0')}-${toEnglishAsciiSlug(String(slide.id), `slayt-${idx + 1}`)}.png`,
          source: slide.dataUrl,
        })),
        title: toEnglishAsciiSlug(videoTitle, 'zamansiz-carousel'),
      });
      if (shared) {
        setBatchDownloadNote(
          `${carouselSlides.length} slayt cihaz paylaşım menüsüne gönderildi.`,
        );
      } else {
        await handleDownloadAllCarouselPngs();
      }
    } finally {
      setIsDownloadingBatch(false);
    }
  };

  const handleDownloadSingleSceneImage = async (scene: StoryScene) => {
    await triggerSingleBlobDownload(
      scene.image,
      `${topicFilenameSlug}-sahne-0${scene.id}.jpg`,
    );
  };

  const handleDownloadAllSceneImagesZip = async () => {
    if (scenes.length === 0 || isDownloadingBatch) return;
    setIsDownloadingBatch(true);
    setBatchDownloadNote(null);
    try {
      const zipName = buildScenesZipFilename(topicFilenameSlug);
      await downloadAssetsAsZip({
        assets: scenes.map((scene) => ({
          filename: `sahne-0${scene.id}.jpg`,
          source: scene.image,
        })),
        zipFilename: zipName,
      });
      setBatchDownloadNote(
        `${scenes.length} sahne görseli tek seferde "${zipName}" dosyası olarak indirildi.`,
      );
    } catch (error) {
      setBatchDownloadNote(
        error instanceof Error
          ? error.message
          : 'Sahne paketi (.zip) oluşturulamadı.',
      );
    } finally {
      setIsDownloadingBatch(false);
    }
  };

  const handleRegenerateSingleSceneText = async (sceneId: number) => {
    const sceneIndex = scenes.findIndex((s) => s.id === sceneId);
    if (sceneIndex < 0) return;

    setScriptError(null);
    setRewritingSceneIds((prev) => ({...prev, [sceneId]: true}));
    try {
      const res = await fetch('/api/regenerate-scene', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          topic: (topicInput.trim() || videoTitle.trim()).trim(),
          category,
          tone: `${selectedPreset.label} (${selectedPreset.toneTag})`,
          hookStyle,
          languageMode,
          sceneIndex,
          scenes: scenes.map((sc) => ({
            id: sc.id,
            title: sc.title,
            voiceover: sc.voiceover,
            caption: sc.caption,
          })),
        }),
      });
      const data = await parseApiJsonResponse<{
        title?: string;
        caption?: string;
        captionSecondary?: string;
        voiceover?: string;
        carouselHeadline?: string;
        carouselSummary?: string;
        error?: string;
      }>(res, 'Sahne yeniden yazılamadı.');

      if (!res.ok) {
        throw new Error(data.error || 'Sahne yeniden yazılamadı.');
      }

      const nextLine = String(data.voiceover ?? data.caption ?? '').trim();
      if (!nextLine) {
        throw new Error('Sahne için boş metin döndü.');
      }
      const nextSecondary = String(data.captionSecondary ?? '').trim() || undefined;
      const nextTitle = String(data.title ?? '').trim();
      const nextCarouselHeadline = String(data.carouselHeadline ?? '').trim();
      const nextCarouselSummary = String(data.carouselSummary ?? '').trim();

      setScenes((prev) => {
        let elapsedSec = 0;
        return prev.map((s) => {
          const updated =
            s.id !== sceneId
              ? s
              : {
                  ...s,
                  title: nextTitle || s.title,
                  caption: nextLine,
                  voiceover: nextLine,
                  captionSecondary: nextSecondary,
                  carouselHeadline: nextCarouselHeadline || s.carouselHeadline,
                  carouselSummary: nextCarouselSummary || s.carouselSummary,
                };
          const words = (updated.voiceover || updated.caption)
            .trim()
            .split(/\s+/)
            .filter(Boolean).length;
          const dur =
            words > 0
              ? Math.max(5, Math.min(12, Math.round(words * 0.5)))
              : updated.durationSec;
          const startStr = `0:${String(elapsedSec).padStart(2, '0')}`;
          elapsedSec += dur;
          const endStr = `0:${String(elapsedSec).padStart(2, '0')}`;
          return {
            ...updated,
            durationSec: dur,
            timecode: `${startStr} – ${endStr}`,
          };
        });
      });

      if (sceneIndex === 0) {
        setTopicHooks((prev) =>
          prev
            ? {
                ...prev,
                [hookStyle]: {
                  caption: nextLine,
                  captionSecondary: nextSecondary,
                  voiceover: nextLine,
                },
              }
            : prev,
        );
      }
    } catch (error) {
      setScriptError(
        error instanceof Error ? error.message : 'Sahne yeniden yazılamadı.',
      );
    } finally {
      setRewritingSceneIds((prev) => {
        const next = {...prev};
        delete next[sceneId];
        return next;
      });
    }
  };

  const updateSceneField = (
    sceneId: number,
    field: 'caption' | 'captionSecondary' | 'voiceover',
    value: string,
  ) => {
    setScenes((prev) => {
      let elapsedSec = 0;
      return prev.map((s) => {
        const nextScene =
          s.id !== sceneId
            ? s
            : field === 'captionSecondary'
              ? {...s, captionSecondary: value}
              : {...s, caption: value, voiceover: value};

        if (field === 'captionSecondary') {
          return nextScene;
        }
        const words = (nextScene.voiceover || nextScene.caption)
          .trim()
          .split(/\s+/)
          .filter(Boolean).length;
        const dur =
          words > 0
            ? Math.max(5, Math.min(12, Math.round(words * 0.5)))
            : nextScene.durationSec;
        const startStr = `0:${String(elapsedSec).padStart(2, '0')}`;
        elapsedSec += dur;
        const endStr = `0:${String(elapsedSec).padStart(2, '0')}`;
        return {
          ...nextScene,
          durationSec: dur,
          timecode: `${startStr} – ${endStr}`,
        };
      });
    });

    if (field === 'voiceover' || field === 'caption') {
      if (sceneEditTimersRef.current[sceneId]) {
        window.clearTimeout(sceneEditTimersRef.current[sceneId]);
        delete sceneEditTimersRef.current[sceneId];
      }
      const trimmed = value.trim();
      if (!trimmed) {
        setSceneAudios((prev) => {
          if (!prev[sceneId]) return prev;
          const next = {...prev};
          delete next[sceneId];
          return next;
        });
        setVoicedSceneTexts((prev) => {
          if (prev[sceneId] === undefined) return prev;
          const next = {...prev};
          delete next[sceneId];
          return next;
        });
        return;
      }

      // ElevenLabs costs credits per character: no automatic re-voicing while typing
      // (the scene is marked as changed and is voiced on play / "Sesi Yenile")
      if (selectedPresetRef.current.engineMode === 'elevenlabs') return;

      // Auto-resynthesize the edited scene shortly after typing pauses
      sceneEditTimersRef.current[sceneId] = window.setTimeout(() => {
        delete sceneEditTimersRef.current[sceneId];
        void regenerateSingleSceneVoice(sceneId, trimmed);
      }, 950);
    }
  };

  const handleTriggerScenesVoiceover = async (options?: {
    skipQuotaConfirm?: boolean;
    presetOverride?: NarratorPreset;
  }) => {
    clearPendingSceneEditTimers();
    const activePreset = options?.presetOverride ?? selectedPreset;
    const targets =
      staleVoiceSceneIds.length > 0
        ? scenes.filter((s) => staleVoiceSceneIds.includes(s.id))
        : scenes;
    if (targets.length === 0) return;

    if (
      !options?.skipQuotaConfirm &&
      (activePreset.engineMode ?? 'auto') !== 'neural_free'
    ) {
      setIsCheckingQuota(true);
      try {
        const freshQuota = await refreshTtsQuota();
        setPendingQuotaConfirm({
          kind: 'scenes',
          anchor: 'scenes',
          quota: freshQuota,
          sceneCount: targets.length,
        });
      } finally {
        setIsCheckingQuota(false);
      }
      return;
    }

    setPendingQuotaConfirm(null);
    await generateVoiceForScenes(
      targets,
      activePreset,
      false,
      staleVoiceSceneIds.length > 0,
    );
  };

  useEffect(() => {
    if (!pendingQuotaConfirm) return;
    const id = window.setTimeout(() => {
      document
        .querySelector('[data-testid="pre-voiceover-quota-confirm"]')
        ?.scrollIntoView({behavior: 'smooth', block: 'center'});
    }, 60);
    return () => window.clearTimeout(id);
  }, [pendingQuotaConfirm]);

  useEffect(() => {
    if (!buildError || wizardStep !== 3) return;
    const id = window.setTimeout(() => {
      document
        .querySelector('[data-testid="build-error"]')
        ?.scrollIntoView({behavior: 'smooth', block: 'center'});
    }, 60);
    return () => window.clearTimeout(id);
  }, [buildError, wizardStep]);

  const renderPreVoiceoverQuotaCard = (
    anchor: 'step3-top' | 'step3-bottom' | 'scenes',
  ) => {
    if (!pendingQuotaConfirm || pendingQuotaConfirm.anchor !== anchor) {
      return null;
    }
    const q = pendingQuotaConfirm.quota;
    const estimate = estimateVoiceoverQuotaCost({
      action: pendingQuotaConfirm.kind,
      engineMode: selectedPreset.engineMode ?? 'auto',
      isCachedLocally: false,
      sceneCount: pendingQuotaConfirm.sceneCount ?? scenes.length,
      whisperFinalScene,
    });
    const resetCountdown = formatQuotaResetCountdownTr(q.resetAtIso);
    const projectedUsed = Math.min(q.dailyLimit, q.usedToday + estimate.minCost);
    const matchingFreePreset = getMatchingFreeNarratorPreset(selectedPreset);

    const runConfirmed = (presetOverride?: NarratorPreset) => {
      if (presetOverride) {
        setSelectedPreset(presetOverride);
      }
      if (pendingQuotaConfirm.kind === 'preview') {
        void handleToggleVoiceSamplePreview(
          pendingQuotaConfirm.mode ?? 'narrator',
          {skipQuotaConfirm: true, presetOverride},
        );
      } else if (pendingQuotaConfirm.kind === 'build') {
        void handleBuildNewVideo({skipQuotaConfirm: true, presetOverride});
      } else {
        void handleTriggerScenesVoiceover({
          skipQuotaConfirm: true,
          presetOverride,
        });
      }
    };

    if (selectedPreset.engineMode === 'elevenlabs') {
      const elTexts =
        pendingQuotaConfirm.kind === 'preview'
          ? [languageMode === 'en' ? selectedPreset.sampleTextEn : selectedPreset.sampleText]
          : (staleVoiceSceneIds.length > 0
              ? scenes.filter((s) => staleVoiceSceneIds.includes(s.id))
              : scenes
            ).map((s) => s.voiceover);
      const credits = estimateElevenLabsCredits(elTexts);
      const st = elevenLabsStatus;
      const notEnough = st?.remaining != null && st.remaining < credits;
      return (
        <div
          data-testid="pre-voiceover-quota-confirm"
          className={`mt-3 rounded-xl border p-3.5 text-xs ${
            notEnough || st?.error || st?.configured === false
              ? 'border-amber-700/50 bg-amber-50 text-amber-950'
              : 'border-[#B8893A]/50 bg-[#FAF7F0] text-[#221F1C]'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-stone-900">
                Seslendirme Öncesi Kredi Kontrolü
              </span>
              <span className="inline-flex items-center rounded-md border border-amber-700/40 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-amber-950">
                {st?.remaining != null
                  ? `ElevenLabs Kredisi: ${formatElevenLabsCredits(st.remaining)}`
                  : 'ElevenLabs Kredisi: ?'}
              </span>
            </div>
            <span className="font-mono text-[11px] text-stone-600">
              Seçili Ses: {selectedPreset.label}
            </span>
          </div>

          <p className="mt-1.5 leading-relaxed text-stone-700">
            {st?.configured === false ? (
              <>ElevenLabs anahtarı bulunamadı. .env dosyasına ELEVENLABS_API_KEY ekleyip uygulamayı yeniden başlat.</>
            ) : st?.error ? (
              <>{st.error}</>
            ) : (
              <>
                Bu işlem en fazla <strong>~{formatElevenLabsCredits(credits)} kredi</strong>{' '}
                kullanır (daha önce seslendirilen cümleler tekrar harcamaz).
                {st?.remaining != null && (
                  <>
                    {' '}İşlem sonrası tahmini:{' '}
                    <strong className="font-mono">
                      {formatElevenLabsCredits(st.remaining - credits)} kredi
                    </strong>
                    .
                  </>
                )}
                {notEnough && (
                  <strong> Kredin bu işlem için yetmeyebilir.</strong>
                )}
              </>
            )}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={st?.configured === false}
              onClick={() => runConfirmed()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-amber-800 disabled:opacity-50 cursor-pointer"
            >
              <span>Onayla ve Seslendir</span>
            </button>
            <button
              type="button"
              onClick={() => runConfirmed(matchingFreePreset)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:border-amber-700 hover:bg-amber-50 cursor-pointer"
            >
              <span>Kotasız Sesle Devam Et (0 Kota)</span>
            </button>
            <button
              type="button"
              onClick={() => setPendingQuotaConfirm(null)}
              className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-200/60 cursor-pointer"
            >
              İptal
            </button>
          </div>
        </div>
      );
    }

    return (
      <div
        data-testid="pre-voiceover-quota-confirm"
        className={`mt-3 rounded-xl border p-3.5 text-xs ${
          q.isExhausted
            ? 'border-amber-700/50 bg-amber-50 text-amber-950'
            : 'border-[#B8893A]/50 bg-[#FAF7F0] text-[#221F1C]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-stone-900">
              Seslendirme Öncesi Kota Kontrolü
            </span>
            <span className="inline-flex items-center rounded-md border border-amber-700/40 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-amber-950">
              {formatRemainingQuota(q.remainingToday)}
            </span>
          </div>
          <span className="font-mono text-[11px] text-stone-600">
            Seçili Ses: {selectedPreset.label}
          </span>
        </div>

        <p className="mt-1.5 leading-relaxed text-stone-700">
          {q.isExhausted ? (
            <>
              Günlük Gemini 3.1 ses kotanız doldu ({q.usedToday}/{q.dailyLimit}{' '}
              kullanıldı
              {resetCountdown ? ` · Yenilenme: ~${resetCountdown}` : ''}).
              Beklemeden <strong>0 kota</strong> harcayan{' '}
              <strong>{matchingFreePreset.label}</strong> ile devam
              edebilirsiniz.
            </>
          ) : (
            <>
              Bu işlem tahmini <strong>{estimate.costLabel}</strong> kullanır.
              İşlem sonrası tahmini durum:{' '}
              <strong className="font-mono">
                {formatRemainingQuota(q.dailyLimit - projectedUsed)}
              </strong>
              .
            </>
          )}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {q.isExhausted ? (
            <>
              <button
                type="button"
                onClick={() => runConfirmed(matchingFreePreset)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#221F1C] px-3.5 py-1.5 text-xs font-medium text-[#F5F0E6] hover:bg-[#3D3832] cursor-pointer"
              >
                <span>{matchingFreePreset.label} ile Devam Et (0 Kota)</span>
              </button>
              <button
                type="button"
                onClick={() => runConfirmed()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
              >
                <span>Yine de Dene</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => runConfirmed()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-amber-800 cursor-pointer"
              >
                <span>Onayla ve Seslendir</span>
              </button>
              <button
                type="button"
                onClick={() => runConfirmed(matchingFreePreset)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:border-amber-700 hover:bg-amber-50 cursor-pointer"
              >
                <span>Kotasız Sesle Devam Et (0 Kota)</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setPendingQuotaConfirm(null)}
            className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-stone-600 hover:bg-stone-200/60 cursor-pointer"
          >
            İptal
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-[#F5F0E6] text-[#221F1C] selection:bg-[#B8893A]/25">
      {/* Top Bar Contract: Zero-scroll workspace tabs + primary action */}
      <header className="sticky top-0 z-30 border-b border-[#221F1C]/12 bg-[#F5F0E6]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-6 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => openWorkspaceTab('wizard')}
            className="font-display text-xl font-semibold tracking-tight text-[#221F1C] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Zamansız&apos;ı
          </button>

          <nav
            aria-label="Ana stüdyo sekmeleri"
            className="hidden md:flex items-center gap-5 text-sm font-medium"
          >
            {(
              [
                {id: 'wizard', label: 'Video Sihirbazı'},
                {id: 'scenes', label: 'Sahneler'},
                {id: 'preview', label: 'Reels Önizleme'},
                {id: 'carousel', label: 'Kaydırmalı Post'},
                {
                  id: 'archive',
                  label: `Arşiv${archivedTopics.length > 0 ? ` (${archivedTopics.length})` : ''}`,
                },
              ] as const
            ).map((tab) => {
              const isTabActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isTabActive}
                  onClick={() => openWorkspaceTab(tab.id)}
                  className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isTabActive
                      ? 'border-[#B8893A] font-semibold text-[#221F1C]'
                      : 'border-transparent text-[#3D3832] hover:text-[#221F1C]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <div
              data-testid="header-tts-quota"
              title={`Gemini günlük ses kotası: ${ttsQuota.remainingToday} kaldı (${ttsQuota.usedToday}/${ttsQuota.dailyLimit} kullanıldı)${elevenLabsQuotaText ? ` · ElevenLabs aylık kredi: ${elevenLabsStatus?.remaining ?? 0} kaldı` : ""}`}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1.5 sm:px-2.5 font-mono text-[11px] font-medium tabular-nums whitespace-nowrap ${
                ttsQuota.isExhausted
                  ? 'border-amber-700/50 bg-amber-100/80 text-amber-950'
                  : ttsQuota.remainingToday <= 3
                    ? 'border-amber-600/40 bg-amber-50 text-amber-900'
                    : 'border-[#221F1C]/15 bg-white/75 text-[#221F1C]'
              }`}
            >
              {renderQuotaLines()}
            </div>
          </div>
        </div>

        {/* Mobile horizontal tab strip (zero-scroll switching on phones) */}
        <nav
          aria-label="Mobil stüdyo sekmeleri"
          className="md:hidden flex items-center gap-1.5 overflow-x-auto border-t border-[#221F1C]/10 px-4 py-2"
        >
          {(
            [
              {id: 'wizard', label: 'Video Sihirbazı'},
              {id: 'scenes', label: 'Sahneler'},
              {id: 'preview', label: 'Reels Önizleme'},
              {id: 'carousel', label: 'Kaydırmalı Post'},
              {
                id: 'archive',
                label: `Arşiv${archivedTopics.length > 0 ? ` (${archivedTopics.length})` : ''}`,
              },
            ] as const
          ).map((tab) => {
            const isTabActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isTabActive}
                onClick={() => openWorkspaceTab(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isTabActive
                    ? 'bg-[#221F1C] text-[#F5F0E6]'
                    : 'border border-[#221F1C]/15 bg-white/80 text-[#3D3832]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>
      </header>

      <main>
        {/* Interactive Video Engine Wizard Tab */}
        {activeTab === 'wizard' && (
        <section id="sihirbaz" className="mx-auto max-w-6xl px-6 pt-10 pb-14">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
            <div className="flex flex-col justify-between lg:col-span-7">
              <div>
                <p className="text-xs font-medium tracking-wide text-[#B8893A]">
                  Zamansız&apos;ı (@zamansiz.i) · Adım Adım Video Stüdyosu
                </p>
                <h1 className="mt-3 max-w-2xl font-display text-3xl leading-[1.15] font-semibold tracking-tight text-[#221F1C] text-balance sm:text-5xl">
                  {videoTitle || 'Yeni Video'}
                </h1>
                <p className="mt-4 max-w-xl text-sm leading-relaxed text-stone-600 sm:text-base">
                  Aşağıdaki soruları yanıtlayarak istediğiniz herhangi bir konu için
                  Sahne 1 karakter tutarlılığıyla senaryo, kareler, dış ses ve arka
                  plan müziğini tek akışta oluşturun.
                </p>
              </div>

              {/* Wizard Step Navigation */}
              <div ref={wizardNavRef} className="mt-7 flex flex-wrap items-center gap-1.5 rounded-xl bg-stone-200/70 p-1.5 w-fit">
                <button
                  type="button"
                  onClick={() => {
                    stopTonePreview();
                    setMusicPreviewPlaying(false);
                    setWizardStep(1);
                  }}
                  className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    wizardStep === 1
                      ? 'bg-white text-stone-950 shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  1. Senaryo &amp; Kurgu
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopTonePreview();
                    setMusicPreviewPlaying(false);
                    setWizardStep(2);
                  }}
                  className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    wizardStep === 2
                      ? 'bg-white text-stone-950 shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  2. Hook &amp; Görsel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopTonePreview();
                    setMusicPreviewPlaying(false);
                    setWizardStep(3);
                  }}
                  className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    wizardStep === 3
                      ? 'bg-white text-stone-950 shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  3. Ton, Ses &amp; Müzik
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopTonePreview();
                    setMusicPreviewPlaying(false);
                    setWizardStep(4);
                  }}
                  className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    wizardStep === 4
                      ? 'bg-white text-stone-950 shadow-sm'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  4. Çıktılar
                </button>
              </div>

              {/* Wizard Step Panels */}
              <div className="mt-5 rounded-2xl border border-stone-200 bg-white/85 p-6">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,video/mp4"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      void analyzeAndApplyCustomVoice(file, file.type);
                    }
                    e.target.value = '';
                  }}
                />
                <input
                  ref={customMusicInputRef}
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      handleCustomMusicFileSelect(file);
                    }
                    e.target.value = '';
                  }}
                />
                {wizardStep === 1 && (
                  <div className="space-y-5">
                    <div>
                      <p className="text-sm font-semibold text-stone-900">
                        Adım 1: Senaryonu Nasıl Hazırlayalım?
                      </p>
                      <p className="mt-1 text-xs text-stone-500">
                        Sadece konu yazarsan yapay zekâ 5 sahnelik senaryoyu senin
                        yerine yazar; istersen kendi senaryonu doğrudan yazabilir
                        veya dosya ekleyebilirsin.
                      </p>

                      {/* Scenario Input Mode Switcher */}
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <button
                          type="button"
                          onClick={() => {
                            setScriptSourceMode('topic');
                            setScriptError(null);
                          }}
                          className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            scriptSourceMode === 'topic'
                              ? 'border-stone-900 bg-stone-900 text-white'
                              : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                          }`}
                        >
                          <PenLine className="h-3.5 w-3.5 shrink-0" />
                          <span>Konudan Üret</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setScriptSourceMode('write');
                            setScriptError(null);
                          }}
                          className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            scriptSourceMode === 'write'
                              ? 'border-stone-900 bg-stone-900 text-white'
                              : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                          }`}
                        >
                          <FileText className="h-3.5 w-3.5 shrink-0" />
                          <span>Senaryo Yaz</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setScriptSourceMode('file');
                            setScriptError(null);
                          }}
                          className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            scriptSourceMode === 'file'
                              ? 'border-stone-900 bg-stone-900 text-white'
                              : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                          }`}
                        >
                          <Upload className="h-3.5 w-3.5 shrink-0" />
                          <span>Senaryo Dosyası Ekle</span>
                        </button>
                      </div>
                    </div>

                    {scriptSourceMode === 'topic' && (
                      <div>
                        <label
                          htmlFor="topic-input"
                          className="block text-xs font-semibold text-stone-800"
                        >
                          Video Konusu (Konuyu yaz, senaryoyu motor oluştursun)
                        </label>
                        <input
                          id="topic-input"
                          type="text"
                          value={topicInput}
                          onChange={(e) => {
                            setTopicInput(e.target.value);
                            setScriptPreparedFlag(false);
                          }}
                          placeholder="Örn: Zamanı Yetiştirememek, Plato'nun Mağarası, Oubaitori..."
                          className="mt-2 w-full rounded-xl border border-stone-300 bg-[#FAF7F0] px-4 py-2.5 text-sm text-stone-900 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none"
                        />

                        {/* Live & Continuously Updating Trending Topics Panel */}
                        <div className="mt-3 rounded-xl border border-stone-200 bg-[#FAF7F0] p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <TrendingUp className="h-3.5 w-3.5 text-amber-800 shrink-0" />
                              <span className="text-xs font-semibold text-stone-900">
                                Canlı Sosyal Medya Gündemi
                              </span>
                              {trendingUpdatedAt && (
                                <span className="text-[11px] font-mono text-stone-500">
                                  · {formatRelativeTimeTr(trendingUpdatedAt)}
                                </span>
                              )}
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isLoadingTrends}
                                onClick={() =>
                                  void fetchTrendingTopics({forceRefresh: true})
                                }
                                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-stone-900 hover:border-amber-700 hover:bg-amber-50 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <RefreshCw
                                  className={`h-3 w-3 text-amber-800 ${
                                    isLoadingTrends ? 'animate-spin' : ''
                                  }`}
                                />
                                <span>
                                  {isLoadingTrends
                                    ? 'Güncelleniyor...'
                                    : 'Yeni Konular Getir'}
                                </span>
                              </button>
                            </div>
                          </div>

                          {/* Category Filter Tabs */}
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                            {TRENDING_FILTER_OPTIONS.map((filterOpt) => {
                              const active =
                                trendingCategoryFilter === filterOpt.id;
                              return (
                                <button
                                  key={filterOpt.id}
                                  type="button"
                                  onClick={() =>
                                    setTrendingCategoryFilter(filterOpt.id)
                                  }
                                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-stone-900 text-white'
                                      : 'bg-white text-stone-600 border border-stone-200 hover:text-stone-900'
                                  }`}
                                >
                                  {filterOpt.label}
                                </button>
                              );
                            })}
                          </div>

                          {trendsError && (
                            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800">
                              <span>{trendsError}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  void fetchTrendingTopics({forceRefresh: true})
                                }
                                className="rounded border border-red-300 bg-white px-2 py-0.5 font-semibold text-red-900 hover:bg-red-100 cursor-pointer"
                              >
                                Tekrar Dene
                              </button>
                            </div>
                          )}

                          {/* Live Trending Cards */}
                          {isLoadingTrends && visibleTrendingTopics.length === 0 ? (
                            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                              {Array.from({length: 4}).map((_, idx) => (
                                <div
                                  key={idx}
                                  className="h-24 animate-pulse rounded-lg border border-stone-200 bg-white/80 p-3"
                                >
                                  <div className="h-2.5 w-24 rounded bg-stone-200" />
                                  <div className="mt-2 h-3.5 w-4/5 rounded bg-stone-200" />
                                  <div className="mt-1.5 h-2.5 w-3/5 rounded bg-stone-100" />
                                </div>
                              ))}
                            </div>
                          ) : visibleTrendingTopics.length > 0 ? (
                            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                              {visibleTrendingTopics.map((item) => {
                                const pal = THEME_PALETTES[item.category];
                                const normalizedCurrent = topicInput
                                  .trim()
                                  .toLowerCase();
                                const isMainSelected =
                                  normalizedCurrent ===
                                  item.topic.trim().toLowerCase();
                                const isAnyAltSelected = (
                                  item.alternativeTitles ?? []
                                ).some(
                                  (alt) =>
                                    normalizedCurrent === alt.trim().toLowerCase(),
                                );
                                const isCardActive =
                                  isMainSelected || isAnyAltSelected;

                                const selectTitle = (nextTitle: string) => {
                                  setTopicInput(nextTitle);
                                  setCategory(item.category);
                                  setScriptPreparedFlag(false);
                                  rerenderFramesWithVisuals(
                                    item.category,
                                    visualDensity,
                                  );
                                };

                                return (
                                  <div
                                    key={item.id}
                                    className={`flex flex-col justify-between rounded-lg border p-2.5 text-left transition-colors ${
                                      isCardActive
                                        ? 'border-amber-700 bg-amber-50/70 text-stone-950'
                                        : 'border-stone-200 bg-white text-stone-800 hover:border-amber-700/70'
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => selectTitle(item.topic)}
                                      className="text-left cursor-pointer"
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-stone-500">
                                          <span
                                            className="h-2 w-2 rounded-full shrink-0"
                                            style={{
                                              backgroundColor: pal.accentHex,
                                            }}
                                          />
                                          <span>{pal.label}</span>
                                        </span>
                                        <span className="text-[10px] font-mono font-medium text-amber-800 shrink-0">
                                          {item.trendTag}
                                        </span>
                                      </div>
                                      <p className="mt-1 text-xs font-semibold leading-snug text-stone-900">
                                        {item.topic}
                                      </p>
                                      <p className="mt-1 text-[11px] leading-snug text-stone-500 line-clamp-2">
                                        {item.trendReason}
                                      </p>
                                    </button>

                                    {item.alternativeTitles &&
                                      item.alternativeTitles.length > 0 && (
                                        <div className="mt-2 border-t border-stone-200/80 pt-2">
                                          <p className="text-[10px] font-medium text-amber-900">
                                            En Popüler Alternatif Başlıklar:
                                          </p>
                                          <div className="mt-1 flex flex-wrap gap-1">
                                            {item.alternativeTitles.map((alt) => {
                                              const altSelected =
                                                normalizedCurrent ===
                                                alt.trim().toLowerCase();
                                              return (
                                                <button
                                                  key={alt}
                                                  type="button"
                                                  onClick={() => selectTitle(alt)}
                                                  className={`rounded border px-2 py-0.5 text-left text-[10px] font-medium leading-tight transition-colors cursor-pointer ${
                                                    altSelected
                                                      ? 'border-[#B8893A] bg-[#221F1C] text-[#F5F0E6]'
                                                      : 'border-stone-200 bg-[#F5F0E6]/75 text-[#221F1C] hover:border-[#B8893A] hover:bg-[#B8893A]/15'
                                                  }`}
                                                >
                                                  {alt}
                                                </button>
                                              );
                                            })}
                                          </div>
                                        </div>
                                      )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="mt-2.5 text-[11px] text-stone-500">
                              Listedeki canlı konular video olarak üretilip arşive alındı. Yeni Konular Getir ile taze öneriler yükleyebilir veya aşağıdaki en popüler başlıkları seçebilirsin.
                            </p>
                          )}

                          {/* Always-Available Popular Viral Titles & Alternatives */}
                          {curatedPopularFallbackTopics.length > 0 && (
                            <div
                              data-testid="popular-alternative-headlines"
                              className="mt-3 border-t border-stone-200/80 pt-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-[#221F1C]">
                                  En Popüler Alternatif Başlıklar (Hızlı Seçim)
                                </span>
                                <span className="text-[10px] font-mono text-[#B8893A]">
                                  Yüksek Tıklama &amp; Kaydetme
                                </span>
                              </div>
                              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                {curatedPopularFallbackTopics
                                  .slice(0, 4)
                                  .map((pop) => {
                                    const pal = THEME_PALETTES[pop.category];
                                    const normalizedCurrent = topicInput
                                      .trim()
                                      .toLowerCase();
                                    const choosePopular = (nextTitle: string) => {
                                      setTopicInput(nextTitle);
                                      setCategory(pop.category);
                                      setScriptPreparedFlag(false);
                                      rerenderFramesWithVisuals(
                                        pop.category,
                                        visualDensity,
                                      );
                                    };
                                    return (
                                      <div
                                        key={pop.id}
                                        className="rounded-lg border border-stone-200 bg-white/90 p-2.5"
                                      >
                                        <button
                                          type="button"
                                          onClick={() =>
                                            choosePopular(pop.topic)
                                          }
                                          className="w-full text-left cursor-pointer"
                                        >
                                          <div className="flex items-center justify-between gap-2">
                                            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-stone-500">
                                              <span
                                                className="h-1.5 w-1.5 rounded-full"
                                                style={{
                                                  backgroundColor:
                                                    pal.accentHex,
                                                }}
                                              />
                                              <span>{pal.label}</span>
                                            </span>
                                            <span className="text-[10px] font-mono text-[#B8893A]">
                                              {pop.trendTag}
                                            </span>
                                          </div>
                                          <p
                                            className={`mt-1 text-[11px] font-semibold leading-snug ${
                                              normalizedCurrent ===
                                              pop.topic.trim().toLowerCase()
                                                ? 'text-[#B8893A]'
                                                : 'text-[#221F1C]'
                                            }`}
                                          >
                                            {pop.topic}
                                          </p>
                                        </button>
                                        <div className="mt-1.5 flex flex-wrap gap-1">
                                          {pop.alternativeTitles.map((alt) => {
                                            const activeAlt =
                                              normalizedCurrent ===
                                              alt.trim().toLowerCase();
                                            return (
                                              <button
                                                key={alt}
                                                type="button"
                                                onClick={() =>
                                                  choosePopular(alt)
                                                }
                                                className={`rounded border px-2 py-0.5 text-left text-[10px] font-medium transition-colors cursor-pointer ${
                                                  activeAlt
                                                    ? 'border-[#B8893A] bg-[#221F1C] text-[#F5F0E6]'
                                                    : 'border-stone-200 bg-[#F5F0E6]/70 text-[#3D3832] hover:border-[#B8893A] hover:text-[#221F1C]'
                                                }`}
                                              >
                                                {alt}
                                              </button>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    );
                                  })}
                              </div>
                            </div>
                          )}

                          {(trendingPulseSummary ||
                            trendingSources.length > 0) && (
                            <div className="mt-2.5 flex flex-col gap-1.5 border-t border-stone-200/80 pt-2 text-[11px] text-stone-600">
                              {trendingPulseSummary && (
                                <p className="leading-snug">
                                  <span className="font-semibold text-stone-800">
                                    {trendingGrounded
                                      ? 'Canlı Gündem Özeti:'
                                      : 'Gündem Nabzı:'}
                                  </span>{' '}
                                  {trendingPulseSummary}
                                </p>
                              )}
                              {trendingSources.length > 0 && (
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-stone-500">
                                  <span className="font-medium text-stone-600">
                                    Kaynaklar:
                                  </span>
                                  {trendingSources.map((src) => (
                                    <a
                                      key={src.uri}
                                      href={src.uri}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="underline decoration-stone-300 underline-offset-2 hover:text-stone-900 truncate max-w-[200px]"
                                    >
                                      {src.title}
                                    </a>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Arşiv Özet Bağlantısı */}
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#221F1C]/15 bg-white/80 px-3.5 py-2.5">
                          <div className="flex items-center gap-2 text-xs text-[#3D3832]">
                            <Archive className="h-3.5 w-3.5 text-[#B8893A] shrink-0" />
                            <span>
                              <strong className="font-semibold text-[#221F1C]">
                                Arşiv:
                              </strong>{' '}
                              {archivedTopics.length} dışa aktarılmış video kayıtlı
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => openWorkspaceTab('archive')}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B8893A] underline underline-offset-2 hover:text-[#221F1C] cursor-pointer"
                          >
                            <span>Videoları Gör · Düzenle · İndir</span>
                            <ArrowRight className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    )}

                    {scriptSourceMode === 'write' && (
                      <div>
                        <label
                          htmlFor="custom-script-input"
                          className="block text-xs font-semibold text-stone-800"
                        >
                          Kendi Senaryonu / Kurgu Metnini Yaz veya Yapıştır
                        </label>
                        <textarea
                          id="custom-script-input"
                          rows={6}
                          value={customScriptInput}
                          onChange={(e) => {
                            setCustomScriptInput(e.target.value);
                            setScriptPreparedFlag(false);
                          }}
                          placeholder="Videoda okunmasını istediğin metni, sahne fikirlerini veya notlarını buraya serbestçe yaz. Motor bunu anlamını bozmadan 5 dikey sahneye bölecektir..."
                          className="mt-2 w-full rounded-xl border border-stone-300 bg-[#FAF7F0] px-4 py-3 text-sm leading-relaxed text-stone-900 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none"
                        />
                      </div>
                    )}

                    {scriptSourceMode === 'file' && (
                      <div className="rounded-xl border border-dashed border-stone-300 bg-[#FAF7F0] p-5">
                        <input
                          ref={scriptFileInputRef}
                          type="file"
                          accept=".txt,.md,.srt,.csv,.json,.pdf,text/plain,application/pdf"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) {
                              setScriptPreparedFlag(false);
                              void handleScriptFileSelect(file);
                            }
                            e.target.value = '';
                          }}
                        />
                        <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
                          <div>
                            <p className="text-xs font-semibold text-stone-900">
                              Senaryo veya Not Dosyası Ekle (.txt, .md, .srt, .pdf)
                            </p>
                            <p className="mt-1 text-[11px] text-stone-500">
                              Eklediğin metin veya PDF dosyası okunup otomatik 5
                              sahnelik kurguya dönüştürülür.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => scriptFileInputRef.current?.click()}
                            className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-4 py-2 text-xs font-medium text-white hover:bg-stone-800 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Upload className="h-3.5 w-3.5" />
                            <span>Dosya Seç</span>
                          </button>
                        </div>

                        {attachedScriptFile && (
                          <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs">
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-stone-900">
                                {attachedScriptFile.name}
                              </p>
                              <p className="text-[11px] text-stone-500">
                                {attachedScriptFile.textContent
                                  ? `${attachedScriptFile.textContent.slice(0, 90).replace(/\s+/g, ' ')}...`
                                  : 'PDF belgesi hazır'}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                setAttachedScriptFile(null);
                                setScriptPreparedFlag(false);
                              }}
                              aria-label="Eklenen dosyayı kaldır"
                              className="text-stone-400 hover:text-stone-700 cursor-pointer"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Çıkış Formatı & Dil (Senaryo yazım dilini belirler) */}
                    <div>
                      <p className="text-xs font-semibold text-stone-800">
                        Senaryo &amp; Çıkış Dili (9:16 Video + 4:5 Post)
                      </p>
                      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {LANGUAGE_MODES.map((item) => {
                          const active = languageMode === item.id;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                setLanguageMode(item.id);
                                setScriptPreparedFlag(false);
                              }}
                              className={`flex flex-col rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                                active
                                  ? 'border-stone-900 bg-stone-50 text-stone-950'
                                  : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold">
                                  {item.label}
                                </span>
                                {active && (
                                  <Check className="h-3.5 w-3.5 text-stone-900 shrink-0" />
                                )}
                              </div>
                              <span className="mt-0.5 text-[11px] leading-snug text-stone-500">
                                {item.description}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Aktif 5 Sahnelik Senaryo Özeti */}
                    <div className="rounded-xl border border-stone-200 bg-[#FAF7F0] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-stone-900">
                            Aktif Senaryo Taslağı:{' '}
                            {videoTitle || 'Henüz oluşturulmadı'}
                          </p>
                          <p className="text-[11px] text-stone-500">
                            {scenes.some((sc) => sc.voiceover.trim())
                              ? `${scenes.length} sahne hazır · Aşağıdaki sahneleri doğrudan düzenleyebilir veya yeniden üretebilirsin.`
                              : 'Konuyu yazıp "Senaryo Taslağını Oluştur"a bas ya da sahneleri aşağıya kendin yaz.'}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={isGeneratingScriptOnly}
                            onClick={() => void prepareScriptFromPage1(false)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-900 hover:border-amber-700 hover:bg-amber-50 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 text-amber-800 ${
                                isGeneratingScriptOnly ? 'animate-spin' : ''
                              }`}
                            />
                            <span>
                              {isGeneratingScriptOnly
                                ? 'Senaryo Hazırlanıyor...'
                                : 'Senaryo Taslağını Oluştur'}
                            </span>
                          </button>
                          {scenes.some((sc) => sc.voiceover.trim()) &&
                            (topicInput.trim() || videoTitle.trim()) && (
                              <button
                                type="button"
                                disabled={isGeneratingScriptOnly}
                                onClick={() =>
                                  void prepareScriptFromPage1(false, {
                                    forceNewAngle: true,
                                  })
                                }
                                title="Aynı konu başlığını koruyarak bambaşka bir bakış açısıyla sıfırdan yeni metin üret"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#B8893A]/50 bg-[#B8893A]/10 px-3 py-1.5 text-xs font-semibold text-[#221F1C] hover:bg-[#B8893A]/20 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <Sparkles
                                  className={`h-3.5 w-3.5 text-[#B8893A] ${
                                    isGeneratingScriptOnly ? 'animate-pulse' : ''
                                  }`}
                                />
                                <span>Farklı Açıdan Yeniden Yaz</span>
                              </button>
                            )}
                          {(scriptSourceMode === 'write' ||
                            (scriptSourceMode === 'file' &&
                              Boolean(attachedScriptFile?.textContent))) && (
                            <button
                              type="button"
                              onClick={splitUserTextToFiveScenes}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700/40 bg-amber-50/70 px-3 py-1.5 text-xs font-semibold text-stone-900 hover:bg-amber-100 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <FileText className="h-3.5 w-3.5 text-amber-800" />
                              <span>Metnimi Kota Dışı 5 Sahneye Böl</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 space-y-2 max-h-56 overflow-y-auto pr-1">
                        {scenes.map((sc) => {
                          const isSceneRewriting = Boolean(
                            rewritingSceneIds[sc.id],
                          );
                          return (
                            <div
                              key={sc.id}
                              className="rounded-lg border border-[#221F1C]/12 bg-white p-2.5 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px] text-[#3D3832]">
                                <span className="font-mono font-medium text-[#B8893A] truncate">
                                  {sc.code} · {sc.title}
                                </span>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="font-mono">
                                    {sc.timecode}
                                  </span>
                                  {scenes.some((item) =>
                                    item.voiceover.trim(),
                                  ) && (
                                    <button
                                      type="button"
                                      disabled={
                                        isSceneRewriting ||
                                        isGeneratingScriptOnly
                                      }
                                      onClick={() =>
                                        void handleRegenerateSingleSceneText(
                                          sc.id,
                                        )
                                      }
                                      title="Sadece bu sahneyi farklı bir cümleyle yeniden yaz"
                                      className="inline-flex items-center gap-1 rounded border border-[#221F1C]/15 bg-[#FAF7F0] px-1.5 py-0.5 text-[10px] font-medium text-[#221F1C] hover:border-[#B8893A] hover:bg-white disabled:opacity-50 cursor-pointer whitespace-nowrap"
                                    >
                                      <RefreshCw
                                        className={`h-2.5 w-2.5 text-[#B8893A] ${
                                          isSceneRewriting ? 'animate-spin' : ''
                                        }`}
                                      />
                                      <span>
                                        {isSceneRewriting
                                          ? 'Yazılıyor...'
                                          : 'Yeniden Yaz'}
                                      </span>
                                    </button>
                                  )}
                                </div>
                              </div>
                              <label className="mt-1.5 block">
                                <span className="sr-only">
                                  {sc.code} ekran yazısı ve dış ses metni
                                </span>
                                <textarea
                                  rows={2}
                                  value={sc.voiceover || sc.caption}
                                  onChange={(e) =>
                                    updateSceneField(
                                      sc.id,
                                      'voiceover',
                                      e.target.value,
                                    )
                                  }
                                  aria-label={`${sc.code} senkron ekran ve dış ses metni`}
                                  className="w-full rounded border border-[#221F1C]/15 bg-[#F5F0E6] px-2.5 py-1.5 text-xs leading-relaxed text-[#221F1C] focus:border-[#B8893A] focus:outline-none"
                                />
                              </label>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {scriptError && (
                      <div className="flex flex-col gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span>{scriptError}</span>
                          <div className="flex flex-wrap items-center gap-2">
                            {(scriptSourceMode === 'write' ||
                              (scriptSourceMode === 'file' &&
                                Boolean(attachedScriptFile?.textContent))) && (
                              <button
                                type="button"
                                onClick={splitUserTextToFiveScenes}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700/40 bg-white px-3 py-1.5 text-xs font-semibold text-stone-900 hover:bg-amber-50 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <FileText className="h-3 w-3 text-amber-800" />
                                <span>Metnimi Kota Dışı 5 Sahneye Böl</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isGeneratingScriptOnly}
                              onClick={() => void prepareScriptFromPage1(false)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-900 hover:bg-red-100 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <RefreshCw className="h-3 w-3" />
                              <span>Tekrar Dene</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-stone-200 pt-4">
                      <button
                        type="button"
                        disabled={isGeneratingScriptOnly}
                        onClick={async () => {
                          stopTonePreview();
                          const needsBuildNow =
                            (scriptSourceMode === 'topic' &&
                              !scriptPreparedFlag &&
                              topicInput.trim().toLowerCase() !==
                                DEFAULT_KINTSUGI_TOPIC.toLowerCase()) ||
                            (scriptSourceMode === 'write' &&
                              !scriptPreparedFlag) ||
                            (scriptSourceMode === 'file' && !scriptPreparedFlag);

                          if (needsBuildNow) {
                            await prepareScriptFromPage1(true);
                          } else {
                            setWizardStep(2);
                          }
                        }}
                        className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-stone-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <span>
                          {isGeneratingScriptOnly
                            ? 'Senaryo Hazırlanıyor...'
                            : 'Senaryoyu Onayla'}
                        </span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {wizardStep === 2 && (
                  <div className="space-y-5">
                    <div className="rounded-xl border border-stone-200/80 bg-[#FAF7F0] px-3.5 py-2.5 text-xs text-stone-600">
                      <span className="font-semibold text-stone-900">
                        Onaylanan Senaryo:
                      </span>{' '}
                      {videoTitle} ({scenes.length} sahne)
                    </div>

                    {/* Kategori ve Renk Atmosferi */}
                    <div>
                      <p className="text-sm font-semibold text-stone-900">
                        Kategori ve Renk Atmosferi
                      </p>
                      <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {(Object.keys(THEME_PALETTES) as ThemeCategory[]).map(
                          (catKey) => {
                            const pal = THEME_PALETTES[catKey];
                            const selected = category === catKey;
                            return (
                              <button
                                key={catKey}
                                type="button"
                                onClick={() => {
                                  setCategory(catKey);
                                  rerenderFramesWithVisuals(
                                    catKey,
                                    visualDensity,
                                  );
                                }}
                                className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                                  selected
                                    ? 'border-stone-900 bg-stone-50 text-stone-950'
                                    : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span
                                    className="h-5 w-5 rounded-md border border-stone-300 shrink-0"
                                    style={{backgroundColor: pal.accentHex}}
                                  />
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold truncate">
                                      {pal.label}
                                    </p>
                                    <p className="text-[11px] text-stone-500 truncate">
                                      {pal.accentName}
                                    </p>
                                  </div>
                                </div>
                                {selected && (
                                  <Check className="h-3.5 w-3.5 text-stone-900 shrink-0" />
                                )}
                              </button>
                            );
                          },
                        )}
                      </div>
                    </div>

                    {/* Giriş Kancası (Hook) Stili — Konu & Senaryo ile %100 Bağlantılı */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-stone-900">
                            Giriş Kancası (Hook) — Konuyla Bağlantılı Açılış
                          </p>
                          <p className="text-[11px] text-stone-500">
                            Seçtiğin kanca Sahne 1’i anında günceller ve Sahne 2’ye doğal bağlanır.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isGeneratingHooks || isGeneratingScriptOnly}
                            onClick={() => void handleRegenerateTopicHooks()}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-[#FAF7F0] px-2.5 py-1 text-[11px] font-semibold text-stone-800 hover:border-amber-700 hover:bg-amber-50 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <RefreshCw
                              className={`h-3 w-3 text-amber-800 ${
                                isGeneratingHooks ? 'animate-spin' : ''
                              }`}
                            />
                            <span>
                              {isGeneratingHooks
                                ? 'Kancalar Üretiliyor...'
                                : 'Konuya Özel Kanca Yenile'}
                            </span>
                          </button>
                          <button
                            type="button"
                            disabled={isGeneratingScriptOnly || isGeneratingHooks}
                            onClick={() => void prepareScriptFromPage1(false)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:border-stone-500 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <span>Tüm Metni Yeniden Ör</span>
                          </button>
                        </div>
                      </div>

                      {(hooksError || scriptError) && (
                        <div className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800">
                          {hooksError || scriptError}
                        </div>
                      )}

                      <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        {HOOK_STYLES.map((item) => {
                          const active = hookStyle === item.id;
                          const liveHook = topicHooks?.[item.id];
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                if (liveHook) {
                                  applyHookOptionToScene1(item.id);
                                } else {
                                  setHookStyle(item.id);
                                  void handleRegenerateTopicHooks(item.id);
                                }
                              }}
                              className={`flex flex-col justify-between rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                                active
                                  ? 'border-amber-700 bg-amber-50/80 text-stone-950'
                                  : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold">
                                  {item.label}
                                </span>
                                {active && (
                                  <Check className="h-3.5 w-3.5 text-amber-800 shrink-0" />
                                )}
                              </div>
                              <span className="mt-1.5 text-[11px] leading-snug text-stone-600 line-clamp-3">
                                {liveHook
                                  ? `“${liveHook.caption}”`
                                  : item.fallbackDesc}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Live Hook -> Scene 2 Continuity Preview & Direct Unified Edit */}
                      <div className="mt-3 rounded-xl border border-[#221F1C]/15 bg-[#F5F0E6] p-3 text-xs">
                        <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[#B8893A]">
                          <span>Aktif Sahne 1 — Ekran Yazısı &amp; Dış Ses (Senkron)</span>
                          <span className="font-mono font-normal text-[#3D3832]">
                            {scenes[0]?.timecode}
                          </span>
                        </div>
                        <textarea
                          rows={2}
                          value={scenes[0]?.voiceover || scenes[0]?.caption || ''}
                          onChange={(e) =>
                            updateSceneField(1, 'voiceover', e.target.value)
                          }
                          aria-label="Sahne 1 kanca metni"
                          className="mt-1.5 w-full rounded-lg border border-[#221F1C]/15 bg-white px-2.5 py-1.5 text-xs font-medium leading-relaxed text-[#221F1C] focus:border-[#B8893A] focus:outline-none"
                        />
                        {scenes[1]?.voiceover && (
                          <div className="mt-2 border-t border-[#221F1C]/10 pt-2 text-[11px] text-[#3D3832]">
                            <span className="font-semibold text-[#221F1C]">
                              → Sahne 2 Devamı:
                            </span>{' '}
                            “{scenes[1].voiceover}”
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Senaryoya ve Konuya Özel Seçilebilir & Özelleştirilebilir Dinamik Sahne Akışı */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-stone-900">
                            Senaryoya Özel Dinamik Sahne Akışı
                          </p>
                          <p className="text-[11px] text-stone-500">
                            Farklı bir görsel akış seçebilir veya aşağıdan her sahnenin mekânını, sembolünü ve figürünü tek tek değiştirebilirsin.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleApplySceneFlowPreset('auto')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-stone-800 hover:border-amber-700 hover:bg-amber-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <RefreshCw className="h-3 w-3 text-amber-800" />
                          <span>Senaryodan Otomatik Kur</span>
                        </button>
                      </div>

                      {/* Selectable Scene Flow Directions */}
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {SCENE_FLOW_PRESETS.map((flow) => {
                          const isFlowActive = activeSceneFlowId === flow.id;
                          return (
                            <button
                              key={flow.id}
                              type="button"
                              onClick={() => handleApplySceneFlowPreset(flow.id)}
                              title={flow.description}
                              className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                isFlowActive
                                  ? 'border-stone-900 bg-stone-900 text-white'
                                  : 'border-stone-200 bg-[#FAF7F0] text-stone-700 hover:border-amber-700 hover:bg-amber-50'
                              }`}
                            >
                              {flow.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* 5 Visual Scene Cards */}
                      <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                        {dynamicSceneCards.map(({scene, plan, thumbnail}, idx) => {
                          const selected =
                            step2EditAllScenes || idx === activeStep2SceneIndex;
                          return (
                            <button
                              key={scene.id}
                              type="button"
                              onClick={() => {
                                setStep2EditAllScenes(false);
                                setActiveStep2SceneIndex(idx);
                              }}
                              className={`flex flex-col overflow-hidden rounded-xl border text-left transition-colors cursor-pointer ${
                                selected
                                  ? 'border-amber-700 ring-1 ring-amber-700/40 bg-amber-50/40 text-stone-950'
                                  : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                              }`}
                            >
                              <div className="aspect-[9/16] w-full overflow-hidden bg-[#F5EFE2]">
                                <img
                                  src={thumbnail}
                                  alt={`${scene.code} — ${plan.settingLabel}`}
                                  className="h-full w-full object-cover"
                                />
                              </div>
                              <div className="flex flex-1 flex-col justify-between p-2">
                                <div>
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-mono text-[10px] text-stone-500">
                                      {scene.code}
                                    </span>
                                    {plan.companion && (
                                      <span className="text-[9px] font-medium text-amber-800">
                                        2 Figür
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 truncate text-[11px] font-semibold text-stone-900">
                                    {plan.settingLabel}
                                  </p>
                                  <p className="truncate text-[10px] text-stone-500">
                                    {plan.symbolLabel}
                                  </p>
                                </div>
                                <span
                                  className={`mt-1.5 text-[10px] font-medium ${
                                    selected ? 'text-amber-800' : 'text-stone-400'
                                  }`}
                                >
                                  {step2EditAllScenes
                                    ? 'Toplu Seçili'
                                    : selected
                                      ? 'Düzenleniyor'
                                      : 'Seç & Düzenle'}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      {/* All-Scenes + Per-Scene Inline Customizer */}
                      {dynamicSceneCards[activeStep2SceneIndex] && (() => {
                        const activeCard = dynamicSceneCards[activeStep2SceneIndex];
                        const editTarget: number | 'all' = step2EditAllScenes
                          ? 'all'
                          : activeStep2SceneIndex;
                        const recommendedProps = getRecommendedPropsForScene({
                          topic: videoTitle || topicInput || DEFAULT_KINTSUGI_TOPIC,
                          title: step2EditAllScenes
                            ? scenes.map((s) => s.title).join(' ')
                            : activeCard.scene.title,
                          caption: step2EditAllScenes
                            ? scenes.map((s) => s.caption).join(' ')
                            : activeCard.scene.caption,
                          voiceover: step2EditAllScenes
                            ? scenes.map((s) => s.voiceover).join(' ')
                            : activeCard.scene.voiceover,
                          category,
                          sceneIndex: activeStep2SceneIndex,
                        });
                        const recommendedSet = new Set(
                          recommendedProps.map((r) => r.prop),
                        );
                        return (
                          <div className="mt-3 rounded-xl border border-stone-200 bg-[#FAF7F0] p-3.5">
                            {/* Scope Selector: Tümü (5 Sahne) first, then Sahne 01 .. Sahne 05 */}
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/80 pb-2.5">
                              <div className="flex flex-wrap items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setStep2EditAllScenes(true)}
                                  className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                                    step2EditAllScenes
                                      ? 'border-stone-900 bg-stone-900 text-white'
                                      : 'border-stone-300 bg-white text-stone-700 hover:border-amber-700'
                                  }`}
                                >
                                  Tümü (5 Sahne)
                                </button>
                                {dynamicSceneCards.map(({scene}, sIdx) => {
                                  const isSingleActive =
                                    !step2EditAllScenes &&
                                    sIdx === activeStep2SceneIndex;
                                  return (
                                    <button
                                      key={scene.id}
                                      type="button"
                                      onClick={() => {
                                        setStep2EditAllScenes(false);
                                        setActiveStep2SceneIndex(sIdx);
                                      }}
                                      className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                                        isSingleActive
                                          ? 'border-amber-700 bg-amber-100 text-amber-950'
                                          : 'border-stone-200 bg-white text-stone-600 hover:border-stone-400'
                                      }`}
                                    >
                                      {scene.code}
                                    </button>
                                  );
                                })}
                              </div>

                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateSingleSceneVisual(editTarget, {
                                    companion: !activeCard.plan.companion,
                                  })
                                }
                                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                                  activeCard.plan.companion
                                    ? 'border-amber-700 bg-amber-100 text-amber-950'
                                    : 'border-stone-300 bg-white text-stone-700 hover:border-stone-500'
                                }`}
                              >
                                {activeCard.plan.companion
                                  ? '2 Figür (Karşılıklı) Açık'
                                  : 'Tek Figür · 2. Figür Ekle'}
                              </button>
                            </div>

                            <p className="mt-2.5 text-xs font-semibold text-stone-900">
                              {step2EditAllScenes ? (
                                <>
                                  Tüm Sahneleri Toplu Özelleştir —{' '}
                                  <span className="font-normal text-stone-600">
                                    Yaptığın değişiklik 5 sahnenin tamamına uygulanır
                                  </span>
                                </>
                              ) : (
                                <>
                                  {activeCard.scene.code} Görselini Özelleştir —{' '}
                                  <span className="font-normal text-stone-600">
                                    {activeCard.scene.title}
                                  </span>
                                </>
                              )}
                            </p>

                            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                              <label className="block">
                                <span className="text-[10px] font-medium text-stone-600">
                                  Sahne Mekânı
                                </span>
                                <select
                                  aria-label="Seçili sahne mekânı"
                                  value={activeCard.plan.setting}
                                  onChange={(e) =>
                                    handleUpdateSingleSceneVisual(editTarget, {
                                      setting: e.target.value as SceneSetting,
                                    })
                                  }
                                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-amber-700 focus:outline-none"
                                >
                                  {(
                                    Object.entries(SCENE_SETTING_LABELS) as Array<
                                      [SceneSetting, string]
                                    >
                                  ).map(([val, lbl]) => (
                                    <option key={val} value={val}>
                                      {lbl}
                                    </option>
                                  ))}
                                </select>
                              </label>

                              <label className="block">
                                <span className="text-[10px] font-medium text-stone-600">
                                  Sembol / Obje
                                </span>
                                <select
                                  aria-label="Seçili sahne sembolü"
                                  value={activeCard.plan.prop}
                                  onChange={(e) =>
                                    handleUpdateSingleSceneVisual(editTarget, {
                                      prop: e.target.value,
                                    })
                                  }
                                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-amber-700 focus:outline-none"
                                >
                                  <optgroup label="Senaryoya Önerilen Semboller">
                                    {recommendedProps.map((rec) => (
                                      <option key={rec.prop} value={rec.prop}>
                                        ★ {rec.label}
                                      </option>
                                    ))}
                                  </optgroup>
                                  <optgroup label="Diğer Semboller">
                                    {Object.entries(SCENE_PROP_LABELS)
                                      .filter(([val]) => !recommendedSet.has(val))
                                      .map(([val, lbl]) => (
                                        <option key={val} value={val}>
                                          {lbl}
                                        </option>
                                      ))}
                                  </optgroup>
                                </select>
                              </label>

                              <label className="block">
                                <span className="text-[10px] font-medium text-stone-600">
                                  Karakter Pozu
                                </span>
                                <select
                                  aria-label="Seçili sahne karakter pozu"
                                  value={activeCard.plan.pose}
                                  onChange={(e) =>
                                    handleUpdateSingleSceneVisual(editTarget, {
                                      pose: e.target.value,
                                    })
                                  }
                                  className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs text-stone-900 focus:border-amber-700 focus:outline-none"
                                >
                                  {Object.entries(SCENE_POSE_LABELS).map(
                                    ([val, lbl]) => (
                                      <option key={val} value={val}>
                                        {lbl}
                                      </option>
                                    ),
                                  )}
                                </select>
                              </label>
                            </div>

                            {/* Scenario-linked Recommended Symbol Quick Picks */}
                            <div className="mt-2.5 border-t border-stone-200/70 pt-2.5">
                              <p className="text-[10px] font-medium text-stone-500">
                                Senaryoya göre önerilen semboller:
                              </p>
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {recommendedProps.map((rec) => {
                                  const isActiveProp =
                                    activeCard.plan.prop === rec.prop;
                                  return (
                                    <button
                                      key={rec.prop}
                                      type="button"
                                      title={rec.reason}
                                      onClick={() =>
                                        handleUpdateSingleSceneVisual(editTarget, {
                                          prop: rec.prop,
                                        })
                                      }
                                      className={`rounded-md border px-2 py-1 text-[11px] transition-colors cursor-pointer ${
                                        isActiveProp
                                          ? 'border-amber-700 bg-amber-100 font-semibold text-amber-950'
                                          : 'border-stone-200 bg-white text-stone-700 hover:border-amber-700/70'
                                      }`}
                                    >
                                      {rec.label}
                                      <span className="ml-1 text-[10px] text-stone-400">
                                        · {rec.reason}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-4">
                      <button
                        type="button"
                        onClick={() => setWizardStep(1)}
                        className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                      >
                        Geri
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          stopTonePreview();
                          setWizardStep(3);
                        }}
                        className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <span>Hook'u Onayla</span>
                        <ArrowRight className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}

                {wizardStep === 3 && (
                  <div className="space-y-5">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-stone-900">
                            Soru 3: Videoyu hangi seslendirmeci okusun?
                          </p>
                          <p className="text-[11px] text-stone-500">
                            Videonun ruhuna en uygun sesi seç; “Seslendirmeni Dinle” seçtiğin sesin örnek cümlesini okur.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            data-testid="step3-tts-quota"
                            title={`Kalan: ${ttsQuota.remainingToday} / Kullanılan: ${ttsQuota.usedToday} (Günlük ${ttsQuota.dailyLimit} hak)`}
                            className={`inline-flex items-center rounded-lg border px-2.5 py-1.5 font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                              ttsQuota.isExhausted
                                ? 'border-amber-700/50 bg-amber-100/80 text-amber-950'
                                : ttsQuota.remainingToday <= 3
                                  ? 'border-amber-600/40 bg-amber-50 text-amber-900'
                                  : 'border-stone-300 bg-white text-stone-800'
                            }`}
                          >
                            {formatRemainingQuota(ttsQuota.remainingToday)}
                          </span>
                          <button
                            type="button"
                            disabled={
                              previewLoadingMode !== 'none' || isCheckingQuota
                            }
                            onClick={() =>
                              void handleToggleVoiceSamplePreview('narrator')
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-[#FAF7F0] px-3 py-1.5 text-xs font-medium text-stone-800 hover:border-amber-700 hover:bg-amber-50 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {previewLoadingMode === 'narrator' ||
                            isCheckingQuota ? (
                              <>
                                <RefreshCw className="h-3.5 w-3.5 animate-spin text-amber-800" />
                                <span>
                                  {isCheckingQuota
                                    ? 'Kota Kontrol Ediliyor...'
                                    : 'Ses Hazırlanıyor...'}
                                </span>
                              </>
                            ) : previewPlayingMode === 'narrator' ? (
                              <>
                                <Pause className="h-3.5 w-3.5 text-amber-800" />
                                <span>Sesi Durdur</span>
                              </>
                            ) : (
                              <>
                                <Mic className="h-3.5 w-3.5 text-amber-800" />
                                <span>Seslendirmeni Dinle</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {renderPreVoiceoverQuotaCard('step3-top')}

                      {ttsQuota.isExhausted &&
                        selectedPreset.engineMode !== 'neural_free' &&
                        selectedPreset.engineMode !== 'elevenlabs' &&
                        pendingQuotaConfirm?.anchor !== 'step3-top' && (
                          <div
                            data-testid="step3-quota-exhausted-banner"
                            className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-700/40 bg-amber-50 px-3 py-2 text-[11px] text-amber-950"
                          >
                            <span>
                              <strong>
                                {formatRemainingQuota(ttsQuota.remainingToday)}
                              </strong>{' '}
                              — Günlük Gemini 3.1 kotası doldu
                              {formatQuotaResetCountdownTr(ttsQuota.resetAtIso)
                                ? ` (yenilenme: ~${formatQuotaResetCountdownTr(ttsQuota.resetAtIso)})`
                                : ''}
                              . Kotasız sesle hemen devam edebilirsiniz.
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                const freePreset =
                                  getMatchingFreeNarratorPreset(selectedPreset);
                                setSelectedPreset(freePreset);
                                setPendingQuotaConfirm(null);
                                stopTonePreview();
                              }}
                              className="rounded-lg bg-[#221F1C] px-2.5 py-1 text-[11px] font-medium text-[#F5F0E6] hover:bg-[#3D3832] cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Kotasız Sese Geç (0 Kota)
                            </button>
                          </div>
                        )}

                      <div
                        data-testid="topic-preview-quote"
                        className="mt-2 rounded-lg border border-stone-200/80 bg-[#FAF7F0] px-3 py-2 text-[11px] text-stone-600"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-stone-800">
                            Dinlenecek Örnek Cümle:
                          </span>
                          <span className="text-[10px] text-stone-500">
                            {selectedPreset.engineMode === 'neural_free'
                              ? 'Kotasız ses · 0 kota harcar'
                              : selectedPreset.engineMode === 'elevenlabs'
                                ? `ElevenLabs · ilk dinleyiş ~${estimateElevenLabsCredits([activePreviewSample.text])} kredi, sonra kayıtlı${
                                    elevenLabsStatus?.remaining != null
                                      ? ` · Kalan kredi: ${formatElevenLabsCredits(elevenLabsStatus.remaining)}`
                                      : ''
                                  }`
                                : 'Her sesin ilk dinlenişi 1 kota harcar · sonra kalıcı olarak kayıtlı, tekrar harcamaz'}
                          </span>
                        </div>
                        <p className="mt-1 italic text-stone-700">
                          “{activePreviewSample.text}”
                        </p>
                      </div>

                      <p className="mt-2 text-[11px] leading-relaxed text-stone-500">
                        Aşağıdan yalnızca <strong className="font-medium text-stone-700">tek bir seslendirici</strong> seçin.{' '}
                        İlk 6 ses <span className="font-medium text-stone-800">Gemini 3.1 Studio</span> gerçek insan sesleridir (her biri farklı ses aktörüdür); <span className="font-medium text-indigo-900">ElevenLabs</span> sesleri Gemini kotası değil, aylık ElevenLabs kredisi harcar ve bitiş fısıltısını kendileri yapar; alttaki <span className="font-medium text-amber-900">Kotasız</span> Giuseppe hiç kota harcamaz ve Türkçeyi hafif aksanla okur.
                      </p>

                      {activeVoiceEngineInfo && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-stone-200/80 bg-[#FAF7F0] px-3 py-1.5 text-[11px]">
                          <span className="font-mono font-medium text-amber-900">
                            Aktif Ses: {activeVoiceEngineInfo.label}
                          </span>
                          {activeVoiceEngineInfo.fallbackUsed && (
                            <span className="text-stone-500">
                              · Gemini günlük kotası dolu olduğu için Doğal Türkçe Neural yedeği devrede
                            </span>
                          )}
                        </div>
                      )}

                      <div
                        role="radiogroup"
                        aria-label="Seslendirmeci seçimi"
                        className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                      >
                        {NARRATOR_PRESETS.map((preset) => {
                          const active = selectedPreset.id === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              role="radio"
                              aria-checked={active}
                              onClick={() => {
                                const changed = selectedPreset.id !== preset.id;
                                setSelectedPreset(preset);
                                setPendingQuotaConfirm(null);
                                stopTonePreview();
                                setTonePreviewError(null);
                                void refreshTtsQuota();
                                if (changed) {
                                  clearPendingSceneEditTimers();
                                  setActiveVoiceEngineInfo(null);
                                  if (
                                    preset.id === 'charon' &&
                                    matchesDefaultKintsugiVoiceovers(scenes)
                                  ) {
                                    setSceneAudios(DEFAULT_SCENE_AUDIOS);
                                    setVoicedSceneTexts(
                                      Object.fromEntries(
                                        DEFAULT_KINTSUGI_SCENES.map((s) => [
                                          s.id,
                                          s.voiceover.trim(),
                                        ]),
                                      ),
                                    );
                                  } else {
                                    setSceneAudios({});
                                    setVoicedSceneTexts({});
                                  }
                                }
                              }}
                              className={`flex flex-col rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                                active
                                  ? 'border-amber-700 bg-amber-50/80 text-stone-950'
                                  : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold">
                                  {preset.label}
                                </span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <span
                                    className={`text-[10px] font-mono ${
                                      preset.engineMode === 'neural_free'
                                        ? 'font-semibold text-emerald-800'
                                        : preset.engineMode === 'elevenlabs'
                                          ? 'font-semibold text-indigo-800'
                                          : 'text-amber-800'
                                    }`}
                                  >
                                    {preset.toneTag}
                                  </span>
                                  {active && (
                                    <Check className="h-3.5 w-3.5 text-amber-800" />
                                  )}
                                </div>
                              </div>
                              <span className="mt-1 text-[11px] leading-relaxed text-stone-500">
                                {preset.description}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Custom Voice Recording / Upload & Style Profiling */}
                      <div
                        className={`mt-3 rounded-xl border p-3.5 transition-colors ${
                          customVoicePreset &&
                          selectedPreset.id === customVoicePreset.id
                            ? 'border-amber-700 bg-amber-50/70'
                            : 'border-stone-200 bg-[#FAF7F0]'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs font-semibold text-stone-900">
                              Kendi Sesini Ekle veya Kaydet (Ses Tarzı Klonlama)
                            </p>
                            <p className="mt-0.5 text-[11px] text-stone-500">
                              Sesinin ton, hız ve vurgu profilini çıkarıp aynı üslupta
                              okuyan özel bir erkek anlatıcı oluşturur.
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {isRecordingVoice ? (
                              <button
                                type="button"
                                onClick={handleStopRecording}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <Square className="h-3 w-3 fill-current" />
                                <span>Durdur ({recordingSec} sn)</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isAnalyzingCustomVoice}
                                onClick={() => void handleStartRecording()}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:border-amber-700 hover:bg-amber-50 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <Mic className="h-3.5 w-3.5 text-amber-800" />
                                <span>Mikrofonla Kaydet</span>
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={isRecordingVoice || isAnalyzingCustomVoice}
                              onClick={() => fileInputRef.current?.click()}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:border-amber-700 hover:bg-amber-50 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Upload className="h-3.5 w-3.5 text-stone-700" />
                              <span>Ses Dosyası Yükle</span>
                            </button>
                          </div>
                        </div>

                        {isAnalyzingCustomVoice && (
                          <p className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-amber-800">
                            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                            <span>
                              Ses tonu, hız ve vurgular analiz ediliyor...
                            </span>
                          </p>
                        )}

                        {customVoiceAudioUrl && !isAnalyzingCustomVoice && (
                          <div className="mt-3 flex flex-col gap-2 rounded-lg border border-stone-200 bg-white p-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-stone-900">
                                {customVoicePreset
                                  ? customVoicePreset.label
                                  : 'Yüklenen / Kaydedilen Ses Hazır'}
                              </span>
                              {customVoicePreset && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedPreset(customVoicePreset);
                                    stopTonePreview();
                                  }}
                                  className="rounded-md border border-stone-300 bg-white px-2.5 py-1 text-[11px] font-medium text-stone-800 hover:bg-stone-50 cursor-pointer"
                                >
                                  Bu Profili Seç
                                </button>
                              )}
                            </div>
                            <audio
                              controls
                              src={customVoiceAudioUrl}
                              className="h-8 w-full"
                            />
                          </div>
                        )}

                        {customVoiceError && (
                          <p className="mt-2 text-xs text-amber-900">
                            {customVoiceError}
                          </p>
                        )}
                      </div>

                      {/* Final Punchline Quiet Whisper Mode */}
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#B8893A]/40 bg-[#F5F0E6]/70 px-3.5 py-3">
                        <div className="max-w-xl">
                          <p className="text-xs font-semibold text-[#221F1C]">
                            Vurucu Sessiz Bitiş (Son Cümle Fısıltı Etkisi)
                          </p>
                          <p className="mt-0.5 text-[11px] leading-relaxed text-[#3D3832]">
                            Son sahneyi (5. sahne) tek nefeste doğal akışla okur ve en sondaki kapanış ifadesini (ör. “yok olmaktır o”) kesintisiz, yapay olmayan yumuşak bir fısıltıya geçirir; arka plan müziği kısılmadan akmaya devam eder.
                          </p>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={whisperFinalScene}
                          onClick={() => {
                            const next = !whisperFinalScene;
                            setWhisperFinalScene(next);
                            const lastId = scenes[scenes.length - 1]?.id;
                            if (lastId !== undefined) {
                              setSceneAudios((prev) => {
                                if (!prev[lastId]) return prev;
                                const copy = {...prev};
                                delete copy[lastId];
                                return copy;
                              });
                              setVoicedSceneTexts((prev) => {
                                if (!prev[lastId]) return prev;
                                const copy = {...prev};
                                delete copy[lastId];
                                return copy;
                              });
                            }
                          }}
                          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer shrink-0 ${
                            whisperFinalScene
                              ? 'border-[#B8893A] bg-[#221F1C] text-[#F5F0E6]'
                              : 'border-stone-300 bg-white text-[#3D3832] hover:bg-stone-50'
                          }`}
                        >
                          <span>{whisperFinalScene ? 'Açık (Önerilen)' : 'Kapalı'}</span>
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-stone-900">
                            Soru 4: Arka planda hangi telifsiz ses / müzik çalsın?
                          </p>
                          <p className="text-[11px] text-stone-500">
                            Jakuzi “Koca Bir Saçmalık” 135 BPM coldwave altyapısı, {onlineMusicTotalCount.toLocaleString('tr-TR')}+ gerçek stüdyo kaydı içeren online kütüphane (patlama noktasından otomatik başlar) veya kendi MP3 dosyan.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => customMusicInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-[11px] font-medium text-stone-800 hover:border-amber-700 hover:bg-amber-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Upload className="h-3 w-3 text-amber-800" />
                            <span>Kendi MP3 / WAV Ekle</span>
                          </button>
                          <button
                            type="button"
                            disabled={!musicEnabled}
                            onClick={handleToggleMusicPreview}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-[#FAF7F0] px-3 py-1.5 text-xs font-medium text-stone-800 hover:border-stone-900 hover:bg-stone-100 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            {musicPreviewPlaying ? (
                              <>
                                <Pause className="h-3.5 w-3.5 text-stone-900" />
                                <span>Müziği Durdur</span>
                              </>
                            ) : (
                              <>
                                <Music className="h-3.5 w-3.5 text-stone-900" />
                                <span>
                                  {musicEnabled ? 'Müziği Dinle' : 'Müziksiz Seçili'}
                                </span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Pinned Signature Card: Jakuzi — Koca Bir Saçmalık Tarzı (135 BPM Coldwave) */}
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <button
                          type="button"
                          onClick={() => {
                            setDetectedMusicPeakSec(null);
                            handleSelectGenre('darkwave');
                            if (previewPlayingMode === 'combo') {
                              stopTonePreview();
                            }
                          }}
                          className={`sm:col-span-2 flex flex-col justify-between rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                            musicEnabled &&
                            !selectedOnlineTrack &&
                            !customMusicTrack &&
                            musicGenre === 'darkwave'
                              ? 'border-stone-900 bg-stone-900 text-stone-50'
                              : 'border-stone-300 bg-[#FAF7F0] text-stone-900 hover:border-stone-900'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold">
                              Jakuzi — Koca Bir Saçmalık Tarzı (Darkwave)
                            </span>
                            <span
                              className={`text-[10px] font-mono ${
                                musicEnabled &&
                                !selectedOnlineTrack &&
                                !customMusicTrack &&
                                musicGenre === 'darkwave'
                                  ? 'text-amber-300'
                                  : 'text-amber-800'
                              }`}
                            >
                              135 BPM · Bb–C–Am / Gm
                            </span>
                          </div>
                          <span
                            className={`mt-1 text-[11px] leading-relaxed ${
                              musicEnabled &&
                              !selectedOnlineTrack &&
                              !customMusicTrack &&
                              musicGenre === 'darkwave'
                                ? 'text-stone-300'
                                : 'text-stone-600'
                            }`}
                          >
                            Düz 8’lik post-punk analog bas, kaset doygunluklu Juno-106 akorları, orta register coldwave synth melodisi ve LinnDrum gated davulları.
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setDetectedMusicPeakSec(null);
                            handleSelectGenre('none');
                          }}
                          className={`flex flex-col justify-between rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                            !musicEnabled
                              ? 'border-stone-900 bg-stone-100 text-stone-950'
                              : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold">Müziksiz</span>
                            {!musicEnabled && (
                              <Check className="h-3.5 w-3.5 text-stone-900" />
                            )}
                          </div>
                          <span className="mt-1 text-[11px] leading-relaxed text-stone-500">
                            Yalnızca anlatıcı dış sesi ve sessizlik.
                          </span>
                        </button>
                      </div>

                      {customMusicTrack && (
                        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-amber-700 bg-amber-50/80 px-3.5 py-2.5 text-xs text-stone-900">
                          <div className="min-w-0">
                            <span className="font-semibold">Yüklenen Özel Müzik Aktif: </span>
                            <span className="truncate">{customMusicTrack.name}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleSelectGenre('darkwave')}
                            className="text-[11px] font-medium text-amber-900 underline cursor-pointer shrink-0"
                          >
                            Kaldır
                          </button>
                        </div>
                      )}

                      {/* Live Online Royalty-Free Popular Reels Music Catalog */}
                      <div className="mt-3 rounded-xl border border-stone-200 bg-[#FAF7F0] p-3.5">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-semibold text-stone-900">
                              Online Popüler Telifsiz Müzikler (Gerçek Stüdyo Kayıtları · CC-BY 4.0)
                            </p>
                            <p className="text-[11px] text-stone-500">
                              Parçalar yavaş giriş yerine otomatik algılanan patlama (hit) noktasından başlar; canlı önizleme, Outro yükselişi ve 1080p MP4 videoya bu noktadan işlenir.
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              aria-pressed={startMusicAtPeak}
                              onClick={() => setStartMusicAtPeak((prev) => !prev)}
                              className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                startMusicAtPeak
                                  ? 'border-amber-700 bg-amber-100 text-amber-950'
                                  : 'border-stone-300 bg-white text-stone-600 hover:border-stone-500'
                              }`}
                            >
                              Patlama Noktasından Başlat: {startMusicAtPeak ? 'Açık' : 'Kapalı'}
                            </button>
                            {startMusicAtPeak &&
                              activeExternalMusicUrl &&
                              detectedMusicPeakSec !== null && (
                                <span className="font-mono text-[10px] text-amber-900 whitespace-nowrap">
                                  Hit: {Math.floor(detectedMusicPeakSec / 60)}:
                                  {String(Math.floor(detectedMusicPeakSec % 60)).padStart(2, '0')}
                                </span>
                              )}
                          </div>
                        </div>

                        {/* Search + Category Filters */}
                        <div className="mt-2.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                          <div className="relative flex-1">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
                            <input
                              type="search"
                              value={onlineMusicQuery}
                              onChange={(e) => setOnlineMusicQuery(e.target.value)}
                              placeholder="Online müzik ara (ör. piyano, karanlık, sinematik, caz, synth)..."
                              aria-label="Online telifsiz müzik ara"
                              className="w-full rounded-lg border border-stone-300 bg-white py-1.5 pl-8 pr-3 text-xs text-stone-900 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none"
                            />
                          </div>
                          {isLoadingOnlineMusic && (
                            <span className="text-[11px] text-amber-800 whitespace-nowrap">
                              Aranıyor...
                            </span>
                          )}
                        </div>

                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {ONLINE_MUSIC_CATEGORIES.map((cat) => {
                            const activeCat = onlineMusicCategory === cat.id;
                            return (
                              <button
                                key={cat.id}
                                type="button"
                                onClick={() => setOnlineMusicCategory(cat.id)}
                                className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                                  activeCat
                                    ? 'border-stone-900 bg-stone-900 text-white'
                                    : 'border-stone-200 bg-white text-stone-600 hover:border-stone-400'
                                }`}
                              >
                                {cat.label}
                              </button>
                            );
                          })}
                        </div>

                        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {onlineMusicTracks.length === 0 ? (
                            <p className="col-span-full py-4 text-center text-xs text-stone-500">
                              Bu aramayla eşleşen parça bulunamadı. Farklı bir kelime deneyin (ör. piyano, synth, caz).
                            </p>
                          ) : (
                            onlineMusicTracks.map((track) => {
                              const isSelected =
                                musicEnabled &&
                                !customMusicTrack &&
                                selectedOnlineTrack?.id === track.id;
                              return (
                                <div
                                  key={track.id}
                                  className={`flex items-start justify-between gap-2 rounded-lg border p-2.5 transition-colors ${
                                    isSelected
                                      ? 'border-amber-700 bg-amber-50/90 text-stone-950'
                                      : 'border-stone-200 bg-white text-stone-800 hover:border-stone-300'
                                  }`}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleSelectOnlineTrack(track)}
                                    className="min-w-0 flex-1 text-left cursor-pointer"
                                  >
                                    <div className="flex items-center gap-1.5">
                                      <span className="truncate text-xs font-semibold text-stone-950">
                                        {track.title}
                                      </span>
                                      <span
                                        className="font-mono text-[10px] text-stone-400 shrink-0"
                                        title={`Parçanın tamamı ${track.durationLabel}; videoda en vurucu ${MUSIC_CLIP_DURATION_SEC} saniyesi kullanılır`}
                                      >
                                        {MUSIC_CLIP_DURATION_SEC} sn
                                      </span>
                                    </div>
                                    <p className="mt-0.5 truncate text-[11px] text-stone-600">
                                      {track.subtitle}
                                    </p>
                                    <p className="mt-0.5 truncate text-[10px] text-stone-400">
                                      {track.instruments} · {track.artist}
                                    </p>
                                  </button>

                                  <button
                                    type="button"
                                    aria-label={`${track.title} parçasını dinle`}
                                    onClick={() => {
                                      if (isSelected && musicPreviewPlaying) {
                                        setMusicPreviewPlaying(false);
                                      } else {
                                        ensureAudioContext();
                                        stopTonePreview();
                                        handleSelectOnlineTrack(track);
                                        setMusicPreviewPlaying(true);
                                      }
                                    }}
                                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
                                      isSelected && musicPreviewPlaying
                                        ? 'border-stone-900 bg-stone-900 text-white'
                                        : 'border-stone-200 bg-[#FAF7F0] text-stone-700 hover:border-amber-700'
                                    }`}
                                  >
                                    {isSelected && musicPreviewPlaying ? (
                                      <>
                                        <Pause className="h-3 w-3" />
                                        <span>Durdur</span>
                                      </>
                                    ) : (
                                      <>
                                        <Play className="h-3 w-3" />
                                        <span>Dinle</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-stone-200/90 bg-[#FAF7F0] px-4 py-3 text-xs text-stone-600">
                      <span className="font-medium text-stone-900">
                        Aktif kombinasyon:
                      </span>{' '}
                      {selectedPreset.label} ({selectedPreset.toneTag}) ·{' '}
                      {activeMusicLabel}
                    </div>

                    {tonePreviewError && (
                      <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 space-y-2">
                        <p>{tonePreviewError}</p>
                        <button
                          type="button"
                          onClick={() => {
                            playBrowserSpeechPreview(
                              activePreviewSample.text,
                              'combo',
                            );
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700/40 bg-white px-3 py-1.5 text-xs font-medium text-stone-900 hover:bg-amber-50 cursor-pointer"
                        >
                          <Volume2 className="h-3.5 w-3.5 text-amber-800" />
                          <span>Tarayıcı Sesiyle Dinle (Kota Dışı)</span>
                        </button>
                      </div>
                    )}

                    {(buildError || scriptError) && (
                      <div
                        data-testid="build-error"
                        className="flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800"
                      >
                        {buildError && <span>{buildError}</span>}
                        {scriptError && <span className="font-medium">{scriptError}</span>}
                        {scriptError && (
                          <button
                            type="button"
                            onClick={() => setWizardStep(1)}
                            className="self-start rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-800 hover:bg-red-100 cursor-pointer"
                          >
                            1. Adıma Dön: Senaryo & Kurgu
                          </button>
                        )}
                      </div>
                    )}

                    {buildStatus && (
                      <p className="text-xs font-medium text-amber-800">
                        {buildStatus}
                      </p>
                    )}

                    {renderPreVoiceoverQuotaCard('step3-bottom')}

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 pt-4">
                      <button
                        type="button"
                        onClick={() => {
                          stopTonePreview();
                          setMusicPreviewPlaying(false);
                          setWizardStep(2);
                        }}
                        className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                      >
                        Geri
                      </button>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          data-testid="step3-bottom-tts-quota"
                          title={`Kalan: ${ttsQuota.remainingToday} / Kullanılan: ${ttsQuota.usedToday} (Günlük ${ttsQuota.dailyLimit} hak)`}
                          className={`inline-flex items-center rounded-lg border px-2.5 py-2 font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                            ttsQuota.isExhausted
                              ? 'border-amber-700/50 bg-amber-100/80 text-amber-950'
                              : ttsQuota.remainingToday <= 3
                                ? 'border-amber-600/40 bg-amber-50 text-amber-900'
                                : 'border-stone-300 bg-white text-stone-800'
                          }`}
                        >
                          {renderQuotaLines()}
                        </span>

                        <button
                          type="button"
                          disabled={
                            previewLoadingMode !== 'none' || isCheckingQuota
                          }
                          onClick={() =>
                            void handleToggleVoiceSamplePreview('combo')
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-xs font-medium text-stone-900 hover:border-amber-700 hover:bg-amber-50 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {previewLoadingMode === 'combo' ? (
                            <>
                              <RefreshCw className="h-3.5 w-3.5 animate-spin text-amber-800" />
                              <span>Kombinasyon Hazırlanıyor...</span>
                            </>
                          ) : previewPlayingMode === 'combo' ? (
                            <>
                              <Pause className="h-3.5 w-3.5 text-amber-800" />
                              <span>Durdur</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3.5 w-3.5 text-amber-800" />
                              <span>Sesi Dinle</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={isBuildingVideo || isCheckingQuota}
                          onClick={() => void handleBuildNewVideo()}
                          className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Film className="h-4 w-4" />
                          <span>
                            {isBuildingVideo
                              ? 'Video Hazırlanıyor...'
                              : isCheckingQuota
                                ? 'Kota Kontrol Ediliyor...'
                                : 'Videoyu & Postu Oluştur'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {wizardStep === 4 && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-stone-900">
                          Video Motoru Çıktısı Hazır
                        </p>
                        <p className="mt-0.5 text-xs text-stone-600">
                          {videoTitle} · {activePalette.label} ({activePalette.accentName}) ·{' '}
                          {voiceEnabled ? selectedPreset.label : 'Dış Ses Kapalı'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setWizardStep(1)}
                        className="rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-800 hover:bg-stone-50 cursor-pointer"
                      >
                        Yeni Konu Başlat
                      </button>
                    </div>

                    {buildError && (
                      <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                        {buildError}
                      </div>
                    )}

                    {voiceError && (
                      <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2.5">
                        <p>{voiceError}</p>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setVoiceError(null);
                              void generateVoiceForScenes(
                                scenes,
                                selectedPreset,
                                false,
                              );
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 cursor-pointer"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Seslendirmeyi Tekrar Dene</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const fullSpeech = scenes
                                .map((s) => s.voiceover)
                                .join(' ');
                              playBrowserSpeechPreview(fullSpeech, 'narrator');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700/40 bg-white px-3 py-1.5 text-xs font-medium text-stone-900 hover:bg-amber-100 cursor-pointer"
                          >
                            <Mic className="h-3.5 w-3.5 text-amber-800" />
                            <span>Tarayıcı Sesiyle Dinle</span>
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          openWorkspaceTab('preview');
                          if (!isPlaying) {
                            handleTogglePlay();
                          }
                        }}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#221F1C] px-4 py-2.5 text-sm font-medium text-[#F5F0E6] hover:bg-[#3D3832] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Play className="h-4 w-4 text-[#B8893A]" />
                        <span>9:16 Videoyu Oynat</span>
                      </button>

                      <button
                        type="button"
                        disabled={isExportingVideo}
                        onClick={handleExportVideo}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#B8893A] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#9E732C] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Download className="h-4 w-4" />
                        <span>
                          {isExportingVideo
                            ? `MP4 İşleniyor (%${exportProgress})`
                            : 'Videoyu İndir (.mp4 · 1080p)'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openWorkspaceTab('carousel')}
                        className="inline-flex items-center gap-2 rounded-lg border border-[#221F1C]/20 bg-white px-4 py-2.5 text-sm font-medium text-[#221F1C] hover:bg-[#F5F0E6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Images className="h-4 w-4 text-[#B8893A]" />
                        <span>
                          Kaydırmalı Post ({carouselSlides.length || 7} Slayt)
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Hero Visual Card (Syncs with selected dynamic scene on Step 2 or active final scene) */}
            <div className="lg:col-span-5">
              <div className="h-full overflow-hidden rounded-2xl border border-[#221F1C]/15 bg-[#F5F0E6] p-3">
                <div className="relative h-full min-h-[400px] overflow-hidden rounded-xl bg-[#F5F0E6]">
                  {wizardStep === 2 && activeStep2Card ? (
                    <>
                      <AnimatedSceneCanvas
                        scene={{
                          ...activeStep2Card.scene,
                          setting: activeStep2Card.plan.setting,
                          pose: activeStep2Card.plan.pose,
                          prop: activeStep2Card.plan.prop,
                          companion: activeStep2Card.plan.companion,
                          mood: activeStep2Card.plan.mood,
                        }}
                        category={category}
                        density="dynamic"
                        sceneIndex={activeStep2SceneIndex}
                        animate={true}
                        className="h-full w-full object-cover object-bottom"
                      />
                      <div className="pointer-events-none absolute inset-x-0 top-[14%] px-6">
                        <p className="mx-auto max-w-[20ch] text-center font-display text-lg sm:text-xl leading-snug font-semibold text-[#221F1C] drop-shadow-[0_1px_2px_rgba(245,240,230,0.9)]">
                          {activeStep2Card.scene.voiceover ||
                            activeStep2Card.scene.caption ||
                            topicHooks?.[hookStyle]?.caption ||
                            videoTitle}
                        </p>
                      </div>
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#221F1C]/85 via-[#221F1C]/35 to-transparent p-5 text-[#F5F0E6]">
                        <p className="text-xs text-[#D6A954]">
                          {activeStep2Card.scene.code} ·{' '}
                          {SCENE_SETTING_LABELS[activeStep2Card.plan.setting]} ·{' '}
                          {SCENE_PROP_LABELS[activeStep2Card.plan.prop] ??
                            activeStep2Card.plan.symbolLabel}
                          {activeStep2Card.plan.companion ? ' · 2 Figür' : ''}
                        </p>
                        <p className="mt-1 font-display text-base leading-snug">
                          {activeStep2Card.scene.title}
                        </p>
                      </div>
                    </>
                  ) : (
                    <>
                      <ReferenceImage
                        src={scenes[scenes.length - 1]?.image ?? scenes[0].image}
                        alt={`${videoTitle} final referans karesi`}
                        className="h-full w-full object-cover object-bottom"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#221F1C]/85 via-[#221F1C]/35 to-transparent p-5 text-[#F5F0E6]">
                        <p className="text-xs text-[#D6A954]">
                          @zamansiz.i · {activePalette.label}
                        </p>
                        <p className="mt-1 font-display text-xl leading-snug">
                          “{scenes[scenes.length - 1]?.voiceover || scenes[scenes.length - 1]?.caption}”
                        </p>
                        {scenes[scenes.length - 1]?.captionSecondary && (
                          <p className="mt-1 text-xs text-[#F5F0E6]/85">
                            {scenes[scenes.length - 1]?.captionSecondary}
                          </p>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Metrics Row Below Split */}
          <div className="mt-10 grid grid-cols-2 gap-6 border-y border-[#221F1C]/12 py-6 sm:grid-cols-4">
            <div>
              <p className="text-xs text-[#3D3832]">Aktif Konu</p>
              <p className="mt-1 truncate font-display text-lg font-semibold text-[#221F1C]">
                {videoTitle.split(':')[0]}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#3D3832]">Arka Plan Müziği</p>
              <p className="mt-1 truncate font-display text-lg font-semibold text-[#221F1C]">
                {musicEnabled
                  ? `${synthBpm} BPM · ${
                      MUSIC_GENRES.find((g) => g.id === musicGenre)?.label ??
                      musicGenre
                    }`
                  : 'Müziksiz'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#3D3832]">Anlatıcı Sesi</p>
              <p className="mt-1 truncate font-display text-lg font-semibold text-[#221F1C]">
                {!voiceEnabled
                  ? 'Dış Ses Kapalı'
                  : `${selectedPreset.label.split(' ')[0]} ${selectedPreset.label.split(' ')[1]}`}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#3D3832]">Seslendirme Durumu</p>
              <p className="mt-1 font-mono text-lg font-medium text-[#B8893A] tabular-nums">
                {isGeneratingVoice || isBuildingVideo
                  ? 'Üretiliyor...'
                  : !voiceEnabled
                    ? 'Dış Ses Kapalı'
                    : generatedCount === 0
                      ? 'Oynatınca Hazırlanır'
                      : `${generatedCount}/${scenes.length} Sahne Hazır`}
              </p>
            </div>
          </div>
        </section>
        )}

        {/* Storyboard & Audio Studio Tab */}
        {activeTab === 'scenes' && (
        <>
        <section id="sahneler" className="mx-auto max-w-6xl px-6 py-12">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-medium text-[#B8893A]">
                Bölüm 01 · Kare Kare Akış &amp; Düzenleme
              </p>
              <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#221F1C]">
                Referans Görseller ve Sahne Metinleri
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <span
                data-testid="scenes-tts-quota"
                title={`Kalan: ${ttsQuota.remainingToday} / Kullanılan: ${ttsQuota.usedToday} (Günlük ${ttsQuota.dailyLimit} hak)`}
                className={`inline-flex items-center rounded-lg border px-2.5 py-2 font-mono text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                  ttsQuota.isExhausted
                    ? 'border-amber-700/50 bg-amber-100/80 text-amber-950'
                    : ttsQuota.remainingToday <= 3
                      ? 'border-amber-600/40 bg-amber-50 text-amber-900'
                      : 'border-[#221F1C]/20 bg-white text-[#221F1C]'
                }`}
              >
                {renderQuotaLines()}
              </span>
              {(topicInput.trim() || videoTitle.trim()) && (
                <button
                  type="button"
                  disabled={isGeneratingScriptOnly}
                  onClick={() =>
                    void prepareScriptFromPage1(false, {forceNewAngle: true})
                  }
                  title="Aynı konu başlığı için tüm sahneleri farklı bir bakış açısıyla yeniden yaz"
                  className="inline-flex items-center gap-2 rounded-lg border border-[#B8893A]/50 bg-[#B8893A]/10 px-3.5 py-2 text-xs font-medium text-[#221F1C] hover:bg-[#B8893A]/20 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Sparkles
                    className={`h-3.5 w-3.5 text-[#B8893A] ${
                      isGeneratingScriptOnly ? 'animate-pulse' : ''
                    }`}
                  />
                  <span>
                    {isGeneratingScriptOnly
                      ? 'Yeniden Yazılıyor...'
                      : 'Farklı Açıdan Yeniden Yaz'}
                  </span>
                </button>
              )}
              <button
                type="button"
                disabled={isDownloadingBatch || scenes.length === 0}
                onClick={() => void handleDownloadAllSceneImagesZip()}
                className="inline-flex items-center gap-2 rounded-lg border border-[#221F1C]/20 bg-white px-4 py-2 text-xs font-medium text-[#221F1C] hover:border-[#B8893A] hover:bg-[#F5F0E6] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5 text-[#B8893A]" />
                <span>
                  {isDownloadingBatch
                    ? 'Paket Hazırlanıyor...'
                    : `Tüm Sahneleri İndir (.zip · ${scenes.length} Kare)`}
                </span>
              </button>
              <button
                type="button"
                disabled={
                  isGeneratingVoice ||
                  isCheckingQuota ||
                  (scenes.length > 0 && staleVoiceSceneIds.length === 0)
                }
                onClick={() => void handleTriggerScenesVoiceover()}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-medium disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  staleVoiceSceneIds.length > 0
                    ? 'bg-[#221F1C] text-[#F5F0E6] hover:bg-[#3D3832]'
                    : 'border border-[#221F1C]/20 bg-white text-[#221F1C] hover:bg-[#F5F0E6]'
                }`}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${isGeneratingVoice ? 'animate-spin' : ''}`}
                />
                <span>
                  {staleVoiceSceneIds.length > 0
                    ? `Değişen Sahneleri Seslendir (${staleVoiceSceneIds.length})`
                    : 'Tüm Sesler Güncel'}
                </span>
              </button>
            </div>
          </div>
          {renderPreVoiceoverQuotaCard('scenes')}
          {batchDownloadNote && (
            <div className="mt-4 rounded-xl border border-[#B8893A]/40 bg-[#B8893A]/10 px-4 py-2.5 text-xs font-medium text-[#221F1C]">
              {batchDownloadNote}
            </div>
          )}
          {scriptError && (
            <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
              {scriptError}
            </div>
          )}

          <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {scenes.map((scene, index) => {
              const sceneAudio = sceneAudios[scene.id];
              const isSceneUpdating = Boolean(regeneratingSceneIds[scene.id]);
              const isSceneStale = staleVoiceSceneIds.includes(scene.id);
              return (
                <article
                  key={scene.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white/75"
                >
                  <div
                    className={`relative aspect-[9/16] w-full overflow-hidden ${
                      isDarkVisualDensity(visualDensity) &&
                      !scene.image.startsWith('/src/assets/images/')
                        ? 'bg-[#141312]'
                        : 'bg-[#F5EFE2]'
                    }`}
                  >
                    <ReferenceImage
                      src={scene.image}
                      alt={`${scene.code} — ${scene.title}`}
                      className="h-full w-full object-cover"
                    />
                    {showCaptions && (
                      <div className="pointer-events-none absolute inset-x-0 top-[13%] px-5 text-center">
                        <p
                          className={`mx-auto max-w-[20ch] font-display text-lg leading-snug font-semibold ${
                            isDarkVisualDensity(visualDensity) &&
                            !scene.image.startsWith('/src/assets/images/')
                              ? 'text-[#FAF7F0] drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]'
                              : 'text-stone-900 drop-shadow-[0_1px_2px_rgba(255,255,255,0.9)]'
                          }`}
                        >
                          {scene.caption}
                        </p>
                        {scene.captionSecondary && (
                          <p
                            className={`mx-auto mt-1.5 max-w-[26ch] text-xs leading-snug font-medium ${
                              isDarkVisualDensity(visualDensity) &&
                              !scene.image.startsWith('/src/assets/images/')
                                ? 'text-stone-300'
                                : 'text-stone-600'
                            }`}
                          >
                            {scene.captionSecondary}
                          </p>
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setLightboxScene(scene)}
                      aria-label={`${scene.code} görselini büyüt`}
                      className="absolute right-3 bottom-3 inline-flex h-10 w-10 items-center justify-center rounded-lg border border-stone-200/80 bg-[#FAF7F0]/90 text-stone-800 hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900 transition-colors cursor-pointer"
                    >
                      <Maximize2 className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-stone-500">
                        <span className="font-mono tabular-nums">{scene.code}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{scene.timecode}</span>
                        <span aria-hidden="true">·</span>
                        <span>{scene.moodColor}</span>
                      </div>

                      <h3 className="mt-2 font-display text-lg font-semibold text-stone-900">
                        {scene.title}
                      </h3>

                      <div className="mt-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#3D3832]">
                            Ekran Yazısı &amp; Dış Ses (Senkron)
                          </span>
                          <button
                            type="button"
                            disabled={
                              Boolean(rewritingSceneIds[scene.id]) ||
                              isGeneratingScriptOnly
                            }
                            onClick={() =>
                              void handleRegenerateSingleSceneText(scene.id)
                            }
                            title="Diğer sahneleri bozmadan sadece bu sahneyi yeniden yaz"
                            className="inline-flex items-center gap-1 rounded-md border border-[#B8893A]/45 bg-[#FAF7F0] px-2 py-0.5 text-[11px] font-medium text-[#221F1C] hover:border-[#B8893A] hover:bg-white disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          >
                            <Sparkles
                              className={`h-3 w-3 text-[#B8893A] ${
                                rewritingSceneIds[scene.id]
                                  ? 'animate-pulse'
                                  : ''
                              }`}
                            />
                            <span>
                              {rewritingSceneIds[scene.id]
                                ? 'Yeniden Yazılıyor...'
                                : 'Bu Sahneyi Yeniden Yaz'}
                            </span>
                          </button>
                        </div>
                        <label className="block">
                          <span className="sr-only">
                            Ekran Yazısı ve Dış Ses (Senkron)
                          </span>
                          <textarea
                            rows={3}
                            aria-label={`${scene.code} senkron ekran yazısı ve dış ses metni`}
                            value={scene.voiceover || scene.caption}
                            onChange={(e) =>
                              updateSceneField(scene.id, 'voiceover', e.target.value)
                            }
                            className="w-full rounded-lg border border-[#221F1C]/15 bg-[#F5F0E6] px-2.5 py-1.5 text-xs leading-relaxed text-[#221F1C] focus:border-[#B8893A] focus:outline-none"
                          />
                        </label>
                        {(languageMode === 'bilingual' ||
                          scene.captionSecondary) && (
                          <input
                            type="text"
                            aria-label={`${scene.code} İngilizce alt yazı`}
                            placeholder="İngilizce alt satır (çift dilli altyazı)"
                            value={scene.captionSecondary ?? ''}
                            onChange={(e) =>
                              updateSceneField(
                                scene.id,
                                'captionSecondary',
                                e.target.value,
                              )
                            }
                            className="w-full rounded-lg border border-[#221F1C]/15 bg-[#F5F0E6] px-2.5 py-1.5 text-[11px] text-[#3D3832] focus:border-[#B8893A] focus:outline-none"
                          />
                        )}
                      </div>

                      {(isSceneUpdating || isSceneStale) && (
                        <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-2.5 py-1.5 text-[11px] text-amber-900">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <RefreshCw
                              className={`h-3 w-3 text-amber-700 ${isSceneUpdating ? 'animate-spin' : ''}`}
                            />
                            {isSceneUpdating
                              ? 'Yeni metin seslendiriliyor...'
                              : 'Metin değişti · Ses güncelleniyor'}
                          </span>
                          {!isSceneUpdating && (
                            <button
                              type="button"
                              onClick={() =>
                                void regenerateSingleSceneVoice(
                                  scene.id,
                                  undefined,
                                  {forceRefresh: true},
                                )
                              }
                              className="font-semibold text-amber-950 underline underline-offset-2 hover:text-stone-900 cursor-pointer"
                            >
                              Şimdi Güncelle
                            </button>
                          )}
                        </div>
                      )}

                      {sceneAudio && (
                        <div className="mt-3">
                          <audio
                            key={sceneAudio}
                            controls
                            src={sceneAudio}
                            className="h-9 w-full"
                          />
                        </div>
                      )}

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isSceneUpdating || !scene.voiceover.trim()}
                            onClick={() =>
                              void regenerateSingleSceneVoice(
                                scene.id,
                                undefined,
                                {forceRefresh: true},
                              )
                            }
                            aria-label={`${scene.code} sesini güncelle`}
                            className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-[#FAF7F0] px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:border-amber-700 hover:text-stone-950 disabled:opacity-50 cursor-pointer"
                          >
                            <RefreshCw
                              className={`h-3 w-3 text-amber-800 ${isSceneUpdating ? 'animate-spin' : ''}`}
                            />
                            <span>
                              {isSceneUpdating
                                ? 'Güncelleniyor...'
                                : 'Sesi Güncelle'}
                            </span>
                          </button>

                          <label className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 bg-[#FAF7F0] px-2.5 py-1 text-[11px] font-medium text-stone-700 hover:border-amber-700 hover:text-stone-950 cursor-pointer">
                            <Upload className="h-3 w-3 text-amber-800" />
                            <span>
                              {sceneAudio ? 'Ses Yükle' : 'Sahneye Ses Ekle'}
                            </span>
                            <input
                              type="file"
                              accept="audio/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  const url = URL.createObjectURL(file);
                                  setSceneAudios((prev) => ({
                                    ...prev,
                                    [scene.id]: url,
                                  }));
                                  setVoicedSceneTexts((prev) => ({
                                    ...prev,
                                    [scene.id]: scene.voiceover.trim(),
                                  }));
                                  setVoiceEnabled(true);
                                  setVoiceError(null);
                                }
                                e.target.value = '';
                              }}
                            />
                          </label>
                        </div>

                        {sceneAudio && (
                          <button
                            type="button"
                            onClick={() => {
                              setSceneAudios((prev) => {
                                const next = {...prev};
                                delete next[scene.id];
                                return next;
                              });
                              setVoicedSceneTexts((prev) => {
                                const next = {...prev};
                                delete next[scene.id];
                                return next;
                              });
                            }}
                            className="text-[11px] text-stone-400 hover:text-red-700 cursor-pointer"
                          >
                            Sesi Kaldır
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#221F1C]/12 pt-4">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewPhase('scene');
                          setActiveSceneIndex(index);
                          setIsPlaying(false);
                          openWorkspaceTab('preview');
                        }}
                        className="text-xs font-medium text-[#B8893A] hover:text-[#221F1C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Önizlemede Aç
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(scene.voiceover, `scene-${scene.id}`)
                          }
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#221F1C]/15 bg-white px-2.5 py-1.5 text-xs font-medium text-[#221F1C] hover:bg-[#F5F0E6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {copiedId === `scene-${scene.id}` ? (
                            <>
                              <Check className="h-3 w-3 text-[#B8893A]" />
                              <span>Kopyalandı</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              <span>Metin</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadSingleSceneImage(scene)}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#221F1C] px-2.5 py-1.5 text-xs font-medium text-[#F5F0E6] hover:bg-[#3D3832] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Download className="h-3 w-3 text-[#B8893A]" />
                          <span>İndir</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Fine-Tuning Mixer & Sound Controls */}
        <section
          id="ses-studyo"
          className="border-t border-stone-200 bg-white/60 py-14"
        >
          <div className="mx-auto max-w-6xl px-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-medium text-amber-800">
                  Bölüm 02 · Ses ve Altyapı İnce Ayar
                </p>
                <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight text-stone-950">
                  Dış Ses ve Müzik Mikseri
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMusicEnabled(true);
                  setMusicGenre('darkwave');
                  setMusicVolume(0.2);
                  setSynthBpm(135);
                  setSynthCutoff(980);
                  setIncludeDrums(true);
                  setVoiceEnabled(true);
                  setVoiceVolume(1.0);
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Orijinal Ayarlara Dön</span>
              </button>
            </div>

            {voiceError && (
              <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950 space-y-2.5">
                <p>{voiceError}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setVoiceError(null);
                      void generateVoiceForScenes(scenes, selectedPreset, false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Seslendirmeyi Tekrar Dene</span>
                  </button>
                </div>
              </div>
            )}

            <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="rounded-2xl border border-stone-200 bg-[#FAF7F0] p-6">
                <div className="flex items-center justify-between gap-4">
                  <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-stone-900">
                    <Mic className="h-4 w-4 text-amber-800" />
                    <span>Anlatıcı Sesi ({selectedPreset.label})</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setVoiceEnabled((prev) => !prev)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      voiceEnabled
                        ? 'bg-stone-900 text-white'
                        : 'border border-stone-300 bg-white text-stone-600'
                    }`}
                  >
                    {voiceEnabled ? 'Dış Ses Açık' : 'Dış Ses Kapalı'}
                  </button>
                </div>

                <div className="mt-5 rounded-xl border border-stone-200 bg-white p-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-stone-600">Dış Ses Seviyesi</span>
                    <span className="font-mono font-medium text-stone-900 tabular-nums">
                      %{Math.round(voiceVolume * 100)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={voiceVolume}
                    onChange={(e) => setVoiceVolume(Number(e.target.value))}
                    className="mt-2 w-full accent-amber-700"
                  />
                  {activeVoiceEngineInfo && (
                    <p className="mt-2.5 border-t border-stone-100 pt-2 text-[11px] text-stone-500">
                      Ses kaynağı:{' '}
                      <span className="font-medium text-stone-800">
                        {activeVoiceEngineInfo.label}
                      </span>
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-stone-200 bg-[#FAF7F0] p-6">
                <div className="flex items-center justify-between gap-4">
                  <h3 className="flex items-center gap-2 font-display text-lg font-semibold text-stone-900">
                    <Sliders className="h-4 w-4 text-amber-800" />
                    <span>Arka Plan Müziği Ayarları</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setMusicEnabled((prev) => !prev)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      musicEnabled
                        ? 'bg-stone-900 text-white'
                        : 'border border-stone-300 bg-white text-stone-600'
                    }`}
                  >
                    {musicEnabled ? 'Altyapı Açık' : 'Altyapı Kapalı'}
                  </button>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 rounded-xl border border-stone-200 bg-white p-4 sm:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-stone-600">Tempo (BPM)</span>
                      <span className="font-mono font-medium text-stone-900 tabular-nums">
                        {synthBpm} BPM
                      </span>
                    </div>
                    <input
                      type="range"
                      min={56}
                      max={145}
                      value={synthBpm}
                      onChange={(e) => setSynthBpm(Number(e.target.value))}
                      className="mt-2 w-full accent-amber-700"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-stone-600">Parlaklık Filtresi</span>
                      <span className="font-mono font-medium text-stone-900 tabular-nums">
                        {synthCutoff} Hz
                      </span>
                    </div>
                    <input
                      type="range"
                      min={450}
                      max={1800}
                      step={20}
                      value={synthCutoff}
                      onChange={(e) => setSynthCutoff(Number(e.target.value))}
                      className="mt-2 w-full accent-amber-700"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-stone-600">Müzik Seviyesi</span>
                      <span className="font-mono font-medium text-stone-900 tabular-nums">
                        %{Math.round(musicVolume * 100)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.8}
                      step={0.02}
                      value={musicVolume}
                      onChange={(e) => setMusicVolume(Number(e.target.value))}
                      className="mt-2 w-full accent-amber-700"
                    />
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeDrums}
                      onChange={(e) => setIncludeDrums(e.target.checked)}
                      className="h-4 w-4 rounded accent-amber-700"
                    />
                    <span>Elektronik Davul Ritmi</span>
                  </label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleToggleMusicPreview}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-stone-800 cursor-pointer"
                    >
                      {musicPreviewPlaying ? (
                        <>
                          <Pause className="h-3.5 w-3.5" />
                          <span>Durdur</span>
                        </>
                      ) : (
                        <>
                          <Music className="h-3.5 w-3.5" />
                          <span>Dinle</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isRenderingMusicWav}
                      onClick={handleDownloadMusicWav}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-60 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>
                        {isRenderingMusicWav ? 'Hazırlanıyor...' : '.wav İndir'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        </>
        )}

        {/* Interactive 9:16 Reels Preview & MP4 Export Tab */}
        {activeTab === 'preview' && (
        <section
          id="onizleme"
          className="border-y border-[#221F1C]/12 bg-[#F5F0E6] py-12"
        >
          <div className="mx-auto max-w-6xl px-6">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-5 flex justify-center">
                <div className="w-full max-w-[350px] overflow-hidden rounded-3xl border border-[#221F1C]/20 bg-[#F5F0E6] p-2.5 shadow-sm">
                  <div
                    data-testid="reels-preview-frame"
                    data-segment-kind={previewPhase}
                    className={`relative aspect-[9/16] w-full overflow-hidden rounded-2xl ${
                      isDarkVisualDensity(visualDensity) &&
                      (previewPhase !== 'scene' ||
                        Boolean(activeScene.pose && activeScene.prop) ||
                        !activeScene.image.startsWith('/src/assets/images/'))
                        ? 'bg-[#141312]'
                        : 'bg-[#F3EFE4]'
                    }`}
                  >
                    {previewPhase === 'intro' || previewPhase === 'outro' ? (
                      <BrandCardCanvas
                        kind={previewPhase}
                        videoTitle={videoTitle}
                        closingQuote={
                          scenes[scenes.length - 1]?.caption || videoTitle
                        }
                        category={category}
                        density={visualDensity}
                        languageMode={languageMode}
                        segmentProgress={
                          isPlaying ? scenePlaybackProgress : undefined
                        }
                        animate={true}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <AnimatedSceneCanvas
                        scene={activeScene}
                        category={category}
                        density={visualDensity}
                        sceneProgress={
                          isPlaying ? scenePlaybackProgress : undefined
                        }
                        sceneIndex={activeSceneIndex}
                        animate={true}
                        className="h-full w-full object-cover"
                      />
                    )}

                    {showCaptions &&
                      previewPhase === 'scene' &&
                      (() => {
                        const isDarkFrame =
                          isDarkVisualDensity(visualDensity) &&
                          (Boolean(activeScene.pose && activeScene.prop) ||
                            !activeScene.image.startsWith('/src/assets/images/'));
                        const shortChapter = videoTitle.split(':')[0].trim();
                        const isLongChapter = shortChapter.length > 24;
                        const syncedText = (
                          activeScene.voiceover ||
                          activeScene.caption ||
                          ''
                        ).trim();
                        const subState = getActiveSubtitleState(
                          syncedText,
                          isPlaying ? scenePlaybackProgress : 0,
                          isPlaying ? 10 : 200,
                          isPlaying && activeAudioTimeline
                            ? {
                                audioTimeline: activeAudioTimeline,
                                audioElapsedSec: sceneAudioElapsedSec,
                              }
                            : undefined,
                        );
                        return (
                          <>
                            {/* Full wrapped chapter title */}
                            {shortChapter && (
                              <div className="pointer-events-none absolute inset-x-0 top-[7.5%] flex items-center justify-center gap-2 px-5">
                                {!isLongChapter && (
                                  <span
                                    className={`h-px w-3.5 shrink-0 ${
                                      isDarkFrame
                                        ? 'bg-[#D6A954]/55'
                                        : 'bg-[#B8893A]/50'
                                    }`}
                                  />
                                )}
                                <p
                                  className={`font-display italic font-medium leading-tight tracking-wide text-center text-balance max-w-[88%] ${
                                    isLongChapter ? 'text-[11px]' : 'text-[12px]'
                                  } ${
                                    isDarkFrame
                                      ? 'text-[#F5F0E6]/75'
                                      : 'text-[#3D3832]'
                                  }`}
                                >
                                  {shortChapter}
                                </p>
                                {!isLongChapter && (
                                  <span
                                    className={`h-px w-3.5 shrink-0 ${
                                      isDarkFrame
                                        ? 'bg-[#D6A954]/55'
                                        : 'bg-[#B8893A]/50'
                                    }`}
                                  />
                                )}
                              </div>
                            )}

                            {/* Synced On-Screen Text = Narrator Voiceover with Progressive Matte Antique Gold Highlight */}
                            <div
                              key={`${activeScene.id}-${subState.chunkStartIndex}`}
                              className={`animate-caption-dissolve pointer-events-none absolute inset-x-0 ${
                                isLongChapter ? 'top-[16.5%]' : 'top-[14.8%]'
                              } px-5 py-3 text-center ${
                                isDarkFrame
                                  ? 'bg-gradient-to-b from-[#221F1C]/75 via-[#221F1C]/35 to-transparent'
                                  : 'bg-gradient-to-b from-[#F5F0E6]/85 via-[#F5F0E6]/45 to-transparent'
                              }`}
                            >
                              <p
                                className={`mx-auto max-w-[24ch] font-display leading-snug font-semibold ${
                                  !isPlaying && subState.words.length > 10
                                    ? 'text-[15px] sm:text-[16px]'
                                    : 'text-[17px] sm:text-[18px]'
                                }`}
                              >
                                {subState.words.map((word, wIdx) => {
                                  const isSpokenActive =
                                    isPlaying && wIdx === subState.activeWordIndex;
                                  const isAlreadySpoken =
                                    isPlaying && wIdx < subState.activeWordIndex;
                                  const sungColor = isDarkFrame ? '#D6A954' : '#A27529';
                                  const restColor = isDarkFrame ? '#F5F0E6' : '#221F1C';
                                  // Karaoke fill: gold flows across the active word's letters
                                  const t = Math.max(0, Math.min(1, subState.activeWordProgress));
                                  const eased = t * t * (3 - 2 * t);
                                  const fillPct = eased * 118;
                                  const karaokeStyle = isSpokenActive
                                    ? {
                                        backgroundImage: `linear-gradient(90deg, ${sungColor} ${fillPct - 18}%, ${restColor} ${fillPct}%)`,
                                        WebkitBackgroundClip: 'text' as const,
                                        backgroundClip: 'text' as const,
                                        color: 'transparent',
                                      }
                                    : {color: isAlreadySpoken ? sungColor : restColor};
                                  return (
                                    <Fragment
                                      key={`${subState.chunkStartIndex + wIdx}-${word}`}
                                    >
                                      <span
                                        style={karaokeStyle}
                                        className={`inline-block ${
                                          isDarkFrame
                                            ? 'drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]'
                                            : 'drop-shadow-[0_1px_2px_rgba(245,240,230,0.9)]'
                                        }`}
                                      >
                                        {word}
                                      </span>
                                      {wIdx < subState.words.length - 1 ? ' ' : ''}
                                    </Fragment>
                                  );
                                })}
                              </p>
                              <div
                                className={`mx-auto mt-2 h-0.5 rounded-full transition-all duration-300 ${
                                  isPlaying ? 'w-16 opacity-95' : 'w-10 opacity-70'
                                } bg-[#B8893A]`}
                              />
                              {activeScene.captionSecondary && (
                                <p
                                  className={`mt-2 text-xs leading-snug font-medium ${
                                    isDarkFrame ? 'text-[#F5F0E6]/80' : 'text-[#3D3832]'
                                  }`}
                                >
                                  {activeScene.captionSecondary}
                                </p>
                              )}
                            </div>

                            {/* @zamansiz.i anchored quietly at the bottom frame edge */}
                            <div className="pointer-events-none absolute inset-x-0 bottom-[3.2%] text-center">
                              <span
                                className={`font-mono text-[10px] font-medium tracking-[0.14em] ${
                                  isDarkFrame
                                    ? 'text-[#F5F0E6]/60 drop-shadow-[0_1px_4px_rgba(0,0,0,0.75)]'
                                    : 'text-[#3D3832]/80 drop-shadow-[0_1px_2px_rgba(245,240,230,0.8)]'
                                }`}
                              >
                                @zamansiz.i
                              </span>
                            </div>
                          </>
                        );
                      })()}
                  </div>
                  <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-stone-200">
                    {(() => {
                      const totalSteps = includeIntroOutro
                        ? scenes.length + 2
                        : scenes.length;
                      const currentStep = !includeIntroOutro
                        ? activeSceneIndex
                        : previewPhase === 'intro'
                          ? 0
                          : previewPhase === 'outro'
                            ? scenes.length + 1
                            : activeSceneIndex + 1;
                      const pct = Math.round(
                        ((currentStep + (isPlaying ? scenePlaybackProgress : 0)) /
                          Math.max(1, totalSteps)) *
                          100,
                      );
                      return (
                        <div
                          className="h-full bg-amber-700 transition-all duration-100"
                          style={{width: `${pct}%`}}
                        />
                      );
                    })()}
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                <p className="text-xs font-medium text-amber-800">
                  Bölüm 03 · Senkronize Kurgu ve Video Çıktısı
                </p>
                <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight text-stone-950">
                  Dikey Akış Önizlemesi &amp; Video İndirme
                </h2>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-stone-600">
                  Oynat’a bastığınızda marka açılışı (Intro), 5 sahnelik anlatım
                  ve kapanış (Outro) kesintisiz akar. Anlatıcı sustuğu anda arka
                  plan müziği yükselerek son sözün derinliğini taşır; aynı ses
                  yükselişi Full HD (1080×1920) MP4 videoya da işlenir.
                </p>

                {/* Primary Controls */}
                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={isGeneratingVoice || isBuildingVideo}
                    onClick={handleTogglePlay}
                    className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-stone-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-4 w-4" />
                        <span>Duraklat</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" />
                        <span>Sesli &amp; Müzikli Oynat</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setActiveSceneIndex(0);
                      setPreviewPhase(includeIntroOutro ? 'intro' : 'scene');
                    }}
                    className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Başa Sar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowCaptions((prev) => !prev)}
                    className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {showCaptions ? (
                      <>
                        <EyeOff className="h-4 w-4" />
                        <span>Yazıyı Gizle</span>
                      </>
                    ) : (
                      <>
                        <Eye className="h-4 w-4" />
                        <span>Yazıyı Göster</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={isExportingVideo || isGeneratingVoice || isBuildingVideo}
                    onClick={handleExportVideo}
                    className="inline-flex items-center gap-2 rounded-lg bg-amber-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-amber-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Film className="h-4 w-4" />
                    <span>
                      {isExportingVideo
                        ? `MP4 İşleniyor (%${exportProgress})`
                        : 'Videoyu İndir (.mp4 · 1080p)'}
                    </span>
                  </button>
                </div>

                {/* Intro / Outro & Outro Swell Duration Controls */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white/80 px-4 py-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      aria-pressed={includeIntroOutro}
                      onClick={() => {
                        setIsPlaying(false);
                        setIncludeIntroOutro((prev) => {
                          const next = !prev;
                          setPreviewPhase(next ? 'intro' : 'scene');
                          setActiveSceneIndex(0);
                          return next;
                        });
                      }}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        includeIntroOutro
                          ? 'border-amber-700 bg-amber-50 text-amber-900'
                          : 'border-stone-300 bg-white text-stone-600 hover:bg-stone-50'
                      }`}
                    >
                      <span>
                        Intro &amp; Outro: {includeIntroOutro ? 'Açık' : 'Kapalı'}
                      </span>
                    </button>

                    {isPlaying && previewPhase === 'outro' && musicEnabled && (
                      <span className="text-xs font-medium text-amber-800">
                        Anlatıcı sustu · Müzik yükseliyor
                      </span>
                    )}
                  </div>

                  {includeIntroOutro && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-stone-500">
                        Outro müzik süresi:
                      </span>
                      <div className="inline-flex items-center gap-1 rounded-lg bg-stone-100 p-1">
                        {([6, 8.5, 11] as const).map((sec) => (
                          <button
                            key={sec}
                            type="button"
                            onClick={() => setOutroDurationSec(sec)}
                            className={`rounded-md px-2.5 py-1 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                              outroDurationSec === sec
                                ? 'bg-white text-stone-950 shadow-xs'
                                : 'text-stone-600 hover:text-stone-900'
                            }`}
                          >
                            {sec} sn
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {exportError && (
                  <p className="mt-3 text-xs text-red-700">{exportError}</p>
                )}

                {exportedVideoUrl && !isExportingVideo && (
                  <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-stone-800">
                    <span className="inline-flex items-center gap-2">
                      <Volume2 className="h-4 w-4 text-amber-800" />
                      <span>9:16 Full HD MP4 video dışa aktarıldı.</span>
                    </span>
                    <a
                      href={exportedVideoUrl}
                      download={`${topicFilenameSlug}.mp4`}
                      className="font-semibold text-amber-800 hover:underline whitespace-nowrap shrink-0"
                    >
                      Tekrar İndir (.mp4)
                    </a>
                  </div>
                )}

                {/* Timeline Selector List (Intro + 5 Scenes + Outro) */}
                <div className="mt-6 divide-y divide-stone-200 overflow-hidden rounded-xl border-y border-stone-200 bg-white/60">
                  {includeIntroOutro && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setHasPlaybackCompleted(false);
                        setPreviewPhase('intro');
                      }}
                      className={`flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors cursor-pointer ${
                        previewPhase === 'intro'
                          ? 'bg-amber-50/90 text-stone-950'
                          : 'text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-stone-500">
                          <span className="font-mono tabular-nums">Intro</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {DEFAULT_INTRO_DURATION_SEC} sn
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Anlatıcı sessiz, müzik başlar</span>
                        </div>
                        <p className="mt-0.5 truncate text-sm font-semibold">
                          Açılış Amblemi &amp; Konu Başlığı
                        </p>
                      </div>
                      <span
                        className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                          previewPhase === 'intro'
                            ? 'text-amber-800'
                            : 'text-stone-400'
                        }`}
                      >
                        {previewPhase === 'intro' ? 'Seçili Kare' : 'Seç'}
                      </span>
                    </button>
                  )}

                  {scenes.map((scene, index) => {
                    const isActive =
                      previewPhase === 'scene' && index === activeSceneIndex;
                    const hasAudio = Boolean(sceneAudios[scene.id]);
                    return (
                      <button
                        key={scene.id}
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setHasPlaybackCompleted(false);
                          setPreviewPhase('scene');
                          setActiveSceneIndex(index);
                        }}
                        className={`flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-amber-50/90 text-stone-950'
                            : 'text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs text-stone-500">
                            <span className="font-mono tabular-nums">{scene.code}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              {scene.timecode}
                            </span>
                            {hasAudio && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-amber-800">Ses hazır</span>
                              </>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-sm font-semibold">
                            {scene.title}
                          </p>
                        </div>
                        <span
                          className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                            isActive ? 'text-amber-800' : 'text-stone-400'
                          }`}
                        >
                          {isActive ? 'Seçili Kare' : 'Seç'}
                        </span>
                      </button>
                    );
                  })}

                  {includeIntroOutro && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlaying(false);
                        setHasPlaybackCompleted(false);
                        setPreviewPhase('outro');
                      }}
                      className={`flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition-colors cursor-pointer ${
                        previewPhase === 'outro'
                          ? 'bg-amber-50/90 text-stone-950'
                          : 'text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-stone-500">
                          <span className="font-mono tabular-nums">Outro</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {outroDurationSec} sn
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-800">
                            Anlatıcı susar, müzik yükselir
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-sm font-semibold">
                          Derinlik Kapanışı &amp; Marka Amblemi
                        </p>
                      </div>
                      <span
                        className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                          previewPhase === 'outro'
                            ? 'text-amber-800'
                            : 'text-stone-400'
                        }`}
                      >
                        {previewPhase === 'outro' ? 'Seçili Kare' : 'Seç'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
        )}

        {/* Linked 4:5 Carousel Visual Post Tab */}
        {activeTab === 'carousel' && (
        <section id="kaydirmali-post" className="border-b border-[#221F1C]/12 bg-white/75 py-12">
          <div className="mx-auto max-w-6xl px-6">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-medium text-[#B8893A]">
                  Bölüm 04 · Tamamlayıcı 4:5 Instagram &amp; LinkedIn Serisi
                </p>
                <h2 className="mt-1 font-display text-3xl font-semibold tracking-tight text-[#221F1C]">
                  Kaydırmalı Görsel Post (Carousel)
                </h2>
                <p className="mt-2 max-w-2xl text-sm text-[#3D3832]">
                  Reels metinlerini birebir kopyalamadan kapak, 01/05–05/05 arası
                  az ve öz damıtılmış içgörü kartları ve düşündüren soru bitişiyle
                  yalnızca @zamansiz.i imzalı 7 slaytlık kaydedilebilir bir seri
                  üretir.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {carouselSlides[activeSlideIndex] && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleDownloadSlidePng(carouselSlides[activeSlideIndex])
                    }
                    className="inline-flex items-center gap-2 rounded-lg border border-[#221F1C]/20 bg-white px-4 py-2.5 text-xs font-medium text-[#221F1C] hover:bg-[#F5F0E6] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5 text-[#B8893A]" />
                    <span>Bu Slaytı İndir (.png)</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={
                    isGeneratingCarousel ||
                    isDownloadingBatch ||
                    carouselSlides.length === 0
                  }
                  onClick={() => void handleDownloadAllCarouselPngs()}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#221F1C] px-4 py-2.5 text-xs font-medium text-[#F5F0E6] hover:bg-[#3D3832] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Images className="h-3.5 w-3.5 text-[#B8893A]" />
                  <span>
                    {isDownloadingBatch
                      ? 'ZIP Hazırlanıyor...'
                      : `Tüm Slaytları İndir (.zip · ${carouselSlides.length} PNG)`}
                  </span>
                </button>

                {canUseNativeFileShare() && (
                  <button
                    type="button"
                    disabled={
                      isGeneratingCarousel ||
                      isDownloadingBatch ||
                      carouselSlides.length === 0
                    }
                    onClick={() => void handleShareAllCarouselPngs()}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#B8893A] bg-[#B8893A]/10 px-4 py-2.5 text-xs font-medium text-[#221F1C] hover:bg-[#B8893A]/20 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Share2 className="h-3.5 w-3.5 text-[#B8893A]" />
                    <span>Mobilde Paylaş / Kaydet</span>
                  </button>
                )}
              </div>
            </div>

            {batchDownloadNote && (
              <div className="mt-4 rounded-xl border border-[#B8893A]/40 bg-[#B8893A]/10 px-4 py-2.5 text-xs font-medium text-[#221F1C]">
                {batchDownloadNote}
              </div>
            )}

            <div
              data-testid="carousel-angle-panel"
              className="mt-6 rounded-2xl border border-[#B8893A]/35 bg-[#FAF7F0] p-4 sm:p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#221F1C]">
                    Post Açısı: Reels'ten farklı bir şey söyle
                  </p>
                  <p className="mt-1 max-w-2xl text-xs leading-relaxed text-[#3D3832]">
                    Konu aynı kalır, ama post Reels'i tekrar etmez. Bir açı seç, post
                    metinleri (kapak, 5 kart, kapanış sorusu ve paylaşım açıklaması)
                    o açıyla yeniden yazılsın. Reels metni ve seslendirme değişmez.
                  </p>
                </div>
                {appliedCarouselAngle && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-[#B8893A]/50 bg-white px-2 py-1 text-[11px] font-medium text-[#946C28]">
                    <Check className="h-3 w-3" />
                    Uygulanan açı:{' '}
                    {CAROUSEL_ANGLES.find((a) => a.id === appliedCarouselAngle)?.label}
                  </span>
                )}
              </div>

              <div
                role="radiogroup"
                aria-label="Post açısı seçimi"
                className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5"
              >
                {CAROUSEL_ANGLES.map((angle) => {
                  const isSelected = carouselAngle === angle.id;
                  return (
                    <button
                      key={angle.id}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setCarouselAngle(angle.id)}
                      className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-[#B8893A] bg-white shadow-sm'
                          : 'border-stone-200 bg-white/60 hover:border-[#B8893A]/60'
                      }`}
                    >
                      <span className="block text-xs font-semibold text-[#221F1C]">
                        {angle.label}
                      </span>
                      <span className="mt-1 block text-[11px] leading-snug text-[#3D3832]">
                        {angle.description}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isRewritingCarousel}
                  onClick={() => void handleRewriteCarouselAngle()}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#221F1C] px-4 py-2 text-xs font-medium text-[#F5F0E6] hover:bg-[#3D3832] disabled:opacity-60 cursor-pointer"
                >
                  {isRewritingCarousel ? (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#B8893A]" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5 text-[#B8893A]" />
                  )}
                  <span>
                    {isRewritingCarousel
                      ? 'Post yeniden yazılıyor...'
                      : 'Postu Bu Açıyla Yeniden Yaz'}
                  </span>
                </button>
                {carouselOriginalBackup && !isRewritingCarousel && (
                  <button
                    type="button"
                    onClick={handleRestoreOriginalCarousel}
                    className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 hover:bg-stone-50 cursor-pointer"
                  >
                    İlk Haline Dön
                  </button>
                )}
              </div>

              {carouselAngleError && (
                <p className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  {carouselAngleError}
                </p>
              )}

              <p className="mt-3 border-t border-[#B8893A]/20 pt-3 text-[11px] leading-relaxed text-[#3D3832]">
                <span className="font-semibold text-[#221F1C]">Paylaşım önerisi:</span>{' '}
                Önce Reels'i paylaş, bu postu 2–4 gün sonra paylaş. Aynı gün paylaşılınca
                ikisi birbirinin izleyicisini paylaşır; arayla paylaşınca post, Reels'i
                izleyenlere yeni bir şey verir ve kaydedilir.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-5 flex flex-col items-center">
                <div className="relative w-full max-w-[360px] overflow-hidden rounded-2xl border border-stone-200 bg-[#F4EFE4] p-2.5 shadow-sm">
                  <div className="relative aspect-[4/5] w-full overflow-hidden rounded-xl bg-[#F5EFE2]">
                    {carouselSlides[activeSlideIndex] ? (
                      <img
                        src={carouselSlides[activeSlideIndex].dataUrl}
                        alt={`${carouselSlides[activeSlideIndex].slideCode} — ${carouselSlides[activeSlideIndex].roleLabel}`}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-stone-500">
                        Slaytlar hazırlanıyor...
                      </div>
                    )}
                  </div>

                  {carouselSlides.length > 1 && (
                    <div className="mt-3 flex items-center justify-between px-1">
                      <button
                        type="button"
                        aria-label="Önceki slayt"
                        onClick={() =>
                          setActiveSlideIndex(
                            (prev) =>
                              (prev - 1 + carouselSlides.length) %
                              carouselSlides.length,
                          )
                        }
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 cursor-pointer"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>

                      <span className="font-mono text-xs font-medium text-stone-700 tabular-nums">
                        {activeSlideIndex + 1} / {carouselSlides.length} ·{' '}
                        {carouselSlides[activeSlideIndex]?.roleLabel}
                      </span>

                      <button
                        type="button"
                        aria-label="Sonraki slayt"
                        onClick={() =>
                          setActiveSlideIndex(
                            (prev) => (prev + 1) % carouselSlides.length,
                          )
                        }
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-stone-300 bg-white text-stone-800 hover:bg-stone-50 cursor-pointer"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="lg:col-span-7">
                <p className="text-xs font-medium text-stone-500">
                  Slayt Şeridi (Kapak · 01/05–05/05 İçgörüler · Bitiş)
                </p>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
                  {carouselSlides.map((slide, idx) => {
                    const selected = idx === activeSlideIndex;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        onClick={() => setActiveSlideIndex(idx)}
                        className={`group flex flex-col overflow-hidden rounded-xl border text-left transition-colors cursor-pointer ${
                          selected
                            ? 'border-amber-700 bg-amber-50/70'
                            : 'border-stone-200 bg-white hover:border-stone-300'
                        }`}
                      >
                        <div className="aspect-[4/5] w-full overflow-hidden bg-[#F5EFE2]">
                          <img
                            src={slide.dataUrl}
                            alt={`${slide.slideCode} — ${slide.roleLabel}`}
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="p-1.5">
                          <p className="font-mono text-[10px] text-stone-500 tabular-nums truncate">
                            {slide.kind === 'cover'
                              ? 'Kapak'
                              : slide.kind === 'outro'
                                ? 'Bitiş'
                                : slide.slideCode}
                          </p>
                          <p className="truncate text-[11px] font-semibold text-stone-900">
                            {slide.kind === 'cover'
                              ? 'Amblem & Başlık'
                              : slide.kind === 'outro'
                                ? 'Düşündüren Soru'
                                : slide.roleLabel}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Inline Concise Slide Text Editor for active inner slide */}
                {carouselSlides[activeSlideIndex]?.kind === 'scene' &&
                  carouselSlides[activeSlideIndex]?.sceneIndex !== undefined && (() => {
                    const activeSceneIdx =
                      carouselSlides[activeSlideIndex].sceneIndex!;
                    const targetScene = scenes[activeSceneIdx];
                    if (!targetScene) return null;
                    return (
                      <div className="mt-5 rounded-xl border border-stone-200 bg-[#FAF7F0] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-stone-900">
                            Seçili Kart Özeti ({carouselSlides[activeSlideIndex].slideCode}) · Az ve Öz Metin
                          </p>
                          <span className="text-[11px] text-stone-500">
                            Reels anlatımından bağımsız özet metin
                          </span>
                        </div>
                        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-12">
                          <div className="sm:col-span-5">
                            <label
                              htmlFor="carousel-slide-headline"
                              className="text-[11px] font-medium text-stone-600"
                            >
                              Kısa Başlık
                            </label>
                            <input
                              id="carousel-slide-headline"
                              type="text"
                              value={
                                targetScene.carouselHeadline ??
                                carouselSlides[activeSlideIndex].conciseHeadline ??
                                ''
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setScenes((prev) =>
                                  prev.map((sc, i) =>
                                    i === activeSceneIdx
                                      ? {...sc, carouselHeadline: val}
                                      : sc,
                                  ),
                                );
                              }}
                              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs text-stone-800 focus:border-amber-700 focus:outline-none"
                            />
                          </div>
                          <div className="sm:col-span-7">
                            <label
                              htmlFor="carousel-slide-summary"
                              className="text-[11px] font-medium text-stone-600"
                            >
                              Duygusal &amp; Özlü Kart Metni
                            </label>
                            <textarea
                              id="carousel-slide-summary"
                              rows={3}
                              value={
                                targetScene.carouselSummary ??
                                carouselSlides[activeSlideIndex].conciseSummary ??
                                ''
                              }
                              onChange={(e) => {
                                const val = e.target.value;
                                setScenes((prev) =>
                                  prev.map((sc, i) =>
                                    i === activeSceneIdx
                                      ? {...sc, carouselSummary: val}
                                      : sc,
                                  ),
                                );
                              }}
                              className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs leading-relaxed text-stone-800 focus:border-amber-700 focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                {/* Editable Closing Reflection Question */}
                <div className="mt-5 rounded-xl border border-stone-200 bg-[#FAF7F0] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="carousel-reflection-question"
                      className="text-xs font-semibold text-stone-900"
                    >
                      Bitiş Slaytı · Düşündüren Soru
                    </label>
                    {customReflectionQuestion.trim() && (
                      <button
                        type="button"
                        onClick={() => setCustomReflectionQuestion('')}
                        className="text-xs font-medium text-amber-800 hover:underline cursor-pointer"
                      >
                        Önerilen soruya dön
                      </button>
                    )}
                  </div>
                  <textarea
                    id="carousel-reflection-question"
                    rows={2}
                    value={customReflectionQuestion}
                    placeholder={effectiveReflectionQuestion}
                    onChange={(e) => setCustomReflectionQuestion(e.target.value)}
                    className="mt-2 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs leading-relaxed text-stone-800 placeholder:text-stone-400 focus:border-amber-700 focus:outline-none"
                  />
                  <p className="mt-2 text-xs leading-relaxed text-stone-500">
                    Bitiş slaytında izleyiciye yöneltilen soru; yorum ve kaydetme
                    etkileşimini artırmak için videoyu izleyenlere yeni bir
                    düşünme alanı açar.
                  </p>
                </div>
              </div>
            </div>

            {/* Topic-Aligned Reels & Carousel Social Captions + Hashtags */}
            <SocialPublishCopyPanel
              videoTitle={videoTitle}
              generatedCopy={generatedSocialCopy}
              customReelsCaption={customReelsCaption}
              customCarouselCaption={customCarouselCaption}
              customHashtagsText={customHashtagsText}
              onChangeReelsCaption={setCustomReelsCaption}
              onChangeCarouselCaption={setCustomCarouselCaption}
              onChangeHashtagsText={setCustomHashtagsText}
              onResetAll={() => {
                setCustomReelsCaption('');
                setCustomCarouselCaption('');
                setCustomHashtagsText('');
              }}
              copiedId={copiedId}
              onCopy={handleCopy}
            />

            {/* Direct Instagram Graph API OAuth & Publishing */}
            <InstagramPublishPanel
              reelsCaption={
                customReelsCaption.trim() || generatedSocialCopy.reelsCaption
              }
              carouselCaption={
                customCarouselCaption.trim() ||
                generatedSocialCopy.carouselCaption
              }
              hashtagsLine={
                customHashtagsText.trim() || generatedSocialCopy.hashtagLine
              }
              carouselSlideDataUrls={carouselSlides.map((s) => s.dataUrl)}
              onRenderReelsBlob={(onProgress) =>
                buildReelsVideoBlob(onProgress)
              }
              copiedId={copiedId}
              onCopy={handleCopy}
            />

            {/* Google Drive Cloud Backup & Archive */}
            <GoogleDrivePanel
              videoTitle={videoTitle}
              videoSubtitle={videoSubtitle}
              topicInput={topicInput}
              topicFilenameSlug={topicFilenameSlug}
              category={category}
              scenes={scenes.map((s) => ({
                id: s.id,
                title: s.title,
                caption: s.caption,
                captionSecondary: s.captionSecondary,
                voiceover: s.voiceover,
                durationSec: s.durationSec,
                carouselHeadline: s.carouselHeadline,
                carouselSummary: s.carouselSummary,
              }))}
              carouselSlides={carouselSlides.map((s) => ({
                id: String(s.id),
                dataUrl: s.dataUrl,
              }))}
              reelsCaption={
                customReelsCaption.trim() || generatedSocialCopy.reelsCaption
              }
              carouselCaption={
                customCarouselCaption.trim() ||
                generatedSocialCopy.carouselCaption
              }
              hashtagsLine={
                customHashtagsText.trim() || generatedSocialCopy.hashtagLine
              }
              reflectionQuestion={
                customReflectionQuestion.trim() ||
                carouselSlides[carouselSlides.length - 1]?.caption ||
                ''
              }
              onRenderReelsBlob={(onProgress) =>
                buildReelsVideoBlob(onProgress)
              }
              onLoadProjectFromDrive={(project: SavedDriveProjectPayload) => {
                setTopicInput(project.topicInput);
                setVideoTitle(project.videoTitle);
                if (project.videoSubtitle) {
                  setVideoSubtitle(project.videoSubtitle);
                }
                setScenes((prev) =>
                  project.scenes.map((loaded, idx) => {
                    const fallbackScene =
                      prev[idx] ?? DEFAULT_KINTSUGI_SCENES[idx % DEFAULT_KINTSUGI_SCENES.length];
                    return {
                      ...fallbackScene,
                      id: loaded.id || idx + 1,
                      title: loaded.title || fallbackScene.title,
                      caption: loaded.caption,
                      captionSecondary: loaded.captionSecondary ?? '',
                      voiceover: loaded.voiceover,
                      durationSec: loaded.durationSec ?? fallbackScene.durationSec,
                      carouselHeadline: loaded.carouselHeadline,
                      carouselSummary: loaded.carouselSummary,
                    };
                  }),
                );
                if (project.reelsCaption) {
                  setCustomReelsCaption(project.reelsCaption);
                }
                if (project.carouselCaption) {
                  setCustomCarouselCaption(project.carouselCaption);
                }
                if (project.hashtagsLine) {
                  setCustomHashtagsText(project.hashtagsLine);
                }
                if (project.reflectionQuestion) {
                  setCustomReflectionQuestion(project.reflectionQuestion);
                }
                setSceneAudios({});
                setVoicedSceneTexts({});
              }}
            />
          </div>
        </section>
        )}

        {/* Video Archive Tab (#arsiv) — View, Edit, Download, Remove & Google Drive Sync */}
        {activeTab === 'archive' && (
        <VideoArchiveSection
          entries={archivedTopics}
          busyEntryId={archiveBusyEntryId}
          busyAction={archiveBusyAction}
          statusNote={archiveStatusNote}
          previewVideo={archivePreviewVideo}
          driveUser={driveArchiveUser}
          driveConnected={driveArchiveConnected}
          driveArchiveFolderId={driveArchiveFolderId}
          isDriveLoggingIn={isDriveArchiveLoggingIn}
          isDriveSyncing={isDriveArchiveSyncing}
          isUploadingAllToDrive={isUploadingAllArchiveToDrive}
          driveError={driveArchiveError}
          onDriveSignIn={() => {
            void handleDriveArchiveSignIn();
          }}
          onDriveSignOut={() => {
            void handleDriveArchiveSignOut();
          }}
          onDriveRefresh={() => {
            void syncArchiveFromDrive();
          }}
          onUploadEntryToDrive={(entry) => {
            void handleArchiveUploadToDrive(entry);
          }}
          onUploadAllLocalToDrive={() => {
            void handleUploadAllLocalArchiveToDrive();
          }}
          onClosePreview={() => {
            if (archivePreviewVideo?.url) {
              URL.revokeObjectURL(archivePreviewVideo.url);
            }
            setArchivePreviewVideo(null);
          }}
          onPreviewVideo={handleArchivePreview}
          onEditEntry={handleArchiveEdit}
          onDownloadEntry={handleArchiveDownload}
          onRemoveEntry={(entry) => {
            void handleArchiveRemove(entry);
          }}
        />
        )}

      </main>

      <footer className="border-t border-[#221F1C]/12 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 text-xs text-[#3D3832] sm:flex-row">
          <p>Zamansız&apos;ı (@zamansiz.i) · Dinamik Konulu 9:16 Reels/Shorts Stüdyosu</p>
          <p>
            Senaryo ve dış ses yapay zekâ ile, altyapı müzikleri tarayıcı ses
            motoruyla üretilir.
          </p>
        </div>
      </footer>

      {/* Fullscreen Lightbox */}
      {lightboxScene && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxScene.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#221F1C]/90 p-4 sm:p-8"
          onClick={() => setLightboxScene(null)}
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-[#F5F0E6] md:flex-row"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setLightboxScene(null)}
              aria-label="Önizlemeyi kapat"
              className="absolute top-3 right-3 z-10 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#221F1C]/85 text-[#F5F0E6] hover:bg-[#221F1C] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex items-center justify-center bg-[#EBE4D6] p-4 md:w-1/2">
              <ReferenceImage
                src={lightboxScene.image}
                alt={lightboxScene.title}
                className="max-h-[75vh] w-auto rounded-xl object-contain shadow-sm"
              />
            </div>

            <div className="flex flex-col justify-between p-6 md:w-1/2 md:p-8">
              <div>
                <p className="font-mono text-xs text-[#3D3832] tabular-nums">
                  {lightboxScene.code} · {lightboxScene.timecode}
                </p>
                <h3 className="mt-2 font-display text-2xl font-semibold text-[#221F1C]">
                  {lightboxScene.title}
                </h3>

                <div className="mt-5">
                  <p className="text-xs font-medium text-[#B8893A]">
                    Ekran Yazısı &amp; Dış Ses (Senkron)
                  </p>
                  <p className="mt-1 font-display text-base leading-relaxed text-[#221F1C]">
                    “{lightboxScene.voiceover || lightboxScene.caption}”
                  </p>
                </div>

                <div className="mt-5">
                  <p className="text-xs text-[#3D3832]">Animasyon Notu</p>
                  <p className="mt-1 text-sm leading-relaxed text-[#3D3832]">
                    {lightboxScene.motionNote}
                  </p>
                </div>
              </div>

              <div className="mt-8 flex items-center justify-between gap-3 border-t border-[#221F1C]/12 pt-5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Önceki sahne"
                    onClick={() => {
                      const prevIdx =
                        (lightboxScene.id - 2 + scenes.length) % scenes.length;
                      setLightboxScene(scenes[prevIdx]);
                    }}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#221F1C]/20 bg-white text-[#221F1C] hover:bg-[#F5F0E6] cursor-pointer"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Sonraki sahne"
                    onClick={() => {
                      const nextIdx = lightboxScene.id % scenes.length;
                      setLightboxScene(scenes[nextIdx]);
                    }}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-[#221F1C]/20 bg-white text-[#221F1C] hover:bg-[#F5F0E6] cursor-pointer"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void handleDownloadSingleSceneImage(lightboxScene)}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#221F1C] px-4 py-2.5 text-sm font-medium text-[#F5F0E6] hover:bg-[#3D3832] transition-colors cursor-pointer"
                >
                  <Download className="h-4 w-4 text-[#B8893A]" />
                  <span>Görseli İndir</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}

/**
 * Pure editorial copy distillers & social publishing copy/hashtag generators.
 * Keeps Carousel cards concise & distinct from Reels scripts, and generates
 * topic-aligned Instagram/TikTok/LinkedIn descriptions + hashtags.
 */

import type {OutputLanguageMode} from './carouselRenderer';
import type {ThemeCategory} from './sketchRenderer';

export interface AiSocialCopyPayload {
  reelsCaption?: string;
  carouselCaption?: string;
  hashtags?: string[];
}

export interface CarouselCopySource {
  title: string;
  caption: string;
  captionSecondary?: string;
  voiceover: string;
  carouselHeadline?: string;
  carouselSummary?: string;
}

export interface ConciseCarouselCardCopy {
  headline: string;
  summary: string;
  secondary?: string;
}

export interface GeneratedSocialCopy {
  reelsCaption: string;
  carouselCaption: string;
  hashtags: string[];
  hashtagLine: string;
  reelsFullText: string;
  carouselFullText: string;
}

function clampAtWordBoundary(text: string, maxChars: number): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxChars) return cleaned;
  const slice = cleaned.slice(0, maxChars - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const cut = lastSpace > Math.floor(maxChars * 0.55) ? slice.slice(0, lastSpace) : slice;
  return cut.replace(/[,;:\-–—]+$/g, '').trim() + '…';
}

function capitalizeFirst(text: string, locale: 'tr-TR' | 'en-US'): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  return trimmed[0].toLocaleUpperCase(locale) + trimmed.slice(1);
}

function normalizeForCompare(text: string): string {
  return text
    .toLocaleLowerCase('tr-TR')
    .replace(/[.,!?;:'"“”‘’\-–—()[\]]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripScenePrefix(title: string): string {
  return title
    .replace(/^(sahne|scene|bölüm|part|slide|slayt)\s*\d+\s*[:\-–—.]?\s*/i, '')
    .replace(/^\d+\s*[:\-–—.)]\s*/, '')
    .trim();
}

function stripConversationalOpeners(text: string): string {
  const patterns: RegExp[] = [
    /^bize hep\s+/i,
    /^ama hayat bir gün mutlaka gelir ve\s+/i,
    /^ama hayat,?\s+/i,
    /^çoğumuz\s+/i,
    /^çünkü\s+/i,
    /^aslında\s+/i,
    /^işte tam da bu yüzden\s+/i,
    /^unutmamak gerekir ki\s+/i,
    /^insan çoğu zaman\s+/i,
    /^japon felsefesinde\s+/i,
    /^we are always told\s+(that\s+)?/i,
    /^most of us\s+/i,
    /^because\s+/i,
    /^in fact,?\s+/i,
    /^but life eventually\s+/i,
  ];
  let result = text.replace(/\s+/g, ' ').trim();
  for (const rx of patterns) {
    const next = result.replace(rx, '').trim();
    if (next.length >= 18) {
      result = next;
    }
  }
  return result;
}

/**
 * Distills a Reels scene into an "az ve öz" (concise, aphoristic) Carousel card
 * so the 4:5 post is never a verbatim duplicate of the Reels narration.
 */
export function deriveConciseCarouselCardCopy(
  scene: CarouselCopySource,
  index: number,
  languageMode: OutputLanguageMode,
): ConciseCarouselCardCopy {
  const locale: 'tr-TR' | 'en-US' = languageMode === 'en' ? 'en-US' : 'tr-TR';

  const explicitHeadline = scene.carouselHeadline?.trim();
  const explicitSummary = scene.carouselSummary?.trim();

  // 1. Evocative, concise literary headline (2–5 words)
  let headline = explicitHeadline
    ? clampAtWordBoundary(explicitHeadline, 44)
    : '';

  if (!headline) {
    const cleanTitle = stripScenePrefix(scene.title || '');
    if (cleanTitle.length >= 3 && cleanTitle.length <= 44) {
      headline = cleanTitle;
    } else if (cleanTitle.length > 44) {
      headline = clampAtWordBoundary(cleanTitle, 40);
    } else {
      const captionWords = (scene.caption || '').trim().split(/\s+/).filter(Boolean);
      headline =
        captionWords.slice(0, 5).join(' ').replace(/[,;:\-–—]+$/g, '') ||
        (languageMode === 'en' ? `Insight 0${index + 1}` : `İçgörü 0${index + 1}`);
    }
  }

  // 2. Concise yet emotionally resonant poetic reflection (1–2 short literary sentences,
  //    distinct from verbatim Reels narration — never cold or truncated mid-thought)
  let summary = explicitSummary
    ? clampAtWordBoundary(explicitSummary, 175)
    : '';

  if (!summary) {
    const voRaw = (scene.voiceover || '').replace(/\s+/g, ' ').trim();
    const capRaw = (scene.caption || '').replace(/\s+/g, ' ').trim();

    const sentences = voRaw
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 12);

    let candidate = '';
    if (sentences.length >= 2) {
      const joined = `${stripConversationalOpeners(sentences[0])} ${sentences[sentences.length - 1]}`.trim();
      candidate =
        joined.length <= 165
          ? joined
          : stripConversationalOpeners(sentences[sentences.length - 1]);
    } else if (sentences.length === 1) {
      const clauses = sentences[0]
        .split(/[;—–]/)
        .map((c) => c.trim())
        .filter((c) => c.length >= 16);
      candidate =
        clauses.length >= 2
          ? clauses.slice(-2).join(' — ')
          : stripConversationalOpeners(sentences[0]);
    }

    if (candidate) {
      candidate = capitalizeFirst(candidate, locale);
      if (!/[.!?…]$/.test(candidate)) {
        candidate += '.';
      }
      candidate = clampAtWordBoundary(candidate, 165);
    }

    const normCap = normalizeForCompare(capRaw);
    const normHead = normalizeForCompare(headline);
    const normCand = normalizeForCompare(candidate);

    if (!candidate || normCand === normCap || normCand === normHead) {
      const stripped = capitalizeFirst(
        stripConversationalOpeners(voRaw || capRaw),
        locale,
      );
      if (
        stripped &&
        normalizeForCompare(stripped) !== normCap &&
        normalizeForCompare(stripped) !== normHead
      ) {
        summary = clampAtWordBoundary(
          /[.!?…]$/.test(stripped) ? stripped : `${stripped}.`,
          155,
        );
      } else {
        const words = (voRaw || capRaw).split(/\s+/).filter(Boolean);
        const compressed = words.slice(0, Math.min(18, words.length)).join(' ');
        summary = clampAtWordBoundary(
          capitalizeFirst(compressed.replace(/[,;:\-–—]+$/g, ''), locale) + '.',
          150,
        );
      }
    } else {
      summary = candidate;
    }
  }

  const secondary =
    languageMode === 'bilingual' && scene.captionSecondary?.trim()
      ? clampAtWordBoundary(scene.captionSecondary.trim(), 72)
      : undefined;

  return {headline, summary, secondary};
}

/**
 * Generates an evocative poetic teaser for the Carousel Cover slide
 * instead of repeating Scene 1's Reels caption verbatim.
 */
export function deriveConciseCoverSubtitle(options: {
  videoTitle: string;
  subtitle?: string;
  category: ThemeCategory;
  languageMode: OutputLanguageMode;
}): string {
  const {subtitle, category, languageMode} = options;
  const cleanSub = subtitle?.replace(/\s+/g, ' ').trim();
  if (cleanSub && cleanSub.length >= 10) {
    return clampAtWordBoundary(cleanSub, 88);
  }

  if (languageMode === 'en') {
    if (category === 'filozof') return 'Five quiet reflections from timeless wisdom.';
    if (category === 'psikoloji') return 'Five honest notes for a quieter, clearer mind.';
    if (category === 'iliskiler') return 'Five tender truths about the bonds we carry.';
    return 'Five quiet notes to keep and return to.';
  }

  if (category === 'filozof') return 'Zamansız bilgelikten kalbe dokunan 5 duru not.';
  if (category === 'psikoloji') return 'Zihninin gürültüsünü dindirecek 5 sakin farkındalık.';
  if (category === 'iliskiler') return 'İnsan bağlarına ve mesafelere dair 5 sahici not.';
  return 'Sakin bir anında dönüp bakacağın 5 derin not.';
}

const TURKISH_STOP_WORDS = new Set([
  've',
  'veya',
  'ile',
  'için',
  'gibi',
  'kadar',
  'daha',
  'en',
  'bir',
  'bu',
  'şu',
  'o',
  'ama',
  'fakat',
  'çünkü',
  'nasıl',
  'neden',
  'niçin',
  'nedir',
  'olan',
  'olmak',
  'kendi',
  'hep',
  'her',
  'hiç',
  'seni',
  'senin',
  'sana',
  'bize',
  'biz',
  'şey',
  'zamanla',
  'üzerine',
  'hakkında',
  'sanatı',
  'the',
  'and',
  'for',
  'that',
  'with',
  'from',
  'your',
  'about',
  'into',
  'what',
  'why',
  'how',
]);

const TOPIC_KEYWORD_HASHTAGS: Array<{
  keywords: string[];
  tr: string[];
  en: string[];
}> = [
  {
    keywords: ['kintsugi', 'altın', 'kırık', 'çatlak', 'yara', 'onarım'],
    tr: ['#kintsugi', '#japonfelsefesi', '#iyileşme', '#dönüşüm'],
    en: ['#kintsugi', '#japanesephilosophy', '#healingjourney', '#resilience'],
  },
  {
    keywords: ['stoa', 'seneca', 'marcus', 'aurelius', 'epiktetos', 'stoacı'],
    tr: ['#stoacılık', '#seneca', '#marcusaurelius', '#içhuzur'],
    en: ['#stoicism', '#seneca', '#marcusaurelius', '#innerpeace'],
  },
  {
    keywords: ['nietzsche', 'camus', 'schopenhauer', 'diogenes', 'sokrates', 'platon', 'filozof'],
    tr: ['#felsefe', '#düşünce', '#bilgelik', '#varoluş'],
    en: ['#philosophy', '#existentialism', '#wisdom', '#deepthinking'],
  },
  {
    keywords: ['tükenmişlik', 'yorgun', 'stres', 'kaygı', 'anksiyete', 'dinlen', 'dijital'],
    tr: ['#tükenmişlik', '#zihinsağlığı', '#sakinlik', '#farkındalık'],
    en: ['#burnout', '#mentalclarity', '#slowliving', '#mindfulness'],
  },
  {
    keywords: ['yalnız', 'sessiz', 'sessizlik', 'içe dönüş', 'kalabalık'],
    tr: ['#yalnızlık', '#sessizlik', '#kendinlekal', '#içedönüş'],
    en: ['#solitude', '#stillness', '#selfawareness', '#quietmind'],
  },
  {
    keywords: ['zaman', 'geçmiş', 'gelecek', 'ömür', 'yaşamak', 'vakit'],
    tr: ['#zaman', '#andakal', '#hayatfelsefesi', '#yaşam'],
    en: ['#time', '#presentmoment', '#lifelessons', '#mindfulliving'],
  },
  {
    keywords: ['sınır', 'ilişki', 'bağlanma', 'sevgi', 'empati', 'aşk', 'mesafe'],
    tr: ['#ilişkiler', '#sağlıklısınırlar', '#duygusalzeka', '#insanpsikolojisi'],
    en: ['#relationships', '#healthyboundaries', '#emotionalintelligence', '#humanconnection'],
  },
  {
    keywords: ['özgüven', 'korku', 'cesaret', 'değişim', 'alışkanlık', 'erteleme', 'başarı'],
    tr: ['#kişiselgelişim', '#özfarkındalık', '#alışkanlıklar', '#cesaret'],
    en: ['#selfgrowth', '#mindsetshift', '#habits', '#courage'],
  },
  {
    keywords: ['minimalizm', 'minimalist', 'sadelik', 'bırakmak', 'vazgeç'],
    tr: ['#minimalizm', '#sadelik', '#hafifleme', '#yaşamtarzı'],
    en: ['#minimalism', '#simplicity', '#lettinggo', '#intentionality'],
  },
];

const CATEGORY_BASE_HASHTAGS: Record<
  ThemeCategory,
  {tr: string[]; en: string[]}
> = {
  hayat_dersi: {
    tr: ['#farkındalık', '#hayatdersi', '#kişiselgelişim', '#felsefe', '#gününsözü'],
    en: ['#lifelessons', '#mindfulness', '#philosophy', '#selfgrowth', '#wisdom'],
  },
  filozof: {
    tr: ['#felsefe', '#stoacılık', '#bilgelik', '#psikoloji', '#düşünce'],
    en: ['#philosophy', '#stoicism', '#philosophers', '#wisdom', '#deepthoughts'],
  },
  psikoloji: {
    tr: ['#psikoloji', '#zihinsağlığı', '#özfarkındalık', '#ruhsağlığı', '#kişiselgelişim'],
    en: ['#psychology', '#mentalhealth', '#selfawareness', '#mindset', '#healing'],
  },
  iliskiler: {
    tr: ['#ilişkiler', '#psikoloji', '#duygusalzeka', '#sevgi', '#farkındalık'],
    en: ['#relationships', '#psychology', '#emotionalintelligence', '#boundaries', '#connection'],
  },
};

const EXCLUDED_BRAND_HASHTAGS = new Set([
  '#zamansizi',
  '#zamansiz',
  '#zamansiz_i',
]);

export function normalizeHashtag(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const cleaned = trimmed
    .replace(/^#+/, '')
    .toLocaleLowerCase('tr-TR')
    .replace(/[^a-z0-9çğıöşü_]+/gi, '');
  if (cleaned.length < 2 || cleaned.length > 32) return null;
  return `#${cleaned}`;
}

const TR_TO_ASCII_MAP: Record<string, string> = {
  ç: 'c',
  ğ: 'g',
  ı: 'i',
  İ: 'i',
  i: 'i',
  ö: 'o',
  ş: 's',
  ü: 'u',
};

export function toAsciiTurkishHashtag(raw: string): string {
  const normalized = normalizeHashtag(raw);
  if (!normalized) return '';
  return (
    '#' +
    normalized
      .slice(1)
      .split('')
      .map((ch) => TR_TO_ASCII_MAP[ch] ?? ch)
      .join('')
  );
}

export type HashtagOrthographyMode = 'balanced' | 'tr' | 'ascii';

export interface HashtagOrthographyAnalysis {
  inputTag: string;
  trForm: string;
  asciiForm: string;
  hasDifference: boolean;
  recommendedForm: string;
  alternativeForm: string;
  recommendedStyle: 'tr' | 'ascii' | 'neutral';
  collisionRisk: 'high' | 'medium' | 'low';
  reason: string;
}

const KNOWN_TAG_ORTHOGRAPHY: Record<
  string,
  {
    trForm: string;
    asciiForm: string;
    preferred: 'tr' | 'ascii';
    collisionRisk: 'high' | 'medium' | 'low';
    reason: string;
  }
> = {
  '#golge': {
    trForm: '#gölge',
    asciiForm: '#golge',
    preferred: 'tr',
    collisionRisk: 'high',
    reason:
      'ASCII "#golge" fotoğraf/ışık gölgeleri ve yabancı kelimelerle karışır; Türkçe "#gölge" Carl Jung ve içsel psikoloji aramalarını daha temiz yakalar.',
  },
  '#golgeyanimiz': {
    trForm: '#gölgeyanımız',
    asciiForm: '#golgeyanimiz',
    preferred: 'tr',
    collisionRisk: 'low',
    reason:
      'Psikoloji nişindeki kayıtlı okurlar doğrudan Türkçe karakterli "#gölgeyanımız" aramasını ve içerik kümesini kullanır.',
  },
  '#farkindalik': {
    trForm: '#farkındalık',
    asciiForm: '#farkindalik',
    preferred: 'tr',
    collisionRisk: 'low',
    reason:
      'Türkiye Instagram’da "#farkındalık" çok daha yüksek kaydetme kalitesine sahiptir; mobilde hızlı klavye araması hedeflenirse "#farkindalik" alternatif seçilebilir.',
  },
  '#kisiselgelisim': {
    trForm: '#kişiselgelişim',
    asciiForm: '#kisiselgelisim',
    preferred: 'ascii',
    collisionRisk: 'low',
    reason:
      'Çoklu Türkçe karakter içerdiği için mobilde en yüksek hacimli arama "#kisiselgelisim" üzerinde birikir; editoryal tutarlılık için "#kişiselgelişim" seçilebilir.',
  },
  '#tukenmislik': {
    trForm: '#tükenmişlik',
    asciiForm: '#tukenmislik',
    preferred: 'tr',
    collisionRisk: 'low',
    reason:
      'Psikoloji/iş yaşamı paylaşımlarında "#tükenmişlik" öne çıkar; mobil hızlı arama için "#tukenmislik" de güçlüdür.',
  },
  '#yalnizlik': {
    trForm: '#yalnızlık',
    asciiForm: '#yalnizlik',
    preferred: 'tr',
    collisionRisk: 'low',
    reason:
      'Edebi ve felsefi Reels’lerde "#yalnızlık" yüksek kaydetme getirir; daha geniş keşfet hacmi için "#yalnizlik" alternatifi kullanılabilir.',
  },
  '#stoacilik': {
    trForm: '#stoacılık',
    asciiForm: '#stoacilik',
    preferred: 'tr',
    collisionRisk: 'low',
    reason:
      'Türkçe felsefe topluluğu etiket takibinde ağırlıklı olarak "#stoacılık" kullanır.',
  },
  '#ozsefkat': {
    trForm: '#özşefkat',
    asciiForm: '#ozsefkat',
    preferred: 'tr',
    collisionRisk: 'low',
    reason:
      '"#özşefkat" Türkçe karakterlerle anlam netliğini ve niş psikoloji kitlesini korur.',
  },
  '#ozfarkindalik': {
    trForm: '#özfarkındalık',
    asciiForm: '#ozfarkindalik',
    preferred: 'tr',
    collisionRisk: 'low',
    reason:
      'İçsel dönüşüm aramalarında "#özfarkındalık" yüksek nitelikli izleyici çeker.',
  },
  '#iyilesme': {
    trForm: '#iyileşme',
    asciiForm: '#iyilesme',
    preferred: 'tr',
    collisionRisk: 'low',
    reason:
      'Duygusal ve psikolojik iyileşme içeriklerinde "#iyileşme" çok daha yaygın ve nettir.',
  },
  '#donusum': {
    trForm: '#dönüşüm',
    asciiForm: '#donusum',
    preferred: 'tr',
    collisionRisk: 'medium',
    reason:
      'Türkçe "#dönüşüm" karakter netliği sağlar; ASCII "#donusum" bazı genel içeriklerle çakışabilir.',
  },
  '#zihinsagligi': {
    trForm: '#zihinsağlığı',
    asciiForm: '#zihinsagligi',
    preferred: 'ascii',
    collisionRisk: 'low',
    reason:
      'Çok sayıda ı/ğ karakteri içerdiğinden mobilde "#zihinsagligi" daha sık yazılır; editoryal uyum istenirse "#zihinsağlığı" seçilebilir.',
  },
  '#ruhsagligi': {
    trForm: '#ruhsağlığı',
    asciiForm: '#ruhsagligi',
    preferred: 'ascii',
    collisionRisk: 'low',
    reason:
      'Mobilde klavye kolaylığı nedeniyle "#ruhsagligi" erişimi yüksektir; anlam odaklı "#ruhsağlığı" alternatifidir.',
  },
  '#iliskiler': {
    trForm: '#ilişkiler',
    asciiForm: '#iliskiler',
    preferred: 'tr',
    collisionRisk: 'low',
    reason:
      '"#ilişkiler" ve "#iliskiler" ikisi de yüksek hacimlidir; ikisini birden koymadan konuya göre birini seçmek 5 hakta yer açar.',
  },
  '#dusunceler': {
    trForm: '#düşünceler',
    asciiForm: '#dusunceler',
    preferred: 'tr',
    collisionRisk: 'low',
    reason:
      'Felsefe ve alıntı sayfalarında "#düşünceler" daha rafine bir okur kitlesi toplar.',
  },
  '#dusunce': {
    trForm: '#düşünce',
    asciiForm: '#dusunce',
    preferred: 'tr',
    collisionRisk: 'low',
    reason:
      '"#düşünce" felsefi ve edebi gönderilerde daha temiz keşfet sağlar.',
  },
  '#olum': {
    trForm: '#ölüm',
    asciiForm: '#olum',
    preferred: 'tr',
    collisionRisk: 'high',
    reason:
      'ASCII "#olum" Türkçe günlük ("oğlum/olum") ve alakasız videolara karışır; stoacı metinlerde mutlaka "#ölüm" kullanılmalıdır.',
  },
  '#yas': {
    trForm: '#yaş',
    asciiForm: '#yas',
    preferred: 'tr',
    collisionRisk: 'high',
    reason:
      '"#yas" yas/kayıp anlamına da gelirken "#yaş" ile ayrı sayfaya düşer; bağlama göre Türkçe yazım belirsizliği önler.',
  },
  '#omur': {
    trForm: '#ömür',
    asciiForm: '#omur',
    preferred: 'tr',
    collisionRisk: 'high',
    reason:
      'Türkçe "#ömür" doğrudan Seneca/zaman temalı okurlara ulaşır; ASCII "#omur" genel isim etiketleriyle karışır.',
  },
  '#yasam': {
    trForm: '#yaşam',
    asciiForm: '#yasam',
    preferred: 'tr',
    collisionRisk: 'medium',
    reason:
      '"#yaşam" Türkçe felsefe/psikoloji akışında daha temiz etkileşim alır.',
  },
  '#guc': {
    trForm: '#güç',
    asciiForm: '#guc',
    preferred: 'tr',
    collisionRisk: 'high',
    reason:
      '"#guc" yabancı kısaltmalarla çakışır; "#güç" Türkçe anlamı net tutar.',
  },
  '#ask': {
    trForm: '#aşk',
    asciiForm: '#ask',
    preferred: 'tr',
    collisionRisk: 'high',
    reason:
      'Önemli: ASCII "#ask" İngilizce "ask (sormak)" etiketiyle çakışıp alakasız küresel akışa düşer; Türkçe içerikte kesinlikle "#aşk" kullanılmalıdır.',
  },
  '#gununsozu': {
    trForm: '#gününsözü',
    asciiForm: '#gununsozu',
    preferred: 'tr',
    collisionRisk: 'low',
    reason:
      'Günlük alıntı aramalarında "#gününsözü" geleneksel olarak daha yüksek hacme sahiptir.',
  },
  '#sagliklisinirlar': {
    trForm: '#sağlıklısınırlar',
    asciiForm: '#sagliklisinirlar',
    preferred: 'ascii',
    collisionRisk: 'low',
    reason:
      'Uzun ve 3+ Türkçe harfli bileşik etiketlerde mobilde "#sagliklisinirlar" daha kolay yazılıp aranır.',
  },
  '#yasamtarzi': {
    trForm: '#yaşamtarzı',
    asciiForm: '#yasamtarzi',
    preferred: 'ascii',
    collisionRisk: 'low',
    reason:
      'Geniş yaşam tarzı aramalarında "#yasamtarzi" kolay yazıldığı için daha çok aranır.',
  },
};

export function analyzeHashtagOrthography(
  rawTag: string,
): HashtagOrthographyAnalysis | null {
  const normalized = normalizeHashtag(rawTag);
  if (!normalized) return null;

  const asciiForm = toAsciiTurkishHashtag(normalized);
  const known = KNOWN_TAG_ORTHOGRAPHY[asciiForm];

  if (known) {
    const recommendedForm =
      known.preferred === 'ascii' ? known.asciiForm : known.trForm;
    const alternativeForm =
      known.preferred === 'ascii' ? known.trForm : known.asciiForm;
    return {
      inputTag: normalized,
      trForm: known.trForm,
      asciiForm: known.asciiForm,
      hasDifference: known.trForm !== known.asciiForm,
      recommendedForm,
      alternativeForm,
      recommendedStyle: known.preferred,
      collisionRisk: known.collisionRisk,
      reason: known.reason,
    };
  }

  const hasTurkishChars = /[çğıöşü]/.test(normalized);
  if (!hasTurkishChars) {
    return {
      inputTag: normalized,
      trForm: normalized,
      asciiForm,
      hasDifference: false,
      recommendedForm: normalized,
      alternativeForm: asciiForm,
      recommendedStyle: 'neutral',
      collisionRisk: 'low',
      reason:
        'Türkçe özel karakter (ç, ğ, ı, ö, ş, ü) içermediği için hem Türkçe hem ASCII aramada aynı sayfada indekslenir.',
    };
  }

  const turkishCharCount = (normalized.match(/[çğıöşü]/g) ?? []).length;
  const asciiRoot = asciiForm.slice(1);
  const shortAmbiguityRisk = asciiRoot.length <= 5;
  const preferred: 'tr' | 'ascii' =
    shortAmbiguityRisk || turkishCharCount <= 2 ? 'tr' : 'ascii';

  return {
    inputTag: normalized,
    trForm: normalized,
    asciiForm,
    hasDifference: normalized !== asciiForm,
    recommendedForm: preferred === 'ascii' ? asciiForm : normalized,
    alternativeForm: preferred === 'ascii' ? normalized : asciiForm,
    recommendedStyle: preferred,
    collisionRisk: shortAmbiguityRisk ? 'high' : 'low',
    reason:
      preferred === 'tr'
        ? shortAmbiguityRisk
          ? `Kısa gövdeli "${asciiForm}" yabancı veya ilgisiz kelimelerle çakışabilir; Türkçe "${normalized}" doğru kitleyi korur.`
          : `Türkçe "${normalized}" karakter netliğini korur ve psikoloji/felsefe okurunda yüksek kaydetme getirir.`
        : `${turkishCharCount}+ Türkçe harf içeren uzun etiketlerde mobil klavye araması için "${asciiForm}" daha sık yazılır.`,
  };
}

export function analyzeHashtagList(
  tags: string[],
): HashtagOrthographyAnalysis[] {
  const seen = new Set<string>();
  const analyses: HashtagOrthographyAnalysis[] = [];
  for (const raw of tags) {
    const item = analyzeHashtagOrthography(raw);
    if (!item) continue;
    if (seen.has(item.inputTag)) continue;
    seen.add(item.inputTag);
    analyses.push(item);
  }
  return analyses;
}

export function convertHashtagsByOrthography(
  tags: string[],
  mode: HashtagOrthographyMode,
): string[] {
  const result: string[] = [];
  const seenAscii = new Set<string>();

  for (const raw of tags) {
    const analysis = analyzeHashtagOrthography(raw);
    if (!analysis) continue;
    if (seenAscii.has(analysis.asciiForm)) continue;
    seenAscii.add(analysis.asciiForm);

    if (mode === 'ascii') {
      result.push(analysis.asciiForm);
    } else if (mode === 'tr') {
      result.push(analysis.trForm);
    } else {
      result.push(analysis.recommendedForm);
    }
  }
  return result;
}

export function extractTopicHashtags(options: {
  videoTitle: string;
  category: ThemeCategory;
  scenes: Array<{title: string; caption: string; voiceover: string}>;
  languageMode: OutputLanguageMode;
  aiHashtags?: string[];
  maxCount?: number;
}): string[] {
  const {
    videoTitle,
    category,
    scenes,
    languageMode,
    aiHashtags,
    maxCount = 5,
  } = options;

  const cap = Math.max(1, Math.min(5, maxCount));
  const isEn = languageMode === 'en';
  const tags: string[] = [];
  const seenAscii = new Set<string>();

  const pushTag = (raw: string) => {
    if (tags.length >= cap) return;
    const normalized = normalizeHashtag(raw);
    if (!normalized) return;
    const asciiKey = toAsciiTurkishHashtag(normalized);
    if (EXCLUDED_BRAND_HASHTAGS.has(asciiKey) || EXCLUDED_BRAND_HASHTAGS.has(normalized)) {
      return;
    }
    if (seenAscii.has(asciiKey)) return;
    seenAscii.add(asciiKey);

    if (isEn) {
      tags.push(normalized);
    } else {
      const analysis = analyzeHashtagOrthography(normalized);
      tags.push(analysis ? analysis.recommendedForm : normalized);
    }
  };

  // 1. Prefer AI-curated viral & topic-specific hashtags first
  if (Array.isArray(aiHashtags)) {
    for (const tag of aiHashtags) {
      if (tags.length >= cap) break;
      pushTag(tag);
    }
  }

  // 2. Match high-reach semantic keywords as word starts from title + scenes
  const corpus = [
    videoTitle,
    ...scenes.map((s) => `${s.title} ${s.caption} ${s.voiceover}`),
  ]
    .join(' ')
    .toLocaleLowerCase('tr-TR');
  const corpusTokens = corpus
    .replace(/[^a-z0-9çğıöşü\s]+/gi, ' ')
    .split(/\s+/)
    .filter(Boolean);

  for (const group of TOPIC_KEYWORD_HASHTAGS) {
    if (tags.length >= cap) break;
    const matched = group.keywords.some((kw) =>
      kw.includes(' ')
        ? corpus.includes(kw)
        : corpusTokens.some((tok) => tok.startsWith(kw)),
    );
    if (matched) {
      const bucket = isEn ? group.en : group.tr;
      for (const tag of bucket) {
        if (tags.length >= cap) break;
        pushTag(tag);
      }
    }
  }

  // 3. Extract strong topical standalone words from the video title if slots remain
  const titleWords = videoTitle
    .toLocaleLowerCase('tr-TR')
    .replace(/[^a-z0-9çğıöşü\s]+/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 5 && !TURKISH_STOP_WORDS.has(w));

  for (const w of titleWords.slice(0, 2)) {
    if (tags.length >= cap) break;
    pushTag(`#${w}`);
  }

  // 4. Fill remaining slots (up to 5) with highest-reach category discovery tags
  const baseBucket =
    (CATEGORY_BASE_HASHTAGS[category] ?? CATEGORY_BASE_HASHTAGS.hayat_dersi)[
      isEn ? 'en' : 'tr'
    ];
  for (const tag of baseBucket) {
    if (tags.length >= cap) break;
    pushTag(tag);
  }

  return tags.slice(0, cap);
}

/**
 * Generates ready-to-publish Reels & Carousel descriptions + hashtags
 * aligned with the active video topic, scenes, and reflection question.
 */
export function generateSocialCopy(options: {
  videoTitle: string;
  subtitle?: string;
  category: ThemeCategory;
  scenes: CarouselCopySource[];
  reflectionQuestion: string;
  languageMode: OutputLanguageMode;
  aiSocialCopy?: AiSocialCopyPayload | null;
}): GeneratedSocialCopy {
  const {
    videoTitle,
    subtitle,
    category,
    scenes,
    reflectionQuestion,
    languageMode,
    aiSocialCopy,
  } = options;

  const isEn = languageMode === 'en';
  const hashtags = extractTopicHashtags({
    videoTitle,
    category,
    scenes,
    languageMode,
    aiHashtags: aiSocialCopy?.hashtags,
  });
  const hashtagLine = hashtags.join(' ');

  const firstScene = scenes[0];
  const lastScene = scenes[scenes.length - 1];
  const conciseHighlights = scenes
    .slice(0, 5)
    .map((s, idx) => deriveConciseCarouselCardCopy(s, idx, languageMode));

  const fallbackReelsCaption = isEn
    ? [
        `${videoTitle}.`,
        '',
        subtitle?.trim() ||
          conciseHighlights[0]?.summary ||
          firstScene?.caption ||
          'A quiet reminder worth returning to.',
        lastScene
          ? deriveConciseCarouselCardCopy(lastScene, scenes.length - 1, languageMode).summary
          : '',
        '',
        reflectionQuestion,
        'Save this reel for a quiet moment & share it with someone who needs to hear it today. — @zamansiz.i',
      ]
        .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
        .join('\n')
    : [
        `${videoTitle}.`,
        '',
        subtitle?.trim() ||
          conciseHighlights[0]?.summary ||
          firstScene?.caption ||
          'Durup üzerine düşünmeye değer kısa bir hatırlatma.',
        lastScene
          ? deriveConciseCarouselCardCopy(lastScene, scenes.length - 1, languageMode).summary
          : '',
        '',
        reflectionQuestion,
        'Sakin bir anında tekrar izlemek için kaydet, bugün duymaya ihtiyacı olan biriyle paylaş. — @zamansiz.i',
      ]
        .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
        .join('\n');

  const bulletLines = conciseHighlights
    .slice(0, 3)
    .map((card, i) => `0${i + 1}. ${card.headline}`)
    .join('\n');

  const fallbackCarouselCaption = isEn
    ? [
        `${videoTitle} — 5 concise notes to swipe through.`,
        '',
        bulletLines,
        '',
        reflectionQuestion,
        'Swipe to the last slide, save the card that speaks to you, and share your thought in the comments. — @zamansiz.i',
      ]
        .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
        .join('\n')
    : [
        `${videoTitle} — Kaydırarak okuyacağın 5 özlü not.`,
        '',
        bulletLines,
        '',
        reflectionQuestion,
        'Sona kadar kaydır, sana en çok dokunan kartı kaydet ve cevabını yorumda bırak. — @zamansiz.i',
      ]
        .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
        .join('\n');

  const normalizeBrandCase = (text: string) =>
    text.replace(/@Zamansiz\.i/g, '@zamansiz.i');

  const reelsCaption = normalizeBrandCase(
    aiSocialCopy?.reelsCaption?.trim() || fallbackReelsCaption,
  );
  const carouselCaption = normalizeBrandCase(
    aiSocialCopy?.carouselCaption?.trim() || fallbackCarouselCaption,
  );

  return {
    reelsCaption,
    carouselCaption,
    hashtags,
    hashtagLine,
    reelsFullText: `${reelsCaption}\n\n${hashtagLine}`,
    carouselFullText: `${carouselCaption}\n\n${hashtagLine}`,
  };
}

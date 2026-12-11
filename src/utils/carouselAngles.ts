/**
 * "Different angle" presets for the carousel post, so the post adds something
 * new to the Reels on the same topic instead of repeating it.
 */

export type CarouselAngleId =
  | 'deep_dive'
  | 'list'
  | 'philosopher'
  | 'questions'
  | 'practice';

export interface CarouselAngle {
  id: CarouselAngleId;
  label: string;
  description: string;
  /** Instruction for the text model (Turkish) */
  instruction: string;
}

export const CAROUSEL_ANGLES: CarouselAngle[] = [
  {
    id: 'deep_dive',
    label: 'Derinlemesine',
    description: "Reels'te hissettirdiğini açıklar: bu duygu neden oluşur, arkasında ne var?",
    instruction:
      'AÇI: DERİNLEMESİNE AÇIKLAMA. Reels bu konuyu hissettirdi; post ise NEDENİNİ anlatsın. Her slayt konunun bir katmanını açsın (kökeni, zihnin bunu neden yaptığı, gündelik hayattaki görünümü, gözden kaçan gerçek, varılan kavrayış). Psikoloji veya felsefe bilgisini sade, anlaşılır dille ver; uydurma araştırma, istatistik veya isim verme.',
  },
  {
    id: 'list',
    label: 'Madde Madde',
    description: '"Bu hissin 5 işareti / 5 nedeni" gibi numaralı, kaydedilecek bir liste.',
    instruction:
      'AÇI: NUMARALI LİSTE. Kapak "X\'in 5 işareti" / "X\'in 5 nedeni" / "X hakkında 5 gerçek" kalıbında olsun (konuya en uygun olanı seç). Her slayt listenin bir maddesi olsun: carouselHeadline maddenin kısa adı (numara YAZMA, numara otomatik eklenir), carouselSummary o maddenin 1-2 cümlelik açıklaması. Maddeler birbirini tekrar etmesin.',
  },
  {
    id: 'philosopher',
    label: 'Filozof Dersleri',
    description: 'Her slaytta konuya bir düşünürün bakışı (Seneca, Camus, Jung…).',
    instruction:
      'AÇI: FİLOZOF / DÜŞÜNÜR DERSLERİ. Her slayt konuya farklı bir düşünürün bakışını anlatsın (Seneca, Marcus Aurelius, Epiktetos, Camus, Nietzsche, Schopenhauer, Jung, Kierkegaard, Rumi, Lao Tzu vb. içinden konuya gerçekten uyanlar). carouselHeadline düşünürün adı ve kısa bir başlık olsun (örn. "Seneca: Ödünç Zaman"). carouselSummary o düşünürün fikrini kendi cümlelerinle anlatsın; emin olmadığın birebir alıntıyı tırnak içinde verme.',
  },
  {
    id: 'questions',
    label: 'Kendine Sor',
    description: 'Okuyanı durup düşündüren sorular; yorumlara cevap getirir.',
    instruction:
      'AÇI: KENDİNE SOR. Her slayt okuyanın kendine sorması gereken bir soru olsun: carouselHeadline sorunun kendisi (kısa, soru işaretiyle), carouselSummary bu sorunun neden önemli olduğunu anlatan 1-2 yumuşak cümle. Sorular yüzeyden derine doğru ilerlesin.',
  },
  {
    id: 'practice',
    label: 'Küçük Adımlar',
    description: 'Bu konuda bugün yapılabilecek 5 küçük, gerçekçi adım.',
    instruction:
      'AÇI: KÜÇÜK ADIMLAR. Her slayt bu konuda bugün denenebilecek küçük, gerçekçi, nazik bir adım olsun (terapi veya tıbbi tavsiye verme, iddialı vaatte bulunma). carouselHeadline adımın kısa adı, carouselSummary nasıl ve neden yapılacağı.',
  },
];

export function getCarouselAngle(id: unknown): CarouselAngle {
  return CAROUSEL_ANGLES.find((a) => a.id === id) ?? CAROUSEL_ANGLES[0];
}

export interface CarouselAngleSlide {
  carouselHeadline: string;
  carouselSummary: string;
}

export interface CarouselAngleResult {
  coverTitle: string;
  coverSubtitle: string;
  slides: CarouselAngleSlide[];
  reflectionQuestion: string;
  carouselCaption: string;
}

const clean = (v: unknown, max: number) =>
  String(v ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);

/**
 * Makes the model output safe to use: exactly `sceneCount` slides, trimmed
 * text, and an error when the model returned too little to use.
 */
export function normalizeCarouselAngleResult(
  raw: unknown,
  sceneCount: number,
): CarouselAngleResult {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const rawSlides = Array.isArray(obj.slides) ? obj.slides : [];
  const slides = rawSlides
    .map((s) => {
      const item = (s && typeof s === 'object' ? s : {}) as Record<string, unknown>;
      return {
        carouselHeadline: clean(item.carouselHeadline, 80),
        carouselSummary: clean(item.carouselSummary, 320),
      };
    })
    .filter((s) => s.carouselHeadline && s.carouselSummary)
    .slice(0, sceneCount);

  if (slides.length < sceneCount) {
    throw new Error('Yapay zekâ yeterli slayt üretmedi, lütfen tekrar deneyin.');
  }

  return {
    coverTitle: clean(obj.coverTitle, 90),
    coverSubtitle: clean(obj.coverSubtitle, 140),
    slides,
    reflectionQuestion: clean(obj.reflectionQuestion, 160),
    carouselCaption: String(obj.carouselCaption ?? '').trim().slice(0, 2000),
  };
}

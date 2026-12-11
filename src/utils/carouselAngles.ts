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
      'AÇI: DERİNLEMESİNE AÇIKLAMA. Reels hissettirdi; post NEDENİNİ en yalın hâliyle açsın. Her slayt tek bir katmanı vursun (kökeni, zihnin tuzağı, gündelik izi, gizli gerçek, net kavrayış). Uzun açıklama yok; her cümle kısa, keskin ve sahici olsun. Uydurma istatistik veya isim verme.',
  },
  {
    id: 'list',
    label: 'Madde Madde',
    description: '"Bu hissin 5 işareti / 5 nedeni" gibi numaralı, kaydedilecek bir liste.',
    instruction:
      'AÇI: NUMARALI LİSTE. Kapak "X\'in 5 İşareti" / "X\'in 5 Nedeni" / "X Hakkında 5 Gerçek" kalıbında kısa ve çarpıcı olsun. Her slaytta carouselHeadline 2–4 kelimelik net madde adı (numara YAZMA), carouselSummary ise o maddeyi tek nefeste vuran 8–14 kelimelik keskin bir cümle olsun.',
  },
  {
    id: 'philosopher',
    label: 'Filozof Dersleri',
    description: 'Her slaytta konuya bir düşünürün bakışı (Seneca, Camus, Jung…).',
    instruction:
      'AÇI: FİLOZOF / DÜŞÜNÜR DERSLERİ. Her slayt konuya farklı bir düşünürün bakışını tek darbede versin (Seneca, Marcus Aurelius, Epiktetos, Camus, Nietzsche, Schopenhauer, Jung, Kierkegaard, Rumi, Lao Tzu içinden konuya uyanlar). carouselHeadline düşünür + 2 kelimelik öz (örn. "Seneca: Ödünç Zaman"), carouselSummary 8–15 kelimelik vurucu öz. Emin olmadığın alıntıyı tırnak içine alma.',
  },
  {
    id: 'questions',
    label: 'Kendine Sor',
    description: 'Okuyanı durup düşündüren sorular; yorumlara cevap getirir.',
    instruction:
      'AÇI: KENDİNE SOR. Her slayt okuyanı bir anlığına susturan kısa bir soru olsun: carouselHeadline 2–5 kelimelik doğrudan soru (soru işaretiyle), carouselSummary bu sorunun kalbe değen 8–14 kelimelik tek cümlelik yankısı. Sorular yüzeyden derine insin.',
  },
  {
    id: 'practice',
    label: 'Küçük Adımlar',
    description: 'Bu konuda bugün yapılabilecek 5 küçük, gerçekçi adım.',
    instruction:
      'AÇI: KÜÇÜK ADIMLAR. Her slayt bugün uygulanabilecek sade, gerçekçi tek bir adım olsun (terapi veya tıbbi tavsiye verme). carouselHeadline 2–4 kelimelik eylem adı, carouselSummary ise neden işe yaradığını 8–14 kelimede netçe anlatan vurucu tek cümle olsun.',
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

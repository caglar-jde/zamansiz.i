import type {ThemeCategory} from './sketchRenderer';

export interface CuratedPopularHeadline {
  id: string;
  topic: string;
  shortLabel: string;
  category: ThemeCategory;
  trendReason: string;
  trendTag: string;
  alternativeTitles: string[];
  /** Japanese proverb / life concept (shown under the "Japon Kavramları" filter) */
  japanese?: boolean;
}

export const CURATED_POPULAR_HEADLINES_TR: CuratedPopularHeadline[] = [
  {
    id: 'pop-tr-1',
    topic: 'Sessizce Tükenen Güçlü İnsanların Yükü',
    shortLabel: 'Sessiz Tükeniş',
    category: 'psikoloji',
    trendReason:
      'Her şeye yetişip kimseye yük olmayan insanların iç dünyasını anlattığı için en çok kaydedilen psikoloji başlıklarından biri.',
    trendTag: 'En Popüler',
    alternativeTitles: [
      'Herkesi İyileştirirken Kendini Unutanlar',
      'İyiyim Demenin Arkasındaki Yorgunluk',
      'Kimseye Anlatamadığın O Ağır Sessizlik',
    ],
  },
  {
    id: 'pop-tr-2',
    topic: 'Carl Jung: Reddettiğin Her Şey Gölgen Olur',
    shortLabel: 'Gölge Arketipi',
    category: 'filozof',
    trendReason:
      'Jung psikolojisi ve gölge benlik videoları Reels ve Shorts akışında yüksek yorum ve paylaşım alıyor.',
    trendTag: 'Yüksek Kaydetme',
    alternativeTitles: [
      'Başkalarında Seni Çıldırtan Şey Neden Sende Gizli?',
      'Karanlık Yanınla Yüzleşmeden Özgürleşemezsin',
      'Kendinden Sakladığın Parça Hayatını Yönetiyor',
    ],
  },
  {
    id: 'pop-tr-3',
    topic: 'Seneca: Ömür Kısa Değil, Biz Harcıyoruz',
    shortLabel: 'Zaman Yanılgısı',
    category: 'filozof',
    trendReason:
      'Stoacı zaman farkındalığı videoları izleyiciyi durdurup düşündürdüğü için sürekli viral oluyor.',
    trendTag: 'Stoacı Hit',
    alternativeTitles: [
      'Yaşamayı Ertelediğin Her Gün Ömründen Çalınır',
      'Sürekli Bir Şeylere Geç Kalmış Hissetmek',
      'Zamanını Çalan İnsanlara Verdiğin Sessiz İzin',
    ],
  },
  {
    id: 'pop-tr-4',
    topic: 'Doğru İnsanı Beklerken Yanlış Bağlarda Kaybolmak',
    shortLabel: 'Bağlanma Tuzağı',
    category: 'iliskiler',
    trendReason:
      'Modern ilişkilerdeki belirsizlik ve yarım kalmışlık hissi yüksek paylaşım ve etiketlenme getiriyor.',
    trendTag: 'Viral İlişkiler',
    alternativeTitles: [
      'Seni Yoran İlişkiyi Neden Hâlâ Bırakamıyorsun?',
      'Sevgi Sandığın Şey Aslında Alışkanlık Olabilir',
      'Sınır Koyduğunda Yanında Kim Kalıyor?',
    ],
  },
  {
    id: 'pop-tr-5',
    topic: 'İnsanları Memnun Etme Hastalığından Çıkış',
    shortLabel: 'Hayır Diyebilmek',
    category: 'hayat_dersi',
    trendReason:
      'İyi görünmek uğruna kendinden vazgeçmeyi anlatan içerikler kaydetme rekoru kırıyor.',
    trendTag: 'Çok Kaydedilen',
    alternativeTitles: [
      'Herkesi Mutlu Etmeye Çalışırken Kendini Kaybetmek',
      'Hayır Diyemediğin Her An Kendine Haksızlık Ediyorsun',
      'Kendini Seçtiğinde Değişen İlk Üç Şey',
    ],
  },
  {
    id: 'pop-tr-6',
    topic: 'Gürültülü Dünyada Kendini Duyabilme Sanatı',
    shortLabel: 'İçsel Sessizlik',
    category: 'hayat_dersi',
    trendReason:
      'Ekran yorgunluğu ve dijital kalabalık çağında yavaşlama ve içe dönüş temaları çok aranıyor.',
    trendTag: 'Gündem',
    alternativeTitles: [
      'Telefonsuz Geçen 15 Dakikadan Neden Korkuyoruz?',
      'Kalabalığın İçinde Kendine Yabancılaşmak',
      'Az Konuşup Derin Yaşamanın Sırrı',
    ],
  },
  {
    id: 'pop-tr-jp-1',
    topic: 'Ikigai: Sabah Seni Yataktan Kaldıran Şey',
    shortLabel: 'Ikigai',
    category: 'hayat_dersi',
    trendReason:
      'Anlam ve tükenmişlik arasında sıkışan kuşağın en çok kaydettiği Japon yaşam felsefesi.',
    trendTag: 'Japon Bilgeliği',
    alternativeTitles: [
      'Yaşamak İçin Bir Sebebin Var mı?',
      'Japonların Uzun ve Anlamlı Yaşam Sırrı',
      'Sevdiğin Şey ile Dünyanın İhtiyacı Arasında',
    ],
    japanese: true,
  },
  {
    id: 'pop-tr-jp-2',
    topic: 'Nanakorobi Yaoki: Yedi Kez Düş, Sekiz Kez Kalk',
    shortLabel: 'Nanakorobi Yaoki',
    category: 'hayat_dersi',
    trendReason:
      'Başarısızlıktan sonra yeniden ayağa kalkmayı anlatan bu Japon atasözü motivasyon içeriklerinde çok paylaşılıyor.',
    trendTag: 'Japon Atasözü',
    alternativeTitles: [
      'Düşmek Değil, Kalkmamak Kaybettirir',
      'Bir Japon Atasözünün Sana Söyledikleri',
      'Sekizinci Kez Kalkanların Hikâyesi',
    ],
    japanese: true,
  },
  {
    id: 'pop-tr-jp-3',
    topic: 'Wabi-Sabi: Kusurlu Olanın Sessiz Güzelliği',
    shortLabel: 'Wabi-Sabi',
    category: 'hayat_dersi',
    trendReason:
      'Mükemmeliyetçilik yorgunluğuna karşı kusuru kabul etmeyi öğreten kavram yüksek kaydetme alıyor.',
    trendTag: 'Japon Bilgeliği',
    alternativeTitles: [
      'Mükemmel Olmak Zorunda Değilsin',
      'Eskiyen Şeylerin Güzelliği',
      'Japonların Kusura Bakışı',
    ],
    japanese: true,
  },
  {
    id: 'pop-tr-jp-4',
    topic: 'Ichigo Ichie: Bu An Bir Daha Asla Gelmeyecek',
    shortLabel: 'Ichigo Ichie',
    category: 'hayat_dersi',
    trendReason:
      'Ekran başında kaçırılan anlara dair farkındalık yaratan bu kavram duygusal yorumlar topluyor.',
    trendTag: 'Derin Etki',
    alternativeTitles: [
      'Her Karşılaşma Bir Kez Yaşanır',
      'Son Kez Olduğunu Bilseydin',
      'Anı Kaçıranların Pişmanlığı',
    ],
    japanese: true,
  },
];

export const CURATED_POPULAR_HEADLINES_EN: CuratedPopularHeadline[] = [
  {
    id: 'pop-en-1',
    topic: 'The Quiet Exhaustion of Always Being the Strong One',
    shortLabel: 'Quiet Burnout',
    category: 'psikoloji',
    trendReason:
      'Resonates deeply with high-functioning people who hide overwhelm, driving high saves and shares.',
    trendTag: 'Most Saved',
    alternativeTitles: [
      'Why Saying "I\'m Fine" Feels So Heavy Lately',
      'When Everyone Leans on You, Who Holds You?',
      'The Hidden Cost of Never Asking for Help',
    ],
  },
  {
    id: 'pop-en-2',
    topic: 'Carl Jung: What You Resist Becomes Your Shadow',
    shortLabel: 'Shadow Self',
    category: 'filozof',
    trendReason:
      'Jungian shadow work hooks trigger strong self-reflection comments and repeat watches.',
    trendTag: 'Deep Impact',
    alternativeTitles: [
      'What Irritates You in Others Reveals What You Hide',
      'Stop Running From the Part of You That Needs Healing',
      'Your Unlived Life Is Quietly Controlling Your Choices',
    ],
  },
  {
    id: 'pop-en-3',
    topic: 'Seneca: Life Is Long If You Know How to Use It',
    shortLabel: 'Spent Time',
    category: 'filozof',
    trendReason:
      'Timeless Stoic clarity on wasted attention performs consistently well across Reels and Shorts.',
    trendTag: 'Stoic Classic',
    alternativeTitles: [
      'Stop Waiting for the Right Time to Actually Live',
      'Why You Feel Behind Even When You Never Stop Moving',
      'Every Unprotected Yes Costs a Piece of Your Life',
    ],
  },
  {
    id: 'pop-en-4',
    topic: 'Confusing Emotional Intensity With Real Love',
    shortLabel: 'Attachment Traps',
    category: 'iliskiler',
    trendReason:
      'Modern attachment dynamics and nervous-system safety are top trending relationship topics.',
    trendTag: 'Viral Hook',
    alternativeTitles: [
      'Why Calm Love Feels Strange After Chaos',
      'What Happens the Moment You Finally Set Boundaries',
      'You Miss the Potential, Not Who They Actually Were',
    ],
  },
  {
    id: 'pop-en-5',
    topic: 'Breaking the Habit of Over-Explaining Yourself',
    shortLabel: 'Quiet Boundaries',
    category: 'hayat_dersi',
    trendReason:
      'Short-form reminders about self-respect and quiet confidence earn strong bookmark rates.',
    trendTag: 'Top Saves',
    alternativeTitles: [
      'Outgrowing People-Pleasing Without Becoming Cold',
      'Not Everyone Deserves Access to Your Peace',
      'The Day You Choose Yourself Changes Everything',
    ],
  },
  {
    id: 'pop-en-jp-1',
    topic: 'Ikigai: The Reason You Get Out of Bed',
    shortLabel: 'Ikigai',
    category: 'hayat_dersi',
    trendReason:
      'A Japanese philosophy of purpose that resonates with a burnt-out generation.',
    trendTag: 'Japanese Wisdom',
    alternativeTitles: [
      'Do You Have a Reason to Live?',
      'The Japanese Secret to a Meaningful Life',
      'Where What You Love Meets What the World Needs',
    ],
    japanese: true,
  },
  {
    id: 'pop-en-jp-2',
    topic: 'Nanakorobi Yaoki: Fall Seven Times, Stand Up Eight',
    shortLabel: 'Nanakorobi Yaoki',
    category: 'hayat_dersi',
    trendReason:
      'A Japanese proverb about resilience that is widely shared in motivation feeds.',
    trendTag: 'Japanese Proverb',
    alternativeTitles: [
      'Falling Is Not Failing',
      'What One Japanese Proverb Teaches You',
      'The Eighth Time You Stand Up',
    ],
    japanese: true,
  },
  {
    id: 'pop-en-jp-3',
    topic: 'Wabi-Sabi: The Quiet Beauty of Imperfection',
    shortLabel: 'Wabi-Sabi',
    category: 'hayat_dersi',
    trendReason:
      'An antidote to perfectionism fatigue that earns high saves.',
    trendTag: 'Japanese Wisdom',
    alternativeTitles: [
      'You Do Not Have to Be Perfect',
      'The Beauty of Things That Age',
      'How the Japanese See Flaws',
    ],
    japanese: true,
  },
  {
    id: 'pop-en-jp-4',
    topic: 'Ichigo Ichie: This Moment Will Never Come Again',
    shortLabel: 'Ichigo Ichie',
    category: 'hayat_dersi',
    trendReason:
      'A reminder about presence that draws emotional comments in a screen-heavy age.',
    trendTag: 'Deep Resonance',
    alternativeTitles: [
      'Every Encounter Happens Only Once',
      'If You Knew It Was the Last Time',
      'The Moments We Scroll Past',
    ],
    japanese: true,
  },
];

export function sanitizeAlternativeTitles(
  rawAlternatives: unknown,
  primaryTopic: string,
  languageMode: 'tr' | 'en' | 'bilingual' = 'tr',
): string[] {
  const normalizedPrimary = primaryTopic.trim().toLocaleLowerCase('tr-TR');
  const seen = new Set<string>([normalizedPrimary]);
  const clean: string[] = [];

  if (Array.isArray(rawAlternatives)) {
    for (const item of rawAlternatives) {
      const candidate = String(item ?? '').replace(/\s+/g, ' ').trim();
      if (candidate.length < 6 || candidate.length > 92) continue;
      const key = candidate.toLocaleLowerCase('tr-TR');
      if (seen.has(key)) continue;
      seen.add(key);
      clean.push(candidate);
      if (clean.length >= 3) break;
    }
  }

  if (clean.length >= 2) {
    return clean;
  }

  // Deterministic popular headline variations if AI omitted alternatives
  const shortCore = primaryTopic.split(':')[0].trim() || primaryTopic.trim();
  const templates =
    languageMode === 'en'
      ? [
          `Why No One Talks About ${shortCore}`,
          `The Hidden Truth Behind ${shortCore}`,
          `${shortCore}: What Changes When You Let Go`,
        ]
      : [
          `Kimsenin Konuşmadığı Gerçek: ${shortCore}`,
          `${shortCore} Üzerine Kimsenin Söylemediği 3 Gerçek`,
          `${shortCore} Seni Nasıl Sessizce Yönetiyor?`,
        ];

  for (const tpl of templates) {
    const key = tpl.toLocaleLowerCase('tr-TR');
    if (!seen.has(key)) {
      seen.add(key);
      clean.push(tpl);
      if (clean.length >= 3) break;
    }
  }

  return clean.slice(0, 3);
}

export function getPopularAlternativeHeadlines(options: {
  categoryFilter: 'all' | 'japon' | ThemeCategory;
  languageMode: 'tr' | 'en' | 'bilingual';
  excludedTopicKeys?: Set<string>;
}): CuratedPopularHeadline[] {
  const {categoryFilter, languageMode, excludedTopicKeys} = options;
  const source =
    languageMode === 'en'
      ? CURATED_POPULAR_HEADLINES_EN
      : CURATED_POPULAR_HEADLINES_TR;

  return source.filter((item) => {
    if (categoryFilter === 'japon') {
      if (!item.japanese) return false;
    } else if (categoryFilter !== 'all' && item.category !== categoryFilter) {
      return false;
    }
    if (excludedTopicKeys?.has(item.topic.trim().toLocaleLowerCase('tr-TR'))) {
      return false;
    }
    return true;
  });
}

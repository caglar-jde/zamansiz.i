export type ThemeCategory = 'hayat_dersi' | 'filozof' | 'psikoloji' | 'iliskiler';

export type SceneSetting =
  | 'minimal_paper'
  | 'tea_room'
  | 'mountain_path'
  | 'arch_study'
  | 'city_dusk'
  | 'quiet_water'
  | 'misty_forest';

export type SceneMood = 'quiet' | 'tense' | 'luminous' | 'melancholic';

export interface SceneVisualSpec {
  setting: SceneSetting;
  settingLabel: string;
  pose: string;
  prop: string;
  companion: boolean;
  mood: SceneMood;
  symbolLabel: string;
}

export const ALLOWED_SCENE_SETTINGS: ReadonlySet<SceneSetting> = new Set([
  'minimal_paper',
  'tea_room',
  'mountain_path',
  'arch_study',
  'city_dusk',
  'quiet_water',
  'misty_forest',
]);

export const ALLOWED_SCENE_POSES: ReadonlySet<string> = new Set([
  'standing_holding',
  'sitting_looking',
  'kneeling_mending',
  'desk_creating',
  'walking_contemplating',
  'looking_up_light',
]);

export const ALLOWED_SCENE_PROPS: ReadonlySet<string> = new Set([
  'compass_needle',
  'lighthouse_beam',
  'balance_scale',
  'key_threshold',
  'paper_boat',
  'mask_truth',
  'mountain_flag',
  'heart_thread',
  'hourglass',
  'book_pages',
  'mirror_reflection',
  'lantern_light',
  'candle_flame',
  'phone_glow',
  'tea_bowl',
  'flower_bloom',
  'bridge_path',
  'boulder_hill',
  'sun_leaves',
  'bowl_whole',
  'bowl_broken',
  'bowl_gold',
]);

export const SCENE_SETTING_LABELS: Record<SceneSetting, string> = {
  minimal_paper: 'Sade Kâğıt & Odak',
  tea_room: 'Çay & Karşılıklı Sohbet',
  mountain_path: 'Ufuk & Yolculuk',
  arch_study: 'Kemer & İçsel Işık',
  city_dusk: 'Şehir Alacakaranlığı',
  quiet_water: 'Dingin Su & Yansıma',
  misty_forest: 'Sisli Koruluk',
};

export const SCENE_PROP_LABELS: Record<string, string> = {
  compass_needle: 'Pusula & Yön',
  lighthouse_beam: 'Deniz Feneri',
  balance_scale: 'Denge Terazisi',
  key_threshold: 'Anahtar & Yeni Kapı',
  paper_boat: 'Kâğıt Gemi',
  mask_truth: 'Maske & Gerçek Yüz',
  mountain_flag: 'Zirve & Hedef',
  heart_thread: 'Bağ & Kırmızı İp',
  hourglass: 'Kum Saati (Zaman)',
  book_pages: 'Açık Kitap',
  mirror_reflection: 'Ayna & İçsel Yansıma',
  lantern_light: 'Yol Feneri',
  candle_flame: 'Yanan Mum',
  phone_glow: 'Telefon & Bildirim',
  tea_bowl: 'Sıcak Çay Fincanı',
  flower_bloom: 'Filizlenen Çiçek',
  bridge_path: 'Geçiş Köprüsü',
  boulder_hill: 'Taş & Yokuş (Yük)',
  sun_leaves: 'Güneş & Yaprak',
  bowl_whole: 'Kusursuz Kâse',
  bowl_broken: 'Kırık Parçalar',
  bowl_gold: 'Altınla Onarılan Kâse',
};

export const SCENE_POSE_LABELS: Record<string, string> = {
  standing_holding: 'Ayakta & Odaklanan',
  sitting_looking: 'Oturup Düşünen',
  kneeling_mending: 'Diz Çöküp Onaran',
  desk_creating: 'Masada Üreten',
  walking_contemplating: 'Yürüyen & Sorgulayan',
  looking_up_light: 'Işığa Bakan',
};

export interface PropRecommendation {
  prop: string;
  label: string;
  reason: string;
}

/**
 * Returns 4–5 logical, scenario-matched symbolic object recommendations for a given scene
 * so users always see meaningful, context-aware objects rather than random unrelated props.
 */
export function getRecommendedPropsForScene(params: {
  topic: string;
  title?: string;
  caption?: string;
  voiceover?: string;
  category: ThemeCategory;
  sceneIndex?: number;
}): PropRecommendation[] {
  const combined = normalizeTr(
    `${params.topic} ${params.title ?? ''} ${params.caption ?? ''} ${params.voiceover ?? ''}`,
  );
  const picks: Array<{prop: string; reason: string}> = [];
  const pushUnique = (prop: string, reason: string) => {
    if (!ALLOWED_SCENE_PROPS.has(prop)) return;
    if (picks.some((p) => p.prop === prop)) return;
    picks.push({prop, reason});
  };

  // Direct semantic matches from the scene & topic text
  if (/(kintsugi|kırıl|çatlak|onar|yara|izler|broken|crack|mend)/.test(combined)) {
    pushUnique('bowl_gold', 'Onarım ve izlerin değeri');
    pushUnique('bowl_broken', 'Kırılma ve yüzleşme anı');
    pushUnique('flower_bloom', 'Yeniden filizlenme');
    pushUnique('key_threshold', 'Yeni başlangıç eşiği');
  }
  if (/(zaman|saat|geç kal|ömür|acele|bekle|time|late|rush)/.test(combined)) {
    pushUnique('hourglass', 'Geçen zaman ve farkındalık');
    pushUnique('compass_needle', 'Doğru yönü bulmak');
    pushUnique('paper_boat', 'Akışa bırakmak');
  }
  if (/(telefon|ekran|bildirim|sosyal medya|dopamin|dikkat|tüken|yorgun|phone|screen|burnout)/.test(combined)) {
    pushUnique('phone_glow', 'Dijital gürültü ve dikkat');
    pushUnique('candle_flame', 'Sakinleşme ve içsel odak');
    pushUnique('balance_scale', 'Zihin ve enerji dengesi');
    pushUnique('compass_needle', 'Kendi pusulana dönüş');
  }
  if (/(maske|sahte|rol|kıyas|başkaları|onay|gölge|ayna|kendin|mirror|mask|compare|shadow)/.test(combined)) {
    pushUnique('mask_truth', 'Toplumsal maskeyi indirmek');
    pushUnique('mirror_reflection', 'Kendinle dürüst yüzleşme');
    pushUnique('key_threshold', 'Özgürleşme kapısı');
  }
  if (/(ilişki|sevgi|yalnız|bağ|sınır|veda|insan|sohbet|dinle|partner|friend|love|boundary)/.test(combined)) {
    pushUnique('heart_thread', 'Görünmez duygusal bağ');
    pushUnique('tea_bowl', 'Samimi paylaşım anı');
    pushUnique('bridge_path', 'İki insan arasındaki köprü');
    pushUnique('balance_scale', 'Sağlıklı sınırlar ve denge');
  }
  if (/(filozof|stoac|seneca|marcus|platon|nietzsche|camus|sisifos|bilgelik|felsefe|kitap|philosoph|stoic)/.test(combined)) {
    pushUnique('book_pages', 'Kadim bilgelik ve düşünce');
    pushUnique('lighthouse_beam', 'Karanlıkta yol gösteren akıl');
    pushUnique('boulder_hill', 'İrade ve sabır sınavı');
    pushUnique('balance_scale', 'Stoacı içsel denge');
  }
  if (/(yol|hedef|zirve|cesaret|değişim|karar|korku|adım|journey|courage|goal|change)/.test(combined)) {
    pushUnique('compass_needle', 'Yön ve kararlılık');
    pushUnique('mountain_flag', 'Adım adım zirveye çıkış');
    pushUnique('key_threshold', 'Yeni bir kapı açmak');
    pushUnique('lighthouse_beam', 'Belirsizlikte rehber ışık');
  }

  // Category-specific logical backups to always fill 5 strong suggestions
  const byCategory: Record<ThemeCategory, Array<{prop: string; reason: string}>> = {
    hayat_dersi: [
      {prop: 'compass_needle', reason: 'Hayatta yön duygusu'},
      {prop: 'hourglass', reason: 'Zamanın kıymeti'},
      {prop: 'lighthouse_beam', reason: 'Zor anda rehber ışık'},
      {prop: 'key_threshold', reason: 'Farkındalık eşiği'},
      {prop: 'flower_bloom', reason: 'Sabırla büyüme'},
    ],
    filozof: [
      {prop: 'book_pages', reason: 'Felsefi derinlik'},
      {prop: 'balance_scale', reason: 'Akıl ve duygu dengesi'},
      {prop: 'lighthouse_beam', reason: 'Hakikat ve berraklık'},
      {prop: 'boulder_hill', reason: 'Dayanıklılık ve anlam'},
      {prop: 'lantern_light', reason: 'Arayış ve sorgulama'},
    ],
    psikoloji: [
      {prop: 'mask_truth', reason: 'İçsel gerçeklik ve savunma'},
      {prop: 'mirror_reflection', reason: 'Öz farkındalık'},
      {prop: 'balance_scale', reason: 'Duygusal denge'},
      {prop: 'phone_glow', reason: 'Modern zihin yorgunluğu'},
      {prop: 'candle_flame', reason: 'Zihinsel dinginlik'},
    ],
    iliskiler: [
      {prop: 'heart_thread', reason: 'Bağlanma ve yakınlık'},
      {prop: 'tea_bowl', reason: 'Birlikte anda kalmak'},
      {prop: 'bridge_path', reason: 'Empati ve iletişim'},
      {prop: 'mask_truth', reason: 'Samimiyet ve açık kalplilik'},
      {prop: 'paper_boat', reason: 'Akışına bırakmak ve veda'},
    ],
  };

  for (const item of byCategory[params.category] ?? byCategory.hayat_dersi) {
    if (picks.length >= 5) break;
    pushUnique(item.prop, item.reason);
  }

  return picks.slice(0, 5).map((p) => ({
    prop: p.prop,
    label: SCENE_PROP_LABELS[p.prop] ?? p.prop,
    reason: p.reason,
  }));
}

export type SceneFlowPresetId =
  | 'auto'
  | 'nature_journey'
  | 'city_solitude'
  | 'wisdom_chamber'
  | 'dialogue_empathy';

export interface SceneFlowStepPreset {
  setting: SceneSetting;
  pose: string;
  prop: string;
  companion: boolean;
  mood: SceneMood;
}

export interface SceneFlowPreset {
  id: SceneFlowPresetId;
  label: string;
  description: string;
  steps?: SceneFlowStepPreset[];
}

export const SCENE_FLOW_PRESETS: SceneFlowPreset[] = [
  {
    id: 'auto',
    label: 'Senaryoya Özel (Otomatik)',
    description: 'Her sahnenin metnine ve konusuna göre farklı mekânlar üretir',
  },
  {
    id: 'nature_journey',
    label: 'Doğa & Ufuk Yolculuğu',
    description: 'Sisli koruluk, dingin göl yansıması ve gün doğumu dağ yolu',
    steps: [
      {setting: 'misty_forest', pose: 'standing_holding', prop: 'lantern_light', companion: false, mood: 'quiet'},
      {setting: 'quiet_water', pose: 'sitting_looking', prop: 'mirror_reflection', companion: false, mood: 'melancholic'},
      {setting: 'mountain_path', pose: 'walking_contemplating', prop: 'boulder_hill', companion: false, mood: 'tense'},
      {setting: 'misty_forest', pose: 'kneeling_mending', prop: 'flower_bloom', companion: false, mood: 'quiet'},
      {setting: 'mountain_path', pose: 'looking_up_light', prop: 'sun_leaves', companion: false, mood: 'luminous'},
    ],
  },
  {
    id: 'city_solitude',
    label: 'Şehir & Modern Yalnızlık',
    description: 'Gece silüeti, sokak lambası, ekran ışığı ve içsel arınma',
    steps: [
      {setting: 'city_dusk', pose: 'standing_holding', prop: 'phone_glow', companion: false, mood: 'tense'},
      {setting: 'city_dusk', pose: 'walking_contemplating', prop: 'hourglass', companion: false, mood: 'melancholic'},
      {setting: 'quiet_water', pose: 'sitting_looking', prop: 'mirror_reflection', companion: false, mood: 'melancholic'},
      {setting: 'arch_study', pose: 'desk_creating', prop: 'candle_flame', companion: false, mood: 'quiet'},
      {setting: 'mountain_path', pose: 'looking_up_light', prop: 'bridge_path', companion: false, mood: 'luminous'},
    ],
  },
  {
    id: 'wisdom_chamber',
    label: 'Bilgelik & İç Mekân',
    description: 'Kemerli çalışma odası, kitaplar, yanan mum ve altın ışık',
    steps: [
      {setting: 'arch_study', pose: 'sitting_looking', prop: 'book_pages', companion: false, mood: 'quiet'},
      {setting: 'minimal_paper', pose: 'standing_holding', prop: 'hourglass', companion: false, mood: 'tense'},
      {setting: 'arch_study', pose: 'kneeling_mending', prop: 'candle_flame', companion: false, mood: 'melancholic'},
      {setting: 'tea_room', pose: 'desk_creating', prop: 'bowl_gold', companion: false, mood: 'luminous'},
      {setting: 'arch_study', pose: 'looking_up_light', prop: 'sun_leaves', companion: false, mood: 'luminous'},
    ],
  },
  {
    id: 'dialogue_empathy',
    label: 'İki Figür & Sohbet',
    description: 'Çay odası, karşılıklı paylaşım, köprü ve birlikte yürüyüş',
    steps: [
      {setting: 'tea_room', pose: 'sitting_looking', prop: 'tea_bowl', companion: true, mood: 'quiet'},
      {setting: 'city_dusk', pose: 'walking_contemplating', prop: 'bridge_path', companion: true, mood: 'tense'},
      {setting: 'quiet_water', pose: 'sitting_looking', prop: 'lantern_light', companion: true, mood: 'melancholic'},
      {setting: 'tea_room', pose: 'sitting_looking', prop: 'candle_flame', companion: true, mood: 'luminous'},
      {setting: 'mountain_path', pose: 'looking_up_light', prop: 'flower_bloom', companion: true, mood: 'luminous'},
    ],
  },
];

function normalizeTr(text: string): string {
  return (text || '').toLocaleLowerCase('tr-TR');
}

export function deriveSceneVisualPlan(params: {
  topic: string;
  title?: string;
  caption?: string;
  voiceover?: string;
  category: ThemeCategory;
  sceneIndex: number;
  explicitSetting?: string;
  explicitPose?: string;
  explicitProp?: string;
  explicitCompanion?: boolean;
  explicitMood?: string;
}): SceneVisualSpec {
  const idx = Math.max(0, Math.min(4, params.sceneIndex));
  const sceneText = normalizeTr(
    `${params.title ?? ''} ${params.caption ?? ''} ${params.voiceover ?? ''}`,
  );
  const fullText = normalizeTr(`${params.topic} ${sceneText}`);

  // 1. Determine setting dynamically from scene text + topic arc
  let setting: SceneSetting = 'minimal_paper';
  if (
    params.explicitSetting &&
    ALLOWED_SCENE_SETTINGS.has(params.explicitSetting as SceneSetting)
  ) {
    setting = params.explicitSetting as SceneSetting;
  } else if (
    /(telefon|ekran|bildirim|şehir|kalabalık|koştur|sosyal medya|dopamin|hız|gürültü|phone|screen|city|rush|crowd)/.test(
      sceneText,
    )
  ) {
    setting = 'city_dusk';
  } else if (
    /(çay|sofra|misafir|buluşma|ichigo|kahve|otur|sohbet|masada|tea|table|guest)/.test(
      sceneText,
    ) ||
    (/(ichigo|çay seremonisi|sofra)/.test(fullText) && idx !== 4)
  ) {
    setting = 'tea_room';
  } else if (
    /(ayna|yansıma|su|deniz|göl|kıyı|sessiz|hatıra|geçmiş|yüzleş|mirror|water|lake|reflect|memory)/.test(
      sceneText,
    )
  ) {
    setting = 'quiet_water';
  } else if (
    /(dağ|tepe|zirve|yol|yürü|sisifos|yokuş|ufuk|gitmek|uzak|mountain|path|hill|horizon|walk|journey)/.test(
      sceneText,
    )
  ) {
    setting = 'mountain_path';
  } else if (
    /(orman|ağaç|çiçek|tohum|yaprak|sabır|doğa|mevsim|filiz|bahar|forest|tree|flower|bloom|nature|patience)/.test(
      sceneText,
    )
  ) {
    setting = 'misty_forest';
  } else if (
    /(filozof|kitap|seneca|platon|marcus|stoac|nietzsche|camus|jung|schopenhauer|epiktetos|bilgelik|ışık|mum|felsefe|book|philosoph|wisdom|light|candle)/.test(
      sceneText,
    )
  ) {
    setting = 'arch_study';
  } else {
    // Progressive 5-scene arc tailored by topic & category so no two scenes feel static
    const categoryArcs: Record<ThemeCategory, SceneSetting[]> = {
      hayat_dersi: [
        'minimal_paper',
        'city_dusk',
        'quiet_water',
        'arch_study',
        'mountain_path',
      ],
      filozof: [
        'arch_study',
        'mountain_path',
        'quiet_water',
        'arch_study',
        'misty_forest',
      ],
      psikoloji: [
        'city_dusk',
        'quiet_water',
        'minimal_paper',
        'arch_study',
        'misty_forest',
      ],
      iliskiler: [
        'tea_room',
        'city_dusk',
        'quiet_water',
        'tea_room',
        'mountain_path',
      ],
    };
    const arc = categoryArcs[params.category] ?? categoryArcs.hayat_dersi;
    setting = arc[idx];
  }

  // 2. Determine companion figure presence (for relationships, empathy, tea, dialogue)
  let companion = false;
  if (typeof params.explicitCompanion === 'boolean') {
    companion = params.explicitCompanion;
  } else if (
    setting === 'tea_room' ||
    /(karşındak|birlikte|iki kişi|buluşma|misafir|sevgi|ilişki|dinle|insanlar|veda|sınır|together|partner|listen|friend|relationship)/.test(
      sceneText,
    )
  ) {
    companion = true;
  } else if (params.category === 'iliskiler' && (idx === 0 || idx === 3)) {
    companion = true;
  }

  // 3. Determine symbolic prop tied closely to scene text & topic
  let prop = 'lantern_light';
  if (params.explicitProp && ALLOWED_SCENE_PROPS.has(params.explicitProp)) {
    prop = params.explicitProp;
  } else if (/(kintsugi|altınla|altın toz|onarım|gold|mend)/.test(sceneText)) {
    prop = 'bowl_gold';
  } else if (/(kırıl|çatlak|parça|düşür|broken|shatter|crack)/.test(sceneText)) {
    prop = 'bowl_broken';
  } else if (/(kusursuz|sağlam|kâse|kintsugi)/.test(sceneText)) {
    prop = 'bowl_whole';
  } else if (/(telefon|ekran|bildirim|sosyal medya|dopamin|phone|screen)/.test(sceneText)) {
    prop = 'phone_glow';
  } else if (/(çay|sofra|fincan|misafir|ichigo|tea|cup)/.test(sceneText)) {
    prop = 'tea_bowl';
  } else if (/(kitap|sayfa|oku|yaz|book|page|read)/.test(sceneText)) {
    prop = 'book_pages';
  } else if (/(zaman|saat|geç kal|ömür|dakika|bekle|time|clock|hourglass|late)/.test(sceneText)) {
    prop = 'hourglass';
  } else if (/(mum|öfke|ateş|karanlık|gece|alev|candle|flame|anger|dark)/.test(sceneText)) {
    prop = 'candle_flame';
  } else if (/(maske|sahte|rol yap|mask|pretend)/.test(sceneText)) {
    prop = 'mask_truth';
  } else if (/(pusula|yön|kaybol|karar|compass|direction|lost)/.test(sceneText)) {
    prop = 'compass_needle';
  } else if (/(denge|terazi|ölçü|sınır|balance|scale|boundary)/.test(sceneText)) {
    prop = 'balance_scale';
  } else if (/(anahtar|kapı|başlangıç|özgür|key|door|unlock)/.test(sceneText)) {
    prop = 'key_threshold';
  } else if (/(fener|rehber|deniz feneri|umut ışığı|lighthouse|beacon)/.test(sceneText)) {
    prop = 'lighthouse_beam';
  } else if (/(sevgi|bağ|kalp|ilişki|yakınlık|love|bond|heart)/.test(sceneText)) {
    prop = 'heart_thread';
  } else if (/(gemi|akış|bırak|sürüklen|boat|drift|let go)/.test(sceneText)) {
    prop = 'paper_boat';
  } else if (/(zirve|hedef|cesaret|başarı|summit|goal|peak)/.test(sceneText)) {
    prop = 'mountain_flag';
  } else if (/(ayna|yansıma|kendin|gölge|mirror|shadow|self)/.test(sceneText)) {
    prop = 'mirror_reflection';
  } else if (/(felsefe|seneca|platon|stoac|philosoph)/.test(sceneText)) {
    prop = 'book_pages';
  } else if (/(yük|taş|sisifos|ağırlık|yokuş|dağ|boulder|weight|burden)/.test(sceneText)) {
    prop = 'boulder_hill';
  } else if (/(köprü|geçiş|eşik|mesafe|bridge|cross|threshold)/.test(sceneText)) {
    prop = 'bridge_path';
  } else if (/(çiçek|filiz|tohum|büyü|bahar|umut|flower|bloom|grow)/.test(sceneText)) {
    prop = 'flower_bloom';
  } else if (/(güneş|yaprak|sabah|ışık|doğa|sun|leaf|dawn)/.test(sceneText)) {
    prop = 'sun_leaves';
  } else {
    const defaultProps = [
      'compass_needle',
      'hourglass',
      'mirror_reflection',
      'lighthouse_beam',
      'key_threshold',
    ];
    prop = defaultProps[idx];
  }

  // 4. Determine character pose
  let pose = 'standing_holding';
  if (params.explicitPose && ALLOWED_SCENE_POSES.has(params.explicitPose)) {
    pose = params.explicitPose;
  } else if (prop === 'bowl_broken' || /(diz çök|onar|topla|yapıştır|mend|kneel)/.test(sceneText)) {
    pose = 'kneeling_mending';
  } else if (setting === 'tea_room' || prop === 'tea_bowl' || prop === 'book_pages') {
    pose = idx === 3 ? 'desk_creating' : 'sitting_looking';
  } else if (setting === 'mountain_path' || setting === 'city_dusk' || prop === 'boulder_hill') {
    pose = 'walking_contemplating';
  } else if (idx === 4 || /(ışık|umut|gökyüzü|anlam|özgür|light|hope|sky)/.test(sceneText)) {
    pose = 'looking_up_light';
  } else {
    const poseArc = [
      'standing_holding',
      'walking_contemplating',
      'sitting_looking',
      'desk_creating',
      'looking_up_light',
    ];
    pose = poseArc[idx];
  }

  // 5. Determine lighting mood
  let mood: SceneMood = 'quiet';
  if (
    params.explicitMood === 'quiet' ||
    params.explicitMood === 'tense' ||
    params.explicitMood === 'luminous' ||
    params.explicitMood === 'melancholic'
  ) {
    mood = params.explicitMood;
  } else if (idx === 4 || prop === 'bowl_gold' || prop === 'sun_leaves' || prop === 'flower_bloom') {
    mood = 'luminous';
  } else if (idx === 1 || prop === 'bowl_broken' || prop === 'phone_glow' || prop === 'boulder_hill') {
    mood = 'tense';
  } else if (idx === 2 || setting === 'quiet_water' || setting === 'city_dusk') {
    mood = 'melancholic';
  } else {
    mood = 'quiet';
  }

  return {
    setting,
    settingLabel: SCENE_SETTING_LABELS[setting],
    pose,
    prop,
    companion,
    mood,
    symbolLabel: SCENE_PROP_LABELS[prop] ?? 'Sembolik Obje',
  };
}

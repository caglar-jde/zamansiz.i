import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeHashtagOrthography,
  convertHashtagsByOrthography,
  deriveConciseCarouselCardCopy,
  deriveConciseCoverSubtitle,
  extractTopicHashtags,
  generateSocialCopy,
  normalizeHashtag,
} from './socialCopyGenerator';

test('deriveConciseCarouselCardCopy preserves explicit emotionally rich 2-sentence poetic notes intact', () => {
  const poeticNote =
    'Kintsugi kırığı yok saymaz; ona altınla dokunarak bir hafıza kazandırır. Çünkü onarılan şey, eskisinden daha sahici bir anlam taşır.';
  const res = deriveConciseCarouselCardCopy(
    {
      title: 'Kintsugi: Altınla Onarım',
      caption: 'Japonlar ise kırılan yeri altınla boyar.',
      voiceover:
        'Japon felsefesinde Kintsugi, kırılan bir nesneyi altın tozlu reçineyle onarmak demektir. Çatlağı saklamaz; onu görünür kılar.',
      carouselHeadline: 'Altınla Mühürlenen İz',
      carouselSummary: poeticNote,
    },
    3,
    'tr',
  );

  assert.equal(res.headline, 'Altınla Mühürlenen İz');
  assert.equal(res.summary, poeticNote);
  assert.ok(!res.summary.endsWith('…'), 'Poetic 2-sentence note should not be truncated');
});

test('deriveConciseCarouselCardCopy distills Reels narration into distinct emotionally resonant card copy', () => {
  const caption = 'Japonlar ise kırılan yeri altınla boyar.';
  const voiceover =
    'Japon felsefesinde Kintsugi, kırılan bir nesneyi altın tozlu reçineyle onarmak demektir. Çatlağı saklamaz; onu görünür kılar.';

  const res = deriveConciseCarouselCardCopy(
    {
      title: 'Kintsugi: Altınla Onarım',
      caption,
      voiceover,
    },
    3,
    'tr',
  );

  assert.equal(res.headline, 'Kintsugi: Altınla Onarım');
  assert.notEqual(res.summary, caption);
  assert.notEqual(res.summary, voiceover);
  assert.ok(res.summary.length <= 165, 'Summary should stay concise while preserving depth');
});

test('deriveConciseCoverSubtitle never falls back to verbatim scene caption', () => {
  const sub = deriveConciseCoverSubtitle({
    videoTitle: 'Kintsugi: Kırılan Yerden Parlamak',
    category: 'hayat_dersi',
    languageMode: 'tr',
  });
  assert.ok(sub.length > 10 && sub.length <= 88);
  assert.ok(!sub.includes('Bize hep kırılmamamız'));
});

test('normalizeHashtag cleans punctuation and preserves Turkish characters', () => {
  assert.equal(normalizeHashtag('Kintsugi!'), '#kintsugi');
  assert.equal(normalizeHashtag('##Farkındalık & Huzur'), '#farkındalıkhuzur');
  assert.equal(normalizeHashtag('a'), null);
});

test('extractTopicHashtags generates max 5 topic-relevant viral hashtags without #zamansizi', () => {
  const tags = extractTopicHashtags({
    videoTitle: 'Kintsugi: Kırılan Yerden Parlamak',
    category: 'hayat_dersi',
    scenes: [
      {
        title: 'Altınla Onarım',
        caption: 'Çatlağı gizleme, altınla onar.',
        voiceover: 'Kintsugi felsefesi yarayı saklamaz.',
      },
    ],
    languageMode: 'tr',
  });

  assert.ok(!tags.includes('#zamansizi'), 'Should not include #zamansizi');
  assert.ok(tags.includes('#kintsugi'), 'Should include #kintsugi');
  assert.ok(
    !tags.includes('#minimalizm'),
    'Substring "az" in "saklamaz" must not trigger #minimalizm',
  );
  assert.ok(
    !tags.includes('#andakal'),
    'Substring "an" in "kırılan" must not trigger #andakal',
  );
  assert.ok(tags.length >= 3 && tags.length <= 5, `Expected <= 5 tags, got ${tags.length}`);
  assert.equal(new Set(tags).size, tags.length, 'Hashtags must be unique');
  for (const tag of tags) {
    assert.ok(tag.startsWith('#') && !tag.includes(' '), `Invalid tag: ${tag}`);
  }
});

test('generateSocialCopy creates distinct Reels and Carousel descriptions with @zamansiz.i and 5 hashtags', () => {
  const copy = generateSocialCopy({
    videoTitle: 'Seneca: Zamanı Nasıl Harcıyoruz?',
    subtitle: 'Zaman eksik değil; onu nasıl harcadığımız önemli.',
    category: 'filozof',
    scenes: [
      {
        title: 'Kısa Değil, Harcanan Ömür',
        caption: 'Ömür kısa değil, biz onu boşa harcıyoruz.',
        voiceover: 'Seneca bundan iki bin yıl önce insanın en büyük yanılgısını yazdı.',
        carouselHeadline: 'Zaman Eksik Değil',
        carouselSummary: 'Ömür kısa değil; çoğu günü başkalarının telaşında tüketiyoruz.',
      },
      {
        title: 'Bilinçli Seçim',
        caption: 'Her evet, kendi zamanından bir hayırdır.',
        voiceover: 'Sınır koymadığın her gün başkasının planına dönüşür.',
        carouselHeadline: 'Sınır Koyma Cesareti',
        carouselSummary: 'Dikkatin nereye akıyorsa hayatın da orada şekillenir.',
      },
    ],
    reflectionQuestion: 'Bugün zamanını en çok neye harcadın?',
    languageMode: 'tr',
  });

  assert.notEqual(copy.reelsCaption, copy.carouselCaption);
  assert.ok(copy.reelsCaption.includes('Seneca'));
  assert.ok(copy.reelsCaption.includes('@zamansiz.i'));
  assert.ok(!copy.reelsCaption.includes('@Zamansiz.i'));
  assert.ok(copy.carouselCaption.includes('01. Zaman Eksik Değil'));
  assert.ok(copy.carouselCaption.includes('@zamansiz.i'));
  assert.ok(!copy.hashtags.includes('#zamansizi'));
  assert.ok(copy.hashtags.length <= 5);
  assert.ok(copy.hashtags.includes('#stoacılık') || copy.hashtags.includes('#seneca'));
  assert.ok(copy.reelsFullText.endsWith(copy.hashtagLine));
  assert.ok(copy.carouselFullText.endsWith(copy.hashtagLine));
});

test('generateSocialCopy prefers AI-generated captions, lowercases handle, and caps hashtags at 5', () => {
  const copy = generateSocialCopy({
    videoTitle: 'Dijital Tükenmişlik',
    category: 'psikoloji',
    scenes: [
      {
        title: 'Sürekli Bildirim',
        caption: 'Zihnin hiç susmuyor.',
        voiceover: 'Ekranı kapatsan da zihnin hâlâ akışta kalıyor.',
      },
    ],
    reflectionQuestion: 'Bugün ekranı ne zaman bırakabilirsin?',
    languageMode: 'tr',
    aiSocialCopy: {
      reelsCaption: 'Bildirimler susmadan zihin dinlenmez. @Zamansiz.i',
      carouselCaption: '5 kartta dijital yorgunluktan çıkış notları. @Zamansiz.i',
      hashtags: [
        '#zamansizi',
        'dijitaldetoks',
        '#zihinyorgunlugu',
        '#psikoloji',
        '#farkindalik',
        '#ruhsalhuzur',
        '#extraignored',
      ],
    },
  });

  assert.equal(copy.reelsCaption, 'Bildirimler susmadan zihin dinlenmez. @zamansiz.i');
  assert.equal(
    copy.carouselCaption,
    '5 kartta dijital yorgunluktan çıkış notları. @zamansiz.i',
  );
  assert.ok(copy.hashtags.includes('#dijitaldetoks'));
  assert.ok(!copy.hashtags.includes('#zamansizi'));
  assert.equal(copy.hashtags.length, 5);
});

test('analyzeHashtagOrthography compares #gölge vs #golge and warns about high-collision ASCII forms', () => {
  const golgeAnalysis = analyzeHashtagOrthography('#golge');
  assert.ok(golgeAnalysis);
  assert.equal(golgeAnalysis.trForm, '#gölge');
  assert.equal(golgeAnalysis.asciiForm, '#golge');
  assert.equal(golgeAnalysis.recommendedForm, '#gölge');
  assert.equal(golgeAnalysis.collisionRisk, 'high');

  const kisiselAnalysis = analyzeHashtagOrthography('#kişiselgelişim');
  assert.ok(kisiselAnalysis);
  assert.equal(kisiselAnalysis.recommendedForm, '#kisiselgelisim');
  assert.equal(kisiselAnalysis.alternativeForm, '#kişiselgelişim');
});

test('extractTopicHashtags and convertHashtagsByOrthography never waste 5 slots on #gölge + #golge duplicates', () => {
  const tags = extractTopicHashtags({
    videoTitle: 'Carl Jung ve Gölge Yanımız',
    category: 'psikoloji',
    scenes: [],
    languageMode: 'tr',
    aiHashtags: ['#gölge', '#golge', '#psikoloji', '#farkindalik', '#farkındalık'],
  });

  assert.equal(tags.filter((t) => t === '#gölge' || t === '#golge').length, 1);
  assert.equal(tags.filter((t) => t === '#farkındalık' || t === '#farkindalik').length, 1);
  assert.equal(tags.length, 5);

  const asciiMode = convertHashtagsByOrthography(['#gölge', '#golge', '#farkındalık'], 'ascii');
  assert.deepEqual(asciiMode, ['#golge', '#farkindalik']);

  const trMode = convertHashtagsByOrthography(['#golge', '#kisiselgelisim'], 'tr');
  assert.deepEqual(trMode, ['#gölge', '#kişiselgelişim']);
});


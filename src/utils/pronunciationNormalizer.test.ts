import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFinalWhisperStylePrompt,
  buildGeminiDirectorPrompt,
  buildNaturalFlowFinalWhisperPrompt,
  buildPronunciationStyleHint,
  buildPureWhisperTailStylePrompt,
  containsForeignPronunciationTerm,
  getStaleVoiceSceneIds,
  normalizeSpeechPronunciation,
  prepareFinalWhisperSpeechText,
  splitFinalWhisperClause,
} from './pronunciationNormalizer';

test('normalizeSpeechPronunciation converts Seneca and Turkish apostrophe suffixes naturally', () => {
  assert.equal(
    normalizeSpeechPronunciation("Seneca'nın dediği gibi zaman en değerli hazinedir.", 'tr'),
    "Seneka'nın dediği gibi zaman en değerli hazinedir.",
  );
  assert.equal(
    normalizeSpeechPronunciation('Seneca’ya göre asıl sorun ömrün kısalığı değildir.', 'tr'),
    'Seneka’ya göre asıl sorun ömrün kısalığı değildir.',
  );
  assert.equal(
    normalizeSpeechPronunciation('Seneca iki bin yıl önce bunu yazdı.', 'tr'),
    'Seneka iki bin yıl önce bunu yazdı.',
  );
});

test('normalizeSpeechPronunciation handles philosophers, thinkers, and foreign concepts cleanly', () => {
  assert.equal(
    normalizeSpeechPronunciation(
      "Marcus Aurelius'un notları, Nietzsche'nin cesareti ve Albert Camus'nün duruluğu.",
      'tr',
    ),
    "Markus Aurelius'un notları, Niçe'nin cesareti ve Alber Kamü'nün duruluğu.",
  );
  assert.equal(
    normalizeSpeechPronunciation(
      "Schopenhauer'ın bakışı, Descartes'ın şüphesi ve Carl Jung'un gölgesi.",
      'tr',
    ),
    "Şopenhauer'ın bakışı, Dekart'ın şüphesi ve Karl Yung'un gölgesi.",
  );
  assert.equal(
    normalizeSpeechPronunciation(
      'Carpe Diem, Ichigo Ichie ve Wabi-Sabi aynı sadeliği anlatır.',
      'tr',
    ),
    'Karpe Diyem, İçigo İçie ve Vabi Sabi aynı sadeliği anlatır.',
  );
});

test('normalizeSpeechPronunciation never corrupts ordinary Turkish words containing c/ch/j', () => {
  const turkishSentence =
    'Cesaret, cana yakın bir cevap ve sakin bir cuma akşamı huzuru getirir.';
  assert.equal(
    normalizeSpeechPronunciation(turkishSentence, 'tr'),
    turkishSentence,
  );
});

test('normalizeSpeechPronunciation leaves English-mode narration untouched', () => {
  const enSentence =
    'Seneca, Marcus Aurelius, Nietzsche, and Albert Camus wrote about time.';
  assert.equal(normalizeSpeechPronunciation(enSentence, 'en'), enSentence);
});

test('buildPronunciationStyleHint returns language-appropriate TTS guidance', () => {
  assert.ok(buildPronunciationStyleHint('tr').includes('Seneka'));
  assert.ok(buildPronunciationStyleHint('en').includes('international proper nouns'));
});

test('getStaleVoiceSceneIds detects edited and missing scenes accurately', () => {
  const scenes = [
    {id: 1, voiceover: 'Yeni düzenlenen Seneca metni.'},
    {id: 2, voiceover: 'Aynı kalan sahne metni.'},
    {id: 3, voiceover: 'Henüz sesi olmayan sahne.'},
  ];
  const sceneAudios: Record<number, string> = {
    1: '/old-scene-1.wav',
    2: '/scene-2.wav',
  };
  const voicedSceneTexts: Record<number, string> = {
    1: 'Eski sahne metni.',
    2: 'Aynı kalan sahne metni.',
  };

  assert.deepEqual(
    getStaleVoiceSceneIds(scenes, sceneAudios, voicedSceneTexts),
    [1, 3],
  );
});

test('prepareFinalWhisperSpeechText adds breath cadence before heart-piercing closing sentence', () => {
  const prepared = prepareFinalWhisperSpeechText(
    "Seneca haklıydı. Herkesi affettin, ama kendi gölgene bir kez bile sarılmadın.",
    'tr',
  );
  assert.equal(
    prepared,
    "Seneca haklıydı. ... Herkesi affettin, ama kendi gölgene bir kez bile sarılmadın.",
  );

  const normalizedThenPrepared = prepareFinalWhisperSpeechText(
    normalizeSpeechPronunciation("Seneca haklıydı. Kendi gölgene sarılmadın.", 'tr'),
    'tr',
  );
  assert.ok(normalizedThenPrepared.includes('Seneka'));
  assert.ok(normalizedThenPrepared.includes('...'));
});

test('buildFinalWhisperStylePrompt encodes quiet intimate whisper instructions', () => {
  const trPrompt = buildFinalWhisperStylePrompt('Warm baritone', 'tr');
  assert.ok(trPrompt.toLowerCase().includes('whisper'));
  assert.ok(trPrompt.includes('Turkish'));

  const enPrompt = buildFinalWhisperStylePrompt('Warm baritone', 'en');
  assert.ok(enPrompt.toLowerCase().includes('whisper'));
  assert.ok(enPrompt.includes('English'));
});

test('splitFinalWhisperClause preserves complete natural 2-4 word closing phrases without chopping predicates', () => {
  const yokOlmaktirShort = splitFinalWhisperClause(
    'sessizce "yok" olmaktır o.',
    'tr',
  );
  assert.equal(yokOlmaktirShort.leadText, 'sessizce');
  assert.equal(yokOlmaktirShort.whisperText, 'yok olmaktır o.');

  const yokOlmaktirFull = splitFinalWhisperClause(
    'Günün sonunda herkes gitti, sessizce yok olmaktır o.',
    'tr',
  );
  assert.equal(yokOlmaktirFull.leadText, 'Günün sonunda herkes gitti, sessizce');
  assert.equal(yokOlmaktirFull.whisperText, 'yok olmaktır o.');

  const hiclikExample = splitFinalWhisperClause(
    '... sen sadece bir hiçlikle kaldın.',
    'tr',
  );
  assert.equal(hiclikExample.leadText, '... sen sadece bir');
  assert.equal(hiclikExample.whisperText, 'hiçlikle kaldın.');

  const vakitExample = splitFinalWhisperClause(
    '... çünkü vakit, senin uyandığın anda başlar',
    'tr',
  );
  assert.equal(vakitExample.leadText, '... çünkü vakit,');
  assert.equal(vakitExample.whisperText, 'senin uyandığın anda başlar');

  const kintsugiExample = splitFinalWhisperClause(
    'Çünkü seni sen yapan şey kırılmamış olman değil; onarılma biçimindir.',
    'tr',
  );
  assert.equal(
    kintsugiExample.leadText,
    'Çünkü seni sen yapan şey kırılmamış olman değil;',
  );
  assert.equal(kintsugiExample.whisperText, 'onarılma biçimindir.');

  const twoSentences = splitFinalWhisperClause(
    'Herkesi affettin, her yükü taşıdın. Kendini bırakma artık.',
    'tr',
  );
  assert.equal(twoSentences.leadText, 'Herkesi affettin, her yükü taşıdın.');
  assert.equal(twoSentences.whisperText, 'Kendini bırakma artık.');

  const enExample = splitFinalWhisperClause(
    'In the end, everyone leaves and only silence remains.',
    'en',
  );
  assert.equal(enExample.leadText, 'In the end, everyone leaves and only');
  assert.equal(enExample.whisperText, 'silence remains.');
});

test('buildNaturalFlowFinalWhisperPrompt directs single-breath organic whisper across the full closing phrase', () => {
  const prompt = buildNaturalFlowFinalWhisperPrompt(
    'Warm baritone',
    'tr',
    'Günün sonunda herkes gitti, sessizce',
    'yok olmaktır o.',
  );
  assert.ok(prompt.includes('ONE continuous'));
  assert.ok(prompt.includes('"Günün sonunda herkes gitti, sessizce"'));
  assert.ok(prompt.includes('"yok olmaktır o."'));
  assert.ok(prompt.includes('Turkish'));

  const tailPrompt = buildPureWhisperTailStylePrompt('Warm baritone', 'tr', 'yok');
  assert.ok(tailPrompt.toLowerCase().includes('whisper'));
});

test('containsForeignPronunciationTerm detects foreign nouns without false positives on pure Turkish', () => {
  assert.equal(containsForeignPronunciationTerm('Günün sonunda herkes gitti, sessizce yok olmaktır o.'), false);
  assert.equal(containsForeignPronunciationTerm("Seneca'nın dediği gibi zaman en değerli hazinedir."), true);
  assert.equal(containsForeignPronunciationTerm('Carl Jung gölge arketipinden söz eder.'), true);
});

test('buildGeminiDirectorPrompt embeds native [whispering] tag without crisp-diction override', () => {
  const prompt = buildGeminiDirectorPrompt({
    textPayload: 'Günün sonunda herkes gitti, sessizce yok olmaktır o.',
    style: 'Warm intimate Turkish storyteller',
    language: 'tr',
    whisperSplit: {
      leadText: 'Günün sonunda herkes gitti, sessizce',
      whisperText: 'yok olmaktır o.',
    },
  });
  assert.ok(prompt.includes('### DIRECTOR NOTES'));
  assert.ok(prompt.includes('### TRANSCRIPT'));
  assert.ok(prompt.includes('Günün sonunda herkes gitti, sessizce [whispering] yok olmaktır o.'));
  assert.ok(!prompt.includes('crisp studio diction'));
});






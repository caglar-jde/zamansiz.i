import test from 'node:test';
import assert from 'node:assert/strict';
import {getFaceParams, inferSceneEmotion} from './characterEmotion';

test('sad narration gives a sad face, not a smile', () => {
  const s = inferSceneEmotion({
    text: 'Onu kaybettiğinde yalnızlık bir gölge gibi sessizce yanına oturdu.',
    mood: 'quiet',
  });
  assert.equal(s.emotion, 'sorrow');
  const f = getFaceParams(s, 0.6);
  assert.ok(f.mouthCurve < -0.3, `mouth ${f.mouthCurve}`);
  assert.ok(f.browInnerLift > 0.3);
  assert.ok(f.eyeOpen < 0.8);
  assert.ok(f.headDrop > 3);
});

test('each feeling is recognised from Turkish text', () => {
  assert.equal(inferSceneEmotion({text: 'Hep bir şeylere yetişmeye çalışırken nefesin daralıyor, korkuyorsun.'}).emotion, 'anxious');
  assert.equal(inferSceneEmotion({text: 'Yeter artık, bu haksızlığa isyan et!'}).emotion, 'defiant');
  assert.equal(inferSceneEmotion({text: 'Neden hep başkalarının gözünden yaşıyorsun?'}).emotion, 'reflective');
  assert.equal(inferSceneEmotion({text: 'Bırak, olduğu gibi kabul et; huzur oradadır.'}).emotion, 'serene');
  assert.equal(inferSceneEmotion({text: 'Kırıldığın yerden ışık sızar, yeniden başlarsın.'}).emotion, 'hopeful');
});

test('no feeling words: the scene mood decides', () => {
  assert.equal(inferSceneEmotion({text: 'Masada bir fincan duruyor.', mood: 'melancholic'}).emotion, 'sorrow');
  assert.equal(inferSceneEmotion({text: 'Masada bir fincan duruyor.', mood: 'luminous'}).emotion, 'hopeful');
});

test('"umut yok" is not hopeful', () => {
  assert.notEqual(inferSceneEmotion({text: 'Artık hiçbir umut kalmadı.'}).emotion, 'hopeful');
});

test('the face reacts when the strong word is spoken, then eases back', () => {
  const s = inferSceneEmotion({text: 'Her şey yolundaydı ama sonra onu kaybettin ve hiçbir şey eskisi gibi olmadı.', mood: 'quiet'});
  const beat = s.beats.find((b) => b.emotion === 'sorrow');
  assert.ok(beat);
  const before = getFaceParams(s, Math.max(0, beat.at - 0.1));
  const during = getFaceParams(s, beat.at + 0.07);
  assert.ok(during.mouthCurve < before.mouthCurve, `${during.mouthCurve} vs ${before.mouthCurve}`);
});

test('final whisper: eyes close and the head lowers at the end', () => {
  const s = inferSceneEmotion({text: 'Belki de geç kalmadın; sadece kendi saatine göre yaşamayı unuttun.', isFinalScene: true});
  const start = getFaceParams(s, 0.3);
  const end = getFaceParams(s, 0.98);
  assert.ok(end.eyeOpen < start.eyeOpen * 0.4);
  assert.ok(end.headDrop > start.headDrop + 3);
});

test('tears only appear for strong sorrow, later in the line', () => {
  const s = inferSceneEmotion({text: 'Kaybettin, ağladın, yalnız kaldın ve özledin.', mood: 'melancholic'});
  assert.equal(getFaceParams(s, 0.1).tear, 0);
  assert.ok(getFaceParams(s, 0.9).tear > 0.3);
  const happy = inferSceneEmotion({text: 'Umutla yeniden başladın.'});
  assert.equal(getFaceParams(happy, 0.9).tear, 0);
});

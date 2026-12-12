import test from 'node:test';
import assert from 'node:assert/strict';
import {applyTurkishLongVowelMarks} from './turkishLongVowels';

test('adds the circumflex to long-vowel words, with suffixes and capitals kept', () => {
  assert.equal(applyTurkishLongVowelMarks('Mesafeyi korumak'), 'Mesâfeyi korumak');
  assert.equal(applyTurkishLongVowelMarks('aradaki mesafe büyüdü'), 'aradaki mesâfe büyüdü');
  assert.equal(applyTurkishLongVowelMarks('Bu bir hikayeydi.'), 'Bu bir hikâyeydi.');
  assert.equal(applyTurkishLongVowelMarks('rüzgarın sesi, kağıdın değil kağıtların'), 'rüzgârın sesi, kağıdın değil kâğıtların');
  assert.equal(applyTurkishLongVowelMarks('İMKANSIZ'), 'İMKÂNSIZ');
  assert.equal(applyTurkishLongVowelMarks('Hala bekliyorsun.'), 'Hâlâ bekliyorsun.');
});

test('leaves other words and already-marked words alone', () => {
  assert.equal(applyTurkishLongVowelMarks('mekanik bir saat'), 'mekanik bir saat');
  assert.equal(applyTurkishLongVowelMarks('halam geldi'), 'halam geldi');
  assert.equal(applyTurkishLongVowelMarks('kafile yola çıktı'), 'kafile yola çıktı');
  assert.equal(applyTurkishLongVowelMarks('mesâfe zaten doğru'), 'mesâfe zaten doğru');
  assert.equal(applyTurkishLongVowelMarks('aşıklar ve aşığın kalbi'), 'âşıklar ve âşığın kalbi');
});

test('fedâ and other long-vowel words found in scripts', () => {
  assert.equal(applyTurkishLongVowelMarks('Her şeyi feda ettin.'), 'Her şeyi fedâ ettin.');
  assert.equal(applyTurkishLongVowelMarks('Fedakarlık ve vefa'), 'Fedâkârlık ve vefâ');
  assert.equal(applyTurkishLongVowelMarks('elveda dedi, mazi ve hatıralar'), 'elvedâ dedi, mâzi ve hâtıralar');
  assert.equal(applyTurkishLongVowelMarks('Duaların manası'), 'Duâların mânâsı');
  assert.equal(applyTurkishLongVowelMarks('ebedi bir veda'), 'ebedî bir vedâ');
});

test('look-alike words stay untouched', () => {
  assert.equal(applyTurkishLongVowelMarks('vefat etti, bekar kaldı'), 'vefat etti, bekar kaldı');
  assert.equal(applyTurkishLongVowelMarks('manav, manastır, manşet'), 'manav, manastır, manşet');
  assert.equal(applyTurkishLongVowelMarks('fanila ve duvar'), 'fanila ve duvar');
  assert.equal(applyTurkishLongVowelMarks('ebediyen'), 'ebediyen');
});

test('strips accidental circumflex from everyday Turkish words like aynâ', () => {
  assert.equal(applyTurkishLongVowelMarks('Aynâya baktığında'), 'Aynaya baktığında');
  assert.equal(applyTurkishLongVowelMarks('zamân ve insân'), 'zaman ve insan');
});

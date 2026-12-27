import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseTracks, language, languageList } from '../src/tracks.js';

const rules = { audioLangs: ['da', 'en'], subLangs: ['da', 'en'], others: 'drop', subsOn: 'auto', original: 'en' };
const disc = (audio, subs) => [{ id: 0, type: 'video' }, ...audio.map((lang, i) => ({ id: i + 1, type: 'audio', lang })), ...subs.map((lang, i) => ({ id: i + 11, type: 'subtitles', lang: lang?.replace('!', '') ?? null, forced: Boolean(lang?.endsWith('!')) }))];
const pick = (audio, subs, extra) => {
  const r = chooseTracks(disc(audio, subs), { ...rules, ...extra });
  return [r.audio.map((t) => t.lang), r.subs.map((t) => t.lang), r.defaultAudio, r.defaultSub];
};
test('dansk først, så engelsk', () => assert.deepEqual(pick(['en', 'sv', 'da'], ['sv', 'en', 'da']), [['da', 'en'], ['da', 'en'], 3, null]));
test('engelsk lyd giver danske undertekster', () => assert.deepEqual(pick(['en'], ['en', 'da']), [['en'], ['da', 'en'], 1, 12]));
test('uden danske undertekster bruges engelske', () => assert.deepEqual(pick(['en'], ['sv', 'en']), [['en'], ['en'], 1, 12]));
test('originalsproget beholdes og bruges, når listen ikke findes', () => assert.deepEqual(pick(['fr', 'ja'], ['en'], { original: 'ja' }), [['ja'], ['en'], 2, 11]));
test('aldrig uden lyd', () => assert.deepEqual(pick(['fr', 'de'], [], { original: 'ja' }), [['fr', 'de'], [], 1, null]));
test('ukendt sprog beholdes', () => assert.deepEqual(pick([null, 'da', 'sv'], [null]), [['da', null], [null], 2, null]));
test('andre sprog kan beholdes sidst', () => assert.deepEqual(pick(['sv', 'en', 'da'], ['sv', 'da'], { others: 'keep' })[0], ['da', 'en', 'sv']));
test('tvungne undertekster til dansk lyd, og altid/aldrig', () => {
  assert.equal(pick(['da'], ['da', 'da!'])[3], 12);
  assert.equal(pick(['da'], ['da'], { subsOn: 'always' })[3], 11);
  assert.equal(pick(['en'], ['da'], { subsOn: 'never' })[3], null);
});
test('sprogkoder', () => {
  assert.deepEqual([language('dan'), language('eng'), language('und'), language('')], ['da', 'en', null, null]);
  assert.deepEqual(languageList('da, EN,da,x"'), ['da', 'en']);
});

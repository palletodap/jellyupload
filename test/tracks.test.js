import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseTracks, discTracks, language, languageList, matchDisc, planTracks } from '../src/tracks.js';

const rules = { audioLangs: ['da', 'en'], subLangs: ['da', 'en'], others: 'drop', subsOn: 'auto', original: 'en' };
const disc = (audio, subs) => [{ id: 0, type: 'video' }, ...audio.map((lang, i) => ({ id: i + 1, type: 'audio', lang })), ...subs.map((lang, i) => ({ id: i + 11, type: 'subtitles', lang: lang?.replace('!', '') ?? null, forced: Boolean(lang?.endsWith('!')) }))];
const pick = (audio, subs, extra) => {
  const r = chooseTracks(disc(audio, subs), { ...rules, ...extra });
  return [r.audio.map((t) => t.lang), r.subs.map((t) => t.lang), r.defaultAudio, r.defaultSub];
};
test('first choice first, then the second', () => assert.deepEqual(pick(['en', 'sv', 'da'], ['sv', 'en', 'da']), [['da', 'en'], ['da', 'en'], 3, null]));
test('foreign audio turns on preferred subtitles', () => assert.deepEqual(pick(['en'], ['en', 'da']), [['en'], ['da', 'en'], 1, 12]));
test('falls back to the second subtitle language', () => assert.deepEqual(pick(['en'], ['sv', 'en']), [['en'], ['en'], 1, 12]));
test('original language is kept and used when no listed language exists', () => assert.deepEqual(pick(['fr', 'ja'], ['en'], { original: 'ja' }), [['ja'], ['en'], 2, 11]));
test('never without audio', () => assert.deepEqual(pick(['fr', 'de'], [], { original: 'ja' }), [['fr', 'de'], [], 1, null]));
test('unknown language is kept', () => assert.deepEqual(pick([null, 'da', 'sv'], [null]), [['da', null], [null], 2, null]));
test('other languages can be kept last', () => assert.deepEqual(pick(['sv', 'en', 'da'], ['sv', 'da'], { others: 'keep' })[0], ['da', 'en', 'sv']));
test('forced subtitles for understood audio, and always/never', () => {
  assert.equal(pick(['da'], ['da', 'da!'])[3], 12);
  assert.equal(pick(['da'], ['da'], { subsOn: 'always' })[3], 11);
  assert.equal(pick(['en'], ['da'], { subsOn: 'never' })[3], null);
});
test('a missing language on the disc does not become English', () => {
  const tracks = () => [{ type: 'audio', lang: 'en' }, { type: 'audio', lang: 'en' }];
  assert.deepEqual(matchDisc(tracks(), { audio: [{ lang: null }, { lang: 'en' }], subs: [] }).map((t) => t.lang), [null, 'en']);
  assert.deepEqual(matchDisc(tracks(), { audio: [{ lang: null }], subs: [] }).map((t) => t.lang), ['en', 'en']);
});
test('language codes', () => {
  assert.deepEqual([language('dan'), language('eng'), language('und'), language('')], ['da', 'en', null, null]);
  assert.deepEqual(languageList('da, EN,da,x"'), ['da', 'en']);
});

test('tracks ticked before the rip win over the settings', () => {
  const onDisc = { audio: [{ lang: 'en', channels: 6 }, { lang: 'da', channels: 2 }, { lang: 'en', channels: 2, commentary: true }], subs: [{ lang: 'da' }, { lang: 'en' }, { lang: 'sv' }, { lang: 'da' }] };
  assert.deepEqual(discTracks(onDisc).map((t) => t.key), ['audio/en/1', 'audio/da/1', 'audio/en/2', 'subtitles/da/1', 'subtitles/en/1', 'subtitles/sv/1', 'subtitles/da/2']);
  assert.deepEqual(planTracks(onDisc, rules).keys, ['audio/da/1', 'audio/en/1', 'audio/en/2', 'subtitles/da/1', 'subtitles/da/2', 'subtitles/en/1']);
  const picked = { 'audio/da/1': false, 'audio/en/2': false, 'subtitles/sv/1': true, 'subtitles/da/2': false };
  assert.deepEqual(planTracks(onDisc, { ...rules, picked }).keys, ['audio/en/1', 'subtitles/da/1', 'subtitles/en/1', 'subtitles/sv/1']);
  // A title with only what was turned off still gets sound.
  assert.deepEqual(planTracks({ audio: [{ lang: 'da' }], subs: [] }, { ...rules, picked }).keys, ['audio/da/1']);

  // The same choice on the file. An empty subtitle has been left out, so the two Danish ones cannot be told apart: keep it.
  const file = () => [...['en', 'da', 'en'].map((lang, i) => ({ id: i + 1, type: 'audio', lang })), ...['en', 'sv', 'da'].map((lang, i) => ({ id: i + 11, type: 'subtitles', lang, forced: false }))];
  const kept = (p) => { const r = chooseTracks(matchDisc(file(), onDisc), { ...rules, picked: p }); return [r.audio.map((t) => t.id), r.subs.map((t) => t.id)]; };
  assert.deepEqual(kept(picked), [[1], [13, 11, 12]]);
  assert.deepEqual(kept({ ...picked, 'subtitles/da/1': false }), [[1], [11, 12]]);
  assert.equal(matchDisc(file(), onDisc)[2].commentary, true);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SONGS, musicStep, midiToHz, PHRASE_STEPS } from '../js/music.js';
import { getMap, availableMaps } from '../js/maps.js';

test('música: cada mapa disponible tiene su canción', () => {
  for (const id of availableMaps()) assert.ok(SONGS[getMap(id).music], id);
  assert.equal(Math.round(midiToHz(69)), 440);
});

test('música: notas válidas, deterministas y la frase se repite', () => {
  for (const song of Object.values(SONGS)) {
    let leads = 0;
    for (let s = 0; s < PHRASE_STEPS * 2; s++) {
      const a = musicStep(song, s);
      assert.deepEqual(a, musicStep(song, s));
      assert.deepEqual(a, musicStep(song, s + PHRASE_STEPS));
      for (const n of a) {
        assert.ok(['pad', 'bass', 'lead', 'hat'].includes(n.part));
        assert.ok(n.dur > 0 && n.vol > 0 && n.vol < 0.2);
        if (n.part !== 'hat') assert.ok(n.midi >= 24 && n.midi <= 96, 'nota ' + n.midi);
        if (n.part === 'lead') leads++;
      }
    }
    assert.ok(leads > 30, 'la melodía tiene notas');
    // cada compás empieza con el acorde
    assert.equal(musicStep(song, 0).filter((n) => n.part === 'pad').length, song.prog[0].length);
  }
});

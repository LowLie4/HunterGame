// Música de cada mapa como DATOS y un secuenciador puro (sin Web Audio ni DOM, se prueba con Node).
// Cada paso es una corchea. musicStep(canción, paso) devuelve las notas que suenan en ese paso;
// audio.js las convierte en sonido. La melodía sale de los acordes con una semilla y se repite
// cada 8 compases, así suena a canción y no a notas al azar.
import { makeRng, hashString } from './rng.js';

// key: nota MIDI de la tónica. prog: acordes (semitonos sobre la tónica), uno por compás.
export const SONGS = {
  // Casa de la abuela: tranquila y hogareña (do mayor)
  casa: { bpm: 92, key: 60, prog: [[0, 4, 7], [-3, 0, 4], [-7, -3, 0], [-5, -1, 2]], lead: 'triangle', pad: 'sine', bass: 'triangle', density: 0.5, hat: 0, bell: false },
  // Supermercado: música de hilo musical saltarina (fa mayor)
  super: { bpm: 112, key: 65, prog: [[0, 4, 7], [5, 9, 12], [2, 5, 9], [7, 11, 14]], lead: 'square', pad: 'triangle', bass: 'triangle', density: 0.62, hat: 0.03, bell: false },
  // Colegio: alegre y con ritmo de recreo (sol mayor)
  colegio: { bpm: 104, key: 67, prog: [[0, 4, 7], [-5, -1, 2], [-3, 0, 4], [-7, -3, 0]], lead: 'triangle', pad: 'triangle', bass: 'triangle', density: 0.58, hat: 0.02, bell: false },
  // Oficina: ritmo ligero de ascensor, con algo de swing (re mayor)
  oficina: { bpm: 96, key: 62, prog: [[0, 4, 7, 11], [-3, 0, 4, 7], [2, 5, 9, 12], [-5, -1, 2, 5]], lead: 'sine', pad: 'triangle', bass: 'triangle', density: 0.5, hat: 0.025, bell: true },
  // Barco de crucero: aire caribeño de vacaciones, con campanitas (mi bemol mayor)
  barco: { bpm: 116, key: 63, prog: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [0, 4, 7], [-3, 0, 4], [5, 9, 12], [7, 11, 14, 17], [0, 4, 7]], lead: 'triangle', pad: 'sine', bass: 'triangle', density: 0.66, hat: 0.035, bell: true },
  // Granja: country alegre con banjo imaginario (sol mayor)
  granja: { bpm: 120, key: 67, prog: [[0, 4, 7], [0, 4, 7], [5, 9, 12], [0, 4, 7], [7, 11, 14], [5, 9, 12], [7, 11, 14], [0, 4, 7]], lead: 'square', pad: 'triangle', bass: 'triangle', density: 0.68, hat: 0.03, bell: false },
  // Juguetería de noche: caja de música algo misteriosa (la menor)
  jugueteria: { bpm: 78, key: 57, prog: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]], lead: 'sine', pad: 'sine', bass: 'sine', density: 0.42, hat: 0, bell: true },
};

export const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export const PHRASE_STEPS = 64; // 8 compases de 8 corcheas

// Notas de un paso: { part: 'pad'|'bass'|'lead'|'hat', midi, dur (en corcheas), vol }
export function musicStep(song, step) {
  const s = ((step % PHRASE_STEPS) + PHRASE_STEPS) % PHRASE_STEPS;
  const bar = Math.floor(s / 8), i = s % 8;
  const chord = song.prog[bar % song.prog.length];
  const rng = makeRng(hashString(song.key + ':' + song.bpm + ':' + s));
  const out = [];
  if (i === 0) for (const n of chord) out.push({ part: 'pad', midi: song.key + n - 12, dur: 8, vol: 0.035 });
  if (i === 0) out.push({ part: 'bass', midi: song.key + chord[0] - 24, dur: 3, vol: 0.09 });
  if (i === 4) out.push({ part: 'bass', midi: song.key + chord[2] - 24, dur: 3, vol: 0.07 });
  // Melodía: más probable en las partes fuertes; el último compás de la frase acaba en la tónica
  const strong = i % 2 === 0;
  if (bar === 7 && i >= 4) {
    if (i === 4) out.push({ part: 'lead', midi: song.key + 12, dur: 4, vol: 0.05 });
  } else if (rng() < (strong ? song.density + 0.2 : song.density - 0.2)) {
    const tone = chord[Math.floor(rng() * chord.length)];
    const pass = rng() < 0.2 ? (rng() < 0.5 ? 2 : -1) : 0;      // nota de paso de vez en cuando
    out.push({ part: 'lead', midi: song.key + 12 + tone + pass, dur: strong && rng() < 0.4 ? 2 : 1, vol: 0.05 });
  }
  if (song.hat && i % 2 === 1) out.push({ part: 'hat', midi: 0, dur: 0.5, vol: song.hat });
  return out;
}

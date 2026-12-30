import test from 'node:test';
import assert from 'node:assert/strict';
import { demoProject, editorRows, newClip, normalizeProject, resizeClip, resolveOverlaps, songAt, songBars, PRESETS, defaultParams } from '../app/js/model.js';
import { encodeMidi, encodeWav } from '../app/js/export.js';

test('la démo survit à un aller-retour JSON', () => {
  const p = demoProject();
  assert.deepEqual(normalizeProject(JSON.parse(JSON.stringify(p))), p);
});
test('un projet abîmé est réparé ou refusé', () => {
  assert.throws(() => normalizeProject({}));
  assert.throws(() => normalizeProject(null));
  const p = normalizeProject({ bpm: 9999, scale: 'constructor', tracks: [{ preset: '__proto__' }], scenes: [{ clips: [{ bars: 3, notes: [{ s: 15, l: 99, p: 999, v: 'x' }, null] }] }], song: [{ scene: 'inconnue' }] });
  assert.equal(p.bpm, 200); assert.equal(p.scale, 'minor'); assert.equal(p.song.length, 0);
  assert.deepEqual(p.scenes[0].clips[0].notes, [{ s: 15, l: 1, p: 96, v: 0.8 }]);
});
test('allonger un clip répète son contenu, raccourcir le coupe', () => {
  const c = newClip(1); c.notes = [{ s: 12, l: 4, p: 60, v: 1 }];
  resizeClip(c, 4); assert.deepEqual(c.notes.map((n) => n.s), [12, 28, 44, 60]);
  resizeClip(c, 1); assert.deepEqual(c.notes.map((n) => n.s), [12]);
});
test('les chevauchements sont résolus au profit de la note éditée', () => {
  const c = newClip(1), n = { s: 4, l: 4, p: 60, v: 1 };
  c.notes = [{ s: 0, l: 6, p: 60, v: 1 }, { s: 6, l: 2, p: 60, v: 1 }, { s: 5, l: 1, p: 62, v: 1 }, n];
  resolveOverlaps(c, n);
  assert.deepEqual(c.notes.map((x) => [x.s, x.l, x.p]), [[0, 4, 60], [5, 1, 62], [4, 4, 60]]);
});
test('position dans le morceau', () => {
  const p = demoProject();
  assert.equal(songAt(p, 0).index, 0); assert.equal(songAt(p, 4).index, 1); assert.equal(songAt(p, songBars(p)), null);
});
test('les notes hors gamme restent visibles dans l’éditeur', () => {
  const p = demoProject(), c = newClip(1); c.notes = [{ s: 0, l: 1, p: 61, v: 1 }];
  assert.ok(editorRows(p, p.tracks[1], c).includes(61));
});
test('chaque instrument a des réglages valides', () => {
  for (const k of Object.keys(PRESETS)) for (const v of Object.values(defaultParams(k))) assert.ok(v >= 0 && v <= 1);
});
test('le WAV a un en-tête correct et ne sature pas', () => {
  const w = encodeWav([Float32Array.of(2, -2), Float32Array.of(0, 1)], 44100), v = new DataView(w.buffer);
  assert.equal(w.length, 52); assert.equal(v.getUint32(40, true), 8); assert.equal(v.getInt16(44, true), Math.round(0.98 * 32767));
});
test('le MIDI contient toutes les pistes, longueurs cohérentes', () => {
  const p = demoProject(), m = encodeMidi(p), v = new DataView(m.buffer);
  let o = 14, n = 0;
  while (o < m.length) { assert.equal(String.fromCharCode(...m.slice(o, o + 4)), 'MTrk'); o += 8 + v.getUint32(o + 4); n++; }
  assert.equal(o, m.length); assert.equal(n, p.tracks.length + 1);
});

// Données : instruments, gammes, projets. Aucune dépendance au navigateur (testable avec Node).
export const STEPS = 16; // doubles-croches par mesure
export const MAX_TRACKS = 8, MAX_SCENES = 16, LOW = 24, HIGH = 96;

export const COLORS = ['#ff7a59', '#ffc145', '#a8d94f', '#35d0a5', '#4fb8ff', '#8f8bff', '#e77bf0', '#ff6f9c'];
export const NOTE_NAMES = ['Do', 'Do♯', 'Ré', 'Ré♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];
export const SCALES = {
  minor: ['Mineure', [0, 2, 3, 5, 7, 8, 10]],
  major: ['Majeure', [0, 2, 4, 5, 7, 9, 11]],
  dorian: ['Dorienne', [0, 2, 3, 5, 7, 9, 10]],
  minorPenta: ['Penta mineure', [0, 3, 5, 7, 10]],
  majorPenta: ['Penta majeure', [0, 2, 4, 7, 9]],
  chromatic: ['Chromatique', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]],
};

// Réglages d'une piste, tous entre 0 et 1.
export const PARAMS = [
  ['vol', 'Volume', 0.75], ['cutoff', 'Filtre', 1], ['reso', 'Résonance', 0.1],
  ['attack', 'Attaque', 0], ['release', 'Relâchement', 0.5], ['drive', 'Saturation', 0],
  ['delay', 'Écho', 0], ['reverb', 'Réverb', 0.1], ['pump', 'Pompage', 0],
];

// osc : [forme, demi-tons, désaccord (cents), niveau] ; env : attaque, déclin, maintien, relâchement
// cut : fréquence du filtre, fenv : ouverture par l'enveloppe, fdec : sa durée ; fm : ratio, profondeur, déclin
export const PRESETS = {
  kitRond: { name: 'Kit rond', cat: 'Batterie', drum: true, kit: { tune: 0.85, long: 1.6, bright: 0.8, grit: 0 } },
  kitClub: { name: 'Kit club', cat: 'Batterie', drum: true, kit: { tune: 1, long: 0.9, bright: 1.1, grit: 0.25 } },
  kitLofi: { name: 'Kit lo-fi', cat: 'Batterie', drum: true, kit: { tune: 0.92, long: 0.7, bright: 0.5, grit: 0.6 } },
  sub: { name: 'Sub', cat: 'Basse', oct: 36, gain: 0.55, osc: [['sine', 0, 0, 1], ['triangle', 12, 0, 0.15]], env: [0.005, 0.3, 0.8, 0.12], cut: 900 },
  caoutchouc: { name: 'Gomme', cat: 'Basse', oct: 36, gain: 0.42, osc: [['sawtooth', 0, 0, 0.7], ['square', -12, 0, 0.5]], env: [0.004, 0.35, 0.5, 0.1], cut: 280, fenv: 5, fdec: 0.25, q: 4 },
  acide: { name: 'Acide', cat: 'Basse', oct: 36, gain: 0.32, osc: [['sawtooth', 0, 0, 1]], env: [0.003, 0.25, 0.4, 0.07], cut: 320, fenv: 8, fdec: 0.18, q: 14 },
  brume: { name: 'Brume', cat: 'Basse', oct: 36, gain: 0.3, osc: [['sawtooth', 0, -14, 0.7], ['sawtooth', 0, 14, 0.7], ['sine', -12, 0, 0.6]], env: [0.02, 0.5, 0.8, 0.2], cut: 650, q: 2 },
  piano: { name: 'Piano doux', cat: 'Claviers', oct: 60, gain: 0.26, osc: [['sine', 0, 0, 1], ['sine', 0, 6, 0.4]], fm: [1, 1.3, 0.5], env: [0.003, 1.4, 0.25, 0.3], cut: 5000, p: { reverb: 0.25 } },
  orgue: { name: 'Orgue', cat: 'Claviers', oct: 60, gain: 0.16, osc: [['sine', 0, 0, 1], ['sine', 12, 0, 0.6], ['sine', 19, 0, 0.35]], env: [0.008, 0.1, 0.95, 0.08], cut: 6000, p: { reverb: 0.2 } },
  cloche: { name: 'Cloche', cat: 'Claviers', oct: 72, gain: 0.2, osc: [['sine', 0, 0, 1]], fm: [3.5, 2.2, 0.8], env: [0.002, 1.2, 0.05, 0.9], cut: 9000, p: { reverb: 0.45, delay: 0.2 } },
  goutte: { name: 'Goutte', cat: 'Pincés', oct: 72, gain: 0.26, osc: [['triangle', 0, 0, 1], ['square', 0, 7, 0.25]], env: [0.002, 0.28, 0.02, 0.2], cut: 700, fenv: 7, fdec: 0.15, q: 2, p: { reverb: 0.3, delay: 0.35 } },
  corde: { name: 'Corde', cat: 'Pincés', oct: 60, gain: 0.24, osc: [['sawtooth', 0, -5, 0.6], ['sawtooth', 0, 5, 0.6]], env: [0.002, 0.45, 0.03, 0.25], cut: 500, fenv: 10, fdec: 0.22, q: 1.5, p: { reverb: 0.25, delay: 0.2 } },
  velours: { name: 'Velours', cat: 'Nappes', oct: 60, gain: 0.17, osc: [['sawtooth', 0, -9, 0.6], ['sawtooth', 0, 9, 0.6], ['triangle', -12, 0, 0.6]], env: [0.35, 0.8, 0.8, 0.9], cut: 1100, q: 0.8, p: { reverb: 0.5 } },
  cordes: { name: 'Ensemble', cat: 'Nappes', oct: 60, gain: 0.17, osc: [['sawtooth', 0, -12, 0.5], ['sawtooth', 0, 0, 0.5], ['sawtooth', 12, 12, 0.35]], env: [0.18, 0.5, 0.85, 0.6], cut: 3000, p: { reverb: 0.45 } },
  neon: { name: 'Néon', cat: 'Solos', oct: 72, gain: 0.17, osc: [['sawtooth', 0, -8, 0.6], ['sawtooth', 0, 8, 0.6], ['square', -12, 0, 0.3]], env: [0.008, 0.3, 0.7, 0.18], cut: 2600, fenv: 1.5, fdec: 0.3, q: 2, p: { delay: 0.3, reverb: 0.25 } },
  console: { name: 'Console', cat: 'Solos', oct: 72, gain: 0.14, osc: [['square', 0, 0, 1]], env: [0.002, 0.1, 0.7, 0.05], cut: 8000, p: { delay: 0.2 } },
};
export const CATEGORIES = [...new Set(Object.values(PRESETS).map((p) => p.cat))];

// Sons de batterie ; le numéro de ligne sert de hauteur de note.
export const DRUMS = ['Grosse c.', 'Caisse cl.', 'Clap', 'Charley', 'Ch. ouvert', 'Tom', 'Rim', 'Cymbale'];
export const DRUM_MIDI = [36, 38, 39, 42, 46, 45, 37, 49];

export const uid = () => Math.random().toString(36).slice(2, 10);
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const num = (v, lo, hi, def) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : def);
const int = (v, lo, hi, def) => Math.round(num(v, lo, hi, def));

export function defaultParams(preset) {
  const own = PRESETS[preset].p || {};
  return Object.fromEntries(PARAMS.map(([k, , d]) => [k, own[k] ?? d]));
}
export const newTrack = (preset) => ({ id: uid(), preset, mute: false, solo: false, x: defaultParams(preset) });
export const newClip = (bars = 1) => ({ bars, notes: [], auto: null });
export const newScene = (n) => ({ id: uid(), clips: Array(n).fill(null) });
export const isDrum = (track) => !!PRESETS[track.preset].drum;
export const clipSteps = (clip) => clip.bars * STEPS;
export const cloneClip = (clip) => JSON.parse(JSON.stringify(clip));
export const sceneBars = (scene) => Math.max(1, ...scene.clips.map((c) => (c ? c.bars : 1)));
export const songBars = (p) => p.song.reduce((n, b) => n + b.bars, 0);

export function newProject(name = 'Sans titre') {
  const tracks = ['kitClub', 'caoutchouc', 'piano', 'goutte'].map(newTrack);
  return { v: 1, id: uid(), name, bpm: 110, swing: 0, root: 9, scale: 'minor', tracks, scenes: [0, 1, 2, 3].map(() => newScene(tracks.length)), song: [] };
}

/** Reconstruit un projet propre depuis des données non fiables (stockage, fichier importé). */
export function normalizeProject(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.tracks) || !Array.isArray(raw.scenes)) throw new Error('Ce fichier n’est pas un projet Boucle.');
  const str = (v, def) => (typeof v === 'string' && v ? v.slice(0, 60) : def);
  const seen = new Set();
  const id = (v) => { let s = str(v, uid()); while (seen.has(s)) s = uid(); seen.add(s); return s; };
  const tracks = raw.tracks.slice(0, MAX_TRACKS).map((t) => {
    const preset = Object.hasOwn(PRESETS, t?.preset) ? t.preset : 'piano';
    const def = defaultParams(preset);
    return { id: id(t?.id), preset, mute: !!t?.mute, solo: !!t?.solo, x: Object.fromEntries(PARAMS.map(([k]) => [k, num(t?.x?.[k], 0, 1, def[k])])) };
  });
  if (!tracks.length) throw new Error('Ce projet ne contient aucune piste.');
  const clip = (c, track) => {
    if (!c || !Array.isArray(c.notes)) return null;
    const bars = [1, 2, 4].includes(c.bars) ? c.bars : 1, len = bars * STEPS, drum = isDrum(track);
    const notes = c.notes.slice(0, 2000).filter((n) => n && n.s >= 0 && n.s < len).map((n) => {
      const s = int(n.s, 0, len - 1, 0);
      return { s, l: int(n.l, 1, len - s, 1), p: drum ? int(n.p, 0, DRUMS.length - 1, 0) : int(n.p, LOW, HIGH, 60), v: num(n.v, 0.05, 1, 0.8) };
    });
    const auto = Array.isArray(c.auto) ? Array.from({ length: len }, (_, i) => num(c.auto[i], 0, 1, 1)) : null;
    return { bars, notes, auto };
  };
  const scenes = raw.scenes.slice(0, MAX_SCENES).map((s) => ({ id: id(s?.id), clips: tracks.map((t, i) => clip(s?.clips?.[i], t)) }));
  if (!scenes.length) scenes.push(newScene(tracks.length));
  const ids = new Set(scenes.map((s) => s.id));
  return {
    v: 1, id: str(raw.id, uid()), name: str(raw.name, 'Sans titre'), bpm: int(raw.bpm, 50, 200, 110), swing: num(raw.swing, 0, 0.5, 0),
    root: int(raw.root, 0, 11, 9), scale: Object.hasOwn(SCALES, raw.scale) ? raw.scale : 'minor', tracks, scenes,
    song: (Array.isArray(raw.song) ? raw.song : []).slice(0, 200).filter((b) => ids.has(b?.scene)).map((b) => ({ scene: b.scene, bars: int(b.bars, 1, 32, 4) })),
  };
}

/** Lignes affichées dans l'éditeur, de haut en bas. */
export function editorRows(project, track, clip) {
  if (isDrum(track)) return DRUMS.map((_, i) => DRUMS.length - 1 - i);
  const set = new Set(clip.notes.map((n) => n.p));
  for (let p = LOW; p <= HIGH; p++) if (SCALES[project.scale][1].includes((p - project.root + 12) % 12)) set.add(p);
  return [...set].sort((a, b) => b - a);
}

/** Change la longueur : en allongeant on répète le contenu, en raccourcissant on coupe. */
export function resizeClip(clip, bars) {
  const from = clipSteps(clip), to = bars * STEPS;
  const src = clip.notes, out = [];
  for (let off = 0; off < to; off += from) for (const n of src) if (n.s + off < to) out.push({ ...n, s: n.s + off, l: Math.min(n.l, to - n.s - off) });
  clip.notes = out;
  if (clip.auto) { const a = clip.auto; clip.auto = Array.from({ length: to }, (_, i) => a[i % from]); }
  clip.bars = bars;
}

/** La note éditée gagne : retire ou raccourcit celles qu'elle recouvre sur la même ligne. */
export function resolveOverlaps(clip, note) {
  clip.notes = clip.notes.filter((n) => {
    if (n === note || n.p !== note.p) return true;
    if (n.s >= note.s && n.s < note.s + note.l) return false;
    if (n.s < note.s && n.s + n.l > note.s) n.l = note.s - n.s;
    return true;
  });
}

/** Bloc du morceau joué à une mesure donnée, ou null après la fin. */
export function songAt(project, bar) {
  let start = 0;
  for (let i = 0; i < project.song.length; i++) {
    const b = project.song[i];
    if (bar < start + b.bars) return { index: i, scene: b.scene, start };
    start += b.bars;
  }
  return null;
}

export function demoProject() {
  const p = newProject('Premier soir');
  p.bpm = 112; p.swing = 0.12;
  p.tracks = ['kitClub', 'caoutchouc', 'piano', 'goutte', 'velours', 'neon'].map(newTrack);
  p.tracks[1].x.pump = 0.35; p.tracks[4].x.pump = 0.7; p.tracks[5].x.vol = 0.6; p.tracks[4].x.vol = 0.85;
  const clip = (bars, notes, auto = null) => ({ bars, notes: notes.map(([s, l, pitch, v = 0.8]) => ({ s, l, p: pitch, v })), auto });
  const each = (list, fn) => list.flatMap(fn);
  const kick = [0, 4, 8, 12].map((s) => [s, 1, 0, 1]);
  const hats = [2, 6, 10, 14].map((s) => [s, 1, 4, 0.55]);
  const ticks = [0, 1, 3, 4, 5, 7, 8, 9, 11, 12, 13, 15].map((s) => [s, 1, 3, s % 4 ? 0.3 : 0.5]);
  const claps = [[4, 1, 2, 0.85], [12, 1, 2, 0.85]];
  const roots = [33, 29, 36, 31];
  const chords = [[57, 60, 64, 67], [53, 57, 60, 64], [55, 60, 64, 67], [55, 59, 62, 69]];
  const bassA = each(roots, (r, b) => [[0, 3], [6, 2], [10, 2]].map(([s, l]) => [b * 16 + s, l, r, 0.85]));
  const bassB = each(roots, (r, b) => [[2, 2, 0], [6, 2, 0], [10, 1, 12], [11, 1, 0], [14, 2, 12]].map(([s, l, o]) => [b * 16 + s, l, r + o, 0.85]));
  const keys = each(chords, (c, b) => c.flatMap((n) => [[b * 16, 5, n, 0.7], [b * 16 + 7, 2, n, 0.5], [b * 16 + 12, 3, n, 0.6]]));
  const pad = each(chords, (c, b) => c.slice(0, 3).map((n) => [b * 16, 16, n, 0.7]));
  const arp = each(chords, (c, b) => [0, 3, 6, 8, 11, 14].map((s, i) => [b * 16 + s, 1, c[i % 4] + 12, i % 2 ? 0.5 : 0.8]));
  const lead = [[0, 3, 76], [4, 2, 74], [6, 5, 72], [16, 3, 72], [20, 2, 74], [22, 6, 76], [32, 3, 79], [36, 2, 76], [38, 5, 74], [48, 4, 74], [54, 2, 71], [56, 6, 69]];
  const rise = Array.from({ length: 64 }, (_, i) => 0.35 + 0.6 * (i / 63));
  const S = (...clips) => ({ id: uid(), clips });
  p.scenes = [
    S(null, null, clip(4, keys), null, clip(4, pad, rise), null),
    S(clip(1, [...kick, ...ticks]), clip(4, bassA), clip(4, keys), clip(4, arp), null, null),
    S(clip(1, [...kick, ...hats, ...ticks, ...claps]), clip(4, bassB), null, clip(4, arp), clip(4, pad), clip(4, lead)),
    S(clip(1, [[0, 1, 0, 1], [10, 1, 0, 0.8], ...claps]), null, clip(4, keys), null, clip(4, pad), null),
  ];
  p.song = [[0, 4], [1, 8], [2, 8], [3, 4], [2, 8]].map(([s, bars]) => ({ scene: p.scenes[s].id, bars }));
  return p;
}

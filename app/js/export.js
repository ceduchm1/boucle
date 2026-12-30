// Fichiers WAV et MIDI (fonctions pures, testables avec Node).
import { DRUM_MIDI, STEPS, clipSteps, isDrum, songAt, songBars, PRESETS } from './model.js';

/** channels : deux Float32Array. Baisse le niveau seulement si le signal dépasse 0 dB. */
export function encodeWav(channels, rate) {
  const n = channels[0].length, out = new DataView(new ArrayBuffer(44 + n * 4));
  let peak = 0;
  for (const c of channels) for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(c[i]));
  const k = (peak > 0.98 ? 0.98 / peak : 1) * 32767;
  const text = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  text(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); text(8, 'WAVEfmt '); out.setUint32(16, 16, true);
  out.setUint16(20, 1, true); out.setUint16(22, 2, true); out.setUint32(24, rate, true); out.setUint32(28, rate * 4, true);
  out.setUint16(32, 4, true); out.setUint16(34, 16, true); text(36, 'data'); out.setUint32(40, n * 4, true);
  for (let i = 0, o = 44; i < n; i++) for (const c of channels) { out.setInt16(o, Math.round(c[i] * k), true); o += 2; }
  return new Uint8Array(out.buffer);
}

const vlq = (n) => { const b = [n & 127]; while ((n >>= 7)) b.unshift((n & 127) | 128); return b; };
const u32 = (n) => [n >>> 24, (n >> 16) & 255, (n >> 8) & 255, n & 255];
const ascii = (s) => [...s].map((c) => c.charCodeAt(0));
const chunk = (id, data) => [...ascii(id), ...u32(data.length), ...data];
const nameEvent = (s) => { const b = [...new TextEncoder().encode(s)]; return [0, 0xff, 3, ...vlq(b.length), ...b]; };

export function encodeMidi(project, fallbackScene) {
  const p = { ...project, song: project.song.length ? project.song : [fallbackScene] };
  const TPS = 120, total = songBars(p) * STEPS; // 480 tics par noire
  const tempo = Math.round(60e6 / p.bpm);
  const tracks = [[...nameEvent(p.name), 0, 0xff, 0x51, 3, (tempo >> 16) & 255, (tempo >> 8) & 255, tempo & 255, 0, 0xff, 0x2f, 0]];
  p.tracks.forEach((t, i) => {
    const drum = isDrum(t), ch = drum ? 9 : i, events = [];
    for (let step = 0; step < total; step++) {
      const b = songAt(p, Math.floor(step / STEPS)), clip = p.scenes.find((s) => s.id === b.scene).clips[i];
      if (!clip) continue;
      const local = (step - b.start * STEPS) % clipSteps(clip);
      for (const n of clip.notes) if (n.s === local) {
        const key = drum ? DRUM_MIDI[n.p] : n.p, at = step * TPS;
        events.push([at, 1, [0x90 | ch, key, Math.max(1, Math.round(n.v * 127))]], [at + n.l * TPS, 0, [0x80 | ch, key, 0]]);
      }
    }
    events.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    let last = 0;
    const data = nameEvent(PRESETS[t.preset].name);
    for (const [at, , msg] of events) { data.push(...vlq(at - last), ...msg); last = at; }
    data.push(0, 0xff, 0x2f, 0);
    tracks.push(data);
  });
  return new Uint8Array([...chunk('MThd', [0, 1, 0, tracks.length, 480 >> 8, 480 & 255]), ...tracks.flatMap((t) => chunk('MTrk', t))]);
}

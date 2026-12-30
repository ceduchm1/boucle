// Moteur audio : synthèse, effets et séquenceur (Web Audio, sans échantillons).
import { PRESETS, STEPS, clamp, clipSteps, isDrum, songAt, songBars } from './model.js';

const cutoffHz = (v) => 60 * 300 ** v; // 60 Hz -> 18 kHz
const stepDur = (bpm) => 60 / bpm / 4;

function noiseBuffer(ctx, seconds) {
  const b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function impulse(ctx, seconds) {
  const n = Math.ceil(ctx.sampleRate * seconds), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = b.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      lp += (Math.random() * 2 - 1 - lp) * (0.75 - 0.6 * t); // s'assombrit en s'éteignant
      d[i] = lp * (1 - t) ** 3 * Math.min(1, i / 200);
    }
  }
  return b;
}
const tanhCurve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 3));

/** Une console complète (pistes + effets). Sert en direct comme pour l'export. */
export class Rack {
  constructor(ctx, project) {
    this.ctx = ctx;
    this.live = !('length' in ctx && ctx.startRendering);
    this.channels = new Map();
    this.voices = new Set();
    this.noise = noiseBuffer(ctx, 2);
    const g = (v) => { const n = ctx.createGain(); n.gain.value = v; return n; };
    this.master = g(0.7);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -12; comp.knee.value = 8; comp.ratio.value = 6; comp.attack.value = 0.004; comp.release.value = 0.16;
    this.master.connect(comp).connect(ctx.destination);

    this.reverbIn = g(1);
    const conv = ctx.createConvolver();
    conv.buffer = impulse(ctx, 2.4);
    this.reverbIn.connect(conv).connect(g(1.3)).connect(this.master);

    this.delayIn = g(1);
    this.delay = ctx.createDelay(2);
    const damp = ctx.createBiquadFilter(); damp.type = 'lowpass'; damp.frequency.value = 3200;
    const fb = g(0.42);
    this.delayIn.connect(this.delay).connect(damp).connect(fb).connect(this.delay);
    damp.connect(this.master);
    this.sync(project);
  }

  set(param, value, now) {
    if (now) param.value = value; else param.setTargetAtTime(value, this.ctx.currentTime, 0.015);
  }

  makeChannel() {
    const c = this.ctx, gain = () => c.createGain();
    const ch = { input: gain(), dry: gain(), pre: gain(), wet: gain(), filter: c.createBiquadFilter(), duck: gain(), out: gain(), rev: gain(), del: gain(), auto: false };
    const shaper = c.createWaveShaper(); shaper.curve = tanhCurve;
    ch.input.connect(ch.dry).connect(ch.filter);
    ch.input.connect(ch.pre).connect(shaper).connect(ch.wet).connect(ch.filter);
    ch.filter.type = 'lowpass';
    ch.filter.connect(ch.duck).connect(ch.out).connect(this.master);
    ch.out.connect(ch.rev).connect(this.reverbIn);
    ch.out.connect(ch.del).connect(this.delayIn);
    return ch;
  }

  /** Applique les réglages du projet aux pistes. */
  sync(project) {
    const solo = project.tracks.some((t) => t.solo);
    this.audible = new Set(project.tracks.filter((t) => (solo ? t.solo : !t.mute)).map((t) => t.id));
    this.tracks = project.tracks;
    this.set(this.delay.delayTime, Math.min(2, stepDur(project.bpm) * 3), !this.channels.size);
    for (const [id, ch] of this.channels) if (!project.tracks.some((t) => t.id === id)) { ch.out.disconnect(); this.channels.delete(id); }
    for (const t of project.tracks) {
      let ch = this.channels.get(t.id);
      const fresh = !ch;
      if (fresh) this.channels.set(t.id, (ch = this.makeChannel()));
      const x = t.x;
      this.set(ch.out.gain, this.audible.has(t.id) ? x.vol ** 2 * 1.6 : 0, fresh);
      this.set(ch.dry.gain, 1 - x.drive, fresh);
      this.set(ch.pre.gain, 1 + x.drive * 5, fresh);
      this.set(ch.wet.gain, x.drive * 0.6, fresh);
      this.set(ch.filter.Q, 0.5 + x.reso * 17, fresh);
      this.set(ch.rev.gain, x.reverb ** 1.5, fresh);
      this.set(ch.del.gain, x.delay * 0.8, fresh);
      if (!ch.auto) this.set(ch.filter.frequency, cutoffHz(x.cutoff), fresh);
    }
  }

  /** Joue tout ce qui démarre sur un pas donné d'un clip. */
  playStep(track, clip, local, time, dur) {
    const ch = this.channels.get(track.id);
    if (!ch) return;
    if (clip.auto) { ch.filter.frequency.setTargetAtTime(cutoffHz(clip.auto[local] ?? 1), time, dur * 0.4); ch.auto = true; }
    else if (ch.auto) { ch.filter.frequency.setTargetAtTime(cutoffHz(track.x.cutoff), time, 0.02); ch.auto = false; }
    for (const n of clip.notes) if (n.s === local) this.note(track, n.p, time, n.l * dur * 0.97, n.v);
  }

  note(track, pitch, t, dur, vel) {
    const ch = this.channels.get(track.id), def = PRESETS[track.preset];
    if (!ch) return;
    if (def.drum) {
      this.drum(ch, def.kit, pitch, t, vel, 4 ** (track.x.release * 2 - 1));
      if (pitch === 0 && this.audible.has(track.id)) this.pump(t);
    } else this.synth(ch, def, track.x, pitch, t, dur, vel);
    if (this.live && this.voices.size > 56) this.voices.values().next().value.kill(this.ctx.currentTime);
  }

  /** La grosse caisse creuse le volume des pistes réglées avec du pompage. */
  pump(t) {
    for (const tr of this.tracks) if (tr.x.pump > 0) {
      const g = this.channels.get(tr.id).duck.gain;
      g.setTargetAtTime(1 - tr.x.pump * 0.92, t, 0.004);
      g.setTargetAtTime(1, t + 0.04, 0.09);
    }
  }

  voice(amp, sources, start, end) {
    const v = {
      kill: (now) => {
        amp.gain.cancelScheduledValues(now); amp.gain.setTargetAtTime(0, now, 0.012);
        for (const s of sources) s.stop(Math.max(now, 0) + 0.09);
        this.voices.delete(v);
      },
    };
    for (const s of sources) { s.start(start); s.stop(end); }
    if (this.live) this.voices.add(v);
    sources[0].onended = () => { amp.disconnect(); this.voices.delete(v); };
    return v;
  }

  synth(ch, def, x, pitch, t, dur, vel) {
    const c = this.ctx, f0 = 440 * 2 ** ((pitch - 69) / 12);
    const a = def.env[0] + x.attack ** 2 * 1.5, d = def.env[1], sus = def.env[2], r = def.env[3] * 4 ** (x.release * 2 - 1);
    const off = t + Math.max(dur, 0.03), end = off + r * 1.5 + 0.05;
    const amp = c.createGain(), filt = c.createBiquadFilter();
    const peak = def.gain * (0.3 + 0.7 * vel);
    amp.gain.setValueAtTime(0, t);
    if (t + a < off) { amp.gain.linearRampToValueAtTime(peak, t + a); amp.gain.setTargetAtTime(peak * sus, t + a, d / 3); }
    else amp.gain.linearRampToValueAtTime((peak * (off - t)) / a, off);
    amp.gain.setTargetAtTime(0, off, r / 4);

    const base = clamp(def.cut * (f0 / 261.6) ** 0.4, 40, 16000);
    filt.type = 'lowpass'; filt.Q.value = def.q ?? 0.7;
    filt.frequency.setValueAtTime(clamp(base * (1 + (def.fenv || 0) * (0.4 + 0.6 * vel)), 40, 18000), t);
    if (def.fenv) filt.frequency.setTargetAtTime(base, t, def.fdec / 2);

    const sources = def.osc.map(([type, semi, cents, level]) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = f0 * 2 ** (semi / 12); o.detune.value = cents; g.gain.value = level;
      o.connect(g).connect(filt);
      return o;
    });
    if (def.fm) {
      const [ratio, depth, decay] = def.fm, m = c.createOscillator(), mg = c.createGain();
      m.frequency.value = f0 * ratio;
      mg.gain.setValueAtTime(f0 * ratio * depth * (0.3 + 0.7 * vel), t);
      mg.gain.setTargetAtTime(f0 * ratio * depth * 0.08, t, decay / 3);
      m.connect(mg);
      for (const o of sources.slice()) mg.connect(o.frequency);
      sources.push(m);
    }
    filt.connect(amp).connect(ch.input);
    this.voice(amp, sources, t, end);
  }

  drum(ch, kit, sound, t, vel, rel) {
    const c = this.ctx, long = kit.long * rel, level = 0.25 + 0.75 * vel;
    // Une couche : source -> filtre éventuel -> enveloppe percussive
    const layer = (src, gain, decay, filter, at = t) => {
      const amp = c.createGain();
      amp.gain.setValueAtTime(0, at);
      amp.gain.linearRampToValueAtTime(gain * level, at + 0.0015);
      amp.gain.setTargetAtTime(0, at + 0.002, decay / 4);
      let node = src;
      if (filter) { const f = c.createBiquadFilter(); [f.type, f.frequency.value, f.Q.value] = filter; node = src.connect(f); }
      node.connect(amp).connect(ch.input);
      return this.voice(amp, [src], at, at + decay * 1.6 + 0.03);
    };
    const tone = (type, from, to, sweep) => {
      const o = c.createOscillator(); o.type = type;
      o.frequency.setValueAtTime(from * kit.tune, t);
      if (to !== from) o.frequency.setTargetAtTime(to * kit.tune, t, sweep);
      return o;
    };
    const noise = () => { const n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; n.loopStart = Math.random(); n.loopEnd = 2; return n; };
    const hz = (f) => Math.min(16000, f * (0.5 + kit.bright * 0.5));
    if (sound === 0) {
      layer(tone(kit.grit > 0.3 ? 'triangle' : 'sine', 190, 48, 0.028), 1.05, 0.42 * long);
      layer(noise(), 0.18 * kit.bright, 0.012, ['highpass', 1500, 0.5]);
    } else if (sound === 1) {
      layer(tone('triangle', 260, 175, 0.02), 0.5, 0.14 * long);
      layer(noise(), 0.5, 0.2 * long, ['bandpass', hz(3600), 0.5]);
    } else if (sound === 2) {
      for (const [d, g, len] of [[0, 0.5, 0.012], [0.011, 0.5, 0.012], [0.023, 0.75, 0.2 * long]]) layer(noise(), g, len, ['bandpass', hz(1700), 1.1], t + d);
    } else if (sound === 3 || sound === 4) {
      if (ch.openHat) { ch.openHat.kill(t); ch.openHat = null; } // le charley fermé étouffe l'ouvert
      const v = layer(noise(), sound === 3 ? 0.3 : 0.27, (sound === 3 ? 0.05 : 0.32) * long, ['highpass', hz(8200), 0.9]);
      if (sound === 4) ch.openHat = v;
    } else if (sound === 5) layer(tone('sine', 210, 105, 0.05), 0.7, 0.3 * long);
    else if (sound === 6) {
      layer(tone('square', 820, 820, 0), 0.16, 0.035, ['bandpass', 1500, 2]);
      layer(tone('sine', 1650, 1650, 0), 0.22, 0.03);
    } else {
      layer(noise(), 0.26, 1.3 * long, ['highpass', hz(5200), 0.4]);
      layer(noise(), 0.12, 0.7 * long, ['bandpass', hz(9000), 3]);
    }
  }

  silence() { const now = this.ctx.currentTime; for (const v of [...this.voices]) v.kill(now); }
}

/** Séquenceur en direct. `playing` : piste -> { scene, start } ; `queue` : piste -> scène ou null (arrêt). */
export class Engine {
  constructor(project) {
    Object.assign(this, { project, ctx: null, rack: null, running: false, mode: 'live', step: 0, playing: {}, queue: {}, frames: [], view: null, onchange: () => {} });
  }

  /** À appeler depuis un geste : iOS n'autorise le son qu'à ce moment-là. */
  unlock() {
    if (!this.ctx) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* ancien iOS */ }
      this.ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      this.rack = new Rack(this.ctx, this.project);
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  setProject(project) { this.project = project; this.rack?.sync(project); }
  sync() { this.rack?.sync(this.project); }

  preview(track, pitch, vel = 0.8) { this.unlock(); this.rack.note(track, pitch, this.ctx.currentTime + 0.005, 0.22, vel); }

  start(mode, bar = 0) {
    this.unlock();
    this.mode = mode; this.step = bar * STEPS; this.nextTime = this.ctx.currentTime + 0.06;
    this.running = true; this.frames = []; this.view = null;
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
    this.onchange();
  }

  stop(tail = false) {
    clearInterval(this.timer);
    this.running = false; this.playing = {}; this.queue = {}; this.frames = []; this.view = null;
    if (!tail) this.rack?.silence();
    for (const ch of this.rack?.channels.values() ?? []) { ch.auto = false; ch.filter.frequency.cancelScheduledValues(this.ctx.currentTime); }
    this.sync();
    this.onchange();
  }

  sceneOf(id) { return this.project.scenes.find((s) => s.id === id); }

  launchCell(trackId, sceneId) {
    if (this.running && this.mode === 'song') this.stop();
    if (!this.running) { this.playing = { [trackId]: { scene: sceneId, start: 0 } }; this.queue = {}; return this.start('live'); }
    const isPlaying = this.playing[trackId]?.scene === sceneId, queued = this.queue[trackId];
    if (queued !== undefined && (queued === sceneId || isPlaying)) delete this.queue[trackId];
    else this.queue[trackId] = isPlaying ? null : sceneId;
    this.onchange();
  }

  launchScene(sceneId) {
    if (this.running && this.mode === 'song') this.stop();
    const scene = this.sceneOf(sceneId);
    if (!scene) return;
    if (!this.running) {
      this.playing = {}; this.queue = {};
      this.project.tracks.forEach((t, i) => { if (scene.clips[i]) this.playing[t.id] = { scene: sceneId, start: 0 }; });
      return this.start('live');
    }
    this.project.tracks.forEach((t, i) => { this.queue[t.id] = scene.clips[i] ? sceneId : null; });
    this.onchange();
  }

  tick() {
    const now = this.ctx.currentTime;
    if (this.nextTime < now - 0.05) this.nextTime = now + 0.03; // retour d'arrière-plan
    while (this.running && this.nextTime < now + 0.13) this.schedule();
  }

  schedule() {
    const p = this.project, dur = stepDur(p.bpm), step = this.step;
    let block = null;
    if (this.mode === 'song') {
      block = songAt(p, Math.floor(step / STEPS));
      if (!block) { clearInterval(this.timer); this.running = false; setTimeout(() => { if (!this.running) this.stop(true); }, Math.max(0, (this.nextTime - this.ctx.currentTime) * 1000)); return; }
    } else if (step % STEPS === 0 && Object.keys(this.queue).length) {
      for (const [id, scene] of Object.entries(this.queue)) { if (scene) this.playing[id] = { scene, start: step }; else delete this.playing[id]; }
      this.queue = {};
    }
    const time = this.nextTime + (step % 2 ? p.swing * dur : 0), frame = { time, step, block: block?.index ?? -1, clips: {} };
    p.tracks.forEach((t, i) => {
      const on = block ? { scene: block.scene, start: block.start * STEPS } : this.playing[t.id];
      const clip = on && this.sceneOf(on.scene)?.clips[i];
      if (!clip) return;
      const local = (step - on.start) % clipSteps(clip);
      this.rack.playStep(t, clip, local, time, dur);
      frame.clips[t.id] = { scene: on.scene, local, pos: local / clipSteps(clip) };
    });
    this.frames.push(frame);
    if (this.frames.length > 64) this.frames.shift();
    this.nextTime += dur; this.step++;
  }

  /** Ce qu'on entend maintenant (pour l'affichage). */
  currentFrame() {
    if (!this.ctx) return null;
    while (this.frames.length && this.frames[0].time <= this.ctx.currentTime) this.view = this.frames.shift();
    return this.view;
  }
}

/** Rend le morceau (ou, à défaut, une scène) dans un AudioBuffer. */
export async function renderSong(project, fallbackScene) {
  const song = project.song.length ? project.song : [fallbackScene];
  const p = { ...project, song }, dur = stepDur(p.bpm), steps = songBars(p) * STEPS, rate = 44100;
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const ctx = new Offline(2, Math.ceil((steps * dur + 3) * rate), rate), rack = new Rack(ctx, p);
  const play = (step) => {
    const block = songAt(p, Math.floor(step / STEPS)), scene = p.scenes.find((s) => s.id === block.scene);
    const time = 0.02 + step * dur + (step % 2 ? p.swing * dur : 0);
    p.tracks.forEach((t, i) => { const c = scene.clips[i]; if (c) rack.playStep(t, c, (step - block.start * STEPS) % clipSteps(c), time, dur); });
  };
  const bar = (b) => { for (let i = 0; i < STEPS; i++) play(b * STEPS + i); };
  bar(0);
  for (let b = 1; b * STEPS < steps; b++) {
    // Créer les notes au fur et à mesure est bien plus rapide ; sinon (Safari, Firefox) tout est créé d'avance.
    if (ctx.suspend && Offline.prototype.hasOwnProperty('suspend')) ctx.suspend(b * STEPS * dur - 0.02).then(() => { bar(b); ctx.resume(); });
    else bar(b);
  }
  return ctx.startRendering();
}

// Éditeur de clip : grille de notes + piste de vélocité / filtre, sur canvas.
import { DRUMS, NOTE_NAMES, STEPS, clamp, clipSteps, editorRows, isDrum, resolveOverlaps } from './model.js';
import { h } from './dom.js';

const KEYS = 50; // largeur de la colonne des touches

export class Editor {
  /** host : { project, track, clip, color, checkpoint(), changed(), discard(), preview(pitch, vel), frame() } */
  constructor(host) {
    Object.assign(this, { host, start: 0, len: STEPS, lane: 'v', scroll: null, lastLen: 2, pointers: new Map(), g: null, played: -1 });
    this.roll = h('canvas', { 'aria-label': 'Grille de notes' });
    this.strip = h('canvas', { 'aria-label': 'Vélocité ou filtre' });
    this.rollBox = h('div.roll', null, this.roll);
    this.laneBox = h('div.lane', null, this.strip);
    for (const [ev, fn] of [['pointerdown', 'down'], ['pointermove', 'move'], ['pointerup', 'up'], ['pointercancel', 'cancel']]) this.roll.addEventListener(ev, (e) => this[fn](e));
    this.roll.addEventListener('wheel', (e) => { e.preventDefault(); this.scrollBy(e.deltaY); }, { passive: false });
    this.strip.addEventListener('pointerdown', (e) => { this.strip.setPointerCapture(e.pointerId); this.painting = true; this.host.checkpoint(); this.paint(e); });
    this.strip.addEventListener('pointermove', (e) => this.painting && this.paint(e));
    for (const ev of ['pointerup', 'pointercancel']) this.strip.addEventListener(ev, () => { this.painting = false; this.last = null; });
    this.observer = new ResizeObserver(() => this.draw());
    this.observer.observe(this.rollBox); this.observer.observe(this.laneBox);
  }
  destroy() { this.observer.disconnect(); }

  get snap() { return this.len > 32 ? 4 : this.len > 16 ? 2 : 1; }
  setView(start, len) { this.start = start; this.len = len; this.draw(); }

  layout() {
    const { project, track, clip } = this.host, H = this.rollBox.clientHeight, W = this.rollBox.clientWidth;
    const drum = isDrum(track), rows = editorRows(project, track, clip);
    const rh = drum ? H / rows.length : Math.max(28, H / rows.length), max = Math.max(0, rows.length * rh - H);
    if (this.scroll === null) { // centre la vue sur les notes, ou sur le registre de l'instrument
      const ps = clip.notes.map((n) => n.p), mid = ps.length ? (Math.min(...ps) + Math.max(...ps)) / 2 : this.host.center;
      this.scroll = drum ? 0 : rows.findIndex((p) => p <= mid) * rh - H / 2;
    }
    this.scroll = clamp(this.scroll, 0, max);
    return { W, H, rows, rh, drum, sw: (W - KEYS) / this.len };
  }
  scrollBy(dy) { this.scroll = (this.scroll ?? 0) + dy; this.draw(); }

  at(e) {
    const r = this.roll.getBoundingClientRect(), L = this.layout(), x = e.clientX - r.left, y = e.clientY - r.top;
    const step = this.start + clamp((x - KEYS) / L.sw, 0, this.len - 0.001);
    return { x, y, L, step, cell: Math.floor((step - this.start) / this.snap) * this.snap + this.start, pitch: L.rows[clamp(Math.floor((y + this.scroll) / L.rh), 0, L.rows.length - 1)] };
  }
  noteAt(p) { return this.host.clip.notes.findLast((n) => n.p === p.pitch && p.step >= n.s && p.step < n.s + (p.L.drum ? this.snap : n.l)); }

  down(e) {
    if (e.button) return;
    this.roll.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, e.clientY);
    if (this.pointers.size > 1) { // deux doigts : on défile, et le geste commencé est annulé
      if (this.g?.edit) this.host.discard();
      this.g = { type: 'scroll' };
      return this.draw();
    }
    const p = this.at(e), clip = this.host.clip;
    if (p.x < KEYS) { this.host.preview(p.pitch, 0.8); this.g = { type: 'scroll' }; return; }
    const hit = this.noteAt(p);
    this.host.checkpoint();
    if (p.L.drum) { this.g = { type: 'drum', edit: true, erase: !!hit, pitch: p.pitch, last: p.cell }; this.paintDrum(p.cell); }
    else if (hit) {
      const edge = (hit.s + hit.l - p.step) * p.L.sw, resize = edge < Math.min(14, (hit.l * p.L.sw) / 3);
      this.g = { type: resize ? 'resize' : 'move', edit: true, note: hit, from: p, s: hit.s, moved: false };
    } else {
      const next = Math.min(clipSteps(clip), ...clip.notes.filter((n) => n.p === p.pitch && n.s > p.cell).map((n) => n.s));
      const note = { s: p.cell, l: Math.min(Math.max(this.snap, this.lastLen), next - p.cell), p: p.pitch, v: 0.8 };
      clip.notes.push(note);
      this.g = { type: 'new', edit: true, note, from: p };
      this.host.preview(note.p, note.v);
    }
    this.draw();
  }

  paintDrum(cell) {
    const g = this.g, clip = this.host.clip, dir = cell >= g.last ? this.snap : -this.snap;
    for (let s = g.last; ; s += dir) {
      const has = clip.notes.some((n) => n.p === g.pitch && n.s >= s && n.s < s + this.snap);
      if (g.erase) clip.notes = clip.notes.filter((n) => !(n.p === g.pitch && n.s >= s && n.s < s + this.snap));
      else if (!has) { clip.notes.push({ s, l: 1, p: g.pitch, v: 0.8 }); this.host.preview(g.pitch, 0.8); }
      if (s === cell) break;
    }
    g.last = cell;
  }

  move(e) {
    const g = this.g, prev = this.pointers.get(e.pointerId);
    if (!g || prev === undefined) return;
    if (g.type === 'scroll') { this.pointers.set(e.pointerId, e.clientY); return this.scrollBy((prev - e.clientY) / this.pointers.size); }
    const p = this.at(e), n = g.note, total = clipSteps(this.host.clip);
    if (g.type === 'drum') { if (p.cell !== g.last) this.paintDrum(p.cell); return this.draw(); }
    if (!g.moved && Math.hypot(p.x - g.from.x, p.y - g.from.y) < 6) return;
    g.moved = true;
    if (g.type === 'move') {
      const d = Math.round((p.step - g.from.step) / this.snap) * this.snap;
      n.s = clamp(g.s + d, 0, total - n.l);
    } else if (g.type === 'resize' || p.cell !== g.from.cell) n.l = clamp(p.cell + this.snap - n.s, 1, total - n.s);
    if (g.type !== 'resize' && p.pitch !== n.p) { n.p = p.pitch; this.host.preview(n.p, n.v); }
    this.draw();
  }

  up(e) {
    this.pointers.delete(e.pointerId);
    const g = this.g;
    if (!g || g.type === 'scroll') { if (!this.pointers.size) this.g = null; return; }
    this.g = null;
    const clip = this.host.clip;
    if (g.note) {
      if (!g.moved && g.type !== 'new') clip.notes = clip.notes.filter((n) => n !== g.note); // simple appui : effacer
      else { resolveOverlaps(clip, g.note); this.lastLen = g.note.l; }
    }
    this.host.changed(); this.draw();
  }
  cancel(e) {
    this.pointers.delete(e.pointerId);
    if (this.g?.edit) this.host.discard();
    if (!this.pointers.size) this.g = null;
    this.draw();
  }

  paint(e) {
    const r = this.strip.getBoundingClientRect(), clip = this.host.clip, total = clipSteps(clip);
    const s = this.start + Math.floor(clamp((e.clientX - r.left - KEYS) / (r.width - KEYS), 0, 0.9999) * this.len);
    const v = clamp(1 - (e.clientY - r.top - 6) / (r.height - 12), 0, 1), a = this.last ?? { s, v };
    if (this.lane === 'f') clip.auto ??= Array(total).fill(this.host.track.x.cutoff);
    for (let i = Math.min(a.s, s); i <= Math.max(a.s, s); i++) { // relie les points quand le doigt va vite
      const y = a.s === s ? v : a.v + ((v - a.v) * (i - a.s)) / (s - a.s);
      if (this.lane === 'f') clip.auto[i] = y;
      else for (const n of clip.notes) if (n.s === i) n.v = Math.max(0.05, y);
    }
    this.last = { s, v };
    this.host.changed(); this.draw();
  }

  context(canvas, W, H) {
    const k = window.devicePixelRatio || 1, w = Math.round(W * k), hh = Math.round(H * k);
    if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
    const c = canvas.getContext('2d');
    c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, W, H);
    return c;
  }

  /** Redessine seulement si la tête de lecture a bougé. */
  tick() { const s = this.host.frame(); if (s !== this.played) this.draw(); }

  draw() {
    const { project, track, clip, color } = this.host, L = this.layout();
    if (L.W < 60 || L.H < 20) return;
    const played = (this.played = this.host.frame()), end = this.start + this.len, X = (s) => KEYS + (s - this.start) * L.sw;
    const c = this.context(this.roll, L.W, L.H);
    c.textBaseline = 'middle';
    L.rows.forEach((p, i) => {
      const y = i * L.rh - this.scroll;
      if (y > L.H || y + L.rh < 0) return;
      const root = !L.drum && p % 12 === project.root;
      c.fillStyle = root ? '#262b3d' : i % 2 ? '#1a1d2a' : '#1d2130';
      c.fillRect(KEYS, y, L.W, L.rh - 1);
      c.fillStyle = root ? '#3a415a' : '#252938'; c.fillRect(0, y, KEYS - 3, L.rh - 1);
      c.fillStyle = root ? '#fff' : '#b3b8cc'; c.font = (L.drum ? 10 : 12) + 'px system-ui';
      c.fillText(L.drum ? DRUMS[p] : NOTE_NAMES[p % 12] + (root ? ' ' + (Math.floor(p / 12) - 1) : ''), 4, y + L.rh / 2, KEYS - 9);
    });
    for (let s = this.start; s < end; s += this.snap) { c.fillStyle = s % 16 === 0 ? '#59617f' : s % 4 === 0 ? '#3d445c' : '#282d3e'; c.fillRect(X(s), 0, 1, L.H); }
    if (played >= this.start && played < end) { c.fillStyle = 'rgb(255 255 255 / .1)'; c.fillRect(X(played), 0, L.sw, L.H); }
    c.save(); c.beginPath(); c.rect(KEYS, 0, L.W, L.H); c.clip();
    for (const n of clip.notes) {
      const l = L.drum ? Math.max(1, this.snap * 0.75) : n.l, row = L.rows.indexOf(n.p), y = row * L.rh - this.scroll;
      if (n.s >= end || n.s + l <= this.start || y > L.H || y + L.rh < 0) continue;
      const pad = L.drum ? Math.min(6, L.rh * 0.12) : 2, live = played >= n.s && played < n.s + l;
      c.globalAlpha = 0.4 + 0.6 * n.v; c.fillStyle = live ? '#fff' : color;
      c.beginPath(); c.roundRect(X(n.s) + 1.5, y + pad, Math.max(3, l * L.sw - 3), L.rh - 1 - pad * 2, 5); c.fill();
    }
    c.restore();
    this.drawLane(L, color, clip, track, played, end, X);
  }

  drawLane(L, color, clip, track, played, end, X) {
    const H = this.laneBox.clientHeight, c = this.context(this.strip, L.W, H), filter = this.lane === 'f';
    c.fillStyle = '#1a1d2a'; c.fillRect(KEYS, 0, L.W, H);
    c.fillStyle = '#b3b8cc'; c.font = '11px system-ui'; c.textBaseline = 'middle'; c.fillText(filter ? 'Filtre' : 'Vélocité', 4, H / 2, KEYS - 9);
    const vel = new Map();
    for (const n of clip.notes) vel.set(n.s, Math.max(vel.get(n.s) || 0, n.v));
    for (let s = this.start; s < end; s++) {
      const v = filter ? clip.auto?.[s] ?? track.x.cutoff : vel.get(s);
      if (v === undefined) continue;
      const y = 6 + (1 - v) * (H - 12);
      c.globalAlpha = filter && !clip.auto ? 0.25 : 1; c.fillStyle = s === played ? '#fff' : color;
      c.fillRect(X(s) + 1, y, Math.max(2, L.sw - 2), H - y); c.globalAlpha = 1;
    }
  }
}

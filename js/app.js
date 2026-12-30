// Interface : grille de scènes, morceau, éditeur et panneaux.
import { CATEGORIES, COLORS, MAX_SCENES, MAX_TRACKS, NOTE_NAMES, PARAMS, PRESETS, SCALES, STEPS, clamp, clipSteps, cloneClip, defaultParams, demoProject, isDrum, newClip, newProject, newScene, newTrack, normalizeProject, resizeClip, sceneBars, songBars, uid } from './model.js';
import { Engine, renderSong } from './engine.js';
import { encodeMidi, encodeWav } from './export.js';
import { deleteProject, listProjects, loadLast, loadProject, saveProject } from './store.js';
import { Editor } from './editor.js';
import { closeSheet, confirmButton, download, h, sheet, sheetOpen, slider, svg, toast, toggle } from './dom.js';

const root = document.getElementById('app');
let project = loadLast() || demoProject();
let view = 'grid';          // grid | song | edit
let sel = null;             // { s, t } clip, { s } scène
let editing = null;         // { s, t } identifiants
let editor = null;
let clipboard = null;       // { clip, drum }
let undoStack = [], redoStack = [], saveTimer = 0;
const engine = new Engine(project);

const color = (t) => COLORS[t % COLORS.length];
const presetName = (t) => PRESETS[t.preset].name;
const sceneNo = (id) => project.scenes.findIndex((s) => s.id === id) + 1;

/* ---------- Modifications, annulation, sauvegarde ---------- */
function save() {
  clearTimeout(saveTimer); saveTimer = 0;
  try { saveProject(project); } catch { toast('Sauvegarde impossible : le stockage du navigateur est plein ou bloqué.'); }
}
const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(save, 400); };
function checkpoint() { undoStack.push(JSON.stringify(project)); if (undoStack.length > 60) undoStack.shift(); redoStack = []; }
function changed() { engine.sync(); saveSoon(); }
function change(fn) { checkpoint(); fn(); changed(); render(); }
function restore(json) {
  project = JSON.parse(json); engine.setProject(project); saveSoon();
  const has = (x) => project.scenes[x.s] && (x.t === undefined || project.tracks[x.t]);
  if (sel && !has(sel)) sel = null;
  if (view === 'edit' && !currentClip()) view = 'grid';
  render();
}
function undo() { if (undoStack.length) { redoStack.push(JSON.stringify(project)); restore(undoStack.pop()); } }
function redo() { if (redoStack.length) { undoStack.push(JSON.stringify(project)); restore(redoStack.pop()); } }
function openProject(p) {
  if (saveTimer) save();
  engine.stop(); project = p; engine.setProject(p); undoStack = []; redoStack = []; sel = null; view = 'grid'; save(); closeSheet(); render();
}

/* ---------- Rendu ---------- */
const ICON = { play: [['path', { d: 'M7 4.5v15l12.5-7.5z' }]], stop: [['rect', { x: 5, y: 5, width: 14, height: 14, rx: 2.5 }]] };

function render() {
  const old = root.querySelector('main'), pos = old && old.dataset.view === view ? [old.scrollLeft, old.scrollTop] : null;
  editor?.destroy();
  if (view !== 'edit') editor = null;
  root.replaceChildren(...(view === 'edit' ? editView() : [topBar(), view === 'grid' ? gridView() : songView(), view === 'grid' ? actionBar() : null]).filter(Boolean), transport());
  const main = root.querySelector('main');
  if (pos && main) [main.scrollLeft, main.scrollTop] = pos;
  refreshPlaying();
}

function topBar() {
  const tab = (id, label) => toggle(h('button', { 'aria-pressed': String(view === id), onclick: () => { view = id; render(); } }, label), 'on', view === id);
  return h('header', null, h('button.ghost.title', { onclick: projectSheet, 'aria-label': 'Projet : ' + project.name }, project.name),
    h('div.tabs', null, tab('grid', 'Scènes'), tab('song', 'Morceau')), h('button', { onclick: projectSheet, 'aria-label': 'Menu du projet' }, '•••'));
}

function transport() {
  const play = h('button.play', { onclick: togglePlay, 'aria-label': engine.running ? 'Arrêter' : 'Lire' }, svg('0 0 24 24', engine.running ? ICON.stop : ICON.play));
  return h('footer', null,
    h('div.side', null, h('button', { onclick: undo, disabled: !undoStack.length, 'aria-label': 'Annuler', id: 'undo' }, '↶'), h('button', { onclick: redo, disabled: !redoStack.length, 'aria-label': 'Rétablir', id: 'redo' }, '↷')),
    play, h('div.side', null, h('button.tempo', { onclick: tempoSheet }, project.bpm + ' BPM')));
}

function togglePlay() {
  if (engine.running) return engine.stop();
  if (view === 'song') { if (project.song.length) return engine.start('song'); return toast('Ajoute d’abord une scène au morceau.'); }
  engine.launchScene((view === 'edit' ? editing.s : project.scenes[sel?.s ?? 0].id));
}

function clipShape(clip, track) {
  const len = clipSteps(clip), ps = clip.notes.map((n) => n.p), drum = isDrum(track);
  const lo = drum ? 0 : Math.min(...ps) - 1, hi = drum ? 7 : Math.max(...ps) + 1, range = Math.max(6, hi - lo);
  const el = svg('0 0 ' + len + ' 100', clip.notes.map((n) => ['rect', { x: n.s, y: ((hi - n.p) / (range + 1)) * 100, width: Math.max(len / 40, n.l - len / 80), height: 100 / (range + 1), rx: 0.2 }]));
  el.setAttribute('preserveAspectRatio', 'none');
  return el;
}

function gridView() {
  const n = project.tracks.length, more = n < MAX_TRACKS, cols = '40px repeat(' + n + ', minmax(40px, 1fr))' + (more ? ' 36px' : '');
  const solo = project.tracks.some((t) => t.solo);
  const row = (cls, ...kids) => h('div.grid' + cls, { style: { 'grid-template-columns': cols } }, ...kids);
  const rows = project.scenes.map((scene, s) => {
    const label = toggle(h('button.scene', { 'data-scene': scene.id, 'aria-label': 'Lancer la scène ' + (s + 1), onclick: () => { sel = { s }; engine.launchScene(scene.id); render(); } }, String(s + 1)), 'sel', sel?.s === s && sel.t === undefined);
    return row('', label, project.tracks.map((track, t) => {
      const clip = scene.clips[t], here = sel?.s === s && sel.t === t;
      const cell = h('button.cell', { style: { '--c': color(t) }, 'data-scene': scene.id, 'data-track': track.id,
        'aria-label': presetName(track) + ', scène ' + (s + 1) + (clip ? '' : ', vide'),
        onclick: () => tapCell(s, t), ondblclick: () => scene.clips[t] && openEditor(s, t) }, clip ? [clipShape(clip, track), h('span.bar')] : here ? '+' : '');
      toggle(cell, 'full', clip);
      return toggle(cell, 'sel', here);
    }));
  });
  const el = h('main', { 'data-view': 'grid' }, h('div', { style: { display: 'grid', gap: '6px', 'min-width': 'min-content', padding: '2px' } },
    row('.head', h('span'), project.tracks.map((track, t) => toggle(h('button.track', { style: { '--c': color(t) }, onclick: () => trackSheet(t), 'aria-label': 'Réglages : ' + presetName(track) }, presetName(track), h('small', null, track.solo ? 'solo' : track.mute ? 'muet' : '')), 'muted', solo ? !track.solo : track.mute)),
      more && h('button.add', { onclick: addTrackSheet, 'aria-label': 'Ajouter une piste' }, '+')),
    rows, project.scenes.length < MAX_SCENES && h('button.add', { onclick: () => change(() => { project.scenes.push(newScene(n)); sel = { s: project.scenes.length - 1 }; }) }, '+ Scène')));
  return el;
}

function tapCell(s, t) {
  const clip = project.scenes[s].clips[t], again = sel?.s === s && sel.t === t;
  sel = { s, t };
  if (clip) engine.launchCell(project.tracks[t].id, project.scenes[s].id);
  else if (again) return createClip(s, t);
  render();
}
function createClip(s, t) { change(() => { project.scenes[s].clips[t] = newClip(1); }); openEditor(s, t); }
function openEditor(s, t) { sel = { s, t }; editing = { s: project.scenes[s].id, t: project.tracks[t].id }; editor = null; view = 'edit'; render(); }

function actionBar() {
  const bar = (...kids) => h('div.actions', null, ...kids);
  if (!sel) return bar(h('span.dim.hint', null, 'Touche un clip pour le lancer, une case vide pour en créer un.'));
  const scene = project.scenes[sel.s];
  if (sel.t === undefined) return bar(
    h('button', { onclick: () => change(() => project.song.push({ scene: scene.id, bars: Math.max(4, sceneBars(scene)) })) || toast('Scène ' + (sel.s + 1) + ' ajoutée au morceau.') }, 'Ajouter au morceau'),
    h('button', { disabled: project.scenes.length >= MAX_SCENES, onclick: () => change(() => { project.scenes.splice(sel.s + 1, 0, { id: uid(), clips: scene.clips.map((c) => c && cloneClip(c)) }); sel = { s: sel.s + 1 }; }) }, 'Dupliquer'),
    h('button.danger', { disabled: project.scenes.length < 2, onclick: () => { change(() => { project.scenes.splice(sel.s, 1); project.song = project.song.filter((b) => b.scene !== scene.id); sel = null; }); toast('Scène supprimée. ↶ pour annuler.'); } }, 'Supprimer'));
  const clip = scene.clips[sel.t], drum = isDrum(project.tracks[sel.t]), fits = clipboard && clipboard.drum === drum;
  const paste = clipboard && h('button', { disabled: !fits, onclick: () => change(() => { scene.clips[sel.t] = cloneClip(clipboard.clip); }) }, 'Coller');
  if (!clip) return bar(h('button.on', { style: { '--c': color(sel.t) }, onclick: () => createClip(sel.s, sel.t) }, 'Créer un clip'), paste);
  return bar(h('button.on', { style: { '--c': color(sel.t) }, onclick: () => openEditor(sel.s, sel.t) }, 'Modifier'),
    h('button', { onclick: () => { clipboard = { clip: cloneClip(clip), drum }; render(); toast('Clip copié.'); } }, 'Copier'), paste,
    h('button.danger', { onclick: () => change(() => { scene.clips[sel.t] = null; }) }, 'Effacer'));
}

function songView() {
  const total = songBars(project), sec = Math.round((total * 240) / project.bpm);
  const move = (i, d) => change(() => { const [b] = project.song.splice(i, 1); project.song.splice(i + d, 0, b); });
  let bar = 0;
  const blocks = project.song.map((b, i) => {
    const scene = project.scenes.find((s) => s.id === b.scene), start = bar;
    bar += b.bars;
    return h('div.block', { 'data-block': String(i) },
      h('button.num', { 'aria-label': 'Lire à partir de la scène ' + sceneNo(b.scene), onclick: () => { engine.stop(); engine.start('song', start); } }, String(sceneNo(b.scene))),
      h('div.chips', null, scene.clips.map((c, t) => toggle(h('i', { style: { '--c': color(t) } }), 'off', !c))),
      h('div.step', null, h('button', { disabled: b.bars < 2, 'aria-label': 'Moins de mesures', onclick: () => change(() => b.bars--) }, '−'), h('span', null, b.bars + (b.bars > 1 ? ' mesures' : ' mesure')), h('button', { disabled: b.bars > 31, 'aria-label': 'Plus de mesures', onclick: () => change(() => b.bars++) }, '+')),
      h('button.more', { 'aria-label': 'Options du bloc', onclick: () => sheet('Scène ' + sceneNo(b.scene), () => h('div.list', null,
        h('button', { disabled: i === 0, onclick: () => { closeSheet(); move(i, -1); } }, 'Monter'),
        h('button', { disabled: i === project.song.length - 1, onclick: () => { closeSheet(); move(i, 1); } }, 'Descendre'),
        h('button', { onclick: () => { closeSheet(); change(() => project.song.splice(i + 1, 0, { ...b })); } }, 'Dupliquer'),
        h('button.danger', { onclick: () => { closeSheet(); change(() => project.song.splice(i, 1)); } }, 'Retirer du morceau'))) }, '⋯'));
  });
  return h('main', { 'data-view': 'song' },
    h('h2', null, total ? total + ' mesures, ' + Math.floor(sec / 60) + ' min ' + String(sec % 60).padStart(2, '0') : 'Le morceau est vide'),
    total ? null : h('p.dim', null, 'Enchaîne tes scènes ici pour construire le morceau.'), blocks,
    h('h2', null, 'Ajouter une scène à la fin'),
    h('div.wrap', null, project.scenes.map((s, i) => h('button', { onclick: () => change(() => project.song.push({ scene: s.id, bars: Math.max(4, sceneBars(s)) })) }, 'Scène ' + (i + 1)))));
}

/* ---------- Éditeur ---------- */
const editIndex = () => ({ s: project.scenes.findIndex((s) => s.id === editing?.s), t: project.tracks.findIndex((t) => t.id === editing?.t) });
function currentClip() { const { s, t } = editIndex(); return project.scenes[s]?.clips[t]; }

function editView() {
  const { s, t } = editIndex(), clip = currentClip(), c = color(t);
  const keep = editor && { start: editor.start, len: editor.len, lane: editor.lane, scroll: editor.scroll, lastLen: editor.lastLen };
  editor = new Editor({
    get project() { return project; }, get track() { return project.tracks[t]; }, get clip() { return currentClip(); },
    color: c, center: PRESETS[project.tracks[t].preset].oct ?? 60,
    checkpoint: () => { checkpoint(); syncUndo(); }, changed: () => { changed(); if (editor.lane === 'f') curve.hidden = !currentClip().auto; },
    discard: () => { project = JSON.parse(undoStack.pop()); engine.setProject(project); syncUndo(); },
    preview: (p, v) => engine.preview(project.tracks[t], p, v),
    frame: () => { const f = engine.running && engine.currentFrame()?.clips[editing.t]; return f && f.scene === editing.s ? f.local : -1; },
  });
  if (keep) Object.assign(editor, keep);
  if (editor.start + editor.len > clipSteps(clip)) { editor.start = 0; editor.len = STEPS; }
  const viewBtn = (label, start, len) => toggle(h('button', { 'data-from': String(start), 'data-len': String(len), 'aria-label': label === 'Tout' ? 'Voir tout le clip' : 'Voir la mesure ' + label, onclick: () => { editor.setView(start, len); render(); } }, label), 'on', editor.start === start && editor.len === len);
  const laneBtn = (id, label) => toggle(h('button', { onclick: () => { editor.lane = id; render(); } }, label), 'on', editor.lane === id);
  const curve = h('button', { hidden: editor.lane !== 'f' || !clip.auto, onclick: () => change(() => { currentClip().auto = null; }) }, 'Effacer la courbe');
  const bars = h('select', { 'aria-label': 'Longueur du clip', onchange: (e) => { const b = +e.target.value; change(() => resizeClip(currentClip(), b)); } }, [1, 2, 4].map((b) => h('option', { value: String(b), selected: clip.bars === b }, b + (b > 1 ? ' mesures' : ' mesure'))));
  return [
    h('header', null, h('button', { onclick: () => { view = 'grid'; render(); }, 'aria-label': 'Retour aux scènes' }, '‹'),
      h('button.ghost.title', { style: { color: c }, onclick: () => trackSheet(t) }, presetName(project.tracks[t]) + ' · scène ' + (s + 1)), h('button', { onclick: () => trackSheet(t) }, 'Son')),
    h('div.editor', { style: { '--c': c } },
      h('div.tools', null, bars,
        clip.bars > 1 && h('div.tabs.push', null, Array.from({ length: clip.bars }, (_, b) => viewBtn(String(b + 1), b * STEPS, STEPS)), viewBtn('Tout', 0, clipSteps(clip)))),
      editor.rollBox, editor.laneBox,
      h('div.tools', null, h('div.tabs', null, laneBtn('v', 'Vélocité'), laneBtn('f', 'Filtre')), curve)),
  ];
}
function syncUndo() { document.getElementById('undo').disabled = !undoStack.length; document.getElementById('redo').disabled = !redoStack.length; }

/* ---------- Panneaux ---------- */
function presetPicker(current, pick) {
  return CATEGORIES.map((cat) => [h('h2', null, cat), h('div.wrap', null, Object.entries(PRESETS).filter(([, p]) => p.cat === cat).map(([id, p]) => toggle(h('button', { 'aria-pressed': String(id === current), onclick: () => pick(id) }, p.name), 'on', id === current)))]).flat();
}

function trackSheet(t) {
  const id = project.tracks[t].id;
  sheet('Piste ' + (t + 1), (draw) => {
    const track = project.tracks.find((x) => x.id === id), again = (fn) => { change(fn); draw(); };
    const flag = (k, label) => toggle(h('button', { 'aria-pressed': String(track[k]), onclick: () => again(() => { track[k] = !track[k]; }) }, label), 'on', track[k]);
    const drum = isDrum(track);
    const body = h('div', { style: { '--c': color(t) } },
      h('div.wrap', null, flag('mute', 'Muet'), flag('solo', 'Solo')),
      h('h2', null, 'Son'),
      PARAMS.filter(([k]) => !(drum && (k === 'attack' || k === 'pump'))).map(([k, label]) => slider(label, track.x[k], { start: () => { checkpoint(); syncUndo(); }, input: (v) => { track.x[k] = v; changed(); } })),
      presetPicker(track.preset, (preset) => {
        if (!!PRESETS[preset].drum !== drum && project.scenes.some((s) => s.clips[t]?.notes.length)) return toast('Cette piste contient des clips. Ajoute une nouvelle piste pour passer ' + (drum ? 'à un instrument.' : 'à une batterie.'));
        again(() => { track.preset = preset; const { vol, pump } = track.x; track.x = { ...defaultParams(preset), vol, pump }; });
        engine.preview(track, drum ? 0 : PRESETS[preset].oct);
      }),
      h('h2', null, ' '),
      project.tracks.length > 1 && confirmButton('Supprimer la piste', () => { closeSheet(); change(() => { project.tracks.splice(t, 1); for (const s of project.scenes) s.clips.splice(t, 1); sel = null; if (view === 'edit') view = 'grid'; }); }));
    return body;
  });
}

function addTrackSheet() {
  sheet('Nouvelle piste', () => presetPicker(null, (preset) => {
    closeSheet();
    change(() => { project.tracks.push(newTrack(preset)); for (const s of project.scenes) s.clips.push(null); });
    engine.preview(project.tracks.at(-1), PRESETS[preset].oct ?? 0);
  }));
}

function tempoSheet() {
  let taps = [];
  sheet('Tempo et gamme', (draw) => [
    slider('Tempo', project.bpm, { min: 50, max: 200, step: 1, format: String, start: checkpoint, input: (v) => { project.bpm = v; changed(); } }),
    slider('Swing', project.swing, { max: 0.5, format: (v) => Math.round(v * 200) + ' %', start: checkpoint, input: (v) => { project.swing = v; changed(); } }),
    h('button', { onclick: () => {
      const now = performance.now();
      taps = taps.length && now - taps.at(-1) > 2000 ? [now] : [...taps.slice(-7), now];
      if (taps.length < 3) return;
      const bpm = clamp(Math.round((60000 * (taps.length - 1)) / (now - taps[0])), 50, 200);
      if (taps.length === 3) checkpoint();
      project.bpm = bpm; changed(); draw();
    } }, 'Taper le tempo'),
    h('h2', null, 'Gamme'),
    h('div.wrap', null,
      h('select', { 'aria-label': 'Tonique', onchange: (e) => { const v = +e.target.value; change(() => { project.root = v; }); } }, NOTE_NAMES.map((n, i) => h('option', { value: String(i), selected: i === project.root }, n))),
      h('select', { 'aria-label': 'Type de gamme', onchange: (e) => { const v = e.target.value; change(() => { project.scale = v; }); } }, Object.entries(SCALES).map(([k, [n]]) => h('option', { value: k, selected: k === project.scale }, n)))),
    h('p.dim', null, 'L’éditeur n’affiche que les notes de cette gamme. Les notes déjà écrites ne changent pas.'),
  ], render);
}

const fileName = (ext) => (project.name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'boucle') + '.' + ext;
const exportSource = () => { const s = project.scenes[sel?.s ?? 0]; return { scene: s.id, bars: sceneBars(s) }; };

async function exportWav(e) {
  const b = e.currentTarget, label = b.textContent;
  b.disabled = true; b.textContent = 'Calcul du son…';
  try {
    const buf = await renderSong(project, exportSource());
    download(encodeWav([buf.getChannelData(0), buf.getChannelData(1)], buf.sampleRate), fileName('wav'), 'audio/wav');
  } catch (err) { console.error(err); toast('L’export audio a échoué. Essaie avec un morceau plus court.'); }
  b.disabled = false; b.textContent = label;
}

function projectSheet() {
  if (saveTimer) save();
  sheet('Projet', (draw) => {
    const what = project.song.length ? 'le morceau' : 'la scène ' + ((sel?.s ?? 0) + 1);
    const picker = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
      const f = picker.files[0];
      if (!f) return;
      let p;
      try { p = normalizeProject(JSON.parse(await f.text())); } catch (err) { return toast(err instanceof SyntaxError ? 'Ce fichier n’est pas un projet Boucle.' : err.message); }
      p.id = uid(); openProject(p); toast('Projet importé.');
    } });
    const others = listProjects().filter((p) => p.id !== project.id);
    return [
      h('input', { type: 'text', value: project.name, maxlength: '60', 'aria-label': 'Nom du projet', onchange: (e) => { const v = e.target.value.trim() || 'Sans titre'; change(() => { project.name = v; }); } }),
      h('h2', null, 'Exporter ' + what),
      h('div.wrap', null, h('button', { onclick: exportWav }, 'Audio (WAV)'), h('button', { onclick: () => download(encodeMidi(project, exportSource()), fileName('mid'), 'audio/midi') }, 'MIDI'),
        h('button', { onclick: () => download(JSON.stringify(project), fileName('json'), 'application/json') }, 'Sauvegarde du projet')),
      h('h2', null, 'Projets'),
      h('div.list', null, h('button', { onclick: () => openProject(newProject()) }, 'Nouveau projet'),
        h('button', { onclick: () => openProject({ ...JSON.parse(JSON.stringify(project)), id: uid(), name: (project.name + ' (copie)').slice(0, 60) }) }, 'Dupliquer ce projet'),
        h('button', { onclick: () => openProject(demoProject()) }, 'Ouvrir la démo'), h('button', { onclick: () => picker.click() }, 'Importer une sauvegarde'), picker),
      others.length ? h('h2', null, 'Ouvrir') : null,
      h('div.list', null, others.map((o) => h('button', { onclick: () => { const p = loadProject(o.id); if (p) openProject(p); else toast('Ce projet est illisible.'); } }, o.name, h('span.dim', null, '  ' + new Date(o.savedAt).toLocaleDateString('fr-FR'))))),
      h('h2', null, ' '),
      confirmButton('Supprimer ce projet', () => {
        clearTimeout(saveTimer); saveTimer = 0;
        deleteProject(project.id);
        openProject((others[0] && loadProject(others[0].id)) || newProject());
      }),
    ];
  });
}

/* ---------- Lecture : mise à jour continue ---------- */
function refreshPlaying() {
  const f = engine.running ? engine.currentFrame() : null;
  for (const cell of root.querySelectorAll('.cell')) {
    const { scene, track } = cell.dataset, on = f?.clips[track]?.scene === scene, q = engine.queue[track];
    toggle(cell, 'playing', on); toggle(cell, 'queued', q === scene || (q === null && on));
    const bar = cell.querySelector('.bar');
    if (bar) bar.style.transform = 'scaleX(' + (on ? f.clips[track].pos : 0) + ')';
  }
  for (const el of root.querySelectorAll('.scene')) {
    const on = f ? Object.values(f.clips) : [], id = el.dataset.scene;
    toggle(el, 'live', on.length && on.every((c) => c.scene === id));
    const q = Object.values(engine.queue).filter(Boolean);
    toggle(el, 'queued', q.length && q.every((x) => x === id) && !(on.length && on.every((c) => c.scene === id)));
  }
  for (const el of root.querySelectorAll('.block')) toggle(el, 'live', f && f.block === +el.dataset.block);
  if (editor) { const at = editor.host.frame(); for (const b of root.querySelectorAll('[data-from]')) toggle(b, 'now', at >= +b.dataset.from && +b.dataset.len === STEPS && at < +b.dataset.from + STEPS); }
}
let lastStep = null;
(function loop() {
  if (engine.running) { const f = engine.currentFrame(); if (f?.step !== lastStep) { lastStep = f?.step; refreshPlaying(); editor?.tick(); } }
  requestAnimationFrame(loop);
})();
engine.onchange = () => { root.querySelector('footer')?.replaceWith(transport()); refreshPlaying(); editor?.draw(); };

/* ---------- Clavier et cycle de vie ---------- */
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { if (sheetOpen()) closeSheet(); else if (view === 'edit') { view = 'grid'; render(); } return; }
  if (sheetOpen()) return;
  if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) togglePlay(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
});
document.addEventListener('keyup', (e) => { if (e.code === 'Space' && !sheetOpen()) e.preventDefault(); }); // évite aussi le clic du bouton actif
document.addEventListener('pointerdown', () => { if (engine.ctx && engine.ctx.state !== 'running') engine.unlock(); });
document.addEventListener('gesturestart', (e) => e.preventDefault());
window.addEventListener('pagehide', () => { if (saveTimer) save(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && saveTimer) save(); });

render();

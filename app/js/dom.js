// Petites aides d'interface.
/** h('button.on', { onclick }, 'texte', enfant…) — le texte n'est jamais interprété comme du HTML. */
export function h(spec, props, ...kids) {
  const [tag, ...cls] = spec.split('.'), el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'style') for (const [p, x] of Object.entries(v)) el.style.setProperty(p, x);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
export const toggle = (el, name, on) => { el.classList.toggle(name, !!on); return el; };

export function svg(viewBox, shapes) {
  const NS = 'http://www.w3.org/2000/svg', el = document.createElementNS(NS, 'svg');
  el.setAttribute('viewBox', viewBox); el.setAttribute('aria-hidden', 'true');
  for (const [tag, attrs] of shapes) { const s = document.createElementNS(NS, tag); for (const k in attrs) s.setAttribute(k, attrs[k]); el.append(s); }
  return el;
}

let open = null;
export function closeSheet() { if (!open) return; const { shade, back, onclose } = open; open = null; shade.remove(); if (back?.isConnected) back.focus({ preventScroll: true }); onclose?.(); }
export const sheetOpen = () => !!open;
/** Panneau qui monte du bas. `fill(body)` peut être rappelée pour le redessiner. */
export function sheet(title, fill, onclose) {
  closeSheet();
  const body = h('div'), panel = h('div.sheet', { role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' },
    h('div.top', null, h('strong', null, title), h('button.ghost', { onclick: closeSheet }, 'OK')), body);
  const shade = h('div.shade', { onclick: (e) => { if (e.target === shade) closeSheet(); } }, panel);
  open = { shade, back: document.activeElement, onclose };
  const draw = () => body.replaceChildren(...[fill(draw)].flat().filter(Boolean));
  draw();
  document.body.append(shade);
  panel.focus();
  return draw;
}

export function toast(text) {
  document.querySelector('.toast')?.remove();
  const el = h('div.toast', { role: 'status' }, text);
  document.body.append(el);
  setTimeout(() => el.remove(), 3200);
}

/** Bouton qui demande un second appui avant d'agir. */
export function confirmButton(label, action) {
  let armed = false;
  const b = h('button.danger', { onclick: () => {
    if (armed) return action();
    armed = true; b.textContent = 'Appuyer encore pour confirmer';
    setTimeout(() => { armed = false; b.textContent = label; }, 3000);
  } }, label);
  return b;
}

export function slider(label, value, { min = 0, max = 1, step = 0.01, format = (v) => Math.round(v * 100) + ' %', start, input }) {
  const out = h('output', null, format(value));
  const fill = () => el.style.setProperty('--v', ((el.value - min) / (max - min)) * 100 + '%');
  let fresh = true; // un seul point d'annulation par geste
  const el = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), 'aria-label': label,
    oninput: () => { if (fresh) { fresh = false; start(); } out.textContent = format(+el.value); fill(); input(+el.value); },
    onchange: () => { fresh = true; } });
  el.value = value; fill();
  return h('div.slider', null, h('span', null, label), el, out);
}

export function download(bytes, name, type) {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

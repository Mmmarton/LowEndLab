// Minimal DOM helpers – no framework needed.

/** h('button', { class: 'btn', onclick }, 'Play') */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

let toastTimer;
export function toast(msg, kind = 'info') {
  let el = document.getElementById('toast');
  if (!el) {
    el = h('div', { id: 'toast' });
    document.body.append(el);
  }
  el.textContent = msg;
  el.className = `show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.className = ''), 2600);
}

export function download(filename, data, type = 'application/octet-stream') {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'lick';

/** <select> built from [{value,label}] */
export function select(choices, value, onchange, attrs = {}) {
  const el = h('select', { ...attrs, onchange: (e) => onchange(e.target.value) },
    choices.map((c) => h('option', { value: c.value, selected: String(c.value) === String(value) }, c.label)));
  return el;
}

/** Segmented button group. */
export function segmented(choices, value, onchange) {
  const wrap = h('div', { class: 'seg' });
  const render = (v) => {
    wrap.replaceChildren(...choices.map((c) => h('button', {
      class: String(c.value) === String(v) ? 'on' : '',
      onclick: () => { render(c.value); onchange(c.value); },
      type: 'button',
    }, c.label)));
  };
  render(value);
  return wrap;
}

/** Device-pixel-ratio aware canvas sizing; returns a 2D context scaled to CSS pixels. */
export function fitCanvas(canvas, width, height) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = Math.round(width * dpr), hgt = Math.round(height * dpr);
  if (canvas.width !== w || canvas.height !== hgt) {
    canvas.width = w;
    canvas.height = hgt;
    canvas.style.height = height + 'px';
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

// Tiny app-wide event bus + navigation, so pages stay decoupled.
const target = new EventTarget();

export function emit(name, detail) {
  target.dispatchEvent(new CustomEvent(name, { detail }));
}

export function on(name, fn) {
  const handler = (e) => fn(e.detail);
  target.addEventListener(name, handler);
  return () => target.removeEventListener(name, handler);
}

export function navigate(page) {
  if (location.hash !== '#' + page) location.hash = page;
  else emit('navigate', page);
}

export function $(sel, root = document) {
  return root.querySelector(sel);
}

export function $all(sel, root = document) {
  return [...root.querySelectorAll(sel)];
}

export function on(el, evt, fn, opts) {
  el.addEventListener(evt, fn, opts);
  return () => el.removeEventListener(evt, fn, opts);
}

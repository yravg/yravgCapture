// Draws the highlight; all hit-testing and picking happens in Rust. Rects arrive in physical pixels relative to this window.
const { listen } = window.__TAURI__.event;
const { invoke } = window.__TAURI__.core;
const dpr = () => window.devicePixelRatio || 1;
let mode = '';
let boxes = [];

function box(r, label) {
  const b = document.createElement('div');
  b.className = 'box';
  const k = dpr();
  Object.assign(b.style, { display: 'block', left: r.x / k + 'px', top: r.y / k + 'px', width: r.w / k + 'px', height: r.h / k + 'px' });
  const t = document.createElement('div');
  t.className = 'tag';
  t.textContent = label || '';
  b.append(t);
  document.body.append(b);
  return b;
}
function clear() { boxes.forEach((b) => b.remove()); boxes = []; }

listen('overlay-mode', (e) => {
  mode = e.payload;
  clear();
  document.body.className = mode === 'region' ? 'region' : '';
  document.getElementById('hint').textContent = mode === 'region'
    ? 'Drag a region. Esc cancels.' : 'Click a control to pick it. Right-click or Esc cancels.';
  document.getElementById('hint').style.display = document.getElementById('cancel').style.display = mode === 'flash' ? 'none' : '';
});
document.getElementById('cancel').onclick = () => invoke('cancel_pick'); // region mode; control mode is handled in Rust
document.getElementById('cancel').onmousedown = (e) => e.stopPropagation();
listen('hover', (e) => { clear(); if (e.payload) boxes.push(box(e.payload, e.payload.label)); });
listen('flash', (e) => {
  clear();
  e.payload.forEach((r) => boxes.push(box(r, r.label)));
  setTimeout(() => { clear(); invoke('hide_overlay'); }, 1600);
});

let start = null;
let drag = null;
document.addEventListener('mousedown', (e) => {
  if (mode !== 'region' || e.button !== 0) return;
  start = { x: e.clientX, y: e.clientY };
  clear();
  drag = box({ x: 0, y: 0, w: 0, h: 0 }, '');
  boxes.push(drag);
});
document.addEventListener('mousemove', (e) => {
  if (!start) return;
  const x = Math.min(start.x, e.clientX), y = Math.min(start.y, e.clientY);
  Object.assign(drag.style, { left: x + 'px', top: y + 'px', width: Math.abs(e.clientX - start.x) + 'px', height: Math.abs(e.clientY - start.y) + 'px' });
});
document.addEventListener('mouseup', (e) => {
  if (!start) return;
  const k = dpr();
  const x = Math.min(start.x, e.clientX), y = Math.min(start.y, e.clientY);
  const w = Math.abs(e.clientX - start.x), h = Math.abs(e.clientY - start.y);
  start = null;
  if (w < 4 || h < 4) { clear(); return; } // a click is not a region
  invoke('region_done', { x: Math.round(x * k), y: Math.round(y * k), w: Math.round(w * k), h: Math.round(h * k) });
});
document.addEventListener('contextmenu', (e) => { e.preventDefault(); invoke('cancel_pick'); });

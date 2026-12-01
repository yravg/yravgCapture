// Shared by composer and items windows. Labels mirror format::target_label in Rust.
const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;
const $ = (id) => document.getElementById(id);
const letter = (i) => String.fromCharCode(97 + (i % 26));

function targetLabel(t) {
  if (t.kind === 'region') return `Region ${t.rect.w}x${t.rect.h} in ${t.windowTitle || t.process}`;
  const ty = t.controlType || 'Control';
  const nm = t.name || t.automationId || t.className;
  return nm ? `${ty} "${nm}"` : ty;
}
function itemLabel(it) {
  const t = it.targets;
  return t.length ? targetLabel(t[0]) + (t.length > 1 ? ` (+${t.length - 1} more)` : '') : '(no target)';
}
function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
}

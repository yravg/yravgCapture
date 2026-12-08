// yravgCapture bar (isolated world). Engine = vendor/orca-main.js (MAIN world) + vendor/orca-format.js,
// both generated from stablyai/orca by scripts/sync-orca.mjs. Draw + Robo are local.
(() => {
  if (window.__yravgCap) return;
  const F = window.__yravgOrcaFormat;
  const MODES = {
    annotate: { label: 'Annotate', hint: 'Annotate page element', key: 'Alt+Shift+A' },
    grab: { label: 'Grab', hint: 'Grab page element', key: 'Alt+Shift+G' },
    draw: { label: 'Draw', hint: 'Draw on screenshot', key: 'Alt+Shift+D' },
    robo: { label: 'Robo', hint: 'Robo Capture (web-capture JSON)', key: '' }
  };
  const ICON = {
    annotate: '<path d="M4 4h16v12H9l-5 4z"/><path d="M12 8v4M10 10h4"/>',
    grab: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
    draw: '<path d="M4 20l1-4L17 4l3 3L8 19z"/><path d="M14 7l3 3"/>',
    robo: '<path d="M12 2l9 5v10l-9 5-9-5V7z"/>'
  };
  const svg = (k) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;

  let mode = 'annotate';
  let armed = false;
  let scrollOn = true; // wheel passes through the Orca overlay to the page
  const FB = window.__yravgFeedback;
  // Items persist across reloads and tabs. n is stable (never reused until Clear) so `#N` links stay valid.
  let items = [];
  let nextN = 1;
  let panelOpen = false;
  let draft = null; // composer state kept while a sub-pick (+ Element / Refer) runs
  const save = () => { try { chrome.storage.local.set({ items, nextN }); } catch (e) { toast('Could not save items'); } };
  try {
    chrome.storage.local.get(['mode', 'scroll', 'items', 'nextN'], (v) => {
      if (MODES[v.mode]) mode = v.mode; if (v.scroll === false) scrollOn = false;
      if (Array.isArray(v.items)) items = v.items; if (v.nextN) nextN = v.nextN;
      paint();
    });
    chrome.storage.onChanged.addListener((c) => { if (c.items) { items = c.items.newValue || []; if (c.nextN) nextN = c.nextN.newValue || 1; paint(); } });
  } catch (e) {}

  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;left:0;top:0;';
  const root = host.attachShadow({ mode: 'closed' });
  root.innerHTML = `<style>
    *{box-sizing:border-box;font-family:Inter,'Segoe UI',system-ui,sans-serif}
    .bar{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);display:flex;align-items:center;gap:2px;background:#131311;color:#e8e2d2;border:1px solid #3a372f;border-radius:10px;padding:4px;box-shadow:0 8px 28px rgba(0,0,0,.45);font-size:13px}
    button{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:6px;padding:7px 10px;border-radius:7px;color:inherit;font-size:13px}
    button:hover{background:#26231d} button:focus-visible{outline:2px solid #ff6b1a}
    .main{font-weight:600} .sep{width:1px;height:20px;background:#3a372f;margin:0 2px}
    .badge{background:#ff6b1a;color:#131311;border-radius:9px;padding:0 6px;font-size:11px;font-weight:700}
    .menu{position:fixed;left:50%;bottom:70px;transform:translateX(-50%);background:#131311;color:#e8e2d2;border:1px solid #3a372f;border-radius:10px;padding:6px;min-width:290px;box-shadow:0 8px 28px rgba(0,0,0,.45)}
    .menu button{display:flex;width:100%;justify-content:flex-start} .menu .k{margin-left:auto;color:#8d8775;font-size:12px}
    .menu .on{background:#26231d}
    .toast{position:fixed;left:50%;bottom:76px;transform:translateX(-50%);background:#ff6b1a;color:#131311;padding:7px 12px;border-radius:8px;font-size:13px;font-weight:600}
    .composer{position:fixed;width:300px;background:#131311;color:#e8e2d2;border:1px solid #ff6b1a;border-radius:10px;padding:10px;box-shadow:0 8px 28px rgba(0,0,0,.5);font-size:13px}
    .composer textarea{width:100%;min-height:64px;background:#1c1a16;color:inherit;border:1px solid #3a372f;border-radius:7px;padding:7px;font-size:13px;resize:vertical}
    .composer .row{display:flex;gap:6px;align-items:center;margin-top:8px} .composer select{background:#1c1a16;color:inherit;border:1px solid #3a372f;border-radius:6px;padding:5px}
    .composer .lbl{color:#8d8775;font-size:12px;margin-bottom:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .primary{background:#ff6b1a;color:#131311;font-weight:600;margin-left:auto}
    .draw{position:fixed;inset:0;background:#000}.draw canvas{position:absolute;left:0;top:0;width:100vw;height:100vh;cursor:crosshair}
    .dtools{position:fixed;left:50%;top:14px;transform:translateX(-50%);display:flex;gap:2px;background:#131311;border:1px solid #3a372f;border-radius:10px;padding:4px;color:#e8e2d2}
    .dtools .on{background:#26231d}
    .panel{position:fixed;left:50%;bottom:70px;transform:translateX(-50%);width:min(520px,calc(100vw - 24px));max-height:50vh;overflow:auto;background:#131311;color:#e8e2d2;border:1px solid #3a372f;border-radius:10px;padding:6px;box-shadow:0 8px 28px rgba(0,0,0,.45);font-size:13px}
    .panel .it{display:grid;grid-template-columns:auto 1fr auto;gap:4px 8px;align-items:start;padding:7px 6px;border-bottom:1px solid #26231d}
    .panel .it:last-child{border-bottom:0} .panel .n{color:#ff6b1a;font-weight:700} .panel .acts{display:flex;gap:0}
    .panel .acts button{padding:4px 7px;font-size:12px} .panel .what{color:#8d8775;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .panel .cm{white-space:pre-wrap;word-break:break-word} .panel .empty{padding:10px;color:#8d8775}
    .composer .tg{display:flex;gap:4px;align-items:center;color:#8d8775;font-size:12px;margin-bottom:4px} .composer .tg span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .composer .tg button{padding:0 5px} .chips{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;font-size:12px;color:#8d8775;align-items:center}
    .chips button{padding:2px 7px;border:1px solid #3a372f;border-radius:9px;font-size:12px}
    .flash{position:fixed;border:2px solid #ff6b1a;border-radius:4px;background:rgba(255,107,26,.15);pointer-events:none}
    .flash b{position:absolute;left:-2px;top:-20px;background:#ff6b1a;color:#131311;font:700 11px/18px system-ui;padding:0 5px;border-radius:4px}
  </style><div class="bar"></div>`;
  const bar = root.querySelector('.bar');
  const $ = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
  const remove = (sel) => root.querySelectorAll(sel).forEach((n) => n.remove());

  const toast = (msg) => { remove('.toast'); const t = $(`<div class="toast"></div>`); t.textContent = msg; root.appendChild(t); setTimeout(() => t.remove(), 2200); };
  const copy = async (text) => toast(await FB.copyText(text) ? 'Copied' : 'Copy blocked by the page');
  const call = (msg) => new Promise((res) => chrome.runtime.sendMessage(msg, (r) => res(r || { ok: false, error: chrome.runtime.lastError?.message })));

  function paint() {
    const m = MODES[mode];
    bar.innerHTML = '';
    const main = $(`<button class="main" title="${m.hint}">${svg(mode)}${armed ? 'Pick an element…' : m.label}</button>`);
    main.onclick = () => run(mode);
    // Visible cancel: Esc never reaches the page when another app (e.g. a top panel) holds keyboard focus.
    const stop = armed && $(`<button title="Stop picking (Esc)">Cancel</button>`);
    if (stop) stop.onclick = () => { const d = draft; cancelPick(); if (d) composer(d); else paint(); };
    const caret = $(`<button aria-label="Choose capture mode" title="Mode"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 9l6 6 6-6"/></svg></button>`);
    caret.onclick = openMenu;
    bar.append(main, caret);
    if (stop) bar.append(stop);
    const sc = $(`<button title="Let the mouse wheel scroll the page while picking" aria-pressed="${scrollOn}">Scroll: ${scrollOn ? 'On' : 'Off'}</button>`);
    sc.onclick = () => { scrollOn = !scrollOn; try { chrome.storage.local.set({ scroll: scrollOn }); } catch (e) {} paint(); };
    bar.append(sc);
    if (items.length) {
      const list = $(`<button title="Show stored items" aria-expanded="${panelOpen}">Items <span class="badge">${items.length}</span></button>`);
      list.onclick = () => { panelOpen = !panelOpen; paint(); };
      const c = $(`<button title="Copy all items as Markdown">Copy</button>`);
      c.onclick = () => copy(FB.formatFeedback(items, F));
      const x = $(`<button title="Delete all stored items" aria-label="Clear items">Clear</button>`);
      x.onclick = () => { if (!confirm(`Delete all ${items.length} items? This cannot be undone.`)) return; items = []; nextN = 1; panelOpen = false; save(); paint(); };
      bar.append($('<span class="sep"></span>'), list, c, x);
    }
    renderPanel();
    const close = $(`<button aria-label="Close yravgCapture" title="Close">✕</button>`);
    close.onclick = destroy;
    bar.append($('<span class="sep"></span>'), close);
  }

  function openMenu() {
    if (root.querySelector('.menu')) return remove('.menu');
    panelOpen = false; remove('.panel');
    const m = $('<div class="menu" role="menu"></div>');
    for (const k of Object.keys(MODES)) {
      const b = $(`<button role="menuitem" class="${k === mode ? 'on' : ''}">${svg(k)}${MODES[k].hint}<span class="k">${MODES[k].key}</span></button>`);
      b.onclick = () => run(k);
      b.dataset.mode = k;
      m.appendChild(b);
    }
    const gear = $('<button role="menuitem">⚙ Change shortcuts…</button>');
    gear.onclick = () => { remove('.menu'); call({ type: 'shortcuts' }); };
    m.appendChild(gear);
    root.appendChild(m);
    // show the keys actually bound in Chrome, not just the defaults
    call({ type: 'keys' }).then((r) => r.ok && m.querySelectorAll('[data-mode]').forEach((b) => {
      const key = r.keys['mode-' + b.dataset.mode];
      if (key !== undefined) b.querySelector('.k').textContent = key || 'not set';
    }));
  }

  function setMode(k) {
    mode = k;
    try { chrome.storage.local.set({ mode }); } catch (e) {}
  }

  async function run(k) {
    remove('.menu');
    cancelPick(); draft = null;
    setMode(k);
    if (k === 'annotate' || k === 'grab') await startPick(k);
    else if (k === 'draw') await startDraw();
    else { const r = await call({ type: 'robo' }); if (!r.ok) toast('Robo failed: ' + r.error); }
    paint();
  }

  // ---- Orca element pick -------------------------------------------------
  let onResult = null;
  const cancelPick = () => { document.dispatchEvent(new CustomEvent('yravg-orca-cancel')); if (onResult) document.removeEventListener('yravg-orca-result', onResult); onResult = null; armed = false; remove('.composer'); };

  // onPick: sub-pick for an open composer (+ Element / Refer); gets the payload, or null on cancel.
  async function startPick(kind, onPick) {
    onResult = (ev) => {
      document.removeEventListener('yravg-orca-result', onResult); onResult = null; armed = false;
      let r; try { r = JSON.parse(ev.detail); } catch (e) { r = { __error: 'bad result' }; }
      if (r.__orcaCancelled || r.__error) {
        if (r.__error) toast(r.__error === 'cancelled' ? 'Cancelled' : 'Capture failed: ' + r.__error);
        return onPick ? onPick(null) : paint();
      }
      const payload = { ...(r.payload || r), screenshot: null };
      delete payload.__orcaContextMenu;
      if (onPick) return onPick(payload);
      if (kind === 'grab' && !r.__orcaContextMenu) {
        newItem({ comment: '', intent: 'context', targets: [payload] }); // grabs are stored too, so later items can refer to them
        copy(F.formatGrabPayloadAsText(payload)); document.dispatchEvent(new CustomEvent('yravg-orca-cancel')); return paint();
      }
      composer({ comment: '', intent: 'fix', targets: [payload] });
    };
    document.addEventListener('yravg-orca-result', onResult);
    const r = await call({ type: 'arm' });
    if (!r.ok) { document.removeEventListener('yravg-orca-result', onResult); onResult = null; toast('Cannot run on this page'); return onPick && onPick(null); }
    armed = true;
    raise();
    paint();
  }

  // The Orca overlay sits in the top layer; re-show our host as a popover so the bar stays above it.
  function raise() { try { host.hidePopover(); host.showPopover(); } catch (e) {} }

  // The overlay swallows wheel events: scroll the nearest scrollable ancestor under the pointer ourselves.
  function onWheel(e) {
    if (!armed || !scrollOn || e.ctrlKey) return;
    const ov = document.getElementById('__orca-grab-host');
    let el = null;
    if (ov) { ov.style.pointerEvents = 'none'; el = document.elementFromPoint(e.clientX, e.clientY); ov.style.pointerEvents = 'all'; }
    let dx = e.deltaX, dy = e.deltaY;
    if (e.shiftKey && !dx) { dx = dy; dy = 0; }
    const room = (n) => {
      const c = getComputedStyle(n);
      const y = /(auto|scroll)/.test(c.overflowY) && dy && (dy > 0 ? n.scrollTop + n.clientHeight < n.scrollHeight : n.scrollTop > 0);
      const x = /(auto|scroll)/.test(c.overflowX) && dx && (dx > 0 ? n.scrollLeft + n.clientWidth < n.scrollWidth : n.scrollLeft > 0);
      return x || y;
    };
    for (; el && el !== document.documentElement && el !== document.body; el = el.parentElement) {
      if (room(el)) { el.scrollBy(dx, dy); e.preventDefault(); return; }
    }
    window.scrollBy(dx, dy); e.preventDefault();
  }
  window.addEventListener('wheel', onWheel, { capture: true, passive: false });

  function newItem(fields) {
    const it = { id: 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), n: nextN++, createdAt: new Date().toISOString(), ...fields };
    items.push(it); save();
    return it;
  }
  const itemLabel = (it) => `${F.annotationElementLabel(it.targets[0])}${it.targets.length > 1 ? ` (+${it.targets.length - 1} more)` : ''}`;

  // d = { id? (editing), comment, intent, targets: [payload] }. One comment, one or more elements.
  function composer(d) {
    draft = d;
    remove('.composer');
    const rc = d.targets[d.targets.length - 1].target.rectViewport;
    const el = $(`<div class="composer" style="width:380px"><div class="tgs"></div>
      <textarea placeholder="What should change? Type #N or use Refer to point at another item. (Ctrl+Enter to save)"></textarea>
      <div class="chips"></div>
      <div class="row" style="flex-wrap:wrap"><select aria-label="Intent">${['fix', 'change', 'question', 'approve', 'context'].map((o) => `<option${o === d.intent ? ' selected' : ''}>${o}</option>`).join('')}</select>
      <button class="more" title="Apply this same comment to another element">+ Element</button>
      <button class="ref" title="Pick another element to refer to (e.g. make this like that one); inserts its #N">Refer…</button>
      <button class="primary">${d.id ? 'Save' : 'Add'}</button><button class="cancel">Cancel</button></div></div>`);
    const ta = el.querySelector('textarea'), sel = el.querySelector('select');
    ta.value = d.comment;
    const sync = () => { d.comment = ta.value; d.intent = sel.value; };

    const tgs = el.querySelector('.tgs');
    d.targets.forEach((p, i) => {
      const row = $(`<div class="tg"><span></span></div>`);
      row.firstChild.textContent = `${d.targets.length > 1 ? String.fromCharCode(97 + (i % 26)) + '. ' : ''}${F.annotationElementLabel(p)} · ${p.target.selector}`;
      if (d.targets.length > 1) {
        const b = $(`<button aria-label="Remove this element from the comment" title="Remove">✕</button>`);
        b.onclick = () => { sync(); d.targets.splice(i, 1); composer(d); };
        row.append(b);
      }
      tgs.append(row);
    });

    const insertRef = (n) => {
      const s = ta.selectionStart, pre = ta.value.slice(0, s);
      const tok = (pre && !/\s$/.test(pre) ? ' ' : '') + '#' + n + ' ';
      ta.value = pre + tok + ta.value.slice(ta.selectionEnd);
      ta.focus(); ta.selectionStart = ta.selectionEnd = s + tok.length;
    };
    const others = items.filter((it) => it.id !== d.id).slice(-12);
    const chips = el.querySelector('.chips');
    if (others.length) {
      chips.append('Refer to:');
      for (const it of others) {
        const b = $(`<button></button>`);
        b.textContent = '#' + it.n; b.title = it.comment || itemLabel(it);
        b.onclick = () => insertRef(it.n);
        chips.append(b);
      }
    } else chips.remove();

    // Sub-pick: hide the composer, pick one element, come back with the draft intact.
    const subPick = (use) => { sync(); cancelPick(); startPick('sub', (p) => { if (p) use(p); composer(d); }); };
    el.querySelector('.more').onclick = () => subPick((p) => d.targets.push(p));
    el.querySelector('.ref').onclick = () => subPick((p) => {
      const ref = newItem({ comment: '', intent: 'context', targets: [p] });
      d.comment = d.comment.replace(/\s*$/, d.comment.trim() ? ' ' : '') + '#' + ref.n + ' ';
    });

    const done = (add) => {
      sync(); draft = null;
      if (add) {
        const fields = { comment: d.comment.trim(), intent: d.intent, targets: d.targets };
        const it = d.id && items.find((x) => x.id === d.id);
        if (it) { Object.assign(it, fields); save(); } else newItem(fields);
      }
      cancelPick();
      if (add && !d.id) startPick('annotate'); else paint();
    };
    el.querySelector('.primary').onclick = () => done(true);
    el.querySelector('.cancel').onclick = () => done(false);
    ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) done(true); if (e.key === 'Escape') done(false); });
    ta.addEventListener('keyup', (e) => e.stopPropagation());
    el.style.left = Math.max(8, Math.min(innerWidth - 396, rc.x)) + 'px';
    el.style.top = Math.max(8, Math.min(innerHeight - 260, rc.y + rc.height + 8)) + 'px';
    root.appendChild(el);
    ta.focus();
  }

  // ---- Stored items panel ------------------------------------------------
  function renderPanel() {
    remove('.panel');
    if (!panelOpen || !items.length) return;
    const el = $(`<div class="panel" role="list" aria-label="Stored items"></div>`);
    for (const it of items) {
      const row = $(`<div class="it" role="listitem"><span class="n"></span><div><div class="what"></div><div class="cm"></div></div>
        <div class="acts"><button class="sh" title="Scroll to and highlight on this page">Show</button><button class="ed">Edit</button>
        <button class="cp" title="Copy this item and the items it refers to">Copy</button><button class="dl" title="Delete" aria-label="Delete item ${it.n}">✕</button></div></div>`);
      row.querySelector('.n').textContent = '#' + it.n;
      row.querySelector('.what').textContent = `${it.intent} · ${itemLabel(it)}`;
      row.querySelector('.cm').textContent = it.comment || '(reference only)';
      row.querySelector('.sh').onclick = () => show(it);
      row.querySelector('.ed').onclick = () => { panelOpen = false; cancelPick(); paint(); composer({ id: it.id, comment: it.comment, intent: it.intent, targets: [...it.targets] }); };
      row.querySelector('.cp').onclick = () => { const refs = FB.refsIn(it.comment); copy(FB.formatFeedback(items.filter((x) => x === it || refs.includes(x.n)), F)); };
      row.querySelector('.dl').onclick = () => { items = items.filter((x) => x !== it); save(); paint(); };
      el.append(row);
    }
    root.appendChild(el);
  }

  function show(it) {
    remove('.flash');
    let found = 0;
    it.targets.forEach((p, i) => {
      let node = null; try { node = document.querySelector(p.target.selector); } catch (e) {}
      if (!node) return;
      if (!found++) node.scrollIntoView({ block: 'center' });
      requestAnimationFrame(() => {
        const r = node.getBoundingClientRect(), f = $(`<div class="flash"><b></b></div>`);
        f.querySelector('b').textContent = '#' + it.n + (it.targets.length > 1 ? String.fromCharCode(97 + (i % 26)) : '');
        Object.assign(f.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
        root.appendChild(f); setTimeout(() => f.remove(), 2500);
      });
    });
    if (!found) toast('Not found on this page');
  }

  // ---- Draw on screenshot (local; Orca's markup editor is React and not syncable) --------------
  async function startDraw() {
    bar.style.visibility = 'hidden';
    await new Promise((r) => setTimeout(r, 120));
    const r = await call({ type: 'shot' });
    bar.style.visibility = '';
    if (!r.ok) return toast('Screenshot failed: ' + r.error);
    const img = new Image();
    await new Promise((res) => { img.onload = res; img.src = r.dataUrl; });
    const wrap = $('<div class="draw"><canvas></canvas></div>');
    const cv = wrap.querySelector('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    const ctx = cv.getContext('2d');
    const k = img.naturalWidth / innerWidth;
    const shapes = []; let tool = 'pen', cur = null;
    const redraw = () => {
      ctx.drawImage(img, 0, 0);
      ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 3 * k; ctx.lineCap = ctx.lineJoin = 'round';
      for (const s of cur ? [...shapes, cur] : shapes) {
        ctx.beginPath();
        if (s.t === 'rect') ctx.strokeRect(s.x0, s.y0, s.x1 - s.x0, s.y1 - s.y0);
        else { s.p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
      }
    };
    const pt = (e) => [e.clientX * k, e.clientY * k];
    cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); const [x, y] = pt(e); cur = tool === 'rect' ? { t: 'rect', x0: x, y0: y, x1: x, y1: y } : { t: 'pen', p: [[x, y]] }; };
    cv.onpointermove = (e) => { if (!cur) return; const [x, y] = pt(e); if (cur.t === 'rect') { cur.x1 = x; cur.y1 = y; } else cur.p.push([x, y]); redraw(); };
    cv.onpointerup = () => { if (cur) shapes.push(cur); cur = null; redraw(); };
    const tools = $(`<div class="dtools"><button data-t="pen" class="on">Pen</button><button data-t="rect">Box</button><button data-u>Undo</button><span class="sep"></span><button data-c class="primary">Copy PNG</button><button data-s>Save</button><button data-x aria-label="Close">✕</button></div>`);
    const blob = () => new Promise((res) => cv.toBlob(res, 'image/png'));
    tools.onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.t) { tool = b.dataset.t; tools.querySelectorAll('[data-t]').forEach((n) => n.classList.toggle('on', n === b)); }
      else if ('u' in b.dataset) { shapes.pop(); redraw(); }
      else if ('c' in b.dataset) { try { window.focus(); await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob() })]); toast('Copied screenshot'); } catch (err) { toast('Copy blocked - use Save'); } }
      else if ('s' in b.dataset) { const a = document.createElement('a'); a.href = URL.createObjectURL(await blob()); a.download = 'yravg-capture-' + Date.now() + '.png'; a.click(); }
      else if ('x' in b.dataset) close();
    };
    const key = (e) => { if (e.key === 'Escape') close(); };
    const close = () => { wrap.remove(); tools.remove(); window.removeEventListener('keydown', key, true); };
    window.addEventListener('keydown', key, true);
    redraw();
    root.append(wrap, tools);
  }

  function destroy() { cancelPick(); host.remove(); window.removeEventListener('keydown', esc, true); window.removeEventListener('wheel', onWheel, true); delete window.__yravgCap; }
  const esc = (e) => { if (e.key === 'Escape' && armed) { const d = draft; cancelPick(); if (d) composer(d); else paint(); } }; // Esc in a sub-pick returns to the composer
  window.addEventListener('keydown', esc, true);

  chrome.runtime.onMessage.addListener((msg) => {
    if (!document.documentElement.contains(host)) return;
    if (msg.type === 'toggle') { host.style.display = host.style.display === 'none' ? '' : 'none'; return; }
    if (msg.type === 'mode') { host.style.display = ''; run(msg.mode); }
  });

  window.__yravgCap = { destroy };
  // A reload (auto-update) leaves the old bar in the page with nobody listening: drop it.
  document.querySelectorAll('[data-yravg-cap]').forEach((el) => el.remove());
  host.dataset.yravgCap = '';
  host.popover = 'manual';
  document.documentElement.appendChild(host);
  raise();
  paint();
})();

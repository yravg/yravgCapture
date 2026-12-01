// Composer: the draft lives here; Rust only routes picks ("picked") and edits ("draft") to this window.
let draft = { id: '', comment: '', intent: 'fix', targets: [] };
let items = [];

const ta = $('comment');
const say = (m) => { $('msg').textContent = m || ''; };

function reset(d) {
  draft = d;
  ta.value = d.comment || '';
  $('intent').value = d.intent || 'fix';
  $('title').textContent = d.id ? 'Edit feedback' : 'New feedback';
  $('save').textContent = d.id ? 'Save' : 'Add';
  say('');
  render();
  ta.focus();
}

async function render() {
  const box = $('targets');
  box.replaceChildren();
  const many = draft.targets.length > 1;
  draft.targets.forEach((t, i) => {
    const row = el('div', { className: 'target' }, el('span', { className: 'lbl', title: t.windowTitle, textContent: (many ? letter(i) + '. ' : '') + targetLabel(t) }));
    if (many) row.append(el('button', { className: 'icon', type: 'button', textContent: '✕', title: 'Remove target', ariaLabel: `Remove target ${targetLabel(t)}`, onclick: () => { draft.targets.splice(i, 1); render(); } }));
    box.append(row);
  });
  items = (await invoke('list_items')).items;
  const chips = $('chips');
  chips.replaceChildren();
  items.filter((it) => it.id !== draft.id).slice(-12).forEach((it) => chips.append(
    el('button', { className: 'chip', type: 'button', textContent: '#' + it.n, title: itemLabel(it), onclick: () => insertRef(it.n) })));
  $('chipsRow').style.display = chips.children.length ? '' : 'none';
}

function insertRef(n) {
  const tag = '#' + n;
  const s = ta.selectionStart ?? ta.value.length;
  const pad = s && !/\s/.test(ta.value[s - 1]) ? ' ' : '';
  ta.setRangeText(pad + tag + ' ', s, ta.selectionEnd ?? s, 'end');
  ta.focus();
}

function keepDraft() { draft.comment = ta.value; draft.intent = $('intent').value; }

async function save() {
  keepDraft();
  if (!draft.targets.length) return say('Pick at least one target first.');
  await invoke('save_item', { item: draft });
  await invoke('close_composer');
}

async function pick(purpose) {
  keepDraft();
  await invoke('start_pick', { mode: $('pickMode').value, purpose });
}

listen('picked', async (e) => {
  const { purpose, target } = e.payload;
  if (purpose === 'new') reset({ id: '', comment: '', intent: 'fix', targets: [target] });
  else if (purpose === 'add') { draft.targets.push(target); render(); ta.focus(); }
  else { // refer: store the pick as a context item and point at it
    const it = await invoke('save_item', { item: { comment: '', intent: 'context', targets: [target] } });
    await render();
    insertRef(it.n);
  }
});
listen('draft', (e) => reset(JSON.parse(JSON.stringify(e.payload))));
listen('items-changed', render);

$('addEl').onclick = () => pick('add');
$('refer').onclick = () => pick('refer');
$('save').onclick = save;
$('cancel').onclick = () => invoke('close_composer');
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.ctrlKey) { e.preventDefault(); save(); }
  else if (e.key === 'Escape') invoke('close_composer');
});
render();

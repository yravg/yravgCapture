let items = [];
let timer;
function toast(m) {
  const t = $('toast');
  t.textContent = m;
  t.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { t.hidden = true; }, 2500);
}

async function render() {
  items = (await invoke('list_items')).items;
  $('count').textContent = `Items (${items.length})`;
  $('empty').hidden = items.length > 0;
  $('copyAll').disabled = $('clear').disabled = !items.length;
  const list = $('list');
  list.replaceChildren();
  for (const it of items) {
    const act = (label, fn) => el('button', { type: 'button', textContent: label, ariaLabel: `${label} item ${it.n}`, onclick: fn });
    list.append(el('div', { className: 'item' },
      el('div', {}, el('span', { className: 'n', textContent: '#' + it.n }), el('span', { className: 'muted', textContent: `${it.intent} · ${itemLabel(it)}` })),
      el('div', { className: 'cmt', textContent: it.comment || '(reference only)' }),
      el('div', { className: 'row', style: 'margin:0' },
        act('Show', async () => toast((await invoke('show_item', { id: it.id })) ? `Showing #${it.n}` : 'Window not found, it may be closed')),
        act('Edit', () => invoke('open_composer', { item: it })),
        act('Copy', async () => { const k = await invoke('copy_markdown', { id: it.id }); toast(`Copied ${k} item${k > 1 ? 's' : ''}`); }),
        act('Delete', () => invoke('delete_item', { id: it.id })))));
  }
}

$('copyAll').onclick = async () => toast(`Copied ${await invoke('copy_markdown', { id: null })} items`);
$('clear').onclick = async () => {
  if (confirm(`Delete all ${items.length} items? This cannot be undone.`)) await invoke('clear_items');
};
listen('items-changed', render);
render();

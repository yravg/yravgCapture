// Auto-update: the updater script (scripts/update.sh|ps1) pulls and writes the commit id to build.txt.
// When that id changes, reload so Chrome re-reads the unpacked folder. No build.txt = dev checkout, do nothing.
const checkBuild = async () => {
  let build;
  try { build = (await (await fetch(chrome.runtime.getURL('build.txt'), { cache: 'no-store' })).text()).trim(); } catch (e) { return; }
  if (!build) return;
  const { loaded } = await chrome.storage.session.get('loaded'); // cleared by every reload / browser start
  if (!loaded) await chrome.storage.session.set({ loaded: build });
  else if (loaded !== build) chrome.runtime.reload();
};
chrome.alarms.create('build', { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener(checkBuild);
checkBuild();

// Toolbar click / shortcut: inject the bar once, then tell it what to do.
// Both are user gestures, so activeTab covers injection and captureVisibleTab for this tab.
const ensure = async (tabId) => {
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId }, func: () => !!window.__yravgCap });
  if (result) {
    try { await chrome.tabs.sendMessage(tabId, { type: 'ping' }); return false; }
    // bar from before an extension reload: nobody listens, so remove it and inject again
    catch (e) { await chrome.scripting.executeScript({ target: { tabId }, func: () => { try { window.__yravgCap.destroy(); } catch (x) {} delete window.__yravgCap; } }); }
  }
  await chrome.scripting.executeScript({ target: { tabId }, files: ['vendor/orca-format.js', 'feedback.js', 'content.js'] });
  return true; // true = freshly injected (bar already visible)
};
const send = async (tab, msg) => {
  if (!tab?.id) return;
  try { const fresh = await ensure(tab.id); if (!(fresh && msg.type === 'toggle')) await chrome.tabs.sendMessage(tab.id, msg); } catch (e) { /* chrome:// pages, Web Store */ }
};

chrome.action.onClicked.addListener((tab) => send(tab, { type: 'toggle' }));
chrome.commands.onCommand.addListener(async (cmd) => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  send(tab, { type: 'mode', mode: cmd.replace('mode-', '') });
});

const run = (reply, p) => p.then((r) => reply({ ok: true, ...r }), (e) => reply({ ok: false, error: String(e) }));
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  const tabId = sender.tab?.id;
  if (!tabId) return;
  if (msg.type === 'arm') {
    run(reply, chrome.scripting.executeScript({ target: { tabId }, files: ['vendor/orca-main.js'], world: 'MAIN' }).then(() => ({})));
    return true;
  }
  if (msg.type === 'robo') {
    run(reply, chrome.scripting.executeScript({ target: { tabId }, files: ['robo.js'] }).then(() => ({})));
    return true;
  }
  // Chrome owns the bindings: read them here, edit them on its shortcuts page.
  if (msg.type === 'keys') {
    run(reply, chrome.commands.getAll().then((all) => ({ keys: Object.fromEntries(all.map((c) => [c.name, c.shortcut])) })));
    return true;
  }
  if (msg.type === 'shortcuts') {
    run(reply, chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }).then(() => ({})));
    return true;
  }
  if (msg.type === 'shot') {
    run(reply, chrome.tabs.captureVisibleTab(sender.tab.windowId, { format: 'png' }).then((dataUrl) => ({ dataUrl })));
    return true;
  }
});

// Achtergrond: werkbalk-icoon per tab (percentage in het icoon zelf), sneltoetsen,
// opslag-migratie en het verzamelen van de status (gevonden/versterkte media) per tab.
importScripts("settings.js", "toolbar-icon.js");

const iconCache = new Map();
function iconFor(opts) {
  const key = JSON.stringify(opts);
  if (!iconCache.has(key)) {
    iconCache.set(key, { 16: ToolbarIcon.imageData(16, opts), 32: ToolbarIcon.imageData(32, opts) });
  }
  return iconCache.get(key);
}

async function refreshBadge(tab) {
  if (!tab || tab.id == null) return;
  const host = VB.hostFromUrl(tab.url || "");
  const s = host ? VB.effective(await VB.load(), host) : null;
  // Aan: het percentage groot in het icoon. Uit of geen website: speaker, gedimd.
  const opts = s?.enabled
    ? { text: String(s.volume), level: s.volume / VB.MAX_VOL, on: true, color: VB.siteInfo(host).color || "#FF7A1A" }
    : { text: null, level: null, on: false };
  await chrome.action.setBadgeText({ tabId: tab.id, text: "" });
  await chrome.action.setIcon({ tabId: tab.id, imageData: iconFor(opts) });
  await chrome.action.setTitle({
    tabId: tab.id,
    title: s?.enabled ? `Mijn Volume Booster · ${VB.siteName(host)} op ${s.volume}%` : "Mijn Volume Booster",
  });
}

async function refreshAllBadges() {
  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.map((t) => refreshBadge(t).catch(() => {})));
}

chrome.runtime.onInstalled.addListener(async () => {
  await VB.migrate();
  const { cfg } = await chrome.storage.sync.get("cfg");
  if (!cfg) {
    // Eerste installatie: alleen aan op sites die je zelf aanzet. Disney+ staat er alvast in
    // (zonder nachtmodus: die zet je altijd zelf aan).
    const state = structuredClone(VB.DEFAULT_STATE);
    state.sites["disneyplus.com"] = { ...VB.DEFAULT_SOUND, enabled: true, volume: 250, voice: 4 };
    await VB.save(state);
  }
  refreshAllBadges();
});

chrome.runtime.onStartup.addListener(refreshAllBadges);
chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.url || info.status === "complete") refreshBadge(tab).catch(() => {});
  // Nieuwe pagina in deze tab: oude status weggooien.
  if (info.status === "loading" && info.url) clearStatus(tabId);
});
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  refreshBadge(await chrome.tabs.get(tabId)).catch(() => {});
});
chrome.tabs.onRemoved.addListener((tabId) => clearStatus(tabId));
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && VB.isSettingsChange(changes)) refreshAllBadges();
});

chrome.commands.onCommand.addListener(async (command, tab) => {
  tab = tab || (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
  const host = VB.hostFromUrl(tab?.url || "");
  if (!host) return;
  const s = VB.effective(await VB.load(), host);
  if (command === "volume-up") await VB.updateSite(host, { enabled: true, volume: s.volume + 25 });
  if (command === "volume-down") await VB.updateSite(host, { enabled: true, volume: s.volume - 25 });
  if (command === "toggle-site") await VB.updateSite(host, { enabled: !s.enabled });
});

// ---- Status per tab ---------------------------------------------------------
// Elk frame meldt { found, hooked, skipped, suspended }. We bewaren het per frame
// in storage.session (overleeft het slapen van de service worker) zodat het
// pop-upje alle frames van een tab kan optellen.
let queue = Promise.resolve();
function serial(fn) {
  queue = queue.then(fn, fn);
  return queue;
}

function clearStatus(tabId) {
  serial(() => chrome.storage.session.remove("status:" + tabId));
}

chrome.runtime.onMessage.addListener((msg, sender) => {
  // Pop-up geopend: status van deze tab vers opvragen bij alle frames.
  if (msg?.type === "vb-refresh-status" && Number.isInteger(msg.tabId)) {
    serial(() => chrome.storage.session.remove("status:" + msg.tabId)).then(() =>
      chrome.tabs.sendMessage(msg.tabId, { type: "vb-ping" }).catch(() => {}));
    return;
  }
  if (msg?.type !== "vb-status" || !sender.tab) return;
  const key = "status:" + sender.tab.id;
  serial(async () => {
    const cur = (await chrome.storage.session.get(key))[key] || {};
    cur[sender.frameId ?? 0] = msg.status;
    await chrome.storage.session.set({ [key]: cur });
  });
});

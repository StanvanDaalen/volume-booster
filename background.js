// Achtergrond: badge per tab (volume %) en sneltoetsen.
importScripts("settings.js");

async function refreshBadge(tab) {
  if (!tab || tab.id == null) return;
  const host = VB.hostFromUrl(tab.url || "");
  if (!host) {
    await chrome.action.setBadgeText({ tabId: tab.id, text: "" });
    return;
  }
  const s = VB.effective(await VB.load(), host);
  const text = s.enabled ? String(s.volume) : "";
  const color = s.volume > 100 ? "#d9480f" : "#1971c2";
  await chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color });
  await chrome.action.setBadgeText({ tabId: tab.id, text });
}

async function refreshAllBadges() {
  const tabs = await chrome.tabs.query({});
  await Promise.all(tabs.map((t) => refreshBadge(t).catch(() => {})));
}

chrome.runtime.onInstalled.addListener(async () => {
  const { vb } = await chrome.storage.sync.get("vb");
  if (!vb) {
    // Start: alleen aan op sites die je zelf aanzet. Disney+ staat er alvast in.
    const state = structuredClone(VB.DEFAULT_STATE);
    state.sites["disneyplus.com"] = { ...VB.DEFAULT_SOUND, enabled: true, volume: 250, voice: 4 };
    await VB.save(state);
  }
  refreshAllBadges();
});

chrome.runtime.onStartup.addListener(refreshAllBadges);
chrome.tabs.onUpdated.addListener((id, info, tab) => {
  if (info.url || info.status === "complete") refreshBadge(tab).catch(() => {});
});
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  refreshBadge(await chrome.tabs.get(tabId)).catch(() => {});
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes.vb) refreshAllBadges();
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

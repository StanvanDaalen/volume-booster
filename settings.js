// Gedeelde instellingen-logica. Werkt als gewoon script (content script, popup,
// opties) én wordt door background.js via importScripts-achtige globale geladen.
// Alles staat in chrome.storage.sync onder één sleutel: "vb".
//
// vb = {
//   mode: "all" | "listed",   // all = overal aan met standaard, listed = alleen sites die je aanzet
//   defaults: { volume, bass, voice, limiter },
//   sites: { "www.disneyplus.com": { enabled, volume, bass, voice, limiter }, ... }
// }

(function (root) {
  const DEFAULT_SOUND = { volume: 100, bass: 0, voice: 0, limiter: true };
  const DEFAULT_STATE = { mode: "listed", defaults: { ...DEFAULT_SOUND }, sites: {} };

  const MIN_VOL = 0;
  const MAX_VOL = 600;

  function normalizeHost(host) {
    return (host || "").toLowerCase().replace(/^www\./, "");
  }

  function hostFromUrl(url) {
    try {
      const u = new URL(url);
      if (u.protocol !== "http:" && u.protocol !== "https:" && u.protocol !== "file:") return "";
      return normalizeHost(u.hostname || "lokale-bestanden");
    } catch {
      return "";
    }
  }

  async function load() {
    const { vb } = await chrome.storage.sync.get("vb");
    return {
      mode: vb?.mode === "all" ? "all" : "listed",
      defaults: { ...DEFAULT_SOUND, ...(vb?.defaults || {}) },
      sites: vb?.sites || {},
    };
  }

  async function save(state) {
    await chrome.storage.sync.set({ vb: state });
  }

  // De instellingen die écht gelden voor een site.
  function effective(state, host) {
    const site = state.sites[host];
    if (site) {
      return { ...state.defaults, ...site, enabled: site.enabled !== false, custom: true };
    }
    return { ...state.defaults, enabled: state.mode === "all", custom: false };
  }

  async function updateSite(host, patch) {
    const state = await load();
    const current = effective(state, host);
    const next = { ...current, ...patch };
    next.volume = Math.max(MIN_VOL, Math.min(MAX_VOL, Math.round(next.volume)));
    delete next.custom;
    state.sites[host] = next;
    await save(state);
    return effective(state, host);
  }

  async function removeSite(host) {
    const state = await load();
    delete state.sites[host];
    await save(state);
  }

  root.VB = { DEFAULT_SOUND, DEFAULT_STATE, MIN_VOL, MAX_VOL, normalizeHost, hostFromUrl, load, save, effective, updateSite, removeSite };
})(typeof self !== "undefined" ? self : window);

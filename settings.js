// Gedeelde instellingen-logica voor content scripts, pop-up, opties en background.
//
// Opslag in chrome.storage.sync, verdeeld over losse sleutels zodat de limiet van
// 8 KB per item nooit in de weg zit en wijzigingen elkaar niet overschrijven:
//   "cfg"                 = { mode: "all" | "listed", defaults: { volume, bass, voice, night, limiter } }
//   "site:disneyplus.com" = { enabled, volume, bass, voice, night, limiter }
// Versie 1.0 bewaarde alles onder één sleutel "vb"; migrate() zet dat om.

(function (root) {
  const DEFAULT_SOUND = { volume: 100, bass: 0, voice: 0, night: 0, limiter: true };
  const DEFAULT_STATE = { mode: "listed", defaults: { ...DEFAULT_SOUND }, sites: {} };

  const MIN_VOL = 0;
  const MAX_VOL = 600;
  const SITE_PREFIX = "site:";
  const LEGACY_KEY = "vb";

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

  function clampSound(s) {
    const n = (v, lo, hi, d) => {
      v = Math.round(+v);
      return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d;
    };
    return {
      ...s,
      volume: n(s.volume, MIN_VOL, MAX_VOL, 100),
      bass: n(s.bass, -10, 15, 0),
      voice: n(s.voice, 0, 12, 0),
      night: n(s.night, 0, 2, 0),
      limiter: s.limiter !== false,
    };
  }

  // Hoort een storage-wijziging bij deze extensie-instellingen?
  function isSettingsChange(changes) {
    return Object.keys(changes).some((k) => k === "cfg" || k === LEGACY_KEY || k.startsWith(SITE_PREFIX));
  }

  async function load() {
    const all = await chrome.storage.sync.get(null);
    const legacy = all[LEGACY_KEY];
    const cfg = all.cfg || legacy || {};
    // Oude sites tellen mee zolang "vb" nog bestaat; nieuwe site-sleutels gaan voor.
    const sites = { ...(legacy?.sites || {}) };
    for (const [k, v] of Object.entries(all)) {
      if (k.startsWith(SITE_PREFIX)) sites[k.slice(SITE_PREFIX.length)] = v;
    }
    return {
      mode: cfg.mode === "all" ? "all" : "listed",
      defaults: { ...DEFAULT_SOUND, ...(cfg.defaults || {}) },
      sites,
    };
  }

  // Zet de oude opslag ("vb") om naar losse sleutels. Veilig om vaker te draaien.
  async function migrate() {
    const all = await chrome.storage.sync.get(null);
    const legacy = all[LEGACY_KEY];
    if (!legacy) return false;
    const out = {};
    if (!all.cfg) out.cfg = { mode: legacy.mode === "all" ? "all" : "listed", defaults: { ...DEFAULT_SOUND, ...(legacy.defaults || {}) } };
    for (const [host, s] of Object.entries(legacy.sites || {})) {
      if (!all[SITE_PREFIX + host]) out[SITE_PREFIX + host] = s;
    }
    if (Object.keys(out).length) await chrome.storage.sync.set(out);
    // Pas weggooien als echt alles in de nieuwe opslag staat.
    const check = await chrome.storage.sync.get(null);
    const complete = !!check.cfg && Object.keys(legacy.sites || {}).every((h) => check[SITE_PREFIX + h]);
    if (!complete) return false;
    await chrome.storage.sync.remove(LEGACY_KEY);
    return true;
  }

  async function saveConfig(state) {
    await chrome.storage.sync.set({ cfg: { mode: state.mode, defaults: clampSound(state.defaults) } });
  }

  async function saveSite(host, site) {
    const clean = clampSound(site);
    delete clean.custom;
    await chrome.storage.sync.set({ [SITE_PREFIX + host]: clean });
  }

  // Alles in één keer wegschrijven (eerste installatie).
  async function save(state) {
    const out = { cfg: { mode: state.mode, defaults: clampSound(state.defaults) } };
    for (const [host, s] of Object.entries(state.sites)) out[SITE_PREFIX + host] = clampSound(s);
    await chrome.storage.sync.set(out);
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
    const next = clampSound({ ...effective(state, host), ...patch });
    delete next.custom;
    await saveSite(host, next);
    state.sites[host] = next;
    return effective(state, host);
  }

  async function removeSite(host) {
    await chrome.storage.sync.remove(SITE_PREFIX + host);
  }

  root.VB = {
    DEFAULT_SOUND, DEFAULT_STATE, MIN_VOL, MAX_VOL,
    normalizeHost, hostFromUrl, clampSound, isSettingsChange,
    load, migrate, save, saveConfig, saveSite, effective, updateSite, removeSite,
  };
})(typeof self !== "undefined" ? self : window);

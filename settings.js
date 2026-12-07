// Gedeelde instellingen-logica voor content scripts, pop-up, opties en background.
//
// Opslag in chrome.storage.sync, verdeeld over losse sleutels zodat de limiet van
// 8 KB per item nooit in de weg zit en wijzigingen elkaar niet overschrijven:
//   "cfg"                 = { mode: "all" | "listed", defaults: { volume, bass, voice, night, limiter } }
//   "site:disneyplus.com" = { enabled, volume, bass, voice, night, limiter }
// Versie 1.0 bewaarde alles onder één sleutel "vb"; migrate() zet dat om.

(function (root) {
  // limiter: "auto" = alleen boven LIMIT_FROM %, "on" = altijd, "off" = nooit.
  const DEFAULT_SOUND = { volume: 100, bass: 0, voice: 0, night: 0, limiter: "auto" };
  const LIMIT_FROM = 150;

  // Oude opslag had true/false; true was de oude standaard en wordt "auto".
  function normLimiter(v) {
    if (v === false || v === "off") return "off";
    if (v === "on") return "on";
    return "auto";
  }

  function limiterActive(s) {
    const l = normLimiter(s.limiter);
    return l === "on" || (l === "auto" && s.volume > LIMIT_FROM);
  }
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
      limiter: normLimiter(s.limiter),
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
  // Nachtmodus gaat nooit vanzelf aan: alleen als je hem voor die site zelf kiest.
  function effective(state, host) {
    const site = state.sites[host];
    if (site) {
      const s = { ...state.defaults, ...site, night: site.night || 0, enabled: site.enabled !== false, custom: true };
      return { ...s, limiter: normLimiter(s.limiter) };
    }
    return { ...state.defaults, limiter: normLimiter(state.defaults.limiter), night: 0, enabled: state.mode === "all", custom: false };
  }

  // Bekende sites: mooie naam, logo (dezelfde badges als de Stream Deck-dials) en merkkleur
  // voor de gloed. Subdomeinen tellen mee (apps.disneyplus.com → Disney+).
  const KNOWN = {
    "disneyplus.com": ["Disney+", "disney", "#0063E5"],
    "netflix.com": ["Netflix", "netflix", "#E50914"],
    "youtube.com": ["YouTube", "youtube", "#FF0000"],
    "music.youtube.com": ["YouTube Music", "youtube", "#FF0000"],
    "primevideo.com": ["Prime Video", "prime", "#00A8E1"],
    "max.com": ["Max", "hbomax", "#002BE7"],
    "hbomax.com": ["HBO Max", "hbomax", "#7B2FF7"],
    "tv.apple.com": ["Apple TV+", "appletv", "#FFFFFF"],
    "open.spotify.com": ["Spotify", "spotify", "#1ED760"],
    "videoland.com": ["Videoland", "videoland", "#E4002B"],
    "viaplay.com": ["Viaplay", "viaplay", "#FF0064"],
    "viaplay.nl": ["Viaplay", "viaplay", "#FF0064"],
    "skyshowtime.com": ["SkyShowtime", "skyshowtime", "#6B3DF5"],
    "paramountplus.com": ["Paramount+", "paramount", "#0064FF"],
    "f1tv.formula1.com": ["F1 TV", "f1tv", "#E10600"],
    "ziggogo.tv": ["Ziggo GO", "ziggo", "#F48C00"],
    "tv.kpn.com": ["KPN TV+", "kpn", "#00C300"],
    "odido.nl": ["Odido", "odido", "#2E5BFF"],
    "espn.com": ["ESPN", "espn", "#D50A0A"],
    "npostart.nl": ["NPO Start", "", "#FF6D00"],
    "npo.nl": ["NPO", "", "#FF6D00"],
    "twitch.tv": ["Twitch", "", "#9146FF"],
    "kijk.nl": ["KIJK", "", "#FFD200"],
    "rtlplus.nl": ["RTL+", "", "#FA0A28"],
    "soundcloud.com": ["SoundCloud", "", "#FF5500"],
    "vimeo.com": ["Vimeo", "", "#1AB7EA"],
    "dazn.com": ["DAZN", "", "#F7FF1A"],
    "crunchyroll.com": ["Crunchyroll", "", "#F47521"],
  };

  function siteInfo(host) {
    for (let h = host; h; h = h.includes(".") ? h.slice(h.indexOf(".") + 1) : "") {
      const k = KNOWN[h];
      if (k && h.includes(".")) return { name: k[0], logo: k[1] ? `images/sites/${k[1]}.svg` : "", color: k[2] };
    }
    const parts = host.split(".");
    const main = parts.length > 1 ? parts[parts.length - 2] : parts[0];
    return { name: main ? main.charAt(0).toUpperCase() + main.slice(1) : host, logo: "", color: "" };
  }

  function siteName(host) {
    return siteInfo(host).name;
  }

  // Favicon via Chrome's eigen cache (permissie "favicon"); werkt voor sites die je al eens bezocht.
  // Geef bij voorkeur het echte paginadres (of de opgeslagen origin): Chrome bewaart favicons per
  // adres, en youtube.com is voor Chrome iets anders dan www.youtube.com.
  function faviconUrl(hostOrUrl, size = 32) {
    if (!hostOrUrl || hostOrUrl === "lokale-bestanden" || typeof chrome === "undefined" || !chrome.runtime?.getURL) return "";
    const page = hostOrUrl.includes("://") ? hostOrUrl : "https://" + hostOrUrl + "/";
    const u = new URL(chrome.runtime.getURL("/_favicon/"));
    u.searchParams.set("pageUrl", page);
    u.searchParams.set("size", String(size));
    return u.toString();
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
    DEFAULT_SOUND, DEFAULT_STATE, MIN_VOL, MAX_VOL, LIMIT_FROM, normLimiter, limiterActive,
    normalizeHost, hostFromUrl, clampSound, isSettingsChange, siteInfo, siteName, faviconUrl,
    load, migrate, save, saveConfig, saveSite, effective, updateSite, removeSite,
  };
})(typeof self !== "undefined" ? self : window);

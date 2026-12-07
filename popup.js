const $ = (id) => document.getElementById(id);
let host = "";
let tabId = null;
let origin = ""; // bijv. https://www.youtube.com, voor het favicon op de instellingenpagina
let current = null; // effectieve instellingen van deze site

// ---- Accentkleur per website -------------------------------------------------
// Merkkleur van bekende sites, anders de kleur van het favicon. Te donkere kleuren
// worden lichter gemaakt zodat ze op de zwarte achtergrond goed zichtbaar blijven.
function luminance([r, g, b]) {
  const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function setAccent(rgb) {
  if (!rgb) return;
  let [r, g, b] = rgb;
  for (let i = 0; i < 10 && luminance([r, g, b]) < 0.12; i++) {
    r += (255 - r) * 0.15; g += (255 - g) * 0.15; b += (255 - b) * 0.15;
  }
  [r, g, b] = [r, g, b].map(Math.round);
  const root = document.documentElement.style;
  root.setProperty("--accent", `rgb(${r}, ${g}, ${b})`);
  root.setProperty("--accent-ink", luminance([r, g, b]) > 0.4 ? "#111111" : "#ffffff");
}
function hexRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
// Meest kleurrijke, veelvoorkomende kleur van een (klein) plaatje.
function imageColor(img) {
  try {
    const c = document.createElement("canvas");
    c.width = c.height = 16;
    const g = c.getContext("2d");
    g.drawImage(img, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data;
    let best = null, bestScore = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 200) continue;
      const px = [d[i], d[i + 1], d[i + 2]];
      const score = (Math.max(...px) - Math.min(...px)) * (Math.max(...px) / 255);
      if (score > bestScore) { bestScore = score; best = px; }
    }
    return bestScore > 60 ? best : null;
  } catch {
    return null; // plaatje van een ander domein: niet uit te lezen
  }
}

// ---- Kop: klein logo + naam ---------------------------------------------------
// Volgorde: het echte (gekleurde) favicon uit Chrome's cache, dat van het tabblad,
// de badge van de Stream Deck-dials, en anders de eerste letter.
function renderHeader(tab) {
  const info = VB.siteInfo(host);
  $("name").textContent = info.name;
  setAccent(hexRgb(info.color));
  const logo = $("logo");
  logo.textContent = info.name.charAt(0).toUpperCase();
  const sources = [VB.faviconUrl(tab?.url, 32), tab?.favIconUrl, info.logo].filter((u) => u && !u.startsWith("chrome://"));
  const tryNext = () => {
    const src = sources.shift();
    if (!src) return;
    const img = new Image();
    img.alt = "";
    img.onload = () => {
      logo.textContent = "";
      logo.append(img);
      if (!info.color) setAccent(imageColor(img));
    };
    img.onerror = tryNext;
    img.src = src;
  };
  tryNext();
}

// Gevuld deel van een schuif bijwerken (CSS-variabele --p).
function fill(r) {
  const p = ((+r.value - +r.min) / (+r.max - +r.min)) * 100;
  r.style.setProperty("--p", p + "%");
}

function render(s) {
  current = s;
  document.body.classList.toggle("off", !s.enabled);
  $("enabled").checked = s.enabled;
  $("state").textContent = s.enabled ? "Aan" : "Uit";
  $("vol").value = s.volume;
  $("vol-text").textContent = s.volume;
  $("bass").value = s.bass;
  $("bass-text").textContent = (s.bass > 0 ? "+" : "") + s.bass + " dB";
  $("voice").value = s.voice;
  $("voice-text").textContent = "+" + s.voice + " dB";
  document.querySelectorAll("#limiter button").forEach((b) => b.classList.toggle("active", b.dataset.l === s.limiter));
  $("limiter-text").textContent = s.limiter === "auto" ? (VB.limiterActive(s) ? "nu actief" : `boven ${VB.LIMIT_FROM}%`) : "";
  document.querySelectorAll(".presets button").forEach((b) => b.classList.toggle("active", +b.dataset.v === s.volume));
  document.querySelectorAll("#night button").forEach((b) => b.classList.toggle("active", +b.dataset.n === (s.night || 0)));
  $("reset").hidden = !s.custom;
  document.querySelectorAll('input[type="range"]').forEach(fill);
  renderStatus();
}

async function refresh() {
  const state = await VB.load();
  render(VB.effective(state, host));
}

// ---- Status: één korte regel onder de naam -----------------------------------
let frames = {};

function renderStatus() {
  const el = $("status-text");
  const body = document.body;
  body.classList.remove("active", "warn");
  if (!current) return;
  if (!current.enabled) {
    el.textContent = "Booster staat uit";
    el.title = "";
    return;
  }
  const t = { found: 0, hooked: 0, playing: 0, cors: 0, inUse: 0, suspended: false };
  for (const f of Object.values(frames)) {
    for (const k of ["found", "hooked", "playing", "cors", "inUse"]) t[k] += f[k] || 0;
    t.suspended ||= !!f.suspended;
  }
  const effects = current.volume !== 100 || current.bass || current.voice || current.night;
  const skipped = t.cors + t.inUse;
  let text;
  let tip = "";
  if (t.suspended) {
    text = "Klik in de pagina";
    tip = "Chrome laat geluid pas door na een klik of toets in de pagina.";
    body.classList.add("warn");
  } else if (t.hooked > 0) {
    text = t.playing ? "Actief · speelt af" : "Actief · gepauzeerd";
    body.classList.add("active");
  } else if (t.found === 0) {
    text = "Wacht op video";
    tip = "Start het afspelen; de booster pakt het dan vanzelf op.";
  } else if (!effects) {
    text = "Op 100%, niets te doen";
  } else {
    text = "Nog niet actief";
  }
  if (skipped) {
    text += ` · ${skipped} overgeslagen`;
    const why = [];
    if (t.cors) why.push(`${t.cors}× van een ander domein zonder toestemming`);
    if (t.inUse) why.push(`${t.inUse}× met eigen geluidsverwerking van de site`);
    tip = (tip ? tip + " " : "") + "Overgeslagen: " + why.join(", ") + ".";
    body.classList.add("warn");
  }
  el.textContent = text;
  el.title = tip;
}

async function loadStatus() {
  const key = "status:" + tabId;
  frames = (await chrome.storage.session.get(key))[key] || {};
  renderStatus();
}

// ---- Opslaan ------------------------------------------------------------------
// Tijdens slepen alleen de cijfers bijwerken; opslaan met een kleine vertraging
// zodat we niet over de schrijflimiet van chrome.storage.sync gaan.
let timer = null;
let pending = {};
function set(patch, delay = 0) {
  clearTimeout(timer);
  Object.assign(pending, patch);
  timer = setTimeout(async () => {
    const p = pending;
    pending = {};
    if (origin) p.origin = origin;
    render(await VB.updateSite(host, p));
  }, delay);
}

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab?.id ?? null;
  host = VB.hostFromUrl(tab?.url || "");
  try { origin = /^https?:/.test(tab?.url) ? new URL(tab.url).origin : ""; } catch {}
  if (!host || /^https:\/\/chromewebstore\.google\.com/.test(tab?.url || "")) {
    $("name").textContent = "Geen website";
    $("logo").textContent = "–";
    $("status-text").textContent = "Hier werkt de booster niet";
    document.body.classList.add("off");
    $("unsupported").hidden = false;
    $("controls").hidden = true;
    $("enabled").disabled = true;
    $("reset").hidden = true;
    return;
  }
  renderHeader(tab);
  await refresh();
  await loadStatus();
  // Status vers opvragen: na wisselen van video (YouTube) kan de opgeslagen status oud zijn.
  chrome.runtime.sendMessage({ type: "vb-refresh-status", tabId }).catch(() => {});
  requestAnimationFrame(() => document.body.classList.add("ready"));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "session" && changes["status:" + tabId]) loadStatus();
  });

  document.querySelectorAll('input[type="range"]').forEach((r) => r.addEventListener("input", () => fill(r)));

  $("enabled").addEventListener("change", (e) => {
    $("state").textContent = e.target.checked ? "Aan" : "Uit";
    set({ enabled: e.target.checked });
  });

  const onVol = (v) => {
    v = Math.max(0, Math.min(VB.MAX_VOL, +v || 0));
    $("vol-text").textContent = v;
    $("vol").value = v;
    fill($("vol"));
    // Volume aanpassen zet de booster vanzelf aan op deze site.
    set({ volume: v, enabled: true }, 150);
  };
  $("vol").addEventListener("input", (e) => onVol(e.target.value));
  document.querySelectorAll(".presets button").forEach((b) => b.addEventListener("click", () => onVol(b.dataset.v)));

  $("bass").addEventListener("input", (e) => {
    $("bass-text").textContent = (e.target.value > 0 ? "+" : "") + e.target.value + " dB";
    set({ bass: +e.target.value }, 150);
  });
  $("voice").addEventListener("input", (e) => {
    $("voice-text").textContent = "+" + e.target.value + " dB";
    set({ voice: +e.target.value }, 150);
  });
  document.querySelectorAll("#night button").forEach((b) =>
    b.addEventListener("click", () => set({ night: +b.dataset.n })));
  document.querySelectorAll("#limiter button").forEach((b) =>
    b.addEventListener("click", () => set({ limiter: b.dataset.l })));

  $("reset").addEventListener("click", async () => {
    await VB.removeSite(host);
    refresh();
  });
}

$("options").addEventListener("click", () => chrome.runtime.openOptionsPage());
init();

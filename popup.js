const $ = (id) => document.getElementById(id);
let host = "";
let tabId = null;
let current = null; // effectieve instellingen van deze site

function render(s, mode) {
  current = s;
  document.body.classList.toggle("off", !s.enabled);
  $("enabled").checked = s.enabled;
  $("vol").value = s.volume;
  $("vol-num").value = s.volume;
  $("vol-text").textContent = s.volume;
  $("bass").value = s.bass;
  $("bass-text").textContent = (s.bass > 0 ? "+" : "") + s.bass + " dB";
  $("voice").value = s.voice;
  $("voice-text").textContent = "+" + s.voice + " dB";
  $("limiter").checked = s.limiter;
  document.querySelectorAll(".presets button").forEach((b) => b.classList.toggle("active", +b.dataset.v === s.volume));
  document.querySelectorAll("#night button").forEach((b) => b.classList.toggle("active", +b.dataset.n === (s.night || 0)));
  $("source").textContent = s.custom
    ? "Eigen instellingen voor deze site"
    : mode === "all"
      ? "Standaard (modus: overal aan)"
      : "Standaard (modus: alleen gekozen sites)";
  $("reset").hidden = !s.custom;
  renderStatus();
}

async function refresh() {
  const state = await VB.load();
  render(VB.effective(state, host), state.mode);
}

// ---- Status: wat doet de extensie nu echt op deze pagina? -------------------
let frames = {};

function renderStatus() {
  const box = $("status");
  if (!current || !current.enabled) {
    box.hidden = true;
    return;
  }
  const t = { found: 0, hooked: 0, playing: 0, cors: 0, inUse: 0, suspended: false };
  for (const f of Object.values(frames)) {
    for (const k of ["found", "hooked", "playing", "cors", "inUse"]) t[k] += f[k] || 0;
    t.suspended ||= !!f.suspended;
  }
  const effects = current.volume !== 100 || current.bass || current.voice || current.night;
  const media = (n) => (n === 1 ? "1 video/audio" : `${n} video's/audio`);
  let cls = "";
  let text;
  if (t.suspended) {
    cls = "warn";
    text = "Klik één keer in de pagina om het versterkte geluid te starten.";
  } else if (t.hooked > 0) {
    cls = "ok";
    text = `${media(t.hooked)} versterkt` + (t.playing ? ` · ${t.playing} speelt af` : "");
  } else if (t.found === 0) {
    text = "Nog geen video of audio gevonden. Start het afspelen.";
  } else if (!effects) {
    text = `${media(t.found)} gevonden · 100% zonder effecten, dus niets te doen.`;
  } else {
    text = `${media(t.found)} gevonden, nog niet versterkt.`;
  }
  const notes = [];
  if (t.cors) notes.push(`${t.cors} overgeslagen: komt van een ander domein zonder toestemming`);
  if (t.inUse) notes.push(`${t.inUse} overgeslagen: de site gebruikt eigen geluidsverwerking`);
  if (notes.length) {
    if (!cls) cls = "warn";
    text += " ⚠ " + notes.join("; ") + ".";
  }
  box.className = "card " + cls;
  $("status-text").textContent = text;
  box.hidden = false;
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
    const state = await VB.load();
    const s = await VB.updateSite(host, p);
    render(s, state.mode);
  }, delay);
}

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab?.id ?? null;
  host = VB.hostFromUrl(tab?.url || "");
  if (!host || /^https:\/\/chromewebstore\.google\.com/.test(tab?.url || "")) {
    $("host").textContent = "Geen website";
    $("unsupported").hidden = false;
    $("controls").hidden = true;
    $("enabled").disabled = true;
    $("reset").hidden = true;
    return;
  }
  $("host").textContent = host;
  await refresh();
  await loadStatus();
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "session" && changes["status:" + tabId]) loadStatus();
  });

  $("enabled").addEventListener("change", (e) => set({ enabled: e.target.checked }));

  const onVol = (v) => {
    v = Math.max(0, Math.min(600, +v || 0));
    $("vol-text").textContent = v;
    $("vol").value = v;
    // Volume aanpassen zet de booster vanzelf aan op deze site.
    set({ volume: v, enabled: true }, 150);
  };
  $("vol").addEventListener("input", (e) => onVol(e.target.value));
  $("vol-num").addEventListener("change", (e) => onVol(e.target.value));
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
    b.addEventListener("click", () => set({ night: +b.dataset.n, enabled: true })));
  $("limiter").addEventListener("change", (e) => set({ limiter: e.target.checked }));

  $("reset").addEventListener("click", async () => {
    await VB.removeSite(host);
    refresh();
  });
}

$("options").addEventListener("click", () => chrome.runtime.openOptionsPage());
init();

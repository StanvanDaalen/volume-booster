const $ = (id) => document.getElementById(id);
let host = "";

function render(s, mode) {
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
  $("source").textContent = s.custom
    ? "Eigen instellingen voor deze site"
    : mode === "all"
      ? "Standaard (modus: overal aan)"
      : "Standaard (modus: alleen gekozen sites)";
  $("reset").hidden = !s.custom;
}

async function refresh() {
  const state = await VB.load();
  render(VB.effective(state, host), state.mode);
}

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
  $("limiter").addEventListener("change", (e) => set({ limiter: e.target.checked }));

  $("reset").addEventListener("click", async () => {
    await VB.removeSite(host);
    refresh();
  });
}

$("options").addEventListener("click", () => chrome.runtime.openOptionsPage());
init();

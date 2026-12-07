const $ = (id) => document.getElementById(id);
let state;

function flashSaved() {
  $("saved").classList.add("show");
  clearTimeout(flashSaved.t);
  flashSaved.t = setTimeout(() => $("saved").classList.remove("show"), 1200);
}

// Elke wijziging schrijft alleen het stukje dat veranderde (modus/standaard of één site).
async function saved(promise) {
  await promise;
  flashSaved();
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(+v || 0)));

function cell(child) {
  const td = document.createElement("td");
  td.append(child);
  return td;
}

function numInput(value, min, max, step, onChange) {
  const i = document.createElement("input");
  Object.assign(i, { type: "number", value, min, max, step });
  i.addEventListener("change", () => {
    i.value = clamp(i.value, min, max);
    onChange(+i.value);
  });
  return i;
}

function checkbox(checked, onChange) {
  const i = document.createElement("input");
  i.type = "checkbox";
  i.checked = checked;
  i.addEventListener("change", () => onChange(i.checked));
  // Zelfde schakelaartje als in het pop-upje
  const sw = document.createElement("label");
  sw.className = "switch small";
  sw.append(i, document.createElement("span"));
  return sw;
}

function limiterSelect(value, onChange) {
  const sel = document.createElement("select");
  [["off", "Uit"], ["auto", "Auto"], ["on", "Aan"]].forEach(([v, label]) => sel.add(new Option(label, v)));
  sel.value = VB.normLimiter(value);
  sel.addEventListener("change", () => onChange(sel.value));
  return sel;
}

function nightSelect(value, onChange) {
  const sel = document.createElement("select");
  [["0", "Uit"], ["1", "Licht"], ["2", "Sterk"]].forEach(([v, label]) => sel.add(new Option(label, v)));
  sel.value = String(value || 0);
  sel.addEventListener("change", () => onChange(+sel.value));
  return sel;
}

// Logo (badge van de dials, anders favicon, anders letter) + mooie naam + domein.
function siteCell(host, origin) {
  const info = VB.siteInfo(host);
  const wrap = document.createElement("div");
  wrap.className = "site";
  const logo = document.createElement("div");
  logo.className = "logo";
  logo.textContent = info.name.charAt(0).toUpperCase();
  // Eerst het echte favicon (via het adres dat het pop-upje onthield), dan de badge, dan het domein.
  const sources = [origin && VB.faviconUrl(origin + "/", 32), info.logo, VB.faviconUrl(host, 32)].filter(Boolean);
  const tryNext = () => {
    const src = sources.shift();
    if (!src) return;
    const img = new Image();
    img.alt = "";
    img.onload = () => { logo.textContent = ""; logo.append(img); };
    img.onerror = tryNext;
    img.src = src;
  };
  tryNext();
  const text = document.createElement("div");
  const n = document.createElement("div");
  n.textContent = info.name;
  const h = document.createElement("div");
  h.className = "host muted";
  h.textContent = host;
  text.append(n, h);
  wrap.append(logo, text);
  return wrap;
}

function renderSites() {
  const tbody = $("sites");
  tbody.textContent = "";
  const hosts = Object.keys(state.sites).sort();
  $("empty").hidden = hosts.length > 0;
  for (const host of hosts) {
    const s = { ...state.defaults, ...state.sites[host] };
    const upd = (patch) => {
      state.sites[host] = { ...s, ...state.sites[host], ...patch };
      saved(VB.saveSite(host, state.sites[host]));
    };
    const tr = document.createElement("tr");
    const name = siteCell(host, s.origin);
    const del = document.createElement("button");
    del.className = "danger";
    del.textContent = "Wissen";
    del.addEventListener("click", () => {
      delete state.sites[host];
      saved(VB.removeSite(host));
      renderSites();
    });
    tr.append(
      cell(name),
      cell(checkbox(s.enabled !== false, (v) => upd({ enabled: v }))),
      cell(numInput(s.volume, 0, 600, 5, (v) => upd({ volume: v }))),
      cell(numInput(s.bass, -10, 15, 1, (v) => upd({ bass: v }))),
      cell(numInput(s.voice, 0, 12, 1, (v) => upd({ voice: v }))),
      cell(nightSelect(s.night, (v) => upd({ night: v }))),
      cell(limiterSelect(s.limiter, (v) => upd({ limiter: v }))),
      cell(del),
    );
    tbody.append(tr);
  }
}

function renderAll() {
  document.querySelector(`input[name="mode"][value="${state.mode}"]`).checked = true;
  $("d-volume").value = state.defaults.volume;
  $("d-bass").value = state.defaults.bass;
  $("d-voice").value = state.defaults.voice;
  $("d-limiter").value = VB.normLimiter(state.defaults.limiter);
  renderSites();
}

async function init() {
  state = await VB.load();
  renderAll();
  requestAnimationFrame(() => document.body.classList.add("ready"));

  const saveConfig = () => saved(VB.saveConfig(state));

  document.querySelectorAll('input[name="mode"]').forEach((r) =>
    r.addEventListener("change", () => { state.mode = r.value; saveConfig(); }));

  const defaultField = (id, key, lo, hi) =>
    $(id).addEventListener("change", (e) => {
      e.target.value = clamp(e.target.value, lo, hi);
      state.defaults[key] = +e.target.value;
      saveConfig();
    });
  defaultField("d-volume", "volume", 0, 600);
  defaultField("d-bass", "bass", -10, 15);
  defaultField("d-voice", "voice", 0, 12);
  $("d-limiter").addEventListener("change", (e) => { state.defaults.limiter = e.target.value; saveConfig(); });

  $("add-form").addEventListener("submit", (e) => {
    e.preventDefault();
    let raw = $("add-host").value.trim();
    if (!raw) return;
    if (!/^[a-z]+:\/\//i.test(raw)) raw = "https://" + raw;
    const host = VB.hostFromUrl(raw);
    if (!host) return;
    if (!state.sites[host]) {
      state.sites[host] = { ...state.defaults, night: 0, enabled: true };
      saved(VB.saveSite(host, state.sites[host]));
    }
    $("add-host").value = "";
    renderSites();
  });

  $("shortcuts").addEventListener("click", () => chrome.tabs.create({ url: "chrome://extensions/shortcuts" }));

  // Wijzigingen vanuit het pop-upje of sneltoetsen direct tonen.
  chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== "sync" || !VB.isSettingsChange(changes)) return;
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "SELECT") return;
    state = await VB.load();
    renderAll();
  });
}

init();

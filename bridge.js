// Draait in de geïsoleerde wereld van de pagina: leest de instellingen voor
// deze site en geeft ze door aan engine.js (die in de pagina zelf draait).
// Andersom stuurt hij de status van engine.js door naar de achtergrond.
(() => {
  if (window.__vbBridge) return;
  window.__vbBridge = true;

  // In een iframe tellen de instellingen van de site in de adresbalk.
  function siteHost() {
    try {
      const anc = location.ancestorOrigins;
      if (anc && anc.length) return VB.hostFromUrl(anc[anc.length - 1]);
    } catch {}
    return VB.hostFromUrl(location.href);
  }

  const host = siteHost();
  let last = null;

  async function push() {
    if (!host) return;
    try {
      const s = VB.effective(await VB.load(), host);
      last = JSON.stringify({
        enabled: s.enabled, volume: s.volume, bass: s.bass, voice: s.voice, night: s.night, limiter: s.limiter,
      });
      document.dispatchEvent(new CustomEvent("vb-settings", { detail: last }));
    } catch {
      // Extensie herladen terwijl de pagina openstond: negeren.
    }
  }

  // engine.js vraagt erom zodra hij klaar is (volgorde van laden is niet gegarandeerd).
  document.addEventListener("vb-request", () => {
    if (last) document.dispatchEvent(new CustomEvent("vb-settings", { detail: last }));
    else push();
  });

  let lastStatus = null;
  function sendStatus() {
    if (!lastStatus) return;
    try {
      chrome.runtime.sendMessage({ type: "vb-status", status: lastStatus }).catch(() => {});
    } catch {
      // Extensie herladen: negeren.
    }
  }

  document.addEventListener("vb-status", (e) => {
    try {
      lastStatus = JSON.parse(e.detail);
    } catch {
      return;
    }
    sendStatus();
  });

  // Het pop-upje vraagt bij openen alle frames om hun status opnieuw te sturen,
  // zodat hij ook klopt na wisselen van video op sites als YouTube.
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg?.type === "vb-ping") sendStatus();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && VB.isSettingsChange(changes)) push();
  });

  push();
})();

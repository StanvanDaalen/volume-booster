// Draait in de geïsoleerde wereld van de pagina: leest de instellingen voor
// deze site en geeft ze door aan engine.js (die in de pagina zelf draait).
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
      last = JSON.stringify({ enabled: s.enabled, volume: s.volume, bass: s.bass, voice: s.voice, limiter: s.limiter });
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

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && changes.vb) push();
  });

  push();
})();

// Audio-engine. Draait IN de pagina (world: MAIN) zodat hij ook video's in
// shadow DOM en via play() gestarte media ziet (zoals de Disney+-speler).
//
// Keten per video/audio-element:
//   element -> bas (lowshelf) -> stem (peaking) -> gain -> [limiter] -> speakers
(() => {
  if (window.__vbEngine) return;
  window.__vbEngine = true;

  let settings = null;        // { enabled, volume, bass, voice, limiter }
  let ctx = null;
  const chains = new Map();   // element -> nodes
  const seen = new Set();     // alle gevonden media-elementen
  const SMOOTH = 0.05;

  function wanted(s) {
    return !!s && s.enabled && (s.volume !== 100 || s.bass !== 0 || s.voice !== 0);
  }

  function getCtx() {
    if (!ctx) {
      ctx = new AudioContext({ latencyHint: "playback" });
      // Chrome start een AudioContext soms "suspended"; bij elke klik/toets hervatten.
      const resume = () => { if (ctx.state !== "running") ctx.resume().catch(() => {}); };
      for (const ev of ["pointerdown", "keydown", "touchstart"]) {
        window.addEventListener(ev, resume, { capture: true, passive: true });
      }
    }
    if (ctx.state !== "running") ctx.resume().catch(() => {});
    return ctx;
  }

  // Media van een ander domein zonder CORS wordt door Chrome stil gemaakt als je
  // hem door Web Audio stuurt. Die slaan we over, zodat er nooit geluid wegvalt.
  function safeToHook(el) {
    const src = el.currentSrc || el.src || "";
    if (!src || src.startsWith("blob:") || src.startsWith("data:") || src.startsWith("mediastream:")) return true;
    try {
      const u = new URL(src, location.href);
      if (u.origin === location.origin) return true;
    } catch {
      return true;
    }
    return el.crossOrigin === "anonymous" || el.crossOrigin === "use-credentials";
  }

  function hook(el) {
    if (chains.has(el)) return chains.get(el);
    if (!wanted(settings) || !safeToHook(el)) return null;
    const c = getCtx();
    let source;
    try {
      source = c.createMediaElementSource(el);
    } catch {
      return null; // de site gebruikt dit element zelf al met Web Audio
    }
    const bass = c.createBiquadFilter();
    bass.type = "lowshelf";
    bass.frequency.value = 120;
    const voice = c.createBiquadFilter();
    voice.type = "peaking";
    voice.frequency.value = 2500;
    voice.Q.value = 0.8;
    const gain = c.createGain();
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.2;

    source.connect(bass).connect(voice).connect(gain);
    const chain = { source, bass, voice, gain, limiter, limiterOn: null };
    chains.set(el, chain);
    apply(chain);
    return chain;
  }

  function apply(chain) {
    const s = settings || { enabled: false };
    const on = !!s.enabled;
    const t = ctx.currentTime;
    chain.gain.gain.setTargetAtTime(on ? s.volume / 100 : 1, t, SMOOTH);
    chain.bass.gain.setTargetAtTime(on ? s.bass : 0, t, SMOOTH);
    chain.voice.gain.setTargetAtTime(on ? s.voice : 0, t, SMOOTH);

    const useLimiter = on && s.limiter !== false;
    if (chain.limiterOn !== useLimiter) {
      chain.gain.disconnect();
      chain.limiter.disconnect();
      if (useLimiter) chain.gain.connect(chain.limiter).connect(ctx.destination);
      else chain.gain.connect(ctx.destination);
      chain.limiterOn = useLimiter;
    }
  }

  function consider(el) {
    if (!(el instanceof HTMLMediaElement)) return;
    if (!seen.has(el)) {
      seen.add(el);
      // currentSrc is pas bekend na het laden; dan nog eens proberen.
      el.addEventListener("loadedmetadata", () => hook(el), { passive: true });
      el.addEventListener("play", () => { if (ctx) ctx.resume().catch(() => {}); hook(el); }, { passive: true });
    }
    hook(el);
  }

  function scan(root) {
    root.querySelectorAll("video, audio").forEach(consider);
    root.querySelectorAll("*").forEach((n) => { if (n.shadowRoot) scan(n.shadowRoot); });
  }

  // Alles wat play() aanroept vangen we, ook in (gesloten) shadow DOM of los van de pagina.
  const origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    try { consider(this); } catch {}
    return origPlay.apply(this, args);
  };
  // Autoplay zonder play()-aanroep.
  document.addEventListener("playing", (e) => consider(e.target), { capture: true, passive: true });

  document.addEventListener("vb-settings", (e) => {
    try {
      settings = JSON.parse(e.detail);
    } catch {
      return;
    }
    for (const chain of chains.values()) apply(chain);
    if (wanted(settings)) {
      seen.forEach((el) => hook(el));
      if (document.documentElement) scan(document);
    }
  });

  document.dispatchEvent(new CustomEvent("vb-request"));
})();

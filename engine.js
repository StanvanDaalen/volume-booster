// Audio-engine. Draait IN de pagina (world: MAIN) zodat hij ook video's in
// shadow DOM en via play() gestarte media ziet (zoals de Disney+-speler).
//
// Keten per video/audio-element:
//   element -> bas (lowshelf) -> stem (peaking) -> [nachtmodus] -> gain -> [limiter] -> speakers
(() => {
  if (window.__vbEngine) return;
  window.__vbEngine = true;

  let settings = null;        // { enabled, volume, bass, voice, night, limiter }
  let ctx = null;
  const chains = new Map();   // element -> nodes
  const seen = new Set();     // alle gevonden media-elementen
  const skipped = new Map();  // element -> reden ("cors" | "in-use")
  const SMOOTH = 0.05;

  // Nachtmodus: compressor die zachte stukken (dialoog) omhoog en harde stukken
  // (explosies, muziek) omlaag haalt. De compressor van Web Audio past zelf
  // automatisch "make-up gain" toe, waardoor het geheel ook luider wordt.
  const NIGHT = {
    1: { threshold: -24, knee: 12, ratio: 3, attack: 0.01, release: 0.25 },  // licht
    2: { threshold: -30, knee: 10, ratio: 5, attack: 0.005, release: 0.3 },  // sterk
  };

  function wanted(s) {
    return !!s && s.enabled && (s.volume !== 100 || s.bass !== 0 || s.voice !== 0 || s.night > 0);
  }

  function getCtx() {
    if (!ctx) {
      ctx = new AudioContext({ latencyHint: "playback" });
      // Chrome start een AudioContext soms "suspended"; bij elke klik/toets hervatten.
      const resume = () => { if (ctx.state !== "running") ctx.resume().catch(() => {}); };
      for (const ev of ["pointerdown", "keydown", "touchstart"]) {
        window.addEventListener(ev, resume, { capture: true, passive: true });
      }
      ctx.addEventListener("statechange", report);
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
    if (!wanted(settings)) return null;
    if (!safeToHook(el)) {
      skipped.set(el, "cors");
      report();
      return null;
    }
    const c = getCtx();
    let source;
    try {
      source = c.createMediaElementSource(el);
    } catch {
      skipped.set(el, "in-use"); // de site gebruikt dit element zelf al met Web Audio
      report();
      return null;
    }
    skipped.delete(el);
    const bass = c.createBiquadFilter();
    bass.type = "lowshelf";
    bass.frequency.value = 120;
    const voice = c.createBiquadFilter();
    voice.type = "peaking";
    voice.frequency.value = 2500;
    voice.Q.value = 0.8;
    const night = c.createDynamicsCompressor();
    const gain = c.createGain();
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -3;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.2;

    source.connect(bass).connect(voice);
    const chain = { source, bass, voice, night, gain, limiter, wiring: null };
    chains.set(el, chain);
    apply(chain);
    report();
    return chain;
  }

  function apply(chain) {
    const s = settings || { enabled: false };
    const on = !!s.enabled;
    const t = ctx.currentTime;
    chain.gain.gain.setTargetAtTime(on ? s.volume / 100 : 1, t, SMOOTH);
    chain.bass.gain.setTargetAtTime(on ? s.bass : 0, t, SMOOTH);
    chain.voice.gain.setTargetAtTime(on ? s.voice : 0, t, SMOOTH);

    const nightLevel = on ? s.night || 0 : 0;
    const preset = NIGHT[nightLevel];
    if (preset) {
      for (const [k, v] of Object.entries(preset)) chain.night[k].setTargetAtTime(v, t, SMOOTH);
    }

    // Alleen opnieuw verbinden als de opbouw van de keten echt verandert.
    const useNight = !!preset;
    // Limiter: "auto" alleen boven 150% (daar kan het gaan kraken), "on" altijd, "off" nooit.
    const lim = s.limiter === false || s.limiter === "off" ? "off" : s.limiter === "on" ? "on" : "auto";
    const useLimiter = on && (lim === "on" || (lim === "auto" && s.volume > 150));
    const wiring = `${useNight}|${useLimiter}`;
    if (chain.wiring === wiring) return;
    for (const n of [chain.voice, chain.night, chain.gain, chain.limiter]) n.disconnect();
    if (useNight) chain.voice.connect(chain.night).connect(chain.gain);
    else chain.voice.connect(chain.gain);
    if (useLimiter) chain.gain.connect(chain.limiter).connect(ctx.destination);
    else chain.gain.connect(ctx.destination);
    chain.wiring = wiring;
  }

  // ---- Status voor het pop-upje ----------------------------------------------
  let reportTimer = null;
  let lastReport = "";
  function report() {
    clearTimeout(reportTimer);
    reportTimer = setTimeout(() => {
      let found = 0, hooked = 0, playing = 0, cors = 0, inUse = 0;
      for (const el of seen) {
        if (!el.isConnected && el.paused) continue; // weggehaald en stil: niet meer tellen
        found++;
        if (chains.has(el)) {
          hooked++;
          if (!el.paused) playing++;
        } else if (skipped.get(el) === "cors") cors++;
        else if (skipped.get(el) === "in-use") inUse++;
      }
      const status = {
        found, hooked, playing, cors, inUse,
        suspended: !!ctx && ctx.state !== "running" && playing > 0,
      };
      const json = JSON.stringify(status);
      if (json === lastReport || (!lastReport && found === 0)) return;
      lastReport = json;
      document.dispatchEvent(new CustomEvent("vb-status", { detail: json }));
    }, 300);
  }

  function consider(el) {
    if (!(el instanceof HTMLMediaElement)) return;
    if (!seen.has(el)) {
      seen.add(el);
      // currentSrc is pas bekend na het laden; dan nog eens proberen.
      el.addEventListener("loadedmetadata", () => hook(el), { passive: true });
      el.addEventListener("play", () => { if (ctx) ctx.resume().catch(() => {}); hook(el); report(); }, { passive: true });
      el.addEventListener("pause", report, { passive: true });
      el.addEventListener("emptied", report, { passive: true });
      report();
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
    report();
  });

  document.dispatchEvent(new CustomEvent("vb-request"));
})();

// Tekent het werkbalk-icoon in de stijl van de Stream Deck-dials (Picture-weergave):
// donkere tegel #101010, dun wit lijntje eromheen, wit symbool, en onderaan het
// volumebalkje (grijze baan #5A5A5A, witte vulling).
//   - Booster uit / geen site: speaker.
//   - Booster aan: het percentage groot in het midden (geen badge meer eroverheen).
// Werkt in de service worker (OffscreenCanvas) en in een gewone pagina.

(function (root) {
  const SPEAKER = [
    "M8.96 2.461a.584.584 0 0 0-.81-.22L2.674 5.463a2.9 2.9 0 0 0-1.051 1.073 2.98 2.98 0 0 0-.286 2.222 2.93 2.93 0 0 0 1.337 1.78l5.474 3.222a.585.585 0 0 0 .81-.222.6.6 0 0 0 .08-.302V2.764a.6.6 0 0 0-.08-.303",
    "M10.133 6.034v3.931c.353-.187.649-.469.855-.815a2.25 2.25 0 0 0 0-2.3 2.2 2.2 0 0 0-.855-.816",
    "M12.69 10.898a4.54 4.54 0 0 1-2.557 1.624v-1.25a3.36 3.36 0 0 0 1.714-1.238 3.47 3.47 0 0 0 .657-2.035c0-.732-.23-1.445-.657-2.034a3.36 3.36 0 0 0-1.714-1.239V3.477a4.54 4.54 0 0 1 2.558 1.625A4.7 4.7 0 0 1 13.69 8a4.7 4.7 0 0 1-1 2.898",
  ];

  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }

  // 4x7 pixelcijfers voor het 16px-icoon (schermen op 100%): blijven scherp, waar een
  // gewoon lettertype op die grootte wazig wordt.
  const DIGITS = {
    0: ["0110", "1001", "1001", "1001", "1001", "1001", "0110"],
    1: ["0010", "0110", "0010", "0010", "0010", "0010", "0111"],
    2: ["0110", "1001", "0001", "0010", "0100", "1000", "1111"],
    3: ["1110", "0001", "0001", "0110", "0001", "0001", "1110"],
    4: ["0010", "0110", "1010", "1010", "1111", "0010", "0010"],
    5: ["1111", "1000", "1110", "0001", "0001", "1001", "0110"],
    6: ["0110", "1000", "1000", "1110", "1001", "1001", "0110"],
    7: ["1111", "0001", "0010", "0010", "0100", "0100", "0100"],
    8: ["0110", "1001", "1001", "0110", "1001", "1001", "0110"],
    9: ["0110", "1001", "1001", "0111", "0001", "0001", "0110"],
  };

  // Het 16px-icoon met percentage: vakje met kader, pixelcijfers, balkje in de sitekleur.
  function drawSmall(g, { text, level, on, color }) {
    g.clearRect(0, 0, 16, 16);
    g.beginPath();
    if (g.roundRect) g.roundRect(0.5, 0.5, 15, 15, 3);
    else roundRect(g, 0.5, 0.5, 15, 15, 3);
    g.fillStyle = "#101010";
    g.fill();
    g.lineWidth = 1;
    g.strokeStyle = on ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.25)";
    g.stroke();

    const digits = String(text).replace(/\D/g, "").slice(0, 3);
    const w = digits.length * 5 - 1;
    let x = Math.floor((16 - w) / 2);
    g.fillStyle = on ? "#FFFFFF" : "#8C8C8C";
    for (const ch of digits) {
      DIGITS[ch].forEach((row, y) => {
        for (let i = 0; i < 4; i++) if (row[i] === "1") g.fillRect(x + i, 2 + y, 1, 1);
      });
      x += 5;
    }

    if (level != null) {
      g.fillStyle = "#5A5A5A";
      g.fillRect(2, 12, 12, 2);
      g.fillStyle = on ? color || "#FFFFFF" : "#555555";
      g.fillRect(2, 12, Math.max(2, Math.round(12 * Math.max(0, Math.min(1, level)))), 2);
    }
  }

  // opts: { size, text (bijv. "250") of null, level 0..1 (balk), on (helder of gedimd),
  //         color (kleur van het gevulde balkje, bijv. de merkkleur van de site) }
  function draw(g, { size, text = null, level = null, on = true, color = null }) {
    if (size <= 16 && text) return drawSmall(g, { text, level, on, color });
    const s = size;
    const k = s / 32; // alles is ontworpen op 32 px
    g.clearRect(0, 0, s, s);

    // Tegel + lijntje
    roundRect(g, 0.75 * k, 0.75 * k, s - 1.5 * k, s - 1.5 * k, 7 * k);
    g.fillStyle = "#101010";
    g.fill();
    {
      g.lineWidth = Math.max(1, 1.25 * k);
      g.strokeStyle = on ? "rgba(255,255,255,0.47)" : "rgba(255,255,255,0.18)";
      g.stroke();
    }

    // Zachte gloed rechtsboven, zoals op de dial
    if (s >= 48) {
      const cx = s * 0.8, cy = s * 0.28, r = s * 0.6;
      const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0, `rgba(255,255,255,${on ? 0.22 : 0.08})`);
      grad.addColorStop(1, "rgba(255,255,255,0)");
      g.save();
      roundRect(g, 0.75 * k, 0.75 * k, s - 1.5 * k, s - 1.5 * k, 7 * k);
      g.clip();
      g.fillStyle = grad;
      g.fillRect(0, 0, s, s);
      g.restore();
    }

    const fg = on ? "#FFFFFF" : "#8C8C8C";
    const hasBar = level != null;
    const barH = Math.max(2, Math.round(3.5 * k));
    const barY = s - Math.round(6.5 * k) - barH / 2;
    const contentBottom = hasBar ? barY - 1.5 * k : s - 3 * k;

    if (text) {
      // Percentage zo groot als past
      let fs = 18 * k;
      g.font = `700 ${fs}px "Segoe UI", system-ui, sans-serif`;
      const maxW = s - 4 * k;
      const w = g.measureText(text).width;
      if (w > maxW) {
        fs *= maxW / w;
        g.font = `700 ${fs}px "Segoe UI", system-ui, sans-serif`;
      }
      g.fillStyle = fg;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, s / 2, (contentBottom + 1 * k) / 2 + 0.5 * k);
    } else {
      // Speaker met twee golven, als geheel gecentreerd in de ruimte boven de balk.
      // Ontworpen in eenheden; breedte 0..21.6, hoogte -9.5..9.5.
      const unit = (hasBar ? 0.9 : 1.05) * k;
      const cy = (contentBottom + 1 * k) / 2;
      g.save();
      g.translate(s / 2 - 10.8 * unit, cy);
      g.scale(unit, unit);
      g.fillStyle = fg;
      g.strokeStyle = fg;
      g.lineJoin = "round";
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(0.6, -4); g.lineTo(5, -4); g.lineTo(10.4, -9); g.lineTo(10.4, 9); g.lineTo(5, 4); g.lineTo(0.6, 4);
      g.closePath();
      g.fill();
      g.stroke();
      g.lineCap = "round";
      g.lineWidth = 2.3;
      for (const r of [4.6, 9]) {
        g.beginPath();
        g.arc(11.4, 0, r, -0.85, 0.85);
        g.stroke();
      }
      g.restore();
    }

    if (hasBar) {
      const x = Math.round(5 * k), w = s - 2 * x;
      roundRect(g, x, barY, w, barH, barH / 2);
      g.fillStyle = "#5A5A5A";
      g.fill();
      const fw = Math.max(barH, w * Math.max(0, Math.min(1, level)));
      roundRect(g, x, barY, fw, barH, barH / 2);
      g.fillStyle = on ? color || "#FFFFFF" : "#555555";
      g.fill();
    }
  }

  // ImageData voor chrome.action.setIcon
  function imageData(size, opts) {
    const c = new OffscreenCanvas(size, size);
    const g = c.getContext("2d");
    draw(g, { ...opts, size });
    return g.getImageData(0, 0, size, size);
  }

  root.ToolbarIcon = { draw, imageData };
})(typeof self !== "undefined" ? self : window);

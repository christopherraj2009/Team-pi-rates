/* π-Rates Math Lab — Interactive Mathematical Ambient Backdrop (Fourier ribbons, Spirograph & Constellation) */
(function () {
  "use strict";

  const GLYPHS = ["π", "∑", "∫", "∇", "ωₙ", "∂", "eⁱπ", "φ", "Δx", "∞"];

  function initBackdrop() {
    if (document.getElementById("mathBackdropCanvas")) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = document.createElement("canvas");
    canvas.id = "mathBackdropCanvas";
    canvas.setAttribute("aria-hidden", "true");
    Object.assign(canvas.style, {
      position: "fixed",
      inset: "0",
      width: "100vw",
      height: "100vh",
      pointerEvents: "none",
      zIndex: "0",
      display: "block",
      background: "transparent",
      border: "none",
      borderRadius: "0",
    });
    document.body.insertBefore(canvas, document.body.firstChild);

    const ctx = canvas.getContext("2d");
    let w = window.innerWidth, h = window.innerHeight, dpr = Math.min(2, window.devicePixelRatio || 1);

    function resize() {
      w = window.innerWidth;
      h = window.innerHeight;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);

    const mouse = { x: -9999, y: -9999, active: false };
    window.addEventListener("mousemove", (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;
    }, { passive: true });
    window.addEventListener("mouseleave", () => { mouse.active = false; }, { passive: true });

    const NODE_COUNT = Math.min(48, Math.max(26, Math.round((w * h) / 28000)));
    const nodes = Array.from({ length: NODE_COUNT }, (_, i) => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.28,
      vy: (Math.random() - 0.5) * 0.28,
      r: 1.4 + (i % 3) * 0.65,
      glyph: i % 4 === 0 ? GLYPHS[i % GLYPHS.length] : null,
      phase: Math.random() * Math.PI * 2,
    }));

    let t = 0;
    let last = performance.now();

    function drawFourierRibbons() {
      const ribbons = [
        { baseY: h * 0.80, amp: 24, freq: 0.0042, speed: 0.9, col: "rgba(2, 132, 199, 0.14)", lw: 1.5 },
        { baseY: h * 0.84, amp: 18, freq: 0.0056, speed: -0.65, col: "rgba(79, 70, 229, 0.12)", lw: 1.25 },
        { baseY: h * 0.76, amp: 14, freq: 0.0031, speed: 0.5, col: "rgba(5, 150, 105, 0.09)", lw: 1.0 },
      ];
      ribbons.forEach((rb) => {
        ctx.beginPath();
        ctx.strokeStyle = rb.col;
        ctx.lineWidth = rb.lw;
        for (let x = 0; x <= w; x += 14) {
          const y = rb.baseY
            + Math.sin(x * rb.freq + t * rb.speed) * rb.amp
            + 0.42 * Math.sin(x * rb.freq * 3 - t * rb.speed * 1.4) * rb.amp;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });
    }

    function drawParametricMandala() {
      const cx = w * 0.16;
      const cy = h * 0.26;
      const R = Math.min(w, h) * 0.17;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.06);

      // Subtle outer compass circle
      ctx.strokeStyle = "rgba(2, 132, 199, 0.13)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.stroke();

      // Harmonic rose curve r = R * cos(5*theta)
      ctx.strokeStyle = "rgba(79, 70, 229, 0.15)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      const steps = 180;
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        const rad = R * (0.62 + 0.36 * Math.cos(5 * a + t * 0.25));
        const px = rad * Math.cos(a);
        const py = rad * Math.sin(a);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();

      // Orbiting dot on curve
      const oa = t * 0.55;
      const orad = R * (0.62 + 0.36 * Math.cos(5 * oa + t * 0.25));
      ctx.fillStyle = "rgba(2, 132, 199, 0.55)";
      ctx.beginPath();
      ctx.arc(orad * Math.cos(oa), orad * Math.sin(oa), 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    function tick(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;

      ctx.clearRect(0, 0, w, h);

      drawParametricMandala();
      drawFourierRibbons();

      // Update & draw constellation nodes + links
      for (let i = 0; i < nodes.length; i++) {
        const p = nodes[i];
        p.x += p.vx + Math.sin(t * 0.4 + p.phase) * 0.08;
        p.y += p.vy + Math.cos(t * 0.35 + p.phase) * 0.08;
        if (p.x < -30) p.x = w + 30;
        if (p.x > w + 30) p.x = -30;
        if (p.y < -30) p.y = h + 30;
        if (p.y > h + 30) p.y = -30;

        for (let j = i + 1; j < nodes.length; j++) {
          const q = nodes[j];
          const dx = p.x - q.x, dy = p.y - q.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 135) {
            const alpha = (1 - dist / 135) * 0.14;
            ctx.strokeStyle = `rgba(2, 132, 199, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.stroke();
          }
        }

        let boost = 0;
        if (mouse.active) {
          const md = Math.hypot(p.x - mouse.x, p.y - mouse.y);
          if (md < 170) {
            boost = (1 - md / 170);
            ctx.strokeStyle = `rgba(79, 70, 229, ${(boost * 0.26).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(mouse.x, mouse.y);
            ctx.stroke();
          }
        }

        ctx.fillStyle = boost > 0
          ? `rgba(2, 132, 199, ${(0.35 + boost * 0.45).toFixed(2)})`
          : "rgba(15, 23, 42, 0.18)";
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r + boost * 1.2, 0, Math.PI * 2);
        ctx.fill();

        if (p.glyph) {
          ctx.font = "600 13px Inter, system-ui, sans-serif";
          ctx.fillStyle = boost > 0
            ? `rgba(79, 70, 229, ${(0.22 + boost * 0.35).toFixed(2)})`
            : "rgba(15, 23, 42, 0.13)";
          ctx.fillText(p.glyph, p.x + 8, p.y - 6);
        }
      }

      requestAnimationFrame(tick);
    }

    requestAnimationFrame(tick);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initBackdrop);
  } else {
    initBackdrop();
  }
})();

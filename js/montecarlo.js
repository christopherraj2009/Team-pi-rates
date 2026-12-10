/* 03 · Monte Carlo estimation of π */
(function () {
  "use strict";
  const { $, COLORS, fitCanvas, clear, makeView, drawAxes, slider, set, num, sup } = Lab;
  const S = 800; // offscreen resolution
  const P_IN = Math.PI / 4;
  const sigma = (n) => 4 * Math.sqrt((P_IN * (1 - P_IN)) / n);

  let off, offCtx, N = 0, inside = 0, hist = [], nextRec = 1, running = false, sRate, lastSample = null, lastMcCalcTs = 0;
  let board, conv;

  const toRate = (v) => Math.round(Math.pow(10, (v / 100) * 3.7)); // slider 0–100 → 1 … ~5000 darts/frame
  const rate = () => toRate(sRate.get());

  function reset() {
    N = 0; inside = 0; hist = []; nextRec = 1;
    offCtx.clearRect(0, 0, S, S);
    updateStats(); render();
  }

  function throwDarts(k) {
    const size = N < 3000 ? 5 : N < 30000 ? 3 : 2;
    for (let i = 0; i < k; i++) {
      const x = Math.random(), y = Math.random();
      const r2 = x * x + y * y;
      const hit = r2 <= 1;
      N++; if (hit) inside++;
      lastSample = { x, y, r2, hit };
      offCtx.fillStyle = hit ? "rgba(34,197,94,0.85)" : "rgba(248,113,113,0.85)";
      offCtx.fillRect(x * S - size / 2, (1 - y) * S - size / 2, size, size);
      if (N >= nextRec) { hist.push([N, (4 * inside) / N]); nextRec = Math.max(N + 1, Math.ceil(N * 1.03)); }
    }
    updateStats();
  }

  function updateStats() {
    set("mcN", N.toLocaleString());
    set("mcIn", inside.toLocaleString());
    if (!N) { ["mcEst", "mcErr", "mcSig", "mcDig"].forEach((id) => set(id, "—")); updateMcCalc(); return; }
    const est = (4 * inside) / N, err = Math.abs(est - Math.PI);
    set("mcEst", `<span style="color:var(--accent)">${est.toFixed(6)}</span>`);
    set("mcErr", num(err, 5) + ` <span style="color:var(--muted);font-weight:400">(${num((err / Math.PI) * 100, 3)}%)</span>`);
    set("mcSig", "± " + num(sigma(N), 5));
    // decimals that agree with π after rounding check
    let d = 0;
    const ps = Math.PI.toFixed(10), es = est.toFixed(10);
    for (let i = 2; i < ps.length && ps[i] === es[i]; i++) d++;
    set("mcDig", ps[0] === es[0] ? String(d) : "0");
    updateMcCalc();
  }

  function updateMcCalc() {
    const body = $("mcCalcBody");
    if (!body) return;
    if (!N) {
      body.innerHTML = `<div class="calc-step"><div class="calc-step-label">Step 1 · Geometric Probability Setup</div><div class="calc-eq">P(inside quarter circle) = Area(r=1)/4 ÷ Area(1×1) = π/4 ≈ 0.785398
Click ▶ Start or +10 000 to generate random (x, y) pairs and watch the live substitution.</div></div>`;
      return;
    }
    const pHat = inside / N;
    const est = 4 * pHat;
    const sig = sigma(N);
    const err = Math.abs(est - Math.PI);
    const ls = lastSample;
    body.innerHTML = `
      <div class="calc-step">
        <div class="calc-step-label">Step 1 · Sample Ratio &amp; π Estimate</div>
        <div class="calc-eq">p̂ = N_in / N = ${inside.toLocaleString()} / ${N.toLocaleString()} = ${pHat.toFixed(6)}
π̂ = 4 × p̂ = 4 × ${pHat.toFixed(6)} = ${est.toFixed(6)}
Actual error |π̂ − π| = ${err.toFixed(6)}</div>
        <div class="calc-note">Outside darts = ${(N - inside).toLocaleString()} (${((1 - pHat) * 100).toFixed(2)}%).</div>
      </div>
      <div class="calc-step">
        <div class="calc-step-label">Step 2 · Latest Dart Geometry Check</div>
        <div class="calc-eq">${ls ? `(x, y) = (${ls.x.toFixed(4)}, ${ls.y.toFixed(4)})
x² + y² = ${ls.x.toFixed(4)}² + ${ls.y.toFixed(4)}² = ${ls.r2.toFixed(5)}
${ls.r2.toFixed(5)} ≤ 1 → ${ls.hit ? "✔ INSIDE CIRCLE" : "✘ OUTSIDE CIRCLE"}` : "Throw darts to inspect coordinates."}</div>
        <div class="calc-note">Each point tests whether distance² from origin ≤ 1.</div>
      </div>
      <div class="calc-step">
        <div class="calc-step-label">Step 3 · Standard Error σ ∝ 1/√N</div>
        <div class="calc-eq">σ(π̂) = 4 · √(p(1−p) / N)
= 4 · √(${P_IN.toFixed(4)}×${(1 - P_IN).toFixed(4)} / ${N}) = ${sig.toFixed(5)}
95% CI ≈ [${(Math.PI - 1.96 * sig).toFixed(4)}, ${(Math.PI + 1.96 * sig).toFixed(4)}]</div>
        <div class="calc-note">To cut σ by 10× (1 more digit), N must grow 100× (to ${(N * 100).toLocaleString()}).</div>
      </div>`;
  }

  function drawBoard() {
    const { ctx, w, h } = fitCanvas(board);
    clear(ctx, w, h);
    const pad = 22, s = Math.min(w, h) - pad * 2, ox = pad + 4, oy = pad - 6;
    ctx.fillStyle = "#0f172a"; ctx.fillRect(ox, oy, s, s);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(off, ox, oy, s, s);
    ctx.strokeStyle = COLORS.axis; ctx.lineWidth = 1; ctx.strokeRect(ox + 0.5, oy + 0.5, s, s);
    ctx.strokeStyle = COLORS.accent; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(ox, oy + s, s, -Math.PI / 2, 0); ctx.stroke();
    ctx.fillStyle = COLORS.muted; ctx.font = "11px Inter, system-ui, sans-serif";
    ctx.textAlign = "center"; ctx.fillText("0", ox, oy + s + 13); ctx.fillText("1", ox + s, oy + s + 13);
    ctx.textAlign = "right"; ctx.fillText("1", ox - 4, oy + 8);
    Lab.label(ctx, "x² + y² ≤ 1", ox + s * 0.08, oy + s * 0.9, COLORS.accent);
  }

  function drawConv() {
    const { ctx, w, h } = fitCanvas(conv);
    clear(ctx, w, h);
    const xmax = Math.max(3, Math.ceil(Math.log10(Math.max(N, 1)) + 0.2));
    const v = makeView(w, h, [0, xmax], [2.6, 3.7], { l: 42, b: 26 });
    drawAxes(ctx, v, { xStep: 1, yStep: 0.2, xFmt: (k) => "10" + sup(Math.round(k)), xlabel: "N", noZeroX: true });
    ctx.save(); Lab.clipTo(ctx, v);
    // 95% band
    ctx.fillStyle = "rgba(56,189,248,0.12)"; ctx.beginPath();
    const steps = 120;
    for (let i = 0; i <= steps; i++) { const lx = (i / steps) * xmax; ctx.lineTo(v.X(lx), v.Y(Math.PI + 1.96 * sigma(Math.pow(10, lx)))); }
    for (let i = steps; i >= 0; i--) { const lx = (i / steps) * xmax; ctx.lineTo(v.X(lx), v.Y(Math.PI - 1.96 * sigma(Math.pow(10, lx)))); }
    ctx.fill();
    // π line
    ctx.setLineDash([6, 4]); ctx.strokeStyle = COLORS.amber; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(v.pad.l, v.Y(Math.PI)); ctx.lineTo(v.pad.l + v.pw, v.Y(Math.PI)); ctx.stroke();
    ctx.setLineDash([]);
    // estimate path
    ctx.strokeStyle = COLORS.accent2; ctx.lineWidth = 2; ctx.beginPath();
    hist.forEach(([n, e], i) => { const X = v.X(Math.log10(n)), Y = v.Y(e); if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
    ctx.stroke();
    ctx.restore();
    Lab.label(ctx, "π = 3.14159…", v.pad.l + v.pw - 6, v.Y(Math.PI) - 10, COLORS.amber, "right");
  }

  function render() { drawBoard(); drawConv(); }
  function setRunning(r) { running = r; $("mcPlay").textContent = r ? "⏸ Pause" : "▶ Start"; }

  Lab.register("montecarlo", {
    init() {
      board = $("mcBoard"); conv = $("mcConv");
      off = document.createElement("canvas"); off.width = off.height = S; offCtx = off.getContext("2d");
      sRate = slider("mcRate", (v) => toRate(v).toLocaleString());
      $("mcPlay").addEventListener("click", () => setRunning(!running));
      $("mcBurst").addEventListener("click", () => { throwDarts(10000); render(); });
      if ($("mcThrowCustom")) {
        const doThrow = () => {
          const n = Math.max(1, Math.min(200000, parseInt($("mcCustomN").value || "0", 10)));
          if (n > 0) { throwDarts(n); render(); }
        };
        $("mcThrowCustom").addEventListener("click", doThrow);
        $("mcCustomN").addEventListener("keydown", (e) => { if (e.key === "Enter") doThrow(); });
      }
      $("mcReset").addEventListener("click", () => { setRunning(false); reset(); });
      reset();
    },
    render,
    frame() {
      if (running) {
        throwDarts(rate());
        render();
        const now = Date.now();
        if (now - lastMcCalcTs > 200) { lastMcCalcTs = now; updateMcCalc(); }
      }
    },
    onHide() { setRunning(false); },
    toggle() { setRunning(!running); },
  });
})();

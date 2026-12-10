/* 02 · Spring–mass–damper: m x'' + c x' + k x = F0 cos(ωt), solved with RK4 */
(function () {
  "use strict";
  const { $, COLORS, fitCanvas, clear, makeView, drawAxes, plotFn, slider, set, num } = Lab;
  const WINDOW = 10; // seconds of history shown

  const PRESETS = {
    under:     { m: 1, k: 25, c: 2,  x0: 0.8, F: 0, w: 3 },
    critical:  { m: 1, k: 25, c: 10, x0: 0.8, F: 0, w: 3 },
    over:      { m: 1, k: 25, c: 30, x0: 0.8, F: 0, w: 3 },
    undamped:  { m: 1, k: 25, c: 0,  x0: 0.8, F: 0, w: 3 },
    resonance: { m: 1, k: 25, c: 1,  x0: 0,   F: 5, w: 5 },
    beats:     { m: 1, k: 25, c: 0,  x0: 0,   F: 5, w: 4.4 },
  };

  let s = {}, st = { x: 0.8, v: 0, t: 0 }, hist = [], playing = true, relX0 = 0.8, lastVibCalcTs = 0;
  let cv, fr;

  const P = () => ({ m: s.m.get(), k: s.k.get(), c: s.c.get(), x0: s.x0.get(), F: s.F.get(), w: s.w.get() });

  function derived(p) {
    const wn = Math.sqrt(p.k / p.m);
    const zeta = p.c / (2 * Math.sqrt(p.k * p.m));
    const wd = zeta < 1 ? wn * Math.sqrt(1 - zeta * zeta) : NaN;
    const r = p.w / wn;
    const M = 1 / Math.sqrt((1 - r * r) ** 2 + (2 * zeta * r) ** 2);
    return { wn, zeta, wd, r, M, X: (p.F / p.k) * M };
  }

  function release() {
    relX0 = s.x0.get();
    st = { x: relX0, v: 0, t: 0 };
    hist = [{ t: 0, x: st.x }];
  }

  function step(p, h) {
    const a = (x, v, t) => (p.F * Math.cos(p.w * t) - p.c * v - p.k * x) / p.m;
    const { x, v, t } = st;
    const k1x = v, k1v = a(x, v, t);
    const k2x = v + (h / 2) * k1v, k2v = a(x + (h / 2) * k1x, v + (h / 2) * k1v, t + h / 2);
    const k3x = v + (h / 2) * k2v, k3v = a(x + (h / 2) * k2x, v + (h / 2) * k2v, t + h / 2);
    const k4x = v + h * k3v, k4v = a(x + h * k3x, v + h * k3v, t + h);
    st = {
      x: x + (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x),
      v: v + (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v),
      t: t + h,
    };
  }

  function updateStats() {
    const p = P(), d = derived(p);
    set("vWn", num(d.wn, 2) + " rad/s <span style='color:var(--muted);font-weight:400'>(" + num(d.wn / (2 * Math.PI), 2) + " Hz)</span>");
    set("vZeta", num(d.zeta, 3));
    let type, cls;
    if (d.zeta === 0) { type = "Undamped"; cls = "warn"; }
    else if (Math.abs(d.zeta - 1) < 0.005) { type = "Critically damped"; cls = "good"; }
    else if (d.zeta < 1) { type = "Underdamped"; cls = ""; }
    else { type = "Overdamped"; cls = "bad"; }
    set("vType", `<span class="${cls}">${type}</span>`);
    set("vWd", isFinite(d.wd) ? num(d.wd, 2) + " rad/s" : "— (no oscillation)");
    const sig = -d.zeta * d.wn;
    if (d.zeta < 1) set("vRoots", `s = ${num(sig, 2)} ± j${num(d.wd, 2)}`);
    else {
      const q = d.wn * Math.sqrt(d.zeta * d.zeta - 1);
      set("vRoots", `s₁ = ${num(sig + q, 2)}, s₂ = ${num(sig - q, 2)} (real)`);
    }
    set("vR", num(d.r, 2));
    set("vX", p.F > 0 ? (isFinite(d.X) ? num(d.X, 3) + " m" : "∞ (resonance!)") : "— (no force)");
    updateVibCalc();
  }

  function updateVibCalc() {
    const body = $("vibCalcBody");
    if (!body || !s.m) return;
    const p = P(), d = derived(p);
    const cCrit = 2 * Math.sqrt(p.k * p.m);
    const disc = p.c * p.c - 4 * p.m * p.k;
    const h = 0.016;
    const aFn = (xx, vv, tt) => (p.F * Math.cos(p.w * tt) - p.c * vv - p.k * xx) / p.m;
    const k1x = st.v, k1v = aFn(st.x, st.v, st.t);
    const k2x = st.v + (h / 2) * k1v, k2v = aFn(st.x + (h / 2) * k1x, st.v + (h / 2) * k1v, st.t + h / 2);
    const k3x = st.v + (h / 2) * k2v, k3v = aFn(st.x + (h / 2) * k2x, st.v + (h / 2) * k2v, st.t + h / 2);
    const k4x = st.v + h * k3v, k4v = aFn(st.x + h * k3x, st.v + h * k3v, st.t + h);
    const fNow = p.F * Math.cos(p.w * st.t);

    body.innerHTML = `
      <div class="calc-step">
        <div class="calc-step-label">Step 1 · Natural Freq &amp; Damping Ratio</div>
        <div class="calc-eq">ωₙ = √(k / m) = √(${p.k} / ${p.m}) = ${d.wn.toFixed(4)} rad/s
c_crit = 2√(km) = ${cCrit.toFixed(4)} N·s/m
ζ = c / c_crit = ${p.c} / ${cCrit.toFixed(3)} = ${d.zeta.toFixed(4)}</div>
        <div class="calc-note">${d.zeta < 1 ? "ζ < 1 → complex roots produce damped oscillation." : Math.abs(d.zeta - 1) < 0.01 ? "ζ ≈ 1 → fastest return with zero overshoot." : "ζ > 1 → real distinct roots, sluggish non-oscillating decay."}</div>
      </div>
      <div class="calc-step">
        <div class="calc-step-label">Step 2 · Characteristic Roots (ms² + cs + k = 0)</div>
        <div class="calc-eq">Δ = c² − 4mk = (${p.c})² − 4(${p.m})(${p.k}) = ${disc.toFixed(3)}
${d.zeta < 1 ? `s = (−c ± √Δ) / 2m = ${(-d.zeta * d.wn).toFixed(3)} ± j·${d.wd.toFixed(3)}` : `s₁,₂ = (−c ± √Δ) / 2m (real)`}
r = ω/ωₙ = ${p.w}/${d.wn.toFixed(2)} = ${d.r.toFixed(3)} → M(r) = ${isFinite(d.M) ? d.M.toFixed(3) : "∞"}</div>
        <div class="calc-note">M(r) = 1 / √((1 − r²)² + (2ζr)²) scales static deflection F₀/k.</div>
      </div>
      <div class="calc-step">
        <div class="calc-step-label">Step 3 · Live RK4 Step at t = ${st.t.toFixed(2)}s</div>
        <div class="calc-eq">a = [F₀cos(ωt) − cv − kx] / m
= [${fNow.toFixed(2)} − (${p.c})(${st.v.toFixed(3)}) − (${p.k})(${st.x.toFixed(3)})] / ${p.m}
k₁=(${k1x.toFixed(3)}, ${k1v.toFixed(2)})  k₂=(${k2x.toFixed(3)}, ${k2v.toFixed(2)})
k₃=(${k3x.toFixed(3)}, ${k3v.toFixed(2)})  k₄=(${k4x.toFixed(3)}, ${k4v.toFixed(2)})</div>
        <div class="calc-note">RK4 advances x by (h/6)(k₁ + 2k₂ + 2k₃ + k₄) at 4th-order accuracy.</div>
      </div>`;
  }

  function drawSystem() {
    const p = P(), d = derived(p);
    const { ctx, w, h } = fitCanvas(cv);
    clear(ctx, w, h);

    // ---- Mechanical sketch (left) ----
    const mechW = w * 0.38, cy = h * 0.5, wallX = 22;
    const scale = mechW * 0.22, bw = Math.min(60, mechW * 0.2), bh = bw;
    const eqX = mechW * 0.6;
    const xd = Math.max(-1.6, Math.min(1.6, st.x));
    const bx = eqX + xd * scale; // block centre
    const left = bx - bw / 2;

    ctx.fillStyle = "#334155"; ctx.fillRect(wallX - 10, cy - bh, 10, bh * 2);
    ctx.strokeStyle = "#475569"; ctx.lineWidth = 1;
    for (let yy = cy - bh; yy < cy + bh; yy += 8) { ctx.beginPath(); ctx.moveTo(wallX - 10, yy + 8); ctx.lineTo(wallX - 18, yy + 14); ctx.stroke(); }
    // ground
    ctx.strokeStyle = "#475569"; ctx.beginPath(); ctx.moveTo(wallX - 10, cy + bh / 2 + 1); ctx.lineTo(mechW, cy + bh / 2 + 1); ctx.stroke();
    // equilibrium marker
    ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = "rgba(148,163,184,0.4)";
    ctx.beginPath(); ctx.moveTo(eqX, cy - bh); ctx.lineTo(eqX, cy + bh); ctx.stroke(); ctx.restore();
    Lab.label(ctx, "x = 0", eqX, cy - bh - 8, COLORS.muted, "center");

    // spring (zig-zag)
    const sy = cy - bh * 0.22, coils = 10, x1 = wallX, x2 = left;
    ctx.strokeStyle = COLORS.accent; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x1, sy);
    const lead = 8, seg = (x2 - x1 - 2 * lead) / coils;
    ctx.lineTo(x1 + lead, sy);
    for (let i = 0; i < coils; i++) ctx.lineTo(x1 + lead + seg * (i + 0.5), sy + (i % 2 ? 9 : -9));
    ctx.lineTo(x2 - lead, sy); ctx.lineTo(x2, sy); ctx.stroke();
    Lab.label(ctx, "k", (x1 + x2) / 2, sy - 18, COLORS.accent, "center");

    // damper
    const dy = cy + bh * 0.25, span = eqX - bw / 2 - wallX;
    const cylLen = span * 0.6, rodLen = span * 0.55;
    ctx.strokeStyle = COLORS.accent2; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(wallX, dy); ctx.lineTo(wallX + 8, dy);
    ctx.moveTo(wallX + 8, dy - 8); ctx.lineTo(wallX + 8 + cylLen, dy - 8);
    ctx.moveTo(wallX + 8, dy + 8); ctx.lineTo(wallX + 8 + cylLen, dy + 8);
    ctx.moveTo(wallX + 8, dy - 8); ctx.lineTo(wallX + 8, dy + 8);
    const plate = Math.max(wallX + 12, Math.min(wallX + 6 + cylLen, left - rodLen));
    ctx.moveTo(plate, dy - 6); ctx.lineTo(plate, dy + 6);
    ctx.moveTo(plate, dy); ctx.lineTo(left, dy);
    ctx.stroke();
    Lab.label(ctx, "c", wallX + 8 + cylLen / 2, dy + 20, COLORS.accent2, "center");

    // mass
    const g = ctx.createLinearGradient(left, cy - bh / 2, left, cy + bh / 2);
    g.addColorStop(0, "#38bdf8"); g.addColorStop(1, "#6366f1");
    ctx.fillStyle = g; ctx.fillRect(left, cy - bh / 2, bw, bh);
    Lab.label(ctx, "m", bx, cy, "#0b1120", "center");

    // applied force arrow
    if (p.F > 0) {
      const f = Math.cos(p.w * st.t), L = f * 34;
      const ax = left + bw + 6;
      ctx.strokeStyle = COLORS.amber; ctx.fillStyle = COLORS.amber; ctx.lineWidth = 2.5;
      const tip = ax + L;
      ctx.beginPath(); ctx.moveTo(ax, cy); ctx.lineTo(tip, cy); ctx.stroke();
      if (Math.abs(L) > 4) {
        const dir = Math.sign(L);
        ctx.beginPath(); ctx.moveTo(tip + dir * 6, cy); ctx.lineTo(tip - dir * 2, cy - 5); ctx.lineTo(tip - dir * 2, cy + 5); ctx.fill();
      }
      Lab.label(ctx, "F(t)", ax + 10, cy - 16, COLORS.amber);
    }
    Lab.label(ctx, "t = " + st.t.toFixed(1) + " s", 12, 16, COLORS.muted);

    // ---- x(t) plot (right) ----
    let ymax = Math.max(0.5, ...hist.map((q) => Math.abs(q.x)));
    if (p.F > 0 && isFinite(d.X)) ymax = Math.max(ymax, d.X);
    ymax = Math.ceil(ymax * 1.15 * 4) / 4;
    const t1 = Math.max(WINDOW, st.t), t0 = t1 - WINDOW;
    const v = makeView(w, h, [t0, t1], [-ymax, ymax], { l: mechW + 44, b: 26, t: 12 });
    drawAxes(ctx, v, { xlabel: "t (s)", ylabel: "x (m)", yTicks: 5, noZeroX: true });

    ctx.save(); Lab.clipTo(ctx, v);
    // envelope for free underdamped motion
    if (p.F === 0 && d.zeta > 0 && d.zeta < 1) {
      const x0 = relX0, A = Math.sqrt(x0 * x0 + ((d.zeta * d.wn * x0) / d.wd) ** 2);
      [1, -1].forEach((sg) => plotFn(ctx, v, (t) => (t < 0 ? NaN : sg * A * Math.exp(-d.zeta * d.wn * t)), "rgba(251,191,36,0.7)", 1.2, [5, 4]));
    }
    if (p.F > 0 && isFinite(d.X)) {
      ctx.setLineDash([3, 5]); ctx.strokeStyle = "rgba(168,85,247,0.6)"; ctx.lineWidth = 1;
      [d.X, -d.X].forEach((yv) => { ctx.beginPath(); ctx.moveTo(v.pad.l, v.Y(yv)); ctx.lineTo(v.pad.l + v.pw, v.Y(yv)); ctx.stroke(); });
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = COLORS.accent; ctx.lineWidth = 2; ctx.beginPath();
    hist.forEach((q, i) => { const X = v.X(q.t), Y = v.Y(q.x); if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
    ctx.stroke();
    ctx.restore();
    Lab.dot(ctx, v.X(st.t), v.Y(st.x), 4, COLORS.amber);
  }

  function drawFreq() {
    const p = P(), d = derived(p);
    const { ctx, w, h } = fitCanvas(fr);
    clear(ctx, w, h);
    const refs = [0.1, 0.25, 0.5, 1];
    const peak = d.zeta < 0.7 ? 1 / (2 * Math.max(d.zeta, 0.01) * Math.sqrt(1 - d.zeta * d.zeta)) : 1;
    const ymax = Math.min(12, Math.max(5, Math.ceil(peak * 1.2)));
    const v = makeView(w, h, [0, 3], [0, ymax], { l: 40, b: 26 });
    drawAxes(ctx, v, { xlabel: "r = ω / ωₙ", ylabel: "M", xStep: 0.5 });
    const M = (z) => (r) => 1 / Math.sqrt((1 - r * r) ** 2 + (2 * z * r) ** 2);
    refs.forEach((z) => {
      plotFn(ctx, v, M(z), "rgba(148,163,184,0.35)", 1);
      const ry = Math.min(ymax * 0.95, M(z)(1));
      Lab.label(ctx, "ζ=" + z, v.X(1) + 6, v.Y(ry) - 2, "rgba(148,163,184,0.75)");
    });
    plotFn(ctx, v, M(d.zeta), COLORS.accent2, 2.4);
    // r = 1 line
    ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = "rgba(248,113,113,0.5)";
    ctx.beginPath(); ctx.moveTo(v.X(1), v.pad.t); ctx.lineTo(v.X(1), v.pad.t + v.ph); ctx.stroke(); ctx.restore();
    if (d.r <= 3) {
      const my = Math.min(ymax, isFinite(d.M) ? d.M : ymax);
      Lab.dot(ctx, v.X(d.r), v.Y(my), 6, COLORS.amber);
      Lab.label(ctx, "you are here", v.X(d.r) + 9, v.Y(my) - 10, COLORS.amber);
    }
  }

  function setPlaying(pl) { playing = pl; $("vPlay").textContent = pl ? "⏸ Pause" : "▶ Play"; }

  Lab.register("vibration", {
    init() {
      cv = $("vCanvas"); fr = $("vFreq");
      const onChange = () => { updateStats(); drawFreq(); };
      s.m = slider("vM", (v) => v.toFixed(1), onChange);
      s.k = slider("vK", null, onChange);
      s.c = slider("vC", (v) => v.toFixed(1), onChange);
      s.x0 = slider("vX0", (v) => v.toFixed(2), () => { release(); onChange(); });
      s.F = slider("vF", (v) => v.toFixed(1), onChange);
      s.w = slider("vW", (v) => v.toFixed(1), onChange);
      $("vPlay").addEventListener("click", () => setPlaying(!playing));
      $("vReset").addEventListener("click", () => { release(); setPlaying(true); });
      document.querySelectorAll("[data-vpreset]").forEach((b) => b.addEventListener("click", () => {
        const pr = PRESETS[b.dataset.vpreset];
        s.m.set(pr.m); s.k.set(pr.k); s.c.set(pr.c); s.x0.set(pr.x0); s.F.set(pr.F); s.w.set(pr.w);
        release(); onChange(); setPlaying(true);
      }));
      release(); onChange();
    },
    render() { drawSystem(); drawFreq(); },
    frame(dt) {
      if (playing) {
        const p = P(), n = 10;
        for (let i = 0; i < n; i++) step(p, dt / n);
        if (!isFinite(st.x) || Math.abs(st.x) > 1e6) release();
        hist.push({ t: st.t, x: st.x });
        while (hist.length > 2 && hist[0].t < st.t - WINDOW - 0.5) hist.shift();
        const now = Date.now();
        if (now - lastVibCalcTs > 220) { lastVibCalcTs = now; updateVibCalc(); }
      }
      drawSystem();
    },
    toggle() { setPlaying(!playing); },
  });
})();

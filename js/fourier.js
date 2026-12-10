/* 01 · Fourier series with rotating phasors (presets + custom typed f(t)) */
(function () {
  "use strict";
  const { $, COLORS, fitCanvas, clear, makeView, drawAxes, slider, set, num, compileExpr } = Lab;
  const PI = Math.PI;

  const PRESET_WAVES = {
    square: {
      ideal: (t) => Math.sign(Math.sin(t)), msq: 1, jump: 2, a0: 0,
      terms: (N) => Array.from({ length: N }, (_, i) => { const n = 2 * i + 1; return { n, a: 0, b: 4 / (PI * n), r: 4 / (PI * n), phi: 0 }; }),
      formula: "f(t) = <b>(4/π)</b> Σ sin((2k−1)t) / (2k−1)<small>Only odd harmonics · amplitudes ∝ 1/n</small>",
    },
    sawtooth: {
      ideal: (t) => ((((t + PI) % (2 * PI)) + 2 * PI) % (2 * PI)) / PI - 1, msq: 1 / 3, jump: 2, a0: 0,
      terms: (N) => Array.from({ length: N }, (_, i) => { const n = i + 1; const b = (2 * (n % 2 ? 1 : -1)) / (PI * n); return { n, a: 0, b, r: Math.abs(b), phi: b >= 0 ? 0 : PI }; }),
      formula: "f(t) = <b>(2/π)</b> Σ (−1)ⁿ⁺¹ sin(nt) / n<small>All harmonics · amplitudes ∝ 1/n</small>",
    },
    triangle: {
      ideal: (t) => (2 / PI) * Math.asin(Math.sin(t)), msq: 1 / 3, jump: 0, a0: 0,
      terms: (N) => Array.from({ length: N }, (_, i) => { const n = 2 * i + 1; const b = (8 * (i % 2 ? -1 : 1)) / (PI * PI * n * n); return { n, a: 0, b, r: Math.abs(b), phi: b >= 0 ? 0 : PI }; }),
      formula: "f(t) = <b>(8/π²)</b> Σ (−1)ᵏ⁻¹ sin((2k−1)t) / (2k−1)²<small>Only odd harmonics · amplitudes ∝ 1/n² (continuous wave)</small>",
    },
  };

  function wrapPeriod(t) {
    return ((((t + PI) % (2 * PI)) + 2 * PI) % (2 * PI)) - PI;
  }

  function buildCustomWave(raw) {
    const key = raw.trim().toLowerCase();
    if (key === "square" || key === "sq") return { wave: PRESET_WAVES.square };
    if (key === "sawtooth" || key === "saw") return { wave: PRESET_WAVES.sawtooth };
    if (key === "triangle" || key === "tri") return { wave: PRESET_WAVES.triangle };

    // Support both t and x as variable in custom Fourier signal
    const exprForT = raw.replace(/\bx\b/g, "t");
    const parsed = compileExpr(exprForT, "t");
    if (parsed.error) return { error: parsed.error };

    const baseFn = parsed.f;
    const ideal = (t) => baseFn(wrapPeriod(t));
    const M = 720;
    const vals = [];
    let msq = 0, sum0 = 0;
    for (let i = 0; i < M; i++) {
      const t = -PI + ((i + 0.5) / M) * 2 * PI;
      const v = ideal(t);
      const safe = isFinite(v) ? v : 0;
      vals.push({ t, v: safe });
      sum0 += safe;
      msq += safe * safe;
    }
    msq /= M;
    const a0 = sum0 / M;
    const scaleNorm = Math.max(1, ...vals.map((p) => Math.abs(p.v)));

    return {
      wave: {
        ideal: (t) => ideal(t) / scaleNorm,
        rawIdeal: ideal,
        scaleNorm,
        msq: msq / (scaleNorm * scaleNorm) || 1,
        jump: 0,
        a0: a0 / scaleNorm,
        terms: (N) => {
          const out = [];
          for (let n = 1; n <= N; n++) {
            let ca = 0, cb = 0;
            for (let i = 0; i < M; i++) {
              ca += vals[i].v * Math.cos(n * vals[i].t);
              cb += vals[i].v * Math.sin(n * vals[i].t);
            }
            const a = ((2 / M) * ca) / scaleNorm;
            const b = ((2 / M) * cb) / scaleNorm;
            out.push({ n, a, b, r: Math.hypot(a, b), phi: Math.atan2(a, b) });
          }
          return out;
        },
        formula: `f(t) = ${raw.trim()}<small>Periodic extension on [−π, π] · normalized by ${scaleNorm.toFixed(2)}</small>`,
      },
    };
  }

  let wave = null, terms = [], theta = 0, playing = true, lastRaw = null, lastCalcTs = 0;
  let cv, spec, sN, sSpeed;

  const partial = (t) => {
    let s = wave ? wave.a0 : 0;
    for (const tm of terms) s += tm.r * Math.sin(tm.n * t + tm.phi);
    return s;
  };

  function applyWaveInput() {
    const raw = $("fsWave") ? $("fsWave").value : "";
    lastRaw = raw;
    if (!raw.trim()) {
      wave = null;
      terms = [];
      set("fsExprErr", "Type: square, sawtooth, triangle, or custom f(t) like t or sin(t)+0.5*sin(3*t)");
      set("fsFormula", "Awaiting waveform expression…");
      ["fsOver", "fsRms", "fsPow", "fsMax"].forEach((id) => set(id, "—"));
      updateCalcInspector(0, undefined, true);
      drawMain();
      drawSpectrum();
      return;
    }
    const built = buildCustomWave(raw);
    if (built.error) {
      set("fsExprErr", built.error);
      return;
    }
    set("fsExprErr", "");
    wave = built.wave;
    recompute();
  }

  function recompute() {
    if (!wave) return;
    terms = wave.terms(sN.get());
    set("fsFormula", wave.formula);
    const M = 2048;
    let maxS = -Infinity, se = 0;
    for (let i = 0; i < M; i++) {
      const t = -PI + ((i + 0.5) / M) * 2 * PI;
      const s = partial(t);
      if (s > maxS) maxS = s;
      se += (s - wave.ideal(t)) ** 2;
    }
    const power = wave.a0 * wave.a0 + terms.reduce((a, tm) => a + (tm.r * tm.r) / 2, 0);
    set("fsOver", wave.jump ? num(((maxS - 1) / wave.jump) * 100, 2) + " %" : "—");
    set("fsRms", num(Math.sqrt(se / M), 4));
    set("fsPow", num(Math.min(100, (power / wave.msq) * 100), 2) + " %");
    set("fsMax", terms.length ? "n = " + terms[terms.length - 1].n : "—");
    updateCalcInspector(power, Math.sqrt(se / M), true);
    drawSpectrum();
  }

  function updateCalcInspector(powerVal, rmsVal, force) {
    const body = $("fsCalcBody"), tbl = $("fsCalcTableWrap");
    if (!body || !tbl) return;
    if (!wave) {
      body.innerHTML = `<div class="calc-step"><div class="calc-step-label">Waiting for waveform</div><div class="calc-eq">Type square, sawtooth, triangle, or f(t) and click Apply to inspect harmonic coefficients and Parseval power math.</div></div>`;
      tbl.innerHTML = "";
      return;
    }
    const power = powerVal !== undefined ? powerVal : wave.a0 * wave.a0 + terms.reduce((a, tm) => a + (tm.r * tm.r) / 2, 0);
    const pct = Math.min(100, (power / wave.msq) * 100);
    const idVal = wave.ideal(theta);
    const parVal = partial(theta);
    const shownTerms = terms.slice(0, 8);
    const sumSnippet = shownTerms.slice(0, 3).map((tm) => `${tm.r.toFixed(3)}·sin(${tm.n}θ + ${tm.phi.toFixed(2)})`).join(" + ") || "0";

    body.innerHTML = `
      <div class="calc-step">
        <div class="calc-step-label">Step 1 · Coefficient Extraction</div>
        <div class="calc-eq">a₀ = ${wave.a0.toFixed(4)}
N = ${terms.length} harmonics computed
P_captured = a₀² + ½ Σ rₙ²
= ${(wave.a0 * wave.a0).toFixed(4)} + ${(power - wave.a0 * wave.a0).toFixed(4)} = ${power.toFixed(5)}</div>
        <div class="calc-note">Ideal signal mean square power E[f²] = ${wave.msq.toFixed(5)} → captured ${pct.toFixed(2)}%.</div>
      </div>
      <div class="calc-step">
        <div class="calc-step-label">Step 2 · Live Evaluation at θ = ${theta.toFixed(2)} rad</div>
        <div class="calc-eq">Sₙ(θ) ≈ ${wave.a0.toFixed(3)} + ${sumSnippet}${terms.length > 3 ? " + …" : ""}
Sₙ(θ) = ${parVal.toFixed(5)}
f_ideal(θ) = ${idVal.toFixed(5)}
|error| = ${Math.abs(idVal - parVal).toFixed(5)}</div>
        <div class="calc-note">Phasor tip x/y adds every rotating circle vector rₙ∠(${terms.length ? "nθ+φₙ" : "0"}) tip-to-tail.</div>
      </div>
      ${rmsVal !== undefined ? `
      <div class="calc-step">
        <div class="calc-step-label">Step 3 · RMS Integration (2048 pts)</div>
        <div class="calc-eq">RMS = √( (1/2048) Σ [Sₙ(tᵢ) − f(tᵢ)]² )
= ${rmsVal.toFixed(5)}</div>
        <div class="calc-note">Increase N to drive RMS error down and sharpen corners.</div>
      </div>` : ""}`;

    if (force) {
      tbl.innerHTML = `<table class="calc-table"><thead><tr><th>n</th><th>aₙ (cos)</th><th>bₙ (sin)</th><th>rₙ = √(aₙ²+bₙ²)</th><th>φₙ (rad)</th><th>Power ½rₙ²</th></tr></thead><tbody>` +
        terms.slice(0, 20).map((tm) => `<tr><td>${tm.n}</td><td>${tm.a.toFixed(4)}</td><td>${tm.b.toFixed(4)}</td><td>${tm.r.toFixed(4)}</td><td>${tm.phi.toFixed(3)}</td><td>${(0.5 * tm.r * tm.r).toFixed(5)}</td></tr>`).join("") +
        `</tbody></table>`;
    }
  }

  function drawMain() {
    const { ctx, w, h } = fitCanvas(cv);
    clear(ctx, w, h);
    if (!wave) {
      Lab.label(ctx, "Type a waveform (square, sawtooth, triangle, or f(t)) on the left", w / 2, h / 2, COLORS.muted, "center");
      return;
    }
    const scale = h * 0.28, cx = w * 0.2, cy = h / 2;
    const wx0 = w * 0.43, wx1 = w - 12, ww = wx1 - wx0;
    const k = (4 * PI) / ww;

    ctx.lineWidth = 1;
    [-1, 0, 1].forEach((yv) => {
      ctx.strokeStyle = yv === 0 ? COLORS.axis : COLORS.grid;
      ctx.beginPath(); ctx.moveTo(wx0, cy - yv * scale); ctx.lineTo(wx1, cy - yv * scale); ctx.stroke();
    });
    ctx.fillStyle = COLORS.muted; ctx.font = "11px Inter, system-ui, sans-serif"; ctx.textAlign = "left";
    ctx.fillText("+1", wx1 - 18, cy - scale - 6); ctx.fillText("−1", wx1 - 18, cy + scale + 14);
    ctx.fillText("time →", wx1 - 44, cy + 14);

    const trace = (fn, color, lw, dash) => {
      ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.setLineDash(dash || []);
      ctx.beginPath();
      for (let p = 0; p <= ww; p++) {
        const y = cy - fn(theta - p * k) * scale;
        if (p === 0) ctx.moveTo(wx0 + p, y); else ctx.lineTo(wx0 + p, y);
      }
      ctx.stroke(); ctx.restore();
    };
    trace(wave.ideal, "rgba(148,163,184,0.45)", 1.2, [5, 5]);
    trace(partial, COLORS.accent, 2.2);

    let x = cx, y = cy - (wave.a0 || 0) * scale;
    terms.forEach((tm, i) => {
      const r = tm.r * scale, a = tm.n * theta + tm.phi;
      const nx = x + r * Math.cos(a), ny = y - r * Math.sin(a);
      if (Math.abs(r) > 0.6) {
        ctx.strokeStyle = i === 0 ? "rgba(168,85,247,0.55)" : "rgba(168,85,247,0.28)";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(x, y, Math.abs(r), 0, 2 * PI); ctx.stroke();
      }
      ctx.strokeStyle = "rgba(248,250,252,0.85)"; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(nx, ny); ctx.stroke();
      x = nx; y = ny;
    });
    ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = COLORS.amber; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(wx0, y); ctx.stroke(); ctx.restore();
    Lab.dot(ctx, x, y, 4, COLORS.amber);
    Lab.dot(ctx, wx0, y, 4, COLORS.amber);
    Lab.label(ctx, terms.length + (terms.length === 1 ? " rotating phasor" : " rotating phasors"), 12, 16, COLORS.muted);
  }

  function drawSpectrum() {
    const { ctx, w, h } = fitCanvas(spec);
    clear(ctx, w, h);
    if (!terms.length) return;
    const nMax = Math.max(15, terms[terms.length - 1].n);
    const bMax = Math.max(0.05, ...terms.map((t) => Math.abs(t.r)));
    const v = makeView(w, h, [0, nMax + 1], [0, bMax * 1.15], { l: 44, b: 26 });
    drawAxes(ctx, v, { xlabel: "harmonic n", ylabel: "|cₙ|", yTicks: 4, xTicks: 10 });
    const bw = Math.max(2, Math.min(14, (v.pw / (nMax + 1)) * 0.6));
    terms.forEach((tm) => {
      const x = v.X(tm.n), y = v.Y(Math.abs(tm.r));
      const g = ctx.createLinearGradient(0, y, 0, v.Y(0));
      g.addColorStop(0, COLORS.accent); g.addColorStop(1, COLORS.accent2);
      ctx.fillStyle = g;
      ctx.fillRect(x - bw / 2, y, bw, v.Y(0) - y);
    });
  }

  function setPlaying(p) { playing = p; $("fsPlay").textContent = p ? "⏸ Pause" : "▶ Play"; }

  Lab.register("fourier", {
    init() {
      cv = $("fsCanvas"); spec = $("fsSpec");
      sN = slider("fsN", null, () => { if ($("fsWave").value !== lastRaw) applyWaveInput(); else recompute(); });
      sSpeed = slider("fsSpeed", (v) => v.toFixed(1) + "×");
      $("fsWave").addEventListener("keydown", (e) => { if (e.key === "Enter") applyWaveInput(); });
      $("fsApply").addEventListener("click", applyWaveInput);
      $("fsPlay").addEventListener("click", () => setPlaying(!playing));
      $("fsPlus").addEventListener("click", () => { sN.set(Math.min(60, sN.get() + 1)); recompute(); });
      $("fsMinus").addEventListener("click", () => { sN.set(Math.max(1, sN.get() - 1)); recompute(); });
      applyWaveInput();
    },
    render() { drawMain(); drawSpectrum(); },
    frame(dt) {
      if (playing && wave) {
        theta += dt * sSpeed.get() * 1.6;
        const now = Date.now();
        if (now - lastCalcTs > 200) { lastCalcTs = now; updateCalcInspector(undefined, undefined, false); }
      }
      drawMain();
    },
    toggle() { setPlaying(!playing); },
  });
})();

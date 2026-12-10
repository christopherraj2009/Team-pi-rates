/* 05 · Newton–Raphson vs bisection root finding (custom typed equation) */
(function () {
  "use strict";
  const { $, COLORS, fitCanvas, clear, makeView, drawAxes, plotFn, slider, set, sci, sup, compileExpr } = Lab;

  const TOL = 1e-10;
  let F = null, lastAppliedRaw = null;
  let sX0, nw = null, bis = null, shown = 0, auto = false, acc = 0, cv, ev;

  function compileEquation(raw) {
    const parsed = compileExpr(raw, "x");
    if (parsed.error) return { error: parsed.error };
    const f = parsed.f;
    const df = (x) => {
      const h = 1e-6 * Math.max(1, Math.abs(x));
      return (f(x + h) - f(x - h)) / (2 * h);
    };

    const xr = [-6, 6];
    const samples = [];
    let br = null;
    const steps = 240;
    let prevX = xr[0], prevY = f(prevX);
    if (isFinite(prevY)) samples.push(prevY);

    for (let i = 1; i <= steps; i++) {
      const x = xr[0] + ((xr[1] - xr[0]) * i) / steps;
      const y = f(x);
      if (isFinite(y)) samples.push(y);
      if (!br && isFinite(prevY) && isFinite(y) && prevY * y <= 0) br = [prevX, x];
      prevX = x; prevY = y;
    }

    if (!br) {
      let px = -20, py = f(px);
      for (let i = 1; i <= 200; i++) {
        const x = -20 + (40 * i) / 200;
        const y = f(x);
        if (isFinite(py) && isFinite(y) && py * y <= 0) { br = [px, x]; break; }
        px = x; py = y;
      }
    }

    const sorted = samples.filter((v) => Math.abs(v) < 500).sort((a, b) => a - b);
    let yMin = -10, yMax = 10;
    if (sorted.length >= 4) {
      yMin = sorted[Math.floor(sorted.length * 0.05)];
      yMax = sorted[Math.floor(sorted.length * 0.95)];
      if (yMax - yMin < 2) {
        const mid = (yMax + yMin) / 2;
        yMin = mid - 2; yMax = mid + 2;
      } else {
        const pad = (yMax - yMin) * 0.15;
        yMin -= pad; yMax += pad;
      }
      yMin = Math.min(yMin, -1);
      yMax = Math.max(yMax, 1);
    }

    return {
      fn: { f, df, xr, yr: [yMin, yMax], br, x0: br ? (br[0] + br[1]) / 2 + 0.8 : 2.0 },
    };
  }

  function newton(x0) {
    const xs = [x0];
    let status = "max-iter";
    for (let i = 0; i < 40; i++) {
      const x = xs[xs.length - 1], d = F.df(x);
      if (!isFinite(d) || Math.abs(d) < 1e-14) { status = "zero-derivative"; break; }
      const fx = F.f(x);
      if (!isFinite(fx)) { status = "diverged"; break; }
      const x1 = x - fx / d;
      xs.push(x1);
      if (!isFinite(x1) || Math.abs(x1) > 1e6) { status = "diverged"; break; }
      if (Math.abs(x1 - x) <= 1e-15 * Math.max(1, Math.abs(x1)) || Math.abs(F.f(x1)) < 1e-15) {
        status = "converged"; break;
      }
    }
    if (status === "max-iter" && Math.abs(F.f(xs[xs.length - 1])) < 1e-12) status = "converged";
    const root = status === "converged" ? xs[xs.length - 1] : NaN;
    return { xs, status, root, err: xs.map((x) => Math.abs(x - root)) };
  }

  function bisection() {
    if (!F.br) return { ms: [], root: NaN, err: [], noBracket: true };
    let [a, b] = F.br;
    const ms = [];
    let fa = F.f(a);
    for (let i = 0; i < 60; i++) {
      const m = (a + b) / 2, fm = F.f(m);
      ms.push(m);
      if (fm === 0) break;
      if (Math.sign(fm) === Math.sign(fa)) { a = m; fa = fm; } else b = m;
    }
    const root = ms[ms.length - 1];
    return { ms, root, err: ms.map((m) => Math.abs(m - root)), noBracket: false };
  }

  const firstBelow = (arr, tol) => { const i = arr.findIndex((e) => e < tol); return i < 0 ? "—" : String(i); };

  function clearIdleState(message) {
    F = null; nw = null; bis = null; shown = 0; setAuto(false);
    set("nrExprErr", message || "");
    ["nrStatus", "nrRoot", "nrNit", "nrBit", "nrTable"].forEach((id) => set(id, id === "nrTable" ? "" : "—"));
    if (cv) {
      const { ctx, w, h } = fitCanvas(cv);
      clear(ctx, w, h);
      drawAxes(ctx, makeView(w, h, [-6, 6], [-5, 5]), { xlabel: "x", ylabel: "f(x)" });
      Lab.label(ctx, "Type any equation f(x) = 0 on the left to plot & solve", w / 2, h / 2 - 10, COLORS.muted, "center");
    }
    if (ev) {
      const { ctx, w, h } = fitCanvas(ev);
      clear(ctx, w, h);
      drawAxes(ctx, makeView(w, h, [0, 40], [-16, 2], { b: 24 }), { xStep: 5, yStep: 4, yFmt: (k) => "10" + sup(Math.round(k)), xlabel: "iteration n", noZeroY: true });
    }
    updateNewtonCalc();
  }

  function updateNewtonCalc() {
    const body = $("nrCalcBody"), tbl = $("nrCalcTableWrap");
    if (!body || !tbl) return;
    if (!F || !nw) {
      body.innerHTML = `<div class="calc-step"><div class="calc-step-label">Waiting for equation</div><div class="calc-eq">Type an equation like x^3 - 2*x - 5 or cos(x) - x and click Apply to inspect tangent steps and bisection error.</div></div>`;
      tbl.innerHTML = "";
      return;
    }
    const idx = Math.min(shown, nw.xs.length - 1);
    const xn = nw.xs[idx], fxn = F.f(xn), dfxn = F.df(xn);
    const dx = (isFinite(dfxn) && Math.abs(dfxn) > 1e-14) ? -fxn / dfxn : NaN;
    const xNext = idx + 1 < nw.xs.length ? nw.xs[idx + 1] : xn + dx;
    const en = nw.err[idx];
    const enNext = idx + 1 < nw.err.length ? nw.err[idx + 1] : NaN;
    const quadC = (isFinite(en) && isFinite(enNext) && en > 1e-12) ? enNext / (en * en) : NaN;
    const bisM = (!bis.noBracket && idx < bis.ms.length) ? bis.ms[idx] : NaN;

    body.innerHTML = `
      <div class="calc-step">
        <div class="calc-step-label">Step 1 · Active Tangent Formula (n = ${idx})</div>
        <div class="calc-eq">x${idx} = ${isFinite(xn) ? xn.toFixed(8) : "∞"}
f(x${idx}) = ${sci(fxn)},  f′(x${idx}) = ${sci(dfxn)}
Δx = −f(x${idx}) / f′(x${idx}) = ${isFinite(dx) ? sci(dx) : "undefined"}
x${idx + 1} = x${idx} + Δx = ${isFinite(xNext) ? xNext.toFixed(8) : "—"}</div>
        <div class="calc-note">Central-difference slope uses h = 10⁻⁶·max(1, |x|).</div>
      </div>
      <div class="calc-step">
        <div class="calc-step-label">Step 2 · Convergence Speed Comparison</div>
        <div class="calc-eq">Newton |e${idx}| = ${isFinite(en) ? sci(en) : "—"}
${isFinite(quadC) ? `Quadratic ratio |eₙ₊₁| / |eₙ|² ≈ ${sci(quadC)}` : "Quadratic ratio: root reached / diverging"}
Bisection @ n=${idx}: ${bis.noBracket ? "No sign-change bracket on [−20, 20]" : `m${idx} = ${isFinite(bisM) ? bisM.toFixed(6) : "—"}`}</div>
        <div class="calc-note">Click Step ▸ above to trace each tangent jump across the table below.</div>
      </div>`;

    let rows = "";
    const limit = Math.min(nw.xs.length, Math.max(shown + 1, Math.min(nw.xs.length, 10)));
    for (let i = 0; i < limit; i++) {
      const xi = nw.xs[i], fxi = F.f(xi), dfxi = F.df(xi);
      const stepDx = (isFinite(dfxi) && Math.abs(dfxi) > 1e-14) ? -fxi / dfxi : NaN;
      const xn1 = i + 1 < nw.xs.length ? nw.xs[i + 1] : NaN;
      rows += `<tr class="${i === shown ? "hl" : ""}"><td>${i}</td><td>${isFinite(xi) ? xi.toFixed(7) : "∞"}</td><td>${sci(fxi)}</td><td>${sci(dfxi)}</td><td>${isFinite(stepDx) ? sci(stepDx) : "—"}</td><td>${isFinite(xn1) ? xn1.toFixed(7) : "—"}</td></tr>`;
    }
    tbl.innerHTML = `<table class="calc-table"><thead><tr><th>n</th><th>xₙ</th><th>f(xₙ)</th><th>f′(xₙ)</th><th>Δx = −f/f′</th><th>xₙ₊₁</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function applyEquationInput(resetGuess) {
    const raw = $("nrFn") ? $("nrFn").value : "";
    lastAppliedRaw = raw;
    const parsed = compileEquation(raw);
    if (parsed.error) { clearIdleState(parsed.error); return; }
    set("nrExprErr", "");
    F = parsed.fn;
    if (resetGuess) sX0.range(F.xr[0], F.xr[1], F.x0);
    recompute();
  }

  function ensureApplied() {
    const raw = $("nrFn") ? $("nrFn").value : "";
    if (raw !== lastAppliedRaw) applyEquationInput(true);
  }

  function recompute() {
    if (!F) return;
    nw = newton(sX0.get()); bis = bisection(); shown = 0; setAuto(false);
    const msg = {
      converged: '<span class="good">Converged</span>', diverged: '<span class="bad">Diverged ✘</span>',
      "zero-derivative": '<span class="bad">f′(x) = 0 ✘</span>', "max-iter": '<span class="warn">Not converged</span>',
    };
    set("nrStatus", msg[nw.status]);
    set("nrRoot", nw.status === "converged" ? nw.root.toFixed(10) : "—");
    set("nrNit", nw.status === "converged" ? firstBelow(nw.err, TOL) : "—");
    set("nrBit", bis.noBracket ? "No bracket" : firstBelow(bis.err, TOL));
    update();
  }

  function update() {
    if (!F || !nw) return;
    let rows = "";
    for (let n = 0; n <= shown && n < nw.xs.length; n++) {
      const x = nw.xs[n], e = nw.err[n];
      const digits = nw.status === "converged" ? (e === 0 ? "15+" : String(Math.max(0, Math.floor(-Math.log10(e))))) : "—";
      rows += `<tr class="${n === shown ? "cur" : ""}"><td>${n}</td><td>${isFinite(x) ? x.toFixed(10) : "∞"}</td><td>${sci(F.f(x))}</td><td>${digits}</td></tr>`;
    }
    set("nrTable", rows);
    const wrap = $("nrTable").closest(".table-wrap");
    if (wrap) wrap.scrollTop = wrap.scrollHeight;
    updateNewtonCalc();
    render();
  }

  function drawMain() {
    const { ctx, w, h } = fitCanvas(cv);
    clear(ctx, w, h);
    const v = makeView(w, h, F.xr, F.yr);
    drawAxes(ctx, v, { xlabel: "x", ylabel: "f(x)" });
    if (F.br) {
      ctx.fillStyle = "rgba(251,191,36,0.08)";
      ctx.fillRect(v.X(F.br[0]), v.pad.t, v.X(F.br[1]) - v.X(F.br[0]), v.ph);
    }
    plotFn(ctx, v, F.f, COLORS.accent, 2.6);

    ctx.save(); Lab.clipTo(ctx, v);
    const span = F.xr[1] - F.xr[0];
    for (let i = 0; i < shown && i + 1 < nw.xs.length; i++) {
      const x = nw.xs[i], y = F.f(x), x1 = nw.xs[i + 1];
      const latest = i === shown - 1, alpha = latest ? 1 : 0.35;
      ctx.setLineDash([3, 4]); ctx.strokeStyle = `rgba(148,163,184,${alpha * 0.8})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(v.X(x), v.Y(0)); ctx.lineTo(v.X(x), v.Y(y)); ctx.stroke();

      ctx.setLineDash([]); ctx.strokeStyle = `rgba(168,85,247,${alpha})`; ctx.lineWidth = latest ? 2.2 : 1.4;
      const d = F.df(x), lo = Math.min(x, x1) - span * 0.06, hi = Math.max(x, x1) + span * 0.06;
      ctx.beginPath(); ctx.moveTo(v.X(lo), v.Y(y + d * (lo - x))); ctx.lineTo(v.X(hi), v.Y(y + d * (hi - x))); ctx.stroke();
      Lab.dot(ctx, v.X(x), v.Y(y), 4, `rgba(248,250,252,${alpha})`);
    }
    ctx.restore();

    const xc = nw.xs[Math.min(shown, nw.xs.length - 1)];
    if (isFinite(xc) && xc >= F.xr[0] && xc <= F.xr[1]) {
      Lab.dot(ctx, v.X(xc), v.Y(0), 6, COLORS.amber);
      Lab.label(ctx, "x" + String(shown).split("").map((d) => "₀₁₂₃₄₅₆₇₈₉"[d]).join(""), v.X(xc), v.Y(0) + 16, COLORS.amber, "center");
    } else {
      Lab.label(ctx, "x" + shown + " = " + sci(xc) + " is off-screen → diverging!", v.pad.l + 10, v.pad.t + 14, COLORS.red);
    }
    if (F.br) Lab.label(ctx, "bisection bracket", v.X(F.br[0]) + 4, v.pad.t + v.ph - 10, "rgba(251,191,36,0.8)");
  }

  function drawErr() {
    const { ctx, w, h } = fitCanvas(ev);
    clear(ctx, w, h);
    const v = makeView(w, h, [0, 40], [-16, 2], { b: 24 });
    drawAxes(ctx, v, { xStep: 5, yStep: 4, yFmt: (k) => "10" + sup(Math.round(k)), xlabel: "iteration n", noZeroY: true });
    const L = (e) => Math.log10(Math.max(e, 1e-16));
    ctx.save(); Lab.clipTo(ctx, v);
    ctx.setLineDash([4, 4]); ctx.strokeStyle = "rgba(34,197,94,0.55)"; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(v.pad.l, v.Y(-10)); ctx.lineTo(v.pad.l + v.pw, v.Y(-10)); ctx.stroke(); ctx.setLineDash([]);
    const series = (errs, color, upto) => {
      ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
      errs.slice(0, upto).forEach((e, i) => { const X = v.X(i), Y = v.Y(L(e)); if (i) ctx.lineTo(X, Y); else ctx.moveTo(X, Y); });
      ctx.stroke();
      errs.slice(0, upto).forEach((e, i) => Lab.dot(ctx, v.X(i), v.Y(L(e)), 2.8, color));
    };
    if (!bis.noBracket) series(bis.err, COLORS.amber, bis.err.length);
    if (nw.status === "converged") series(nw.err, COLORS.accent2, shown + 1);
    ctx.restore();
    Lab.label(ctx, "tolerance 10⁻¹⁰", v.pad.l + v.pw - 6, v.Y(-10) - 9, "rgba(34,197,94,0.9)", "right");
    if (nw.status !== "converged") Lab.label(ctx, "Newton did not converge from this x₀", v.pad.l + 10, v.pad.t + 12, COLORS.red);
  }

  function render() {
    if (F && nw) { drawMain(); drawErr(); }
    else clearIdleState($("nrExprErr") ? $("nrExprErr").textContent : "");
  }
  function stepOnce() { if (nw && shown < nw.xs.length - 1) { shown++; update(); return true; } return false; }
  function setAuto(on) { auto = on; acc = 0; const b = $("nrRun"); if (b) b.textContent = on ? "⏸ Stop" : "▶ Auto"; }

  Lab.register("newton", {
    init() {
      cv = $("nrCanvas"); ev = $("nrErr");
      sX0 = slider("nrX0", (v) => v.toFixed(2), recompute);
      sX0.range(-6, 6, 2.5);
      $("nrFn").addEventListener("keydown", (e) => { if (e.key === "Enter") applyEquationInput(true); });
      $("nrApply").addEventListener("click", () => applyEquationInput(true));
      $("nrStep").addEventListener("click", () => { ensureApplied(); setAuto(false); stepOnce(); });
      $("nrRun").addEventListener("click", () => { ensureApplied(); setAuto(!auto); });
      $("nrReset").addEventListener("click", () => { ensureApplied(); shown = 0; setAuto(false); update(); });
      cv.addEventListener("click", (e) => {
        if (!F) return;
        const r = cv.getBoundingClientRect();
        const v = makeView(r.width, r.height, F.xr, F.yr);
        sX0.set(Math.max(F.xr[0], Math.min(F.xr[1], v.invX(e.clientX - r.left))));
        recompute();
      });
      applyEquationInput(true);
    },
    render,
    frame(dt) {
      if (!auto) return;
      acc += dt;
      if (acc > 0.8) { acc = 0; if (!stepOnce()) setAuto(false); }
    },
    onHide() { setAuto(false); },
    toggle() { setAuto(!auto); },
  });
})();

/* 04 · Taylor series approximation (presets + exact Jet Arithmetic for custom typed f(x)) */
(function () {
  "use strict";
  const { $, COLORS, fitCanvas, clear, makeView, drawAxes, plotFn, slider, set, num, sci, sup, compileExpr, normalizeExpr } = Lab;

  const FACT = [1]; for (let i = 1; i <= 40; i++) FACT[i] = FACT[i - 1] * i;

  const PRESET_FUNCS = {
    sin:  { name: "sin x", f: Math.sin, coef: (n, a) => Math.sin(a + (n * Math.PI) / 2) / FACT[n], R: () => Infinity, xr: [-7, 7], yr: [-3, 3], ar: [-3, 3] },
    cos:  { name: "cos x", f: Math.cos, coef: (n, a) => Math.cos(a + (n * Math.PI) / 2) / FACT[n], R: () => Infinity, xr: [-7, 7], yr: [-3, 3], ar: [-3, 3] },
    exp:  { name: "eˣ", f: Math.exp, coef: (n, a) => Math.exp(a) / FACT[n], R: () => Infinity, xr: [-4, 4], yr: [-3, 12], ar: [-2, 2] },
    ln:   { name: "ln(1 + x)", f: (x) => (x > -1 ? Math.log1p(x) : NaN),
            coef: (n, a) => (n === 0 ? Math.log1p(a) : (n % 2 ? 1 : -1) / (n * Math.pow(1 + a, n))),
            R: (a) => 1 + a, xr: [-1.5, 4], yr: [-4, 3], ar: [-0.5, 2] },
    geom: { name: "1 / (1 − x)", f: (x) => 1 / (1 - x), coef: (n, a) => 1 / Math.pow(1 - a, n + 1),
            R: (a) => Math.abs(1 - a), xr: [-3, 3], yr: [-5, 6], ar: [-2, 0.5] },
  };

  /* ---------- Exact Forward-Mode Taylor Jet Arithmetic (order N) ---------- */
  const jetConst = (c, N) => { const j = new Array(N + 1).fill(0); j[0] = c; return j; };
  const jetVar = (a, N) => { const j = new Array(N + 1).fill(0); j[0] = a; if (N >= 1) j[1] = 1; return j; };
  const jetAdd = (u, v) => u.map((x, i) => x + v[i]);
  const jetSub = (u, v) => u.map((x, i) => x - v[i]);
  const jetNeg = (u) => u.map((x) => -x);
  const jetMul = (u, v) => {
    const N = u.length - 1, w = new Array(N + 1).fill(0);
    for (let k = 0; k <= N; k++) for (let i = 0; i <= k; i++) w[k] += u[i] * v[k - i];
    return w;
  };
  const jetDiv = (u, v) => {
    const N = u.length - 1, w = new Array(N + 1).fill(0);
    if (Math.abs(v[0]) < 1e-14) return w.fill(NaN);
    for (let k = 0; k <= N; k++) {
      let s = u[k];
      for (let i = 0; i < k; i++) s -= w[i] * v[k - i];
      w[k] = s / v[0];
    }
    return w;
  };
  const jetExp = (u) => {
    const N = u.length - 1, w = new Array(N + 1).fill(0);
    w[0] = Math.exp(u[0]);
    for (let k = 1; k <= N; k++) {
      let s = 0;
      for (let i = 1; i <= k; i++) s += i * u[i] * w[k - i];
      w[k] = s / k;
    }
    return w;
  };
  const jetLog = (u) => {
    const N = u.length - 1, w = new Array(N + 1).fill(0);
    if (u[0] <= 0) return w.fill(NaN);
    w[0] = Math.log(u[0]);
    for (let k = 1; k <= N; k++) {
      let s = k * u[k];
      for (let i = 1; i < k; i++) s -= i * w[i] * u[k - i];
      w[k] = s / (k * u[0]);
    }
    return w;
  };
  const jetSinCos = (u) => {
    const N = u.length - 1, s = new Array(N + 1).fill(0), c = new Array(N + 1).fill(0);
    s[0] = Math.sin(u[0]); c[0] = Math.cos(u[0]);
    for (let k = 1; k <= N; k++) {
      let ds = 0, dc = 0;
      for (let i = 1; i <= k; i++) {
        ds += i * u[i] * c[k - i];
        dc -= i * u[i] * s[k - i];
      }
      s[k] = ds / k; c[k] = dc / k;
    }
    return { s, c };
  };
  const jetSqrt = (u) => {
    const N = u.length - 1, w = new Array(N + 1).fill(0);
    if (u[0] <= 0) return w.fill(NaN);
    w[0] = Math.sqrt(u[0]);
    for (let k = 1; k <= N; k++) {
      let s = u[k];
      for (let i = 1; i < k; i++) s -= w[i] * w[k - i];
      w[k] = s / (2 * w[0]);
    }
    return w;
  };
  const jetPow = (u, v) => {
    const N = u.length - 1;
    // Constant exponent v = [p, 0, ...]
    if (v.slice(1).every((c) => c === 0)) {
      const p = v[0];
      if (Number.isInteger(p) && p >= 0 && p <= 30) {
        let res = jetConst(1, N);
        for (let i = 0; i < p; i++) res = jetMul(res, u);
        return res;
      }
      if (u[0] > 0) return jetExp(jetMul(jetLog(u), v));
    }
    return u[0] > 0 ? jetExp(jetMul(jetLog(u), v)) : new Array(N + 1).fill(NaN);
  };
  const jetAtan = (u) => {
    // d/dx atan(u) = u' / (1 + u^2)
    const N = u.length - 1, du = new Array(N + 1).fill(0);
    for (let k = 0; k < N; k++) du[k] = (k + 1) * u[k + 1];
    const denom = jetAdd(jetConst(1, N), jetMul(u, u));
    const q = jetDiv(du, denom);
    const w = new Array(N + 1).fill(0);
    w[0] = Math.atan(u[0]);
    for (let k = 1; k <= N; k++) w[k] = q[k - 1] / k;
    return w;
  };

  function tokenizeExpr(expr) {
    const re = /\s*([0-9]+(?:\.[0-9]+)?|\*\*|[+\-*/^(),]|[a-zA-Z_][a-zA-Z0-9_]*)/gy;
    const tokens = [];
    let idx = 0;
    while (idx < expr.length) {
      re.lastIndex = idx;
      const m = re.exec(expr);
      if (!m) return null;
      tokens.push(m[1]);
      idx = re.lastIndex;
    }
    return tokens;
  }

  function evalJet(rawNorm, a, N) {
    const tokens = tokenizeExpr(rawNorm);
    if (!tokens) return null;
    let pos = 0;
    const peek = () => tokens[pos];
    const take = () => tokens[pos++];

    function parseExpr() {
      let left = parseTerm();
      while (peek() === "+" || peek() === "-") {
        const op = take();
        const right = parseTerm();
        left = op === "+" ? jetAdd(left, right) : jetSub(left, right);
      }
      return left;
    }
    function parseTerm() {
      let left = parsePow();
      while (peek() === "*" || peek() === "/") {
        const op = take();
        const right = parsePow();
        left = op === "*" ? jetMul(left, right) : jetDiv(left, right);
      }
      return left;
    }
    function parsePow() {
      let base = parseUnary();
      if (peek() === "**" || peek() === "^") {
        take();
        const exp = parsePow();
        base = jetPow(base, exp);
      }
      return base;
    }
    function parseUnary() {
      if (peek() === "-") { take(); return jetNeg(parseUnary()); }
      if (peek() === "+") { take(); return parseUnary(); }
      return parsePrimary();
    }
    function parsePrimary() {
      const tok = peek();
      if (!tok) throw new Error("Unexpected end");
      if (tok === "(") {
        take();
        const val = parseExpr();
        if (take() !== ")") throw new Error("Missing )");
        return val;
      }
      if (/^[0-9]/.test(tok)) { take(); return jetConst(parseFloat(tok), N); }
      take();
      if (tok === "x") return jetVar(a, N);
      if (tok === "pi" || tok === "PI") return jetConst(Math.PI, N);
      if (tok === "e" || tok === "E") return jetConst(Math.E, N);
      if (peek() === "(") {
        take();
        const arg = parseExpr();
        if (take() !== ")") throw new Error("Missing )");
        const fnName = tok.toLowerCase();
        if (fnName === "sin") return jetSinCos(arg).s;
        if (fnName === "cos") return jetSinCos(arg).c;
        if (fnName === "tan") { const sc = jetSinCos(arg); return jetDiv(sc.s, sc.c); }
        if (fnName === "exp") return jetExp(arg);
        if (fnName === "log") return jetLog(arg);
        if (fnName === "sqrt") return jetSqrt(arg);
        if (fnName === "atan") return jetAtan(arg);
        if (fnName === "abs") return arg[0] >= 0 ? arg : jetNeg(arg);
        if (fnName === "sinh") return jetMul(jetSub(jetExp(arg), jetExp(jetNeg(arg))), jetConst(0.5, N));
        if (fnName === "cosh") return jetMul(jetAdd(jetExp(arg), jetExp(jetNeg(arg))), jetConst(0.5, N));
        throw new Error("Unsupported function: " + tok);
      }
      throw new Error("Unknown symbol: " + tok);
    }

    const out = parseExpr();
    if (pos !== tokens.length) throw new Error("Trailing tokens");
    return out;
  }

  function buildTaylorFunc(raw) {
    const key = raw.trim().toLowerCase().replace(/\s+/g, "");
    if (key === "sin" || key === "sin(x)") return { fn: PRESET_FUNCS.sin };
    if (key === "cos" || key === "cos(x)") return { fn: PRESET_FUNCS.cos };
    if (key === "exp" || key === "exp(x)" || key === "e^x") return { fn: PRESET_FUNCS.exp };
    if (key === "ln" || key === "ln(1+x)" || key === "log(1+x)") return { fn: PRESET_FUNCS.ln };
    if (key === "geom" || key === "1/(1-x)") return { fn: PRESET_FUNCS.geom };

    const parsed = compileExpr(raw, "x");
    if (parsed.error) return { error: parsed.error };
    const norm = normalizeExpr(raw);

    // Verify jet evaluator works at a=0 or a=0.5
    let testOk = false;
    for (const aTest of [0, 0.5, 1]) {
      try {
        const j = evalJet(norm, aTest, 4);
        if (j && j.every(isFinite)) { testOk = true; break; }
      } catch {}
    }
    if (!testOk) return { error: "Unsupported Taylor expression. Try sin(x), cos(x), exp(x), 1/(1+x^2), atan(x), or polynomials." };

    return {
      fn: {
        name: raw.trim(),
        f: parsed.f,
        coefsFor: (N, a) => {
          try {
            return evalJet(norm, a, N);
          } catch {
            return new Array(N + 1).fill(0);
          }
        },
        R: () => Infinity,
        xr: [-5, 5],
        yr: [-4, 6],
        ar: [-3, 3],
      },
    };
  }

  let fn = null, sN, sA, probe = 1, anim = false, acc = 0, cv, ev;

  const coefs = () => {
    const a = sA.get(), N = sN.get();
    if (fn.coefsFor) return fn.coefsFor(N, a);
    return Array.from({ length: N + 1 }, (_, n) => fn.coef(n, a));
  };
  const poly = (c, a) => (x) => { const u = x - a; let s = 0; for (let n = c.length - 1; n >= 0; n--) s = s * u + c[n]; return s; };

  function polyText(c, a) {
    const base = a === 0 ? "x" : `(x ${a > 0 ? "−" : "+"} ${Math.abs(a)})`;
    const parts = [];
    let shown = 0;
    for (let n = 0; n < c.length; n++) {
      if (!isFinite(c[n]) || Math.abs(c[n]) < 1e-12) continue;
      if (shown === 5) { parts.push("+ …"); break; }
      const mag = Math.abs(c[n]);
      let cs = Number(mag.toPrecision(4)).toString();
      if (mag < 1e-3) cs = mag.toExponential(2);
      const v = n === 0 ? "" : base + (n > 1 ? sup(n) : "");
      const term = n === 0 ? cs : (cs === "1" ? "" : cs + "·") + v;
      parts.push((parts.length ? (c[n] < 0 ? "− " : "+ ") : c[n] < 0 ? "−" : "") + term);
      shown++;
    }
    return `P${String(c.length - 1).split("").map((d) => "₀₁₂₃₄₅₆₇₈₉"[d]).join("")}(x) = ${parts.join(" ") || "0"}`;
  }

  function applyFnInput() {
    const raw = $("tyFn") ? $("tyFn").value : "";
    if (!raw.trim()) {
      fn = null;
      set("tyExprErr", "Type a function f(x) above (e.g. sin(x), exp(x), ln(1+x), 1/(1+x^2)) and click Apply.");
      set("tyPoly", "Awaiting function expression…");
      ["tyX", "tyR", "tyF", "tyP", "tyE"].forEach((id) => set(id, "—"));
      updateTaylorCalc(0, [], Infinity, NaN, NaN, NaN, false);
      renderIdle();
      return;
    }
    const built = buildTaylorFunc(raw);
    if (built.error) {
      set("tyExprErr", built.error);
      return;
    }
    set("tyExprErr", "");
    fn = built.fn;
    const a = Math.max(fn.ar[0], Math.min(fn.ar[1], sA.get()));
    sA.range(fn.ar[0], fn.ar[1], a);
    probe = Math.min(fn.xr[1] - 0.5, a + 1.5);
    update();
  }

  function updateTaylorCalc(a, c, R, fx, px, err, outside) {
    const body = $("tyCalcBody"), tbl = $("tyCalcTableWrap");
    if (!body || !tbl) return;
    if (!fn) {
      body.innerHTML = `<div class="calc-step"><div class="calc-step-label">Waiting for f(x)</div><div class="calc-eq">Type a function f(x) like sin(x), exp(x), ln(1+x), or 1/(1+x^2) and click Apply to inspect forward-mode Taylor Jet derivatives.</div></div>`;
      tbl.innerHTML = "";
      return;
    }
    const u = probe - a;
    body.innerHTML = `
      <div class="calc-step">
        <div class="calc-step-label">Step 1 · Expansion Setup &amp; Interval Check</div>
        <div class="calc-eq">Centre a = ${a.toFixed(2)}, Degree n = ${c.length - 1}
Probe u = x − a = ${probe.toFixed(3)} − ${a.toFixed(2)} = ${u.toFixed(4)}
Radius R = ${isFinite(R) ? R.toFixed(3) : "∞"} → |x − a| = ${Math.abs(u).toFixed(3)} ${outside ? "> R (DIVERGING!)" : "≤ R (safe)"}</div>
        <div class="calc-note">Pₙ(x) = Σ [f⁽ᵏ⁾(a) / k!] · (x − a)ᵏ for k = 0 … ${c.length - 1}.</div>
      </div>
      <div class="calc-step">
        <div class="calc-step-label">Step 2 · Exact vs Polynomial at x = ${probe.toFixed(3)}</div>
        <div class="calc-eq">f(${probe.toFixed(3)}) = ${isFinite(fx) ? fx.toFixed(6) : "NaN"}
Pₙ(${probe.toFixed(3)}) = ${isFinite(px) ? px.toFixed(6) : "NaN"}
Residual |f − Pₙ| = ${isFinite(err) ? sci(err) : "—"}</div>
        <div class="calc-note">Hover across the canvas above to watch every term value update in real time.</div>
      </div>`;

    let running = 0, powU = 1, rows = "";
    for (let k = 0; k < c.length; k++) {
      const ck = c[k];
      const fk = k < FACT.length ? ck * FACT[k] : NaN;
      const term = isFinite(ck) ? ck * powU : NaN;
      if (isFinite(term)) running += term;
      rows += `<tr><td>${k}</td><td>${isFinite(fk) ? fk.toFixed(4) : "—"}</td><td>${isFinite(ck) ? sci(ck) : "—"}</td><td>${sci(powU)}</td><td>${isFinite(term) ? sci(term) : "—"}</td><td>${isFinite(running) ? running.toFixed(6) : "—"}</td></tr>`;
      powU *= u;
    }
    tbl.innerHTML = `<table class="calc-table"><thead><tr><th>k</th><th>f⁽ᵏ⁾(a)</th><th>cₖ = f⁽ᵏ⁾(a)/k!</th><th>(x−a)ᵏ</th><th>Term cₖ(x−a)ᵏ</th><th>Partial Sum Pₖ(x)</th></tr></thead><tbody>${rows}</tbody></table>`;
  }

  function update() {
    if (!fn) { renderIdle(); return; }
    const a = sA.get(), c = coefs(), P = poly(c, a);
    set("tyPoly", polyText(c, a) + `<small>Expanded about a = ${a} · ${fn.name}</small>`);
    const R = fn.R(a);
    set("tyR", isFinite(R) ? num(R, 2) : "∞ (or analytical)");
    const fx = fn.f(probe), px = P(probe), err = Math.abs(fx - px);
    set("tyX", num(probe, 3));
    set("tyF", num(fx, 5));
    set("tyP", num(px, 5));
    const outside = isFinite(R) && Math.abs(probe - a) > R;
    set("tyE", `<span class="${err < 1e-3 ? "good" : err > 0.5 ? "bad" : "warn"}">${sci(err)}</span>` +
      (outside ? ' <span class="bad" style="font-size:0.8rem">— outside radius of convergence</span>' : ""));
    updateTaylorCalc(a, c, R, fx, px, err, outside);
    render();
  }

  function renderIdle() {
    if (cv) {
      const { ctx, w, h } = fitCanvas(cv);
      clear(ctx, w, h);
      drawAxes(ctx, makeView(w, h, [-6, 6], [-4, 4]), { xlabel: "x" });
      Lab.label(ctx, "Type any function f(x) on the left to compute Taylor polynomials", w / 2, h / 2 - 12, COLORS.muted, "center");
    }
    if (ev) {
      const { ctx, w, h } = fitCanvas(ev);
      clear(ctx, w, h);
      drawAxes(ctx, makeView(w, h, [-6, 6], [-16, 4], { b: 24 }), { yStep: 4, yFmt: (k) => "10" + sup(Math.round(k)), noZeroY: true });
    }
  }

  function drawMain() {
    if (!fn) { renderIdle(); return; }
    const a = sA.get(), c = coefs(), P = poly(c, a), R = fn.R(a);
    const { ctx, w, h } = fitCanvas(cv);
    clear(ctx, w, h);
    const v = makeView(w, h, fn.xr, fn.yr);
    if (isFinite(R)) {
      const x1 = Math.max(v.pad.l, v.X(a - R)), x2 = Math.min(v.pad.l + v.pw, v.X(a + R));
      ctx.fillStyle = "rgba(34,197,94,0.09)"; ctx.fillRect(x1, v.pad.t, x2 - x1, v.ph);
      Lab.label(ctx, "converges for |x − a| < R", x1 + 6, v.pad.t + 12, "rgba(34,197,94,0.9)");
    }
    drawAxes(ctx, v, { xlabel: "x" });
    ctx.save(); Lab.clipTo(ctx, v);
    ctx.strokeStyle = "rgba(248,113,113,0.16)"; ctx.lineWidth = 1;
    for (let px = v.pad.l; px <= v.pad.l + v.pw; px += 2) {
      const x = v.invX(px), fy = fn.f(x), py = P(x);
      if (!isFinite(fy) || !isFinite(py)) continue;
      const y1 = Math.max(-10, Math.min(h + 10, v.Y(fy))), y2 = Math.max(-10, Math.min(h + 10, v.Y(py)));
      ctx.beginPath(); ctx.moveTo(px, y1); ctx.lineTo(px, y2); ctx.stroke();
    }
    ctx.restore();
    plotFn(ctx, v, fn.f, COLORS.accent, 2.6);
    plotFn(ctx, v, P, COLORS.accent2, 2.2);
    const fa = fn.f(a);
    if (isFinite(fa)) { Lab.dot(ctx, v.X(a), v.Y(fa), 5, COLORS.amber); Lab.label(ctx, "a", v.X(a) + 7, v.Y(fa) + 12, COLORS.amber); }
    const px = v.X(probe);
    ctx.save(); ctx.setLineDash([3, 4]); ctx.strokeStyle = "rgba(248,250,252,0.35)";
    ctx.beginPath(); ctx.moveTo(px, v.pad.t); ctx.lineTo(px, v.pad.t + v.ph); ctx.stroke(); ctx.restore();
    [[fn.f(probe), COLORS.accent], [P(probe), COLORS.accent2]].forEach(([y, col]) => {
      if (isFinite(y) && y > fn.yr[0] && y < fn.yr[1]) Lab.dot(ctx, px, v.Y(y), 4.5, col);
    });
  }

  function drawErr() {
    if (!fn) return;
    const a = sA.get(), P = poly(coefs(), a);
    const { ctx, w, h } = fitCanvas(ev);
    clear(ctx, w, h);
    const v = makeView(w, h, fn.xr, [-16, 4], { b: 24 });
    drawAxes(ctx, v, { yStep: 4, yFmt: (k) => "10" + sup(Math.round(k)), noZeroY: true });
    plotFn(ctx, v, (x) => { const e = Math.abs(fn.f(x) - P(x)); return isFinite(e) ? Math.log10(Math.max(e, 1e-16)) : NaN; }, COLORS.red, 1.8);
    ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = "rgba(34,197,94,0.6)";
    const y = v.Y(-3); ctx.beginPath(); ctx.moveTo(v.pad.l, y); ctx.lineTo(v.pad.l + v.pw, y); ctx.stroke(); ctx.restore();
    Lab.label(ctx, "error < 0.001", v.pad.l + 6, y - 9, "rgba(34,197,94,0.9)");
  }

  function render() { drawMain(); drawErr(); }
  function setAnim(on) { anim = on; acc = 0; $("tyPlay").textContent = on ? "⏸ Stop" : "▶ Animate degree"; }

  Lab.register("taylor", {
    init() {
      cv = $("tyCanvas"); ev = $("tyErr");
      sN = slider("tyN", null, update);
      sA = slider("tyA", (v) => v.toFixed(2), update);
      $("tyFn").addEventListener("keydown", (e) => { if (e.key === "Enter") applyFnInput(); });
      $("tyApply").addEventListener("click", applyFnInput);
      $("tyPlay").addEventListener("click", () => setAnim(!anim));
      cv.addEventListener("mousemove", (e) => {
        if (!fn) return;
        const r = cv.getBoundingClientRect();
        const v = makeView(r.width, r.height, fn.xr, fn.yr);
        probe = Math.max(fn.xr[0], Math.min(fn.xr[1], v.invX(e.clientX - r.left)));
        update();
      });
      applyFnInput();
    },
    render,
    frame(dt) {
      if (!anim || !fn) return;
      acc += dt;
      if (acc > 0.65) { acc = 0; sN.set((sN.get() + 1) % (+sN.el.max + 1)); update(); }
    },
    onHide() { setAnim(false); },
    toggle() { setAnim(!anim); },
  });
})();

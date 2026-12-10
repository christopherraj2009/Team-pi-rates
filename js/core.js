/* π-Rates Math Lab — shared helpers: navigation, animation loop, canvas plotting */
(function (global) {
  "use strict";

  const COLORS = {
    accent: "#38bdf8", accent2: "#a855f7", green: "#22c55e", red: "#f87171", amber: "#fbbf24",
    text: "#f8fafc", muted: "#94a3b8", bg: "#0b1324",
    grid: "rgba(148,163,184,0.10)", axis: "rgba(148,163,184,0.55)",
  };
  const ORDER = ["home", "fourier", "vibration", "montecarlo", "taylor", "newton", "quiz"];
  const modules = {};
  let active = null;
  let lastT = performance.now();

  const $ = (id) => document.getElementById(id);

  function register(id, mod) { modules[id] = mod; }

  /* ---------- Navigation ---------- */
  function openDrawer() { $("drawer").classList.add("open"); $("backdrop").classList.add("open"); }
  function closeDrawer() { $("drawer").classList.remove("open"); $("backdrop").classList.remove("open"); }

  function show(id) {
    if (!$(id) || !$(id).classList.contains("unit-section")) id = "home";
    const prev = modules[active];
    if (prev && prev.onHide) prev.onHide();
    active = id;
    document.querySelectorAll(".unit-section").forEach((s) => s.classList.toggle("active", s.id === id));
    document.querySelectorAll(".nav-btn[data-target]").forEach((b) => b.classList.toggle("active", b.dataset.target === id));
    $("currentTab").textContent = $(id).dataset.title || "";
    closeDrawer();
    if (location.hash !== "#" + id) history.replaceState(null, "", "#" + id);
    const m = modules[id];
    if (m) {
      try {
        if (!m._ready) { if (m.init) m.init(); m._ready = true; }
        if (m.render) m.render();
      } catch (e) { console.error("Module '" + id + "' failed:", e); }
    }
    window.scrollTo(0, 0);
  }

  function loop(now) {
    const dt = Math.min(0.05, (now - lastT) / 1000);
    lastT = now;
    const m = modules[active];
    if (m && m._ready && m.frame) {
      try { m.frame(dt); } catch (e) { console.error(e); }
    }
    requestAnimationFrame(loop);
  }

  /* ---------- Canvas ---------- */
  // Sizes the backing store to CSS width × aspect at device pixel ratio for crisp lines.
  function fitCanvas(canvas) {
    const aspect = parseFloat(canvas.dataset.aspect || "0.6");
    const w = Math.max(200, canvas.clientWidth || canvas.parentElement.clientWidth);
    const h = Math.round(w * aspect);
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.height = h + "px";
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function clear(ctx, w, h) { ctx.fillStyle = COLORS.bg; ctx.fillRect(0, 0, w, h); }

  function makeView(w, h, xr, yr, pad) {
    pad = Object.assign({ l: 48, r: 14, t: 14, b: 30 }, pad || {});
    const pw = w - pad.l - pad.r, ph = h - pad.t - pad.b;
    return {
      w, h, xr, yr, pad, pw, ph,
      X: (x) => pad.l + ((x - xr[0]) / (xr[1] - xr[0])) * pw,
      Y: (y) => pad.t + ((yr[1] - y) / (yr[1] - yr[0])) * ph,
      invX: (px) => xr[0] + ((px - pad.l) / pw) * (xr[1] - xr[0]),
    };
  }

  function niceStep(range, target) {
    const raw = range / (target || 8);
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    const n = raw / p;
    return (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * p;
  }

  function fmtTick(v, step) {
    if (Math.abs(v) < step * 1e-6) return "0";
    const d = Math.max(0, -Math.floor(Math.log10(step) + 1e-9));
    return v.toFixed(Math.min(d, 6));
  }

  function drawAxes(ctx, v, opt) {
    opt = opt || {};
    const sx = opt.xStep || niceStep(v.xr[1] - v.xr[0], opt.xTicks || 8);
    const sy = opt.yStep || niceStep(v.yr[1] - v.yr[0], opt.yTicks || 6);
    const xf = opt.xFmt || ((x) => fmtTick(x, sx));
    const yf = opt.yFmt || ((y) => fmtTick(y, sy));
    ctx.save();
    ctx.font = "11px Inter, system-ui, sans-serif";
    ctx.lineWidth = 1;
    ctx.fillStyle = COLORS.muted;
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    for (let i = Math.ceil(v.xr[0] / sx - 1e-9); i * sx <= v.xr[1] + 1e-9; i++) {
      const px = Math.round(v.X(i * sx)) + 0.5;
      ctx.strokeStyle = COLORS.grid;
      ctx.beginPath(); ctx.moveTo(px, v.pad.t); ctx.lineTo(px, v.pad.t + v.ph); ctx.stroke();
      ctx.fillText(xf(i * sx), px, v.pad.t + v.ph + 5);
    }
    ctx.textAlign = "right"; ctx.textBaseline = "middle";
    for (let i = Math.ceil(v.yr[0] / sy - 1e-9); i * sy <= v.yr[1] + 1e-9; i++) {
      const py = Math.round(v.Y(i * sy)) + 0.5;
      ctx.strokeStyle = COLORS.grid;
      ctx.beginPath(); ctx.moveTo(v.pad.l, py); ctx.lineTo(v.pad.l + v.pw, py); ctx.stroke();
      ctx.fillText(yf(i * sy), v.pad.l - 6, py);
    }
    ctx.strokeStyle = COLORS.axis;
    if (v.yr[0] <= 0 && v.yr[1] >= 0 && !opt.noZeroY) {
      const py = Math.round(v.Y(0)) + 0.5;
      ctx.beginPath(); ctx.moveTo(v.pad.l, py); ctx.lineTo(v.pad.l + v.pw, py); ctx.stroke();
    }
    if (v.xr[0] <= 0 && v.xr[1] >= 0 && !opt.noZeroX) {
      const px = Math.round(v.X(0)) + 0.5;
      ctx.beginPath(); ctx.moveTo(px, v.pad.t); ctx.lineTo(px, v.pad.t + v.ph); ctx.stroke();
    }
    ctx.strokeRect(v.pad.l + 0.5, v.pad.t + 0.5, v.pw, v.ph);
    if (opt.xlabel) {
      ctx.textAlign = "right"; ctx.textBaseline = "bottom"; ctx.fillStyle = COLORS.muted;
      ctx.fillText(opt.xlabel, v.pad.l + v.pw - 4, v.pad.t + v.ph - 4);
    }
    if (opt.ylabel) {
      ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillStyle = COLORS.muted;
      ctx.fillText(opt.ylabel, v.pad.l + 6, v.pad.t + 5);
    }
    ctx.restore();
  }

  function clipTo(ctx, v) { ctx.beginPath(); ctx.rect(v.pad.l, v.pad.t, v.pw, v.ph); ctx.clip(); }

  // Plots y = f(x) one sample per pixel; breaks the line at NaN and vertical asymptotes.
  function plotFn(ctx, v, f, color, lw, dash) {
    ctx.save(); clipTo(ctx, v);
    ctx.strokeStyle = color; ctx.lineWidth = lw || 2; ctx.lineJoin = "round";
    if (dash) ctx.setLineDash(dash);
    ctx.beginPath();
    let pen = false, prev = 0;
    const lim = v.h * 3;
    for (let i = 0; i <= Math.ceil(v.pw); i++) {
      const px = v.pad.l + i;
      const y = f(v.invX(px));
      if (!isFinite(y)) { pen = false; continue; }
      const py = Math.max(-lim, Math.min(v.h + lim, v.Y(y)));
      if (pen && Math.abs(py - prev) > v.h * 1.5) pen = false;
      if (pen) ctx.lineTo(px, py); else { ctx.moveTo(px, py); pen = true; }
      prev = py;
    }
    ctx.stroke(); ctx.restore();
  }

  function dot(ctx, x, y, r, color) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill();
  }

  function label(ctx, text, x, y, color, align) {
    ctx.save();
    ctx.font = "600 12px Inter, system-ui, sans-serif";
    ctx.fillStyle = color || COLORS.text; ctx.textAlign = align || "left"; ctx.textBaseline = "middle";
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  /* ---------- Expression Parser ---------- */
  function normalizeExpr(raw) {
    let s = (raw || "").trim();
    if (!s) return "";
    s = s
      .replace(/−/g, "-")
      .replace(/×/g, "*")
      .replace(/÷/g, "/")
      .replace(/²/g, "^2")
      .replace(/³/g, "^3")
      .replace(/tan\s*\^?\s*-1|tan⁻¹|arctan/gi, "atan")
      .replace(/sin\s*\^?\s*-1|sin⁻¹|arcsin/gi, "asin")
      .replace(/cos\s*\^?\s*-1|cos⁻¹|arccos/gi, "acos")
      .replace(/\bln\s*\(/gi, "log(")
      .replace(/\bln\s+([a-zA-Z0-9_(])/gi, "log($1)");

    if (s.includes("=")) {
      const parts = s.split("=");
      if (parts.length === 2) {
        const lhs = parts[0].trim();
        const rhs = parts[1].trim();
        s = rhs === "0" || rhs === "" ? lhs : `(${lhs}) - (${rhs})`;
      }
    }

    s = s.replace(/\b(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|exp|log|sqrt|abs|sign)\s+([a-zA-Z0-9_.]+)/gi, "$1($2)");

    s = s
      .replace(/(?<![a-zA-Z])(\d)\s*([a-zA-Z(])/g, "$1*$2")
      .replace(/([a-zA-Z0-9_)])\s*\(/g, (m, prev) => {
        if (/^(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|exp|log|sqrt|abs|sign)$/i.test(prev)) return m;
        return prev + "*(";
      })
      .replace(/\)\s*([a-zA-Z0-9_])/g, ")*$1");

    return s.replace(/\^/g, "**");
  }

  function compileExpr(raw, varName) {
    const v = varName || "x";
    const jsExpr = normalizeExpr(raw);
    if (!jsExpr) return { error: "Type a mathematical expression above and click Apply." };
    try {
      const fn = Function(
        v,
        "with (Math) { const e = E; const pi = PI; const sign = Math.sign; return (" + jsExpr + "); }"
      );
      const testVal = fn(0.75);
      if (typeof testVal !== "number") return { error: "Expression must evaluate to a number." };
      const f = (val) => {
        try {
          const r = fn(val);
          return typeof r === "number" && isFinite(r) ? r : NaN;
        } catch {
          return NaN;
        }
      };
      return { f, jsExpr };
    } catch {
      return { error: "Invalid expression syntax." };
    }
  }

  /* ---------- UI ---------- */
  function slider(id, fmt, onInput) {
    const el = $(id), out = $(id + "-val");
    let numIn = null, unitSpan = null;

    if (out) {
      out.innerHTML = "";
      numIn = document.createElement("input");
      numIn.type = "number";
      numIn.className = "val-input";
      numIn.min = el.min;
      numIn.max = el.max;
      numIn.step = el.step || "any";
      numIn.setAttribute("aria-label", id + " value");
      unitSpan = document.createElement("span");
      unitSpan.style.fontSize = "0.78rem";
      unitSpan.style.color = COLORS.muted;
      out.appendChild(numIn);
      out.appendChild(unitSpan);
    }

    const extractUnit = (formatted) => {
      if (!formatted) return "";
      const m = String(formatted).match(/^[-−+]?\d+(?:\.\d+)?(.*)$/);
      return m ? m[1] : "";
    };

    const upd = (skipNum) => {
      const v = +el.value;
      const formatted = fmt ? fmt(v) : String(el.value);
      if (numIn && !skipNum) numIn.value = el.value;
      if (unitSpan) {
        if (id === "mcRate") unitSpan.textContent = " → " + formatted + "/fr";
        else unitSpan.textContent = extractUnit(formatted);
      }
    };

    el.addEventListener("input", () => { upd(false); if (onInput) onInput(+el.value); });

    if (numIn) {
      numIn.addEventListener("input", () => {
        const parsed = parseFloat(numIn.value);
        if (!isFinite(parsed)) return;
        const min = el.min !== "" ? +el.min : -Infinity;
        const max = el.max !== "" ? +el.max : Infinity;
        if (parsed >= min && parsed <= max) {
          el.value = parsed;
          upd(true);
          if (onInput) onInput(+el.value);
        }
      });
      const commit = () => {
        let parsed = parseFloat(numIn.value);
        if (!isFinite(parsed)) parsed = +el.value;
        const min = el.min !== "" ? +el.min : -Infinity;
        const max = el.max !== "" ? +el.max : Infinity;
        parsed = Math.max(min, Math.min(max, parsed));
        el.value = parsed;
        upd(false);
        if (onInput) onInput(+el.value);
      };
      numIn.addEventListener("change", commit);
      numIn.addEventListener("keydown", (e) => { if (e.key === "Enter") commit(); });
    }

    upd(false);
    return {
      el,
      get: () => +el.value,
      set: (val) => { el.value = val; upd(false); },
      range: (min, max, val) => {
        el.min = min; el.max = max;
        if (numIn) { numIn.min = min; numIn.max = max; }
        if (val !== undefined) el.value = val;
        upd(false);
      },
    };
  }

  function set(id, html) { const el = $(id); if (el) el.innerHTML = html; }

  function num(x, d) {
    if (!isFinite(x)) return "—";
    return x.toFixed(d === undefined ? 3 : d);
  }

  const SUP = { "-": "⁻", 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
  const sup = (n) => String(n).split("").map((c) => SUP[c] || c).join("");
  const sci = (x) => {
    if (x === 0) return "0";
    if (!isFinite(x)) return "—";
    const e = Math.floor(Math.log10(Math.abs(x)));
    if (e >= -3 && e < 4) return x.toPrecision(4);
    return (x / Math.pow(10, e)).toFixed(2) + "×10" + sup(e);
  };

  function toggleFullscreen() {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
    else document.exitFullscreen();
  }

  function boot() {
    document.querySelectorAll("[data-target]").forEach((b) => b.addEventListener("click", () => show(b.dataset.target)));
    $("menuBtn").addEventListener("click", openDrawer);
    $("closeDrawer").addEventListener("click", closeDrawer);
    $("backdrop").addEventListener("click", closeDrawer);
    $("fullscreenBtn").addEventListener("click", toggleFullscreen);

    document.addEventListener("keydown", (e) => {
      const tag = (e.target.tagName || "").toLowerCase();
      if (tag === "input" && e.target.type !== "range") return;
      if (tag === "select" || tag === "textarea" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Escape") closeDrawer();
      else if (/^[0-6]$/.test(e.key)) show(ORDER[+e.key]);
      else if (e.key === " " && modules[active] && modules[active].toggle) {
        e.preventDefault(); modules[active].toggle();
      }
    });

    let rt;
    window.addEventListener("resize", () => {
      clearTimeout(rt);
      rt = setTimeout(() => { const m = modules[active]; if (m && m._ready && m.render) m.render(); }, 80);
    });

    show(location.hash.slice(1) || "home");
    requestAnimationFrame(loop);
  }

  document.addEventListener("DOMContentLoaded", boot);

  global.Lab = {
    COLORS, $, register, show, fitCanvas, clear, makeView, niceStep, drawAxes, clipTo,
    plotFn, dot, label, slider, set, num, sci, sup, normalizeExpr, compileExpr,
  };
})(window);

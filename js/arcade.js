/* π-Rates Math Lab — Crazy Interactive Topic Arcade (Modules 01–05) */
(function () {
  "use strict";

  const { $, COLORS, fitCanvas, clear, makeView, drawAxes, plotFn, dot, slider, show } = window.Lab;
  const STORE_KEY = "pirates_arcade_v1";

  const defaultState = () => ({
    xp: 0,
    streak: 0,
    sfx: true,
    badges: { fourier: false, vibration: false, montecarlo: false, taylor: false, newton: false },
  });

  let state = defaultState();
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
    if (saved && typeof saved === "object") {
      state = {
        xp: Number(saved.xp) || 0,
        streak: Number(saved.streak) || 0,
        sfx: saved.sfx !== false,
        badges: Object.assign(defaultState().badges, saved.badges || {}),
      };
    }
  } catch {}

  function persist() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch {}
  }

  /* ---------- WebAudio Synth SFX ---------- */
  let audioCtx = null;
  function getAudio() {
    if (!state.sfx) return null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      return audioCtx;
    } catch { return null; }
  }

  function beep(freq, dur, type, gain) {
    const ctx = getAudio();
    if (!ctx) return;
    try {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type || "triangle";
      osc.frequency.value = freq;
      g.gain.setValueAtTime(gain || 0.08, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(g); g.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {}
  }

  function playWinFanfare() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      setTimeout(() => beep(f, 0.14, "sine", 0.09), idx * 75);
    });
  }

  /* ---------- Global Arcade HUD ---------- */
  function rankForXp(xp) {
    if (xp >= 350) return "👑 Rank: π-Rate Legend";
    if (xp >= 200) return "⚡ Rank: Signal Corsair";
    if (xp >= 100) return "🧭 Rank: Math Navigator";
    return "⚓ Rank: Deck Cadet";
  }

  function renderHud() {
    const xpEl = $("arcXpVal"), stEl = $("arcStreakVal"), rkEl = $("arcRankPill"), sfxBtn = $("arcSfxBtn");
    if (xpEl) xpEl.textContent = String(state.xp);
    if (stEl) stEl.textContent = String(state.streak);
    if (rkEl) rkEl.textContent = rankForXp(state.xp);
    if (sfxBtn) sfxBtn.textContent = state.sfx ? "🔊 SFX On" : "🔇 SFX Muted";
    Object.keys(state.badges).forEach((k) => {
      const chip = $("arcBadge-" + k);
      if (chip) chip.classList.toggle("earned", !!state.badges[k]);
    });
  }

  function awardXP(amount, badgeKey, boxId) {
    state.xp += amount;
    state.streak += 1;
    if (badgeKey) state.badges[badgeKey] = true;
    persist();
    renderHud();
    playWinFanfare();
    const box = $(boxId);
    if (box) {
      box.classList.remove("arcade-pulse");
      void box.offsetWidth;
      box.classList.add("arcade-pulse");
    }
  }

  function recordMiss() {
    state.streak = 0;
    persist();
    renderHud();
    beep(170, 0.22, "sawtooth", 0.08);
  }

  function setBanner(id, text, kind) {
    const el = $(id);
    if (!el) return;
    el.textContent = text;
    el.classList.remove("win", "fail");
    if (kind) el.classList.add(kind);
  }

  function isSecActive(id) {
    const el = $(id);
    return !!(el && el.classList.contains("active"));
  }

  /* =====================================================================
     GAME 01: HARMONIC LASER SYNTH (FOURIER)
     ===================================================================== */
  const FOURIER_ROUNDS = [
    { name: "Dual-Harmonic Pulse", target: [1.2, 0.4, 0.0, 0.0] },
    { name: "Classic Square Edge", target: [1.3, 0.4, 0.3, 0.2] },
    { name: "Soft Triangle Crest", target: [0.8, -0.1, 0.0, 0.0] },
    { name: "Inverted Boss Beat", target: [1.0, -0.5, 0.3, -0.2] },
  ];
  let fourIdx = 0;
  let fourWonRound = false;
  let fourPhase = 0;
  let fourSparks = [];
  let fourSliders = null;

  function evalOddHarmonics(c, t) {
    return c[0] * Math.sin(t) + c[1] * Math.sin(3 * t) + c[2] * Math.sin(5 * t) + c[3] * Math.sin(7 * t);
  }

  function getFourCoeffs() {
    return fourSliders ? fourSliders.map((s) => s.get()) : [1, 0, 0, 0];
  }

  function computeFourMatch() {
    const tgt = FOURIER_ROUNDS[fourIdx].target;
    const usr = getFourCoeffs();
    let err2 = 0, tgt2 = 0;
    const N = 160;
    for (let i = 0; i < N; i++) {
      const t = (i / N) * Math.PI * 2;
      const yt = evalOddHarmonics(tgt, t);
      const yu = evalOddHarmonics(usr, t);
      err2 += (yt - yu) * (yt - yu);
      tgt2 += yt * yt;
    }
    const rmsE = Math.sqrt(err2 / N);
    const rmsT = Math.sqrt(tgt2 / N) + 0.01;
    return Math.max(0, Math.min(100, Math.round((1 - rmsE / rmsT) * 100)));
  }

  function updateFourUi() {
    const pct = computeFourMatch();
    const roundEl = $("arcFourRound"), pctEl = $("arcFourPct"), meter = $("arcFourMeter");
    if (roundEl) roundEl.textContent = `${fourIdx + 1} / ${FOURIER_ROUNDS.length} (${FOURIER_ROUNDS[fourIdx].name})`;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (meter) meter.style.width = `${pct}%`;
    if (pct >= 92 && !fourWonRound) {
      fourWonRound = true;
      for (let i = 0; i < 24; i++) {
        fourSparks.push({ x: Math.random(), y: 0.25 + Math.random() * 0.5, vx: (Math.random() - 0.5) * 0.6, vy: (Math.random() - 0.5) * 0.6, life: 1 });
      }
      awardXP(50, "fourier", "arcFourierBox");
      setBanner("arcFourStatus", `🎉 HARMONIC LOCK (${pct}%)! +50 XP earned. Target = [${FOURIER_ROUNDS[fourIdx].target.join(", ")}]. Hit Next Mystery Wave!`, "win");
    } else if (!fourWonRound) {
      setBanner("arcFourStatus", pct >= 75
        ? `🔥 Getting close (${pct}%)! Fine-tune the higher odd harmonics (b₃, b₅, b₇) to reach 92%.`
        : "Dial harmonics b₁..b₇ until your cyan wave locks onto the neon pink mystery signal (≥ 92%)!", "");
    }
  }

  function drawFourierGame(dt) {
    const canvas = $("arcFourCanvas");
    if (!canvas) return;
    fourPhase += dt * 2.1;
    const { ctx, w, h } = fitCanvas(canvas);
    clear(ctx, w, h);
    const v = makeView(w, h, [0, Math.PI * 2], [-2.2, 2.2], { l: 38, r: 12, t: 14, b: 22 });
    drawAxes(ctx, v, { xTicks: 4, yTicks: 4, xFmt: (x) => (x / Math.PI).toFixed(1) + "π" });

    const tgt = FOURIER_ROUNDS[fourIdx].target;
    const usr = getFourCoeffs();
    plotFn(ctx, v, (x) => evalOddHarmonics(tgt, x + fourPhase * 0.45), "#ec4899", 2.5, [6, 5]);
    plotFn(ctx, v, (x) => evalOddHarmonics(usr, x + fourPhase * 0.45), COLORS.accent, 3);

    fourSparks = fourSparks.filter((p) => p.life > 0);
    fourSparks.forEach((p) => {
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt * 1.4;
      ctx.globalAlpha = Math.max(0, p.life);
      dot(ctx, p.x * w, p.y * h, 3.5, COLORS.green);
    });
    ctx.globalAlpha = 1;
  }

  function playFourierCompareAudio() {
    const ctx = getAudio();
    if (!ctx) return;
    const playChord = (coeffs, offsetSec) => {
      const now = ctx.currentTime + offsetSec;
      [1, 3, 5, 7].forEach((n, idx) => {
        const amp = Math.abs(coeffs[idx]);
        if (amp < 0.05) return;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "sine";
        o.frequency.value = 180 * n;
        g.gain.setValueAtTime(Math.min(0.12, amp * 0.08), now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        o.connect(g); g.connect(ctx.destination);
        o.start(now); o.stop(now + 0.46);
      });
    };
    playChord(FOURIER_ROUNDS[fourIdx].target, 0);
    playChord(getFourCoeffs(), 0.55);
  }

  /* =====================================================================
     GAME 02: SEISMIC TOWER SURVIVOR (VIBRATION)
     ===================================================================== */
  const vibState = { running: false, won: false, lost: false, x: 0, v: 0, t: 0, timeLeft: 12, hp: 100, wQuake: 3.5, history: [] };
  let vibSliders = null;

  function resetVibGame() {
    vibState.running = false; vibState.won = false; vibState.lost = false;
    vibState.x = 0.05; vibState.v = 0; vibState.t = 0; vibState.timeLeft = 12; vibState.hp = 100;
    vibState.wQuake = 3.5; vibState.history = [];
    updateVibReadouts();
    setBanner("arcVibStatus", "Hit Trigger Quake! When seismic ω approaches your natural frequency ωₙ = √k, detune k fast or add damping c!", "");
  }

  function updateVibReadouts() {
    const k = vibSliders ? vibSliders.k.get() : 25;
    const wn = Math.sqrt(k);
    if ($("arcVibHp")) $("arcVibHp").textContent = `${Math.max(0, Math.round(vibState.hp))}%`;
    if ($("arcVibTime")) $("arcVibTime").textContent = `${Math.max(0, vibState.timeLeft).toFixed(1)}s`;
    if ($("arcVibFreqStat")) $("arcVibFreqStat").textContent = `${vibState.wQuake.toFixed(1)} vs ${wn.toFixed(1)}`;
    if ($("arcVibSway")) $("arcVibSway").textContent = Math.abs(vibState.x).toFixed(2);
  }

  function stepVibGame(dt) {
    const k = vibSliders ? vibSliders.k.get() : 25;
    const c = vibSliders ? vibSliders.c.get() : 2;
    if (vibState.running) {
      vibState.t += dt;
      vibState.timeLeft -= dt;
      vibState.wQuake = 4.6 + 2.6 * Math.sin(vibState.t * 0.95) + 0.8 * Math.cos(vibState.t * 2.1);

      const subSteps = 4;
      const h = dt / subSteps;
      const F0 = 18;
      for (let i = 0; i < subSteps; i++) {
        const tt = vibState.t + i * h;
        const accel = (xx, vv, time) => F0 * Math.cos(vibState.wQuake * time) - c * vv - k * xx;
        const k1x = vibState.v, k1v = accel(vibState.x, vibState.v, tt);
        const k2x = vibState.v + 0.5 * h * k1v, k2v = accel(vibState.x + 0.5 * h * k1x, k2x, tt + 0.5 * h);
        const k3x = vibState.v + 0.5 * h * k2v, k3v = accel(vibState.x + 0.5 * h * k2x, k3x, tt + 0.5 * h);
        const k4x = vibState.v + h * k3v, k4v = accel(vibState.x + h * k3x, k4x, tt + h);
        vibState.x += (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
        vibState.v += (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
      }

      if (Math.abs(vibState.x) > 0.65) {
        vibState.hp -= dt * 42;
      } else {
        vibState.hp = Math.min(100, vibState.hp + dt * 4);
      }

      vibState.history.push(vibState.x);
      if (vibState.history.length > 140) vibState.history.shift();

      if (vibState.hp <= 0) {
        vibState.hp = 0; vibState.running = false; vibState.lost = true;
        recordMiss();
        setBanner("arcVibStatus", "💥 RESONANCE COLLAPSE! Quake ω matched ωₙ = √k and blew past ±0.65m sway. Hit Repair & detune k or boost damping c!", "fail");
      } else if (vibState.timeLeft <= 0) {
        vibState.timeLeft = 0; vibState.running = false; vibState.won = true;
        awardXP(60, "vibration", "arcVibBox");
        setBanner("arcVibStatus", `🏗️ TOWER SAVED (${Math.round(vibState.hp)}% integrity)! +60 XP earned! You dodged resonance cleanly.`, "win");
      }
      updateVibReadouts();
    }
    drawVibGame();
  }

  function drawVibGame() {
    const canvas = $("arcVibCanvas");
    if (!canvas) return;
    const { ctx, w, h } = fitCanvas(canvas);
    clear(ctx, w, h);

    // Left: swaying skyscraper & corridor
    const bx = w * 0.28, base = h - 22;
    const pxScale = Math.min(85, w * 0.16);
    const dangerPx = 0.65 * pxScale;
    ctx.fillStyle = "rgba(34, 197, 94, 0.08)";
    ctx.fillRect(bx - dangerPx, 16, dangerPx * 2, base - 16);
    ctx.strokeStyle = "rgba(248, 113, 113, 0.65)";
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(bx - dangerPx, 16); ctx.lineTo(bx - dangerPx, base);
    ctx.moveTo(bx + dangerPx, 16); ctx.lineTo(bx + dangerPx, base);
    ctx.stroke();
    ctx.setLineDash([]);

    const topX = bx + Math.max(-1.4, Math.min(1.4, vibState.x)) * pxScale;
    const over = Math.abs(vibState.x) > 0.65;
    ctx.strokeStyle = over ? COLORS.red : COLORS.accent;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(bx, base); ctx.lineTo(topX, 34); ctx.stroke();

    ctx.fillStyle = over ? "rgba(248,113,113,0.35)" : "rgba(56,189,248,0.22)";
    ctx.strokeStyle = over ? COLORS.red : COLORS.accent;
    ctx.lineWidth = 2;
    for (let fl = 1; fl <= 5; fl++) {
      const fRatio = fl / 5;
      const fx = bx + (topX - bx) * fRatio;
      const fy = base - (base - 34) * fRatio;
      ctx.fillRect(fx - 20, fy - 7, 40, 14);
      ctx.strokeRect(fx - 20, fy - 7, 40, 14);
    }

    // Right: live sway trace
    const tx = w * 0.56, tw = w * 0.41, th = h - 36, midY = 18 + th / 2;
    ctx.strokeStyle = "rgba(148,163,184,0.2)";
    ctx.strokeRect(tx, 18, tw, th);
    ctx.fillStyle = "rgba(248,113,113,0.12)";
    const band = (0.65 / 1.5) * (th / 2);
    ctx.fillRect(tx, 18, tw, midY - band - 18);
    ctx.fillRect(tx, midY + band, tw, 18 + th - (midY + band));

    if (vibState.history.length > 1) {
      ctx.strokeStyle = over ? COLORS.red : COLORS.accent2;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      vibState.history.forEach((val, idx) => {
        const px = tx + (idx / 139) * tw;
        const py = Math.max(18, Math.min(18 + th, midY - (val / 1.5) * (th / 2)));
        if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }
  }

  /* =====================================================================
     GAME 03: π-SNIPER DART BLITZ (MONTE CARLO)
     ===================================================================== */
  const mcState = { darts: [], inside: 0, goldHits: 0, gx: 0.55, gy: 0.45, gvx: 0.28, gvy: -0.22, won: false };

  function updateMcUi() {
    const n = mcState.darts.length;
    const est = n ? (4 * mcState.inside) / n : NaN;
    const err = n ? Math.abs(est - Math.PI) : NaN;
    if ($("arcMcN")) $("arcMcN").textContent = String(n);
    if ($("arcMcPi")) $("arcMcPi").textContent = isFinite(est) ? est.toFixed(4) : "—";
    if ($("arcMcErr")) $("arcMcErr").textContent = isFinite(err) ? err.toFixed(4) : "—";
    if ($("arcMcGold")) $("arcMcGold").textContent = String(mcState.goldHits);

    if (n >= 200 && isFinite(err) && err < 0.03 && !mcState.won) {
      mcState.won = true;
      awardXP(50, "montecarlo", "arcMcBox");
      setBanner("arcMcStatus", `🎯 π LOCKED AT ${est.toFixed(4)} (error ${err.toFixed(4)}) with ${n} darts! +50 XP earned! Notice uniform randomness beats biased human aiming.`, "win");
    }
  }

  function addMcDart(x, y, manual) {
    const inside = (x * x + y * y) <= 1;
    if (inside) mcState.inside++;
    if (mcState.darts.length < 3000) mcState.darts.push({ x, y, inside });
    if (manual) {
      const distGold = Math.hypot(x - mcState.gx, y - mcState.gy);
      if (distGold <= 0.11) {
        mcState.goldHits++;
        state.xp += 5;
        persist(); renderHud();
        beep(880, 0.11, "sine", 0.09);
      } else {
        beep(inside ? 420 : 240, 0.05, "triangle", 0.05);
      }
      const est = (4 * mcState.inside) / mcState.darts.length;
      if (!mcState.won) {
        setBanner("arcMcStatus", `Manual throw: π̂ = ${est.toFixed(3)} — aiming on purpose biases Monte Carlo! Try ⚡ Chaos Rain (N ≥ 200) to unlock π = 3.14 ± 0.03.`, "");
      }
    }
  }

  function drawMcGame(dt) {
    const canvas = $("arcMcCanvas");
    if (!canvas) return;
    mcState.gx += mcState.gvx * dt;
    mcState.gy += mcState.gvy * dt;
    if (mcState.gx < 0.14 || mcState.gx > 0.86) mcState.gvx *= -1;
    if (mcState.gy < 0.14 || mcState.gy > 0.86) mcState.gvy *= -1;

    const { ctx, w, h } = fitCanvas(canvas);
    clear(ctx, w, h);
    const pad = 16;
    const size = Math.min(w - pad * 2, h - pad * 2);
    const ox = (w - size) / 2, oy = (h - size) / 2;

    ctx.strokeStyle = COLORS.axis;
    ctx.strokeRect(ox, oy, size, size);

    ctx.beginPath();
    ctx.moveTo(ox, oy + size);
    ctx.arc(ox, oy + size, size, -Math.PI / 2, 0);
    ctx.closePath();
    ctx.fillStyle = "rgba(56, 189, 248, 0.08)";
    ctx.fill();
    ctx.strokeStyle = COLORS.accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Moving Gold Bonus Ring
    const gpx = ox + mcState.gx * size;
    const gpy = oy + (1 - mcState.gy) * size;
    ctx.beginPath();
    ctx.arc(gpx, gpy, 0.11 * size, 0, Math.PI * 2);
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    dot(ctx, gpx, gpy, 4, COLORS.amber);

    mcState.darts.forEach((d) => {
      dot(ctx, ox + d.x * size, oy + (1 - d.y) * size, 2.2, d.inside ? COLORS.accent : COLORS.red);
    });
  }

  /* =====================================================================
     GAME 04: POLYNOMIAL COASTER JUMP (TAYLOR)
     ===================================================================== */
  function fact(k) { let r = 1; for (let i = 2; i <= k; i++) r *= i; return r; }
  const TAYLOR_TRACKS = [
    {
      label: "sin(x)",
      fn: Math.sin,
      coeff: (a, k) => {
        const m = k % 4;
        const d = m === 0 ? Math.sin(a) : m === 1 ? Math.cos(a) : m === 2 ? -Math.sin(a) : -Math.cos(a);
        return d / fact(k);
      },
    },
    {
      label: "cos(x)",
      fn: Math.cos,
      coeff: (a, k) => {
        const m = k % 4;
        const d = m === 0 ? Math.cos(a) : m === 1 ? -Math.sin(a) : m === 2 ? -Math.cos(a) : Math.sin(a);
        return d / fact(k);
      },
    },
    {
      label: "exp(x)",
      fn: Math.exp,
      coeff: (a, k) => Math.exp(a) / fact(k),
    },
    {
      label: "1 / (1 + x²)  [Runge Boss!]",
      fn: (x) => 1 / (1 + x * x),
      coeff: (a, k) => {
        // f(x) = Im(1 / (x - i)), so f^(k)(a) / k! = (-1)^k * Im(1 / (a - i)^(k+1))
        let zr = a, zi = -1;
        // compute (a - i)^(k+1) iteratively
        let pr = 1, pi = 0;
        for (let i = 0; i <= k; i++) {
          const nr = pr * zr - pi * zi;
          const ni = pr * zi + pi * zr;
          pr = nr; pi = ni;
        }
        const denom = pr * pr + pi * pi;
        const invIm = -pi / denom;
        return (k % 2 === 0 ? 1 : -1) * invIm;
      },
    },
  ];
  let tayIdx = 0;
  let taySliders = null;
  const tayCart = { launching: false, x: -2.0, vy: 0, crashed: false, yCrash: 0 };

  function evalTaylorBridge(x) {
    const tr = TAYLOR_TRACKS[tayIdx];
    const n = taySliders ? taySliders.deg.get() : 1;
    const a = taySliders ? taySliders.ctr.get() : 0;
    let sum = 0, p = 1;
    for (let k = 0; k <= n; k++) {
      sum += tr.coeff(a, k) * p;
      p *= (x - a);
    }
    return sum;
  }

  function maxTaylorGap() {
    const tr = TAYLOR_TRACKS[tayIdx];
    let maxE = 0;
    for (let i = 0; i <= 80; i++) {
      const x = -2.0 + (4.0 * i) / 80;
      maxE = Math.max(maxE, Math.abs(tr.fn(x) - evalTaylorBridge(x)));
    }
    return maxE;
  }

  function updateTayReadouts() {
    const tr = TAYLOR_TRACKS[tayIdx];
    if ($("arcTayFnLabel")) $("arcTayFnLabel").textContent = tr.label;
    const gap = maxTaylorGap();
    if ($("arcTayMaxErr")) $("arcTayMaxErr").textContent = gap > 99 ? "> 99" : gap.toFixed(3);
  }

  function drawTaylorGame(dt) {
    const canvas = $("arcTayCanvas");
    if (!canvas) return;
    const tr = TAYLOR_TRACKS[tayIdx];
    if (tayCart.launching) {
      if (!tayCart.crashed) {
        tayCart.x += dt * 1.55;
        const gap = Math.abs(tr.fn(tayCart.x) - evalTaylorBridge(tayCart.x));
        if (gap > 0.38) {
          tayCart.crashed = true;
          tayCart.yCrash = evalTaylorBridge(tayCart.x);
          tayCart.vy = 2.5;
          recordMiss();
          setBanner("arcTayStatus", `💥 BRIDGE COLLAPSED at x = ${tayCart.x.toFixed(2)} (gap ${gap.toFixed(2)} > 0.38)! Increase degree n or recenter a!`, "fail");
        } else if (tayCart.x >= 2.0) {
          tayCart.launching = false;
          awardXP(55, "taylor", "arcTayBox");
          setBanner("arcTayStatus", `🎢 LANDING COMPLETE on ${tr.label}! Max track gap stayed safe. +55 XP earned!`, "win");
        }
      } else {
        tayCart.yCrash += tayCart.vy * dt;
        tayCart.vy -= dt * 8.5;
        if (tayCart.yCrash < -4.5) tayCart.launching = false;
      }
    }

    const { ctx, w, h } = fitCanvas(canvas);
    clear(ctx, w, h);
    const v = makeView(w, h, [-2.5, 2.5], [-2.5, 3.2], { l: 38, r: 12, t: 14, b: 24 });
    drawAxes(ctx, v, { xTicks: 5, yTicks: 5 });
    plotFn(ctx, v, tr.fn, COLORS.accent, 2.5);

    // Draw bridge colored green/purple where safe, red where gap > 0.38
    ctx.save();
    for (let i = 0; i < 100; i++) {
      const x1 = -2.0 + (4.0 * i) / 100;
      const x2 = -2.0 + (4.0 * (i + 1)) / 100;
      const p1 = evalTaylorBridge(x1), p2 = evalTaylorBridge(x2);
      const gap = Math.abs(tr.fn(x1) - p1);
      ctx.strokeStyle = gap > 0.38 ? COLORS.red : COLORS.accent2;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(v.X(x1), Math.max(-40, Math.min(h + 40, v.Y(p1))));
      ctx.lineTo(v.X(x2), Math.max(-40, Math.min(h + 40, v.Y(p2))));
      ctx.stroke();
    }
    ctx.restore();

    // Draw Rocket Cart
    const cx = Math.max(-2.1, Math.min(2.05, tayCart.x));
    const cy = tayCart.crashed ? tayCart.yCrash : evalTaylorBridge(cx);
    dot(ctx, v.X(cx), Math.max(12, Math.min(h - 12, v.Y(cy))), 7, tayCart.crashed ? COLORS.red : COLORS.amber);
  }

  /* =====================================================================
     GAME 05: TANGENT SNIPER SPEEDRUN (NEWTON-RAPHSON)
     ===================================================================== */
  const NEWTON_CURVES = [
    { label: "x³ − 2x − 5", f: (x) => x * x * x - 2 * x - 5, df: (x) => 3 * x * x - 2, xr: [-3, 3.8], yr: [-7, 9] },
    { label: "cos(x) − x", f: (x) => Math.cos(x) - x, df: (x) => -Math.sin(x) - 1, xr: [-2.5, 3.2], yr: [-4, 4] },
    { label: "x³ − 2x + 2 [Cycle Trap]", f: (x) => x * x * x - 2 * x + 2, df: (x) => 3 * x * x - 2, xr: [-2.6, 2.6], yr: [-4, 6] },
    { label: "atan(x) [Divergence Cliff!]", f: Math.atan, df: (x) => 1 / (1 + x * x), xr: [-3.5, 3.5], yr: [-2.2, 2.2] },
  ];
  let newIdx = 0;
  const newState = { pts: [], shownCount: 0, timer: 0, anim: false, statusText: "", outcome: "Aim & Click!", x0: null };

  function fireNewtonShot(x0) {
    const c = NEWTON_CURVES[newIdx];
    const pts = [x0];
    let x = x0;
    let outcome = "Max Steps";
    for (let i = 0; i < 12; i++) {
      const fx = c.f(x);
      if (Math.abs(fx) < 1e-4) { outcome = i <= 4 ? "S-Rank!" : "Converged"; break; }
      const dfx = c.df(x);
      if (!isFinite(dfx) || Math.abs(dfx) < 1e-6) { outcome = "Flat Slope!"; break; }
      const next = x - fx / dfx;
      pts.push(next);
      if (!isFinite(next) || Math.abs(next) > 25) { outcome = "Diverged!"; break; }
      if (pts.length >= 4 && Math.abs(next - pts[pts.length - 3]) < 1e-3 && Math.abs(c.f(next)) > 0.1) {
        outcome = "Cycle Trap!"; break;
      }
      x = next;
    }
    if (Math.abs(c.f(x)) < 1e-4 && outcome === "Max Steps") outcome = (pts.length - 1) <= 4 ? "S-Rank!" : "Converged";
    newState.pts = pts;
    newState.shownCount = 1;
    newState.timer = 0;
    newState.anim = true;
    newState.outcome = outcome;
    newState.x0 = x0;
    if ($("arcNewX0")) $("arcNewX0").textContent = x0.toFixed(2);
    if ($("arcNewSteps")) $("arcNewSteps").textContent = "0";
    if ($("arcNewRank")) $("arcNewRank").textContent = "Firing...";
  }

  function finishNewtonAnim() {
    newState.anim = false;
    const steps = Math.max(0, newState.pts.length - 1);
    if ($("arcNewSteps")) $("arcNewSteps").textContent = String(steps);
    if ($("arcNewRank")) $("arcNewRank").textContent = newState.outcome;
    if (newState.outcome === "S-Rank!") {
      awardXP(60, "newton", "arcNewBox");
      setBanner("arcNewStatus", `⚡ S-RANK TANGENT SNIPER! Converged from x₀ = ${newState.x0.toFixed(2)} in just ${steps} bounces! +60 XP!`, "win");
    } else if (newState.outcome === "Converged") {
      awardXP(30, "newton", "arcNewBox");
      setBanner("arcNewStatus", `✔ Converged in ${steps} bounces (+30 XP)! Click closer to the root for S-Rank (≤ 4 bounces)!`, "win");
    } else {
      recordMiss();
      setBanner("arcNewStatus", `💥 ${newState.outcome} from x₀ = ${newState.x0.toFixed(2)}! Tangent slope threw the laser off-course. Pick a safer x₀!`, "fail");
    }
  }

  function drawNewtonGame(dt) {
    const canvas = $("arcNewCanvas");
    if (!canvas) return;
    const c = NEWTON_CURVES[newIdx];
    if (newState.anim) {
      newState.timer += dt;
      if (newState.timer >= 0.25) {
        newState.timer = 0;
        if (newState.shownCount < newState.pts.length) {
          newState.shownCount++;
          beep(320 + newState.shownCount * 75, 0.08, "sine", 0.06);
        }
        if (newState.shownCount >= newState.pts.length) finishNewtonAnim();
      }
    }

    const { ctx, w, h } = fitCanvas(canvas);
    clear(ctx, w, h);
    const v = makeView(w, h, c.xr, c.yr, { l: 38, r: 12, t: 14, b: 24 });
    drawAxes(ctx, v, { xTicks: 6, yTicks: 5 });
    plotFn(ctx, v, c.f, COLORS.accent, 2.5);

    const limit = Math.min(newState.shownCount, newState.pts.length);
    for (let i = 0; i < limit; i++) {
      const xi = newState.pts[i];
      if (xi < c.xr[0] - 2 || xi > c.xr[1] + 2) continue;
      const yi = c.f(xi);
      const px = v.X(xi), py0 = v.Y(0), pyf = Math.max(8, Math.min(h - 8, v.Y(yi)));
      ctx.strokeStyle = "rgba(251, 191, 36, 0.55)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.beginPath(); ctx.moveTo(px, py0); ctx.lineTo(px, pyf); ctx.stroke();
      ctx.setLineDash([]);
      if (i + 1 < limit) {
        const xn = newState.pts[i + 1];
        ctx.strokeStyle = COLORS.accent2;
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(px, pyf); ctx.lineTo(v.X(xn), py0); ctx.stroke();
      }
      dot(ctx, px, pyf, 4.5, i === limit - 1 ? COLORS.green : COLORS.amber);
    }
  }

  /* =====================================================================
     BOOT & EVENT WIRING
     ===================================================================== */
  function bootArcade() {
    renderHud();
    if ($("arcSfxBtn")) {
      $("arcSfxBtn").addEventListener("click", () => {
        state.sfx = !state.sfx;
        persist(); renderHud();
        if (state.sfx) beep(660, 0.08, "sine", 0.07);
      });
    }
    document.querySelectorAll("[data-arc-jump]").forEach((btn) => {
      btn.addEventListener("click", () => show(btn.dataset.arcJump));
    });

    // Fourier game controls
    if ($("arcFourB1")) {
      fourSliders = [
        slider("arcFourB1", (v) => v.toFixed(1), updateFourUi),
        slider("arcFourB3", (v) => v.toFixed(1), updateFourUi),
        slider("arcFourB5", (v) => v.toFixed(1), updateFourUi),
        slider("arcFourB7", (v) => v.toFixed(1), updateFourUi),
      ];
      $("arcFourNewBtn").addEventListener("click", () => {
        fourIdx = (fourIdx + 1) % FOURIER_ROUNDS.length;
        fourWonRound = false;
        [1.0, 0.0, 0.0, 0.0].forEach((val, idx) => fourSliders[idx].set(val));
        updateFourUi();
      });
      $("arcFourAudioBtn").addEventListener("click", playFourierCompareAudio);
      updateFourUi();
    }

    // Vibration game controls
    if ($("arcVibK")) {
      vibSliders = {
        k: slider("arcVibK", (v) => String(Math.round(v)), updateVibReadouts),
        c: slider("arcVibC", (v) => v.toFixed(1), updateVibReadouts),
      };
      $("arcVibStartBtn").addEventListener("click", () => {
        resetVibGame();
        vibState.running = true;
        setBanner("arcVibStatus", "🌋 QUAKE ACTIVE! Watch ω vs ωₙ and tune k or c to keep |x| < 0.65m!", "");
      });
      $("arcVibResetBtn").addEventListener("click", resetVibGame);
      resetVibGame();
    }

    // Monte Carlo game controls
    if ($("arcMcCanvas")) {
      $("arcMcCanvas").addEventListener("click", (e) => {
        const canvas = $("arcMcCanvas");
        const rect = canvas.getBoundingClientRect();
        const w = rect.width, h = rect.height;
        const pad = 16, size = Math.min(w - pad * 2, h - pad * 2);
        const ox = (w - size) / 2, oy = (h - size) / 2;
        const nx = (e.clientX - rect.left - ox) / size;
        const ny = 1 - (e.clientY - rect.top - oy) / size;
        if (nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1) {
          addMcDart(nx, ny, true);
          updateMcUi();
        }
      });
      $("arcMcBurstBtn").addEventListener("click", () => {
        for (let i = 0; i < 250; i++) addMcDart(Math.random(), Math.random(), false);
        beep(540, 0.1, "triangle", 0.07);
        updateMcUi();
      });
      $("arcMcClearBtn").addEventListener("click", () => {
        mcState.darts = []; mcState.inside = 0; mcState.goldHits = 0; mcState.won = false;
        updateMcUi();
        setBanner("arcMcStatus", "Board cleared! Click manually to test bias, or trigger Chaos Rain.", "");
      });
      updateMcUi();
    }

    // Taylor game controls
    if ($("arcTayDeg")) {
      taySliders = {
        deg: slider("arcTayDeg", (v) => String(Math.round(v)), updateTayReadouts),
        ctr: slider("arcTayCenter", (v) => v.toFixed(2), updateTayReadouts),
      };
      $("arcTayLaunchBtn").addEventListener("click", () => {
        tayCart.launching = true; tayCart.x = -2.0; tayCart.crashed = false; tayCart.vy = 0;
        beep(440, 0.1, "triangle", 0.07);
      });
      $("arcTayNextBtn").addEventListener("click", () => {
        tayIdx = (tayIdx + 1) % TAYLOR_TRACKS.length;
        tayCart.launching = false; tayCart.x = -2.0; tayCart.crashed = false;
        updateTayReadouts();
        setBanner("arcTayStatus", `Switched to track ${TAYLOR_TRACKS[tayIdx].label}. Tune degree n & centre a, then Launch!`, "");
      });
      updateTayReadouts();
    }

    // Newton game controls
    if ($("arcNewCanvas")) {
      $("arcNewCanvas").addEventListener("click", (e) => {
        const canvas = $("arcNewCanvas");
        const rect = canvas.getBoundingClientRect();
        const c = NEWTON_CURVES[newIdx];
        const v = makeView(rect.width, rect.height, c.xr, c.yr, { l: 38, r: 12, t: 14, b: 24 });
        const x0 = Math.max(c.xr[0], Math.min(c.xr[1], v.invX(e.clientX - rect.left)));
        fireNewtonShot(x0);
      });
      $("arcNewNextBtn").addEventListener("click", () => {
        newIdx = (newIdx + 1) % NEWTON_CURVES.length;
        newState.pts = []; newState.shownCount = 0; newState.anim = false; newState.outcome = "Aim & Click!";
        if ($("arcNewCurveLabel")) $("arcNewCurveLabel").textContent = NEWTON_CURVES[newIdx].label;
        if ($("arcNewSteps")) $("arcNewSteps").textContent = "0";
        if ($("arcNewX0")) $("arcNewX0").textContent = "—";
        if ($("arcNewRank")) $("arcNewRank").textContent = "Aim & Click!";
        setBanner("arcNewStatus", `Loaded ${NEWTON_CURVES[newIdx].label}. Click on the graph to fire a tangent laser!`, "");
      });
      $("arcNewResetBtn").addEventListener("click", () => {
        newState.pts = []; newState.shownCount = 0; newState.anim = false; newState.outcome = "Aim & Click!";
        if ($("arcNewSteps")) $("arcNewSteps").textContent = "0";
        if ($("arcNewX0")) $("arcNewX0").textContent = "—";
        if ($("arcNewRank")) $("arcNewRank").textContent = "Aim & Click!";
      });
    }

    let last = performance.now();
    function tick(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (isSecActive("fourier")) drawFourierGame(dt);
      else if (isSecActive("vibration")) stepVibGame(dt);
      else if (isSecActive("montecarlo")) drawMcGame(dt);
      else if (isSecActive("taylor")) drawTaylorGame(dt);
      else if (isSecActive("newton")) drawNewtonGame(dt);
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  document.addEventListener("DOMContentLoaded", bootArcade);
})();

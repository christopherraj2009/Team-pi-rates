/* 06 · Expo concept challenge (synced with FastAPI backend, with offline fallback) */
(function () {
  "use strict";
  const { $, set } = Lab;
  const API = ["127.0.0.1", "localhost"].includes(window.location.hostname)
    ? "http://127.0.0.1:8001"
    : window.location.origin;
  const KEY = "piRatesBestScore";

  const FALLBACK_QUESTIONS = [
    { id: "q1", prompt: "A square wave's Fourier series contains which harmonics?", options: ["All harmonics", "Only even harmonics", "Only odd harmonics", "Only the fundamental"], a: 2,
      explanation: "Half-wave symmetry cancels all even terms: f(t) = (4/π) Σ sin((2k−1)t)/(2k−1)." },
    { id: "q2", prompt: "As the number of Fourier terms N → ∞, the overshoot near a jump…", options: ["Vanishes", "Stays ≈ 9% of the jump (Gibbs phenomenon)", "Grows without limit", "Becomes exactly 50%"], a: 1,
      explanation: "The overshoot gets narrower but its height tends to ≈ 8.95% of the jump." },
    { id: "q3", prompt: "For m·x″ + c·x′ + k·x = 0, the system is critically damped when…", options: ["c = 0", "c = 2√(km)", "c = k/m", "c = √(k/m)"], a: 1,
      explanation: "ζ = c / 2√(km) = 1 gives a repeated real root: fastest return without oscillation." },
    { id: "q4", prompt: "A lightly damped system shows the largest steady-state amplitude when the forcing frequency ω is…", options: ["Much lower than ωₙ", "Close to ωₙ", "Much higher than ωₙ", "Zero"], a: 1,
      explanation: "That is resonance: M peaks near r = ω/ωₙ ≈ 1 with height ≈ 1/(2ζ)." },
    { id: "q5", prompt: "In Monte Carlo estimation, to gain ONE more correct decimal digit you need roughly…", options: ["2× more samples", "10× more samples", "100× more samples", "1000× more samples"], a: 2,
      explanation: "Error ∝ 1/√N, so a 10× smaller error needs 10² = 100× more samples." },
    { id: "q6", prompt: "The Maclaurin series of ln(1 + x) converges for…", options: ["All real x", "−1 < x ≤ 1", "x > 0 only", "|x| < 2"], a: 1,
      explanation: "The singularity at x = −1 limits the radius of convergence to R = 1 (it also converges at x = 1)." },
    { id: "q7", prompt: "The small-angle approximation sin θ ≈ θ is a Taylor polynomial of degree…", options: ["0", "1", "2", "3"], a: 1,
      explanation: "sin θ = θ − θ³/6 + …; keeping only the linear term gives sin θ ≈ θ (and P₂ is the same)." },
    { id: "q8", prompt: "Near a simple root, Newton–Raphson converges…", options: ["Linearly", "Quadratically", "Logarithmically", "It never converges"], a: 1,
      explanation: "eₙ₊₁ ≈ C·eₙ² — the number of correct digits roughly doubles each step." },
    { id: "q9", prompt: "Starting from interval [a, b], the bisection error after n steps is at most…", options: ["(b − a)/n", "(b − a)/2ⁿ", "(b − a)/n²", "(b − a)·eⁿ"], a: 1,
      explanation: "Each step halves the interval, so it needs about 3.3 steps per decimal digit." },
    { id: "q10", prompt: "Newton's method on f(x) = tan⁻¹x starting at x₀ = 2 will…", options: ["Converge to 0 in one step", "Converge slowly", "Diverge, jumping further away", "Stop because f′ = 0"], a: 2,
      explanation: "For |x₀| > ≈1.39 the tangent overshoots further each time. A good initial guess matters!" },
  ];

  let activeQuestions = [];
  let portalConfig = {
    require_referred_gmail: true,
    enabled_modules: { home: true, fourier: true, vibration: true, montecarlo: true, taylor: true, newton: true, quiz: true },
  };
  let studentSession = {
    token: sessionStorage.getItem("student_token") || "",
    email: sessionStorage.getItem("student_email") || "",
    name: sessionStorage.getItem("student_name") || "",
  };

  function updateSessionUI() {
    const chip = $("studentUserChip");
    if (chip) {
      if (studentSession.token && studentSession.email) {
        chip.style.color = "var(--success)";
        chip.style.borderColor = "rgba(34, 197, 94, 0.4)";
        chip.textContent = `● ${studentSession.email}`;
      } else {
        chip.style.color = "var(--muted)";
        chip.style.borderColor = "var(--border)";
        chip.textContent = "Guest Mode";
      }
    }

    const nameInput = $("quizPlayerName");
    if (nameInput && !nameInput.value && studentSession.name) {
      nameInput.value = studentSession.name;
    }

    const banner = $("studentAuthBanner");
    if (!banner) return;
    const form = $("studentAuthForm");
    const info = $("studentAuthInfo");
    const msg = $("studentAuthMsg");

    if (!portalConfig.require_referred_gmail) {
      banner.style.borderColor = "var(--border)";
      form.style.display = "none";
      info.style.display = "none";
      msg.style.color = "var(--success)";
      msg.textContent = "Open Expo Mode: Anyone can submit scores to the Live Expo Leaderboard.";
      return;
    }

    if (studentSession.token && studentSession.email) {
      banner.style.borderColor = "var(--success)";
      form.style.display = "none";
      info.style.display = "flex";
      $("studentSignedInText").textContent = `● Verified Gmail: ${studentSession.email}`;
      msg.style.color = "var(--muted)";
      msg.textContent = "Verified to submit scores to the Live Expo Leaderboard.";
    } else {
      banner.style.borderColor = "var(--border)";
      form.style.display = "flex";
      info.style.display = "none";
      msg.style.color = "var(--muted)";
      msg.textContent = "Simulations 01–05 are open to everyone. Verify a referred Gmail to submit scores to the Live Expo Leaderboard.";
    }
  }

  async function validateSessionAndConfig() {
    const pill = $("backendStatusPill");
    if (studentSession.token) {
      try {
        const sRes = await fetch(`${API}/api/student/session`, { headers: { "X-Student-Token": studentSession.token } });
        if (sRes.ok) {
          const sData = await sRes.json();
          if (!sData.valid) signOutLocal();
        }
      } catch {}
    }
    try {
      const res = await fetch(`${API}/api/portal/config`);
      if (res.ok) {
        portalConfig = await res.json();
        if (pill) {
          pill.textContent = "● Portal Connected";
          pill.style.color = "var(--success)";
        }
        const mods = portalConfig.enabled_modules || {};
        Object.keys(mods).forEach((key) => {
          const navBtn = document.querySelector(`.nav-btn[data-target="${key}"]`);
          const cardBtn = document.querySelector(`.module-card[data-target="${key}"]`);
          if (navBtn) navBtn.style.display = mods[key] === false ? "none" : "";
          if (cardBtn) cardBtn.style.display = mods[key] === false ? "none" : "";
        });
      }
    } catch {
      if (pill) {
        pill.textContent = "● Offline Simulation Mode";
        pill.style.color = "var(--warn)";
      }
    }
    updateSessionUI();
  }

  async function verifyGmail() {
    const email = ($("studentQuizEmailInput") && $("studentQuizEmailInput").value.trim()) || "";
    const msg = $("studentAuthMsg");
    try {
      const res = await fetch(`${API}/api/student/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        msg.style.color = "var(--danger)";
        msg.textContent = data.detail || "Gmail verification failed.";
        return;
      }
      studentSession.token = data.token;
      studentSession.email = data.email;
      sessionStorage.setItem("student_token", data.token);
      sessionStorage.setItem("student_email", data.email);
      updateSessionUI();
    } catch {
      msg.style.color = "var(--danger)";
      msg.textContent = `Cannot connect to backend API (${API}).`;
    }
  }

  function signOutLocal() {
    studentSession = { token: "", email: "", name: "" };
    sessionStorage.removeItem("student_token");
    sessionStorage.removeItem("student_email");
    sessionStorage.removeItem("student_name");
    updateSessionUI();
  }

  async function loadQuestions() {
    try {
      const res = await fetch(`${API}/api/quiz/questions`);
      if (res.ok) {
        const data = await res.json();
        activeQuestions = data.questions || [];
        renderQuestions();
        return;
      }
    } catch {}
    activeQuestions = FALLBACK_QUESTIONS;
    renderQuestions();
  }

  function safeQuizImg(url) {
    const u = String(url || "").trim();
    if (!u) return "";
    if (/^https?:\/\//i.test(u) || /^data:image\/(png|jpe?g|gif|webp|svg\+xml);/i.test(u)) return u;
    return "";
  }

  function escQuizHtml(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderQuestions() {
    set("quizBody", activeQuestions.map((item, i) => {
      const qImg = safeQuizImg(item.image_url);
      const qCap = escQuizHtml(item.image_caption || "");
      const opts = Array.isArray(item.options) ? item.options : [];
      const optImgs = Array.isArray(item.option_images) ? item.option_images : [];
      const count = Math.max(opts.length, optImgs.length);
      const optionRows = [];
      for (let j = 0; j < count; j++) {
        const optText = opts[j] ? escQuizHtml(opts[j]) : "";
        const optImg = safeQuizImg(optImgs[j]);
        const cardCls = optImg ? ' class="opt-card"' : "";
        optionRows.push(
          `<label${cardCls}><input type="radio" name="q_${escQuizHtml(item.id)}" value="${j}" />` +
          (optImg ? `<img class="opt-img" src="${escQuizHtml(optImg)}" alt="Option ${j + 1}" />` : "") +
          (optText ? `<span>${optText}</span>` : (optImg ? `<span>Option ${j + 1}</span>` : "")) +
          `</label>`
        );
      }
      return `
      <div class="quiz-q" id="qq${i}">
        <p>${i + 1}. ${escQuizHtml(item.prompt)}</p>
        ${qImg ? `<div class="quiz-media"><img src="${escQuizHtml(qImg)}" alt="Question ${i + 1} diagram" />${qCap ? `<div class="quiz-caption">${qCap}</div>` : ""}</div>` : ""}
        ${optionRows.join("")}
        <div class="explain" id="exp${i}">${escQuizHtml(item.explanation || "")}</div>
      </div>`;
    }).join(""));
    $("quizScore").style.display = "none";
  }

  async function loadLeaderboard() {
    const el = $("quizLeaderboard");
    if (!el) return;
    try {
      const res = await fetch(`${API}/api/leaderboard`);
      if (!res.ok) return;
      const list = await res.json();
      renderLeaderboard(list);
    } catch {
      el.textContent = "Live leaderboard unavailable while backend is offline.";
    }
  }

  function renderLeaderboard(list) {
    const el = $("quizLeaderboard");
    if (!el) return;
    el.innerHTML = (list || []).map(
      (item, idx) => `#${idx + 1} <strong>${item.name}</strong> — ${item.score}/${item.total}`
    ).join("<br/>") || "No scores recorded yet.";
  }

  async function submit() {
    const answers = {};
    let answered = 0;
    activeQuestions.forEach((item) => {
      const sel = document.querySelector(`input[name="q_${item.id}"]:checked`);
      if (sel) {
        answered++;
        answers[item.id] = +sel.value;
      }
    });

    const name = ($("quizPlayerName") && $("quizPlayerName").value.trim()) || "";
    const headers = { "Content-Type": "application/json" };
    if (studentSession.token) headers["X-Student-Token"] = studentSession.token;

    try {
      const res = await fetch(`${API}/api/quiz/submit`, {
        method: "POST",
        headers,
        body: JSON.stringify({ name, answers }),
      });
      const data = await res.json();
      if (!res.ok) {
        const box = $("quizScore");
        box.style.display = "block";
        box.innerHTML = `<span style="color:var(--danger);">${data.detail || "Could not submit score."}</span>`;
        return;
      }

      (data.review || []).forEach((r, i) => {
        const box = $("qq" + i);
        const exp = $("exp" + i);
        if (!box) return;
        box.classList.remove("right", "wrong");
        box.classList.add("checked", r.is_correct ? "right" : "wrong");
        if (exp) exp.textContent = r.explanation || "";
      });

      let best = data.score;
      try { best = Math.max(+localStorage.getItem(KEY) || 0, data.score); localStorage.setItem(KEY, best); } catch {}
      const box = $("quizScore");
      box.style.display = "block";
      box.innerHTML = `Score: <b>${data.score} / ${data.total}</b> (${answered} answered) · Best on this device: <b>${best}</b>`;
      renderLeaderboard(data.leaderboard);
      box.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch {
      // Offline fallback if server is not running
      let score = 0;
      activeQuestions.forEach((item, i) => {
        const box = $("qq" + i);
        box.classList.remove("right", "wrong");
        box.classList.add("checked");
        if (item.a !== undefined && answers[item.id] === item.a) {
          score++;
          box.classList.add("right");
        } else {
          box.classList.add("wrong");
        }
      });
      const box = $("quizScore");
      box.style.display = "block";
      box.innerHTML = `Offline Score: <b>${score} / ${activeQuestions.length}</b>`;
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    validateSessionAndConfig();
    if ($("studentHomeSwitchBtn")) {
      $("studentHomeSwitchBtn").addEventListener("click", () => {
        signOutLocal();
        window.location.href = "/?portal=student";
      });
    }
    if ($("studentQuizVerifyBtn")) $("studentQuizVerifyBtn").addEventListener("click", verifyGmail);
    if ($("studentQuizSignOutBtn")) $("studentQuizSignOutBtn").addEventListener("click", signOutLocal);
  });

  Lab.register("quiz", {
    init() {
      loadQuestions();
      loadLeaderboard();
      $("quizSubmit").addEventListener("click", submit);
      $("quizReset").addEventListener("click", () => { renderQuestions(); window.scrollTo(0, 0); });
    },
    render() {
      validateSessionAndConfig();
      loadQuestions();
      loadLeaderboard();
    },
  });
})();

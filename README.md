# π-Rates Math Lab — Interactive Engineering Mathematics

An interactive, visual engineering-mathematics web lab featuring live graphical simulations, step-by-step background calculation analyzers, topic mini-games, and separate Student and Admin portals powered by FastAPI.

---

## Core Topics & Features

### 1. Five Interactive Engineering Mathematics Modules (`student.html`)
Every topic includes **Formal Definition, Governing Equation & Symbols, Concept Explanation, Real-World Engineering Uses**, a live **Background Math Calculation Analyzer**, and an interactive **Topic Mini-Game**:

1. **01 · Fourier Series & Epicycles** (`js/fourier.js`)
   - Presets (`square`, `sawtooth`, `triangle`) and custom typed `f(t)` expressions with live rotating phasors, amplitude spectrum `|cₙ|`, Gibbs overshoot, RMS error, and Parseval's power ratio.
   - **Topic Game:** *Harmonic Laser Synth* (match mystery waveforms and compare sound timbre).
2. **02 · Spring–Mass–Damper (2nd-Order ODE)** (`js/vibration.js`)
   - Real-time 4th-order Runge–Kutta solver for `m·x″ + c·x′ + k·x = F₀ cos(ωt)`, characteristic roots, damping regimes (`ζ < 1`, `ζ = 1`, `ζ > 1`), and magnification factor `M(r)`.
   - **Topic Game:** *Seismic Tower Survivor* (detune `k` and `c` live to dodge structural resonance).
3. **03 · Monte Carlo Estimation of π** (`js/montecarlo.js`)
   - High-speed dart simulation inside the unit quarter circle `x² + y² ≤ 1` with `1/√N` standard error convergence plot.
   - **Topic Game:** *π-Sniper Dart Blitz* (contrast biased manual aiming with uniform random bursts).
4. **04 · Taylor Series Approximation** (`js/taylor.js`)
   - Forward-mode Taylor Jet evaluation for custom `f(x)` expressions, hover probe `x`, log-error plot, and Radius of Convergence visualization.
   - **Topic Game:** *Polynomial Coaster Jump* (build a safe Taylor bridge across `[-2, 2]`).
5. **05 · Newton–Raphson vs Bisection** (`js/newton.js`)
   - Custom typed `f(x) = 0` root finder comparing tangent-line quadratic convergence against bracketed Bisection.
   - **Topic Game:** *Tangent Sniper Speedrun* (converge in `≤ 4` bounces while avoiding divergence traps).

### 2. Dual Portals, Auth & Pictorial Quiz (`index.html`, `admin.html`, `backend/main.py`)
- **Workspace Sign-In (`index.html`):** Role switcher (`Student / User` and `Administrator`), Password or Email OTP login, and capital-only Security Verification code. Guest entry is available for simulations `01–05`.
- **Expo Concept Challenge (`06`):** Supports both text and pictorial questions/options (SVG diagrams or uploaded images) with instant explanations and a live leaderboard.
- **Admin Portal (`admin.html`):** Manage module visibility, referred Gmail access lists, leaderboard moderation, text/pictorial Question Bank Editor, and a printable Solution Page.

---

## Project Structure

```text
pi-rates-lab-upload/
├── index.html          # Workspace sign-in & 5-topic overview
├── student.html        # Student simulation lab, analyzers, games & quiz
├── admin.html          # Admin control center, question editor & solution page
├── css/
│   └── style.css       # Academic Platinum–Slate UI theme
├── js/
│   ├── core.js         # Canvas plotting, expression parser & shared helpers
│   ├── backdrop.js     # Interactive mathematical ambient canvas backdrop
│   ├── fourier.js      # Module 01 simulation & Fourier breakdown
│   ├── vibration.js    # Module 02 RK4 ODE simulation & root breakdown
│   ├── montecarlo.js   # Module 03 stochastic simulation & error breakdown
│   ├── taylor.js       # Module 04 Taylor Jet simulation & term breakdown
│   ├── newton.js       # Module 05 Newton-Raphson vs Bisection breakdown
│   ├── quiz.js         # Expo Concept Challenge (text & pictorial support)
│   └── arcade.js       # Live XP/Badge HUD & 5 interactive topic mini-games
└── backend/
    └── main.py         # FastAPI server (auth, leaderboard & question bank API)
```

---

## Running Locally

### 1. Start the FastAPI Backend (`port 8001`)
Make sure Python 3 is installed with `fastapi`, `uvicorn`, and `pydantic`:

```bash
pip install fastapi uvicorn pydantic
cd backend
python -m uvicorn main:app --host 127.0.0.1 --port 8001
```

### 2. Serve the Frontend (`port 5500`)
From the project root directory:

```bash
python -m http.server 5500 --bind 127.0.0.1
```

Open **http://127.0.0.1:5500/** in your browser.

---

## Default Demo Credentials (Local In-Memory Backend)
- **Default Admin Gmail:** `christopherraj2009@gmail.com`
- **Default Referred Student Gmails:** `student1@gmail.com`, `student2@gmail.com`, `christopherraj2009@gmail.com`
- **Default Passcode (`PIRATES_ADMIN_PASSCODE` / `PIRATES_STUDENT_PASSCODE`):** `24UMA161`

import base64
import copy
from datetime import datetime, timezone
import hashlib
import hmac
import json
import os
import secrets
import time
from typing import Dict, List, Optional
from urllib.parse import quote

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="π-Rates Math Lab API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ADMIN_PASSCODE = os.getenv("PIRATES_ADMIN_PASSCODE", "24UMA161")
STUDENT_PASSCODE = os.getenv("PIRATES_STUDENT_PASSCODE", "24UMA161")
AUTH_SECRET = os.getenv("PIRATES_AUTH_SECRET", "24uma161-pirates-expo-hmac-key").encode("utf-8")

# ---------- In-Memory State ----------

admin_emails: List[str] = ["christopherraj2009@gmail.com"]
referred_student_emails: List[str] = [
    "christopherraj2009@gmail.com",
    "student1@gmail.com",
    "student2@gmail.com",
]

admin_tokens: Dict[str, str] = {}
student_tokens: Dict[str, str] = {}
otp_challenges: Dict[str, dict] = {}

portal_config = {
    "lab_title": "π-Rates Math Lab — Interactive Engineering Mathematics",
    "require_referred_gmail": True,
    "enabled_modules": {
        "home": True,
        "fourier": True,
        "vibration": True,
        "montecarlo": True,
        "taylor": True,
        "newton": True,
        "quiz": True,
    },
}

DEFAULT_LEADERBOARD = [
    {"id": 1, "name": "Team Fourier", "email": "fourier@gmail.com", "score": 10, "total": 10, "submitted_at": "2026-12-10T03:00:00Z"},
    {"id": 2, "name": "Newton Crew", "email": "newton@gmail.com", "score": 8, "total": 10, "submitted_at": "2026-12-10T03:15:00Z"},
]

leaderboard_db: List[dict] = [dict(item) for item in DEFAULT_LEADERBOARD]
next_entry_id = 3

EXPO_QUIZ_BANK = {
    "unit_id": "quiz",
    "title": "π-Rates Expo Concept Challenge",
    "description": "Ten concept questions drawn from Fourier series, vibrations, Monte Carlo, Taylor series, and Newton-Raphson.",
    "questions": [
        {
            "id": "q1",
            "prompt": "A square wave's Fourier series contains which harmonics?",
            "options": ["All harmonics", "Only even harmonics", "Only odd harmonics", "Only the fundamental"],
            "correct_index": 2,
            "explanation": "Half-wave symmetry cancels all even terms: f(t) = (4/π) Σ sin((2k−1)t)/(2k−1).",
        },
        {
            "id": "q2",
            "prompt": "As the number of Fourier terms N → ∞, the overshoot near a jump…",
            "options": ["Vanishes", "Stays ≈ 9% of the jump (Gibbs phenomenon)", "Grows without limit", "Becomes exactly 50%"],
            "correct_index": 1,
            "explanation": "The overshoot gets narrower but its height tends to ≈ 8.95% of the jump.",
        },
        {
            "id": "q3",
            "prompt": "For m·x″ + c·x′ + k·x = 0, the system is critically damped when…",
            "options": ["c = 0", "c = 2√(km)", "c = k/m", "c = √(k/m)"],
            "correct_index": 1,
            "explanation": "ζ = c / 2√(km) = 1 gives a repeated real root: fastest return without oscillation.",
        },
        {
            "id": "q4",
            "prompt": "A lightly damped system shows the largest steady-state amplitude when the forcing frequency ω is…",
            "options": ["Much lower than ωₙ", "Close to ωₙ", "Much higher than ωₙ", "Zero"],
            "correct_index": 1,
            "explanation": "That is resonance: M peaks near r = ω/ωₙ ≈ 1 with height ≈ 1/(2ζ).",
        },
        {
            "id": "q5",
            "prompt": "In Monte Carlo estimation, to gain ONE more correct decimal digit you need roughly…",
            "options": ["2× more samples", "10× more samples", "100× more samples", "1000× more samples"],
            "correct_index": 2,
            "explanation": "Error ∝ 1/√N, so a 10× smaller error needs 10² = 100× more samples.",
        },
        {
            "id": "q6",
            "prompt": "The Maclaurin series of ln(1 + x) converges for…",
            "options": ["All real x", "−1 < x ≤ 1", "x > 0 only", "|x| < 2"],
            "correct_index": 1,
            "explanation": "The singularity at x = −1 limits the radius of convergence to R = 1 (it also converges at x = 1).",
        },
        {
            "id": "q7",
            "prompt": "The small-angle approximation sin θ ≈ θ is a Taylor polynomial of degree…",
            "options": ["0", "1", "2", "3"],
            "correct_index": 1,
            "explanation": "sin θ = θ − θ³/6 + …; keeping only the linear term gives sin θ ≈ θ (and P₂ is the same).",
        },
        {
            "id": "q8",
            "prompt": "Near a simple root, Newton–Raphson converges…",
            "options": ["Linearly", "Quadratically", "Logarithmically", "It never converges"],
            "correct_index": 1,
            "explanation": "eₙ₊₁ ≈ C·eₙ² — the number of correct digits roughly doubles each step.",
        },
        {
            "id": "q9",
            "prompt": "Starting from interval [a, b], the bisection error after n steps is at most…",
            "options": ["(b − a)/n", "(b − a)/2ⁿ", "(b − a)/n²", "(b − a)·eⁿ"],
            "correct_index": 1,
            "explanation": "Each step halves the interval, so it needs about 3.3 steps per decimal digit.",
        },
        {
            "id": "q10",
            "prompt": "Newton's method on f(x) = tan⁻¹x starting at x₀ = 2 will…",
            "options": ["Converge to 0 in one step", "Converge slowly", "Diverge, jumping further away", "Stop because f′ = 0"],
            "correct_index": 2,
            "explanation": "For |x₀| > ≈1.39 the tangent overshoots further each time. A good initial guess matters!",
        },
        {
            "id": "q11",
            "prompt": "[Pictorial] Which periodic waveform produces the odd-only amplitude spectrum (|bₙ| ∝ 1/n) shown in the diagram?",
            "image_url": "data:image/svg+xml;utf8," + quote(
                "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 420 170'>"
                "<rect width='420' height='170' rx='10' fill='#0b1324'/>"
                "<line x1='45' y1='135' x2='395' y2='135' stroke='#64748b' stroke-width='1.5'/>"
                "<line x1='45' y1='20' x2='45' y2='135' stroke='#64748b' stroke-width='1.5'/>"
                "<rect x='75' y='35' width='22' height='100' rx='3' fill='#38bdf8'/>"
                "<rect x='155' y='101' width='22' height='34' rx='3' fill='#38bdf8'/>"
                "<rect x='235' y='115' width='22' height='20' rx='3' fill='#a855f7'/>"
                "<rect x='315' y='121' width='22' height='14' rx='3' fill='#a855f7'/>"
                "<text x='86' y='152' fill='#cbd5e1' font-size='11' text-anchor='middle' font-family='sans-serif'>n=1</text>"
                "<text x='126' y='152' fill='#64748b' font-size='11' text-anchor='middle' font-family='sans-serif'>2</text>"
                "<text x='166' y='152' fill='#cbd5e1' font-size='11' text-anchor='middle' font-family='sans-serif'>n=3</text>"
                "<text x='206' y='152' fill='#64748b' font-size='11' text-anchor='middle' font-family='sans-serif'>4</text>"
                "<text x='246' y='152' fill='#cbd5e1' font-size='11' text-anchor='middle' font-family='sans-serif'>n=5</text>"
                "<text x='286' y='152' fill='#64748b' font-size='11' text-anchor='middle' font-family='sans-serif'>6</text>"
                "<text x='326' y='152' fill='#cbd5e1' font-size='11' text-anchor='middle' font-family='sans-serif'>n=7</text>"
                "<text x='220' y='22' fill='#38bdf8' font-size='12' font-weight='bold' text-anchor='middle' font-family='sans-serif'>Amplitude Spectrum |bₙ| (Odd Harmonics, 1/n decay)</text>"
                "</svg>"
            ),
            "image_caption": "Fourier amplitude spectrum showing nonzero bars only at n = 1, 3, 5, 7.",
            "options": ["Square wave", "Sawtooth wave", "Pure cosine wave", "Constant DC signal"],
            "correct_index": 0,
            "explanation": "A square wave has half-wave symmetry (only odd harmonics) and jump discontinuities (1/n amplitude decay).",
        },
        {
            "id": "q12",
            "prompt": "[Pictorial] Identify the damping regime of the spring–mass–damper response curve shown below:",
            "image_url": "data:image/svg+xml;utf8," + quote(
                "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 420 170'>"
                "<rect width='420' height='170' rx='10' fill='#0b1324'/>"
                "<line x1='35' y1='90' x2='395' y2='90' stroke='#475569' stroke-width='1.2'/>"
                "<line x1='35' y1='22' x2='35' y2='152' stroke='#64748b' stroke-width='1.5'/>"
                "<path d='M35,34 Q130,52 390,84' fill='none' stroke='#fbbf24' stroke-width='1.3' stroke-dasharray='5,4'/>"
                "<path d='M35,146 Q130,128 390,96' fill='none' stroke='#fbbf24' stroke-width='1.3' stroke-dasharray='5,4'/>"
                "<path d='M35,34 C58,34 65,140 88,140 C112,140 118,48 142,48 C166,48 172,126 196,126 C220,126 226,62 250,62 C274,62 280,112 304,112 C328,112 336,76 360,76 C375,76 382,94 392,90' fill='none' stroke='#38bdf8' stroke-width='2.4'/>"
                "<text x='220' y='20' fill='#cbd5e1' font-size='12' font-weight='bold' text-anchor='middle' font-family='sans-serif'>Displacement x(t) inside envelope ±A·e^(-ζωₙt)</text>"
                "</svg>"
            ),
            "image_caption": "Oscillatory displacement x(t) decaying smoothly inside dashed exponential bounds.",
            "options": ["Underdamped (0 < ζ < 1)", "Critically damped (ζ = 1)", "Overdamped (ζ > 1)", "Undamped (ζ = 0)"],
            "correct_index": 0,
            "explanation": "Decaying oscillations bounded by ±A·e^(−ζωₙt) occur strictly when 0 < ζ < 1 (underdamped).",
        },
    ],
}

DEFAULT_EXPO_QUIZ_BANK = copy.deepcopy(EXPO_QUIZ_BANK)


# ---------- Helpers & Auth ----------

def _normalize_email(email: str) -> str:
    return email.strip().lower()


def _sign_token(role: str, email: str, ttl_seconds: int = 86400) -> str:
    payload = {"role": role, "email": email, "exp": int(time.time()) + ttl_seconds}
    raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    b64 = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    sig = hmac.new(AUTH_SECRET, b64.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{b64}.{sig}"


def _verify_token(token: Optional[str], expected_role: str) -> str:
    if not token:
        return ""
    if expected_role == "admin" and token in admin_tokens:
        return admin_tokens[token]
    if expected_role == "student" and token in student_tokens:
        return student_tokens[token]
    try:
        b64, sig = token.split(".", 1)
        expected_sig = hmac.new(AUTH_SECRET, b64.encode("ascii"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected_sig):
            return ""
        pad = "=" * (-len(b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode((b64 + pad).encode("ascii")).decode("utf-8"))
        if payload.get("role") != expected_role or int(payload.get("exp", 0)) < int(time.time()):
            return ""
        return _normalize_email(payload.get("email", ""))
    except Exception:
        return ""


def _hmac_otp_for_slot(role: str, email: str, slot: int) -> str:
    digest = hmac.new(AUTH_SECRET, f"otp:{role}:{email}:{slot}".encode("utf-8"), hashlib.sha256).digest()
    num = int.from_bytes(digest[:4], "big") % 900000 + 100000
    return f"{num}"


def require_admin(x_admin_token: Optional[str] = Header(default=None)) -> str:
    email = _verify_token(x_admin_token, "admin")
    if not email:
        raise HTTPException(status_code=401, detail="Admin authentication required.")
    return email


def _public_leaderboard() -> List[dict]:
    sorted_list = sorted(leaderboard_db, key=lambda item: item["score"], reverse=True)
    return [
        {
            "id": item["id"],
            "name": item["name"],
            "score": item["score"],
            "total": item["total"],
            "submitted_at": item.get("submitted_at", ""),
        }
        for item in sorted_list
    ]


# ---------- Request Models ----------

class EmailLoginInput(BaseModel):
    email: str
    password: Optional[str] = None


class AdminLoginInput(BaseModel):
    email: str
    passcode: str


class OtpRequestInput(BaseModel):
    email: str
    role: str = "student"


class OtpVerifyInput(BaseModel):
    email: str
    otp: str
    role: str = "student"


class ReferredEmailInput(BaseModel):
    email: str
    role: str = "student"


class ConfigUpdateInput(BaseModel):
    lab_title: Optional[str] = None
    require_referred_gmail: Optional[bool] = None
    enabled_modules: Optional[Dict[str, bool]] = None


class LeaderboardResetInput(BaseModel):
    mode: str = "default"


class QuizSubmission(BaseModel):
    name: str = ""
    answers: Dict[str, int]


class QuestionInput(BaseModel):
    prompt: str
    options: List[str] = []
    option_images: List[str] = []
    image_url: str = ""
    image_caption: str = ""
    correct_index: int
    explanation: str = ""


# ---------- Public / Student Endpoints ----------

@app.get("/api/portal/config")
def get_portal_config():
    return portal_config


@app.get("/api/student/session")
def get_student_session(x_student_token: Optional[str] = Header(default=None)):
    email = _verify_token(x_student_token, "student")
    if not email:
        return {"valid": False, "email": ""}
    if portal_config["require_referred_gmail"]:
        if email not in referred_student_emails and email not in admin_emails:
            return {"valid": False, "email": ""}
    return {"valid": True, "email": email}


@app.post("/api/student/login")
def student_login(payload: EmailLoginInput):
    email = _normalize_email(payload.email)
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid Gmail address.")

    if portal_config["require_referred_gmail"]:
        if email not in referred_student_emails and email not in admin_emails:
            raise HTTPException(
                status_code=403,
                detail="This Gmail is not in the referred access list. Ask an admin to refer your email.",
            )

    if payload.password is not None and payload.password.strip() != STUDENT_PASSCODE:
        raise HTTPException(status_code=401, detail="Invalid student access passcode (default: 24UMA161).")

    token = _sign_token("student", email)
    student_tokens[token] = email
    return {"authenticated": True, "email": email, "token": token}


@app.post("/api/auth/request-otp")
def request_email_otp(payload: OtpRequestInput):
    email = _normalize_email(payload.email)
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")

    if payload.role == "admin":
        if email not in admin_emails:
            raise HTTPException(status_code=403, detail="This Gmail does not have Admin Portal access.")
    else:
        if portal_config["require_referred_gmail"]:
            if email not in referred_student_emails and email not in admin_emails:
                raise HTTPException(status_code=403, detail="This Gmail is not in the referred access list.")

    slot = int(time.time() // 300)
    code = _hmac_otp_for_slot(payload.role, email, slot)
    otp_challenges[f"{payload.role}:{email}"] = {"code": code}
    return {"sent": True, "email": email, "role": payload.role, "demo_otp": code}


@app.post("/api/auth/verify-otp")
def verify_email_otp(payload: OtpVerifyInput):
    email = _normalize_email(payload.email)
    key = f"{payload.role}:{email}"
    submitted = payload.otp.strip()
    record = otp_challenges.get(key)
    slot = int(time.time() // 300)
    valid_stateless = submitted in (
        _hmac_otp_for_slot(payload.role, email, slot),
        _hmac_otp_for_slot(payload.role, email, slot - 1),
    )
    if (not record or record["code"] != submitted) and not valid_stateless:
        raise HTTPException(status_code=401, detail="Invalid or expired OTP code.")
    otp_challenges.pop(key, None)

    token = _sign_token(payload.role, email)
    if payload.role == "admin":
        if email not in admin_emails:
            raise HTTPException(status_code=403, detail="Admin access revoked.")
        admin_tokens[token] = email
    else:
        student_tokens[token] = email
    return {"authenticated": True, "email": email, "role": payload.role, "token": token}


@app.get("/api/quiz/questions")
def get_expo_quiz_questions():
    return {
        "title": EXPO_QUIZ_BANK["title"],
        "description": EXPO_QUIZ_BANK["description"],
        "questions": [
            {
                "id": q["id"],
                "prompt": q["prompt"],
                "options": q["options"],
                "option_images": q.get("option_images", []),
                "image_url": q.get("image_url", ""),
                "image_caption": q.get("image_caption", ""),
            }
            for q in EXPO_QUIZ_BANK["questions"]
        ],
    }


@app.get("/api/leaderboard")
def get_leaderboard():
    return _public_leaderboard()


@app.post("/api/quiz/submit")
def submit_expo_quiz(
    payload: QuizSubmission,
    x_student_token: Optional[str] = Header(default=None),
    x_admin_token: Optional[str] = Header(default=None),
):
    global next_entry_id
    admin_email = _verify_token(x_admin_token, "admin")
    if not admin_email and not portal_config["enabled_modules"].get("quiz", True):
        raise HTTPException(status_code=403, detail="Expo Concept Challenge is currently paused by the admin.")

    submitter_email = admin_email or _verify_token(x_student_token, "student")
    if not admin_email and portal_config["require_referred_gmail"]:
        if not submitter_email:
            raise HTTPException(status_code=401, detail="Please verify a referred Gmail to submit your score.")
        if submitter_email not in referred_student_emails and submitter_email not in admin_emails:
            raise HTTPException(status_code=403, detail="Your Gmail is no longer in the referred allowlist.")

    score = 0
    answered = 0
    review = []
    for q in EXPO_QUIZ_BANK["questions"]:
        chosen = payload.answers.get(q["id"])
        if chosen is not None:
            answered += 1
        is_correct = chosen == q["correct_index"]
        if is_correct:
            score += 1
        review.append({
            "id": q["id"],
            "prompt": q["prompt"],
            "chosen_index": chosen,
            "correct_index": q["correct_index"],
            "is_correct": is_correct,
            "explanation": q["explanation"],
        })

    total = len(EXPO_QUIZ_BANK["questions"])
    record = {
        "id": next_entry_id,
        "name": payload.name.strip() or (submitter_email.split("@")[0] if submitter_email else "Anonymous Visitor"),
        "email": submitter_email or "guest",
        "score": score,
        "total": total,
        "submitted_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    next_entry_id += 1
    leaderboard_db.append(record)
    return {
        "status": "saved",
        "score": score,
        "total": total,
        "answered": answered,
        "review": review,
        "leaderboard": _public_leaderboard(),
    }


# ---------- Admin Endpoints ----------

@app.post("/api/admin/login")
def admin_login(payload: AdminLoginInput):
    email = _normalize_email(payload.email)
    if email not in admin_emails:
        raise HTTPException(status_code=403, detail="This Gmail does not have Admin Portal access.")
    if payload.passcode.strip() != ADMIN_PASSCODE:
        raise HTTPException(status_code=401, detail="Invalid admin passcode.")

    token = _sign_token("admin", email)
    admin_tokens[token] = email
    return {"authenticated": True, "email": email, "token": token}


@app.post("/api/admin/logout")
def admin_logout(x_admin_token: Optional[str] = Header(default=None)):
    if x_admin_token:
        admin_tokens.pop(x_admin_token, None)
    return {"status": "logged_out"}


@app.get("/api/admin/dashboard")
def get_admin_dashboard(admin_email: str = Depends(require_admin)):
    sorted_board = sorted(leaderboard_db, key=lambda item: item["score"], reverse=True)
    total_submissions = len(sorted_board)
    avg_score = round(sum(x["score"] for x in sorted_board) / total_submissions, 2) if total_submissions else 0.0
    top_score = max((x["score"] for x in sorted_board), default=0)

    return {
        "admin_email": admin_email,
        "stats": {
            "total_submissions": total_submissions,
            "average_score": avg_score,
            "top_score": top_score,
            "referred_students_count": len(referred_student_emails),
            "question_count": len(EXPO_QUIZ_BANK["questions"]),
        },
        "config": portal_config,
        "leaderboard": sorted_board,
        "referred_student_emails": referred_student_emails,
        "admin_emails": admin_emails,
    }


@app.post("/api/admin/referred-emails")
def add_referred_email(payload: ReferredEmailInput, _: str = Depends(require_admin)):
    email = _normalize_email(payload.email)
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Invalid email format.")
    target_list = admin_emails if payload.role == "admin" else referred_student_emails
    if email not in target_list:
        target_list.append(email)
    return {"referred_student_emails": referred_student_emails, "admin_emails": admin_emails}


@app.delete("/api/admin/referred-emails")
def remove_referred_email(email: str, role: str = "student", _: str = Depends(require_admin)):
    normalized = _normalize_email(email)
    if role == "admin":
        if normalized in admin_emails:
            if len(admin_emails) <= 1:
                raise HTTPException(status_code=400, detail="Cannot remove the last remaining admin Gmail.")
            admin_emails.remove(normalized)
    else:
        if normalized in referred_student_emails:
            referred_student_emails.remove(normalized)
    return {"referred_student_emails": referred_student_emails, "admin_emails": admin_emails}


@app.patch("/api/admin/config")
def update_portal_config(payload: ConfigUpdateInput, _: str = Depends(require_admin)):
    if payload.lab_title is not None and payload.lab_title.strip():
        portal_config["lab_title"] = payload.lab_title.strip()
    if payload.require_referred_gmail is not None:
        portal_config["require_referred_gmail"] = payload.require_referred_gmail
    if payload.enabled_modules is not None:
        for key, enabled in payload.enabled_modules.items():
            if key in portal_config["enabled_modules"]:
                portal_config["enabled_modules"][key] = bool(enabled)
    return {"config": portal_config}


@app.delete("/api/admin/leaderboard/{entry_id}")
def delete_leaderboard_entry(entry_id: int, _: str = Depends(require_admin)):
    global leaderboard_db
    before = len(leaderboard_db)
    leaderboard_db = [item for item in leaderboard_db if item["id"] != entry_id]
    if len(leaderboard_db) == before:
        raise HTTPException(status_code=404, detail="Leaderboard entry not found.")
    return {"status": "deleted"}


@app.post("/api/admin/leaderboard/reset")
def reset_leaderboard(payload: LeaderboardResetInput, _: str = Depends(require_admin)):
    global leaderboard_db, next_entry_id
    if payload.mode == "clear":
        leaderboard_db = []
    else:
        leaderboard_db = [dict(item) for item in DEFAULT_LEADERBOARD]
        next_entry_id = 3
    return {"status": "reset"}


def _validate_question_input(payload: QuestionInput) -> dict:
    raw_opts = payload.options or []
    raw_imgs = payload.option_images or []
    max_len = max(len(raw_opts), len(raw_imgs))
    cleaned_options = []
    cleaned_opt_images = []
    for i in range(max_len):
        txt = (raw_opts[i] if i < len(raw_opts) else "").strip()
        img = (raw_imgs[i] if i < len(raw_imgs) else "").strip()
        if txt or img:
            cleaned_options.append(txt or f"Option {len(cleaned_options) + 1}")
            cleaned_opt_images.append(img)

    if len(cleaned_options) < 2:
        raise HTTPException(status_code=400, detail="Provide at least 2 options (text or pictorial).")
    if payload.correct_index < 0 or payload.correct_index >= len(cleaned_options):
        raise HTTPException(status_code=400, detail="Correct option index is out of range.")
    if not payload.prompt.strip():
        raise HTTPException(status_code=400, detail="Question prompt cannot be empty.")

    return {
        "prompt": payload.prompt.strip(),
        "options": cleaned_options,
        "option_images": cleaned_opt_images,
        "image_url": (payload.image_url or "").strip(),
        "image_caption": (payload.image_caption or "").strip(),
        "correct_index": payload.correct_index,
        "explanation": payload.explanation.strip() or "No explanation provided.",
    }


@app.get("/api/admin/questions")
def get_admin_questions(_: str = Depends(require_admin)):
    return {"bank": copy.deepcopy(EXPO_QUIZ_BANK)}


@app.post("/api/admin/questions/reset")
def reset_admin_questions(_: str = Depends(require_admin)):
    global EXPO_QUIZ_BANK
    EXPO_QUIZ_BANK = copy.deepcopy(DEFAULT_EXPO_QUIZ_BANK)
    return {"status": "reset", "bank": copy.deepcopy(EXPO_QUIZ_BANK)}


@app.post("/api/admin/questions")
def add_admin_question(payload: QuestionInput, _: str = Depends(require_admin)):
    validated = _validate_question_input(payload)
    new_q = {"id": f"q_{secrets.token_hex(3)}", **validated}
    EXPO_QUIZ_BANK["questions"].append(new_q)
    return {"status": "added", "question": new_q}


@app.put("/api/admin/questions/{question_id}")
def update_admin_question(question_id: str, payload: QuestionInput, _: str = Depends(require_admin)):
    validated = _validate_question_input(payload)
    for q in EXPO_QUIZ_BANK["questions"]:
        if q["id"] == question_id:
            q.update(validated)
            return {"status": "updated", "question": q}
    raise HTTPException(status_code=404, detail="Question not found.")


@app.delete("/api/admin/questions/{question_id}")
def delete_admin_question(question_id: str, _: str = Depends(require_admin)):
    if len(EXPO_QUIZ_BANK["questions"]) <= 1:
        raise HTTPException(status_code=400, detail="Keep at least 1 challenge question.")
    before = len(EXPO_QUIZ_BANK["questions"])
    EXPO_QUIZ_BANK["questions"] = [q for q in EXPO_QUIZ_BANK["questions"] if q["id"] != question_id]
    if len(EXPO_QUIZ_BANK["questions"]) == before:
        raise HTTPException(status_code=404, detail="Question not found.")
    return {"status": "deleted"}

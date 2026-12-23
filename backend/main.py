import asyncio
from contextlib import asynccontextmanager
import os
import re
import sys
import time
import urllib.request

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from auth import resume_history_db
from auth import user_db as auth_db
from auth.auth_routes import router as auth_router
from ml_pipeline.model_manager import ModelManager
from ml_pipeline.semantic_matcher import (
    calibrate_recruiter_ats_score,
    semantic_jd_match,
    semantic_skill_match,
)
from ml_pipeline.synthetic_data import COMPANIES
from routers import federated
from routes.features import router as features_router
from routes.interview import router as interview_router
from routes.resume_history import router as resume_history_router
from services.company_discovery import search_companies
from services.interview_engine import grade_answer_against_rubric
from services.jd_fetcher import fetch_company_jd, fetch_company_postings_raw
from services.salary_service import fetch_live_salary_estimate
from utils.cv_parser import (
    SUPPORTED_CV_EXTENSIONS,
    extract_text_from_file,
    extract_text_from_pdf,
    parse_cv_text,
)
from utils.limiter import (
    limiter,
    HAS_SLOWAPI,
    RateLimitExceeded,
    _rate_limit_exceeded_handler,
    RATE_ANALYZE,
)
from utils.logger import logger
from utils.middleware import RequestIDMiddleware, TimingMiddleware


def _load_dotenv_if_present():
    for env_path in [
        ".env",
        os.path.join(os.path.dirname(__file__), ".env"),
        os.path.join(os.path.dirname(__file__), "..", ".env"),
    ]:
        if os.path.isfile(env_path):
            with open(env_path, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if line and not line.startswith("#") and "=" in line:
                        k, v = line.split("=", 1)
                        k = k.strip()
                        v = v.strip().strip("'\"")
                        if k not in os.environ:
                            os.environ[k] = v


_load_dotenv_if_present()


def _validate_env():
    """Warn or validate security-critical env vars without crashing CI/fallback."""
    jwt_secret = os.getenv("JWT_SECRET_KEY", "").strip()
    if not jwt_secret:
        print(
            "[STARTUP NOTICE] JWT_SECRET_KEY env var not set; "
            "falling back to persistent cryptographic secret managed by auth_utils.",
            file=sys.stderr,
        )
        return
    if len(jwt_secret) < 32:
        print(
            f"[STARTUP WARNING] JWT_SECRET_KEY is short ({len(jwt_secret)} chars); "
            "32+ characters recommended.",
            file=sys.stderr,
        )


_validate_env()  # Called at module load time before any endpoint is registered

# Initialize Model Manager singleton
model_manager = ModelManager()


@asynccontextmanager
async def lifespan(app_instance: FastAPI):
    _t0 = time.time()
    logger.info("startup_begin", extra={"stage": "startup", "status": "begin"})
    keepalive_handle = None
    try:
        # Phase 1: Fast SQLite initialization (WAL + busy timeout)
        _t1 = time.time()
        auth_db.init_db()
        resume_history_db.init_db()
        logger.info(
            "startup_db_ready",
            extra={
                "stage": "db_init",
                "status": "complete",
                "duration_s": round(time.time() - _t1, 2),
            },
        )

        # Phase 2: Load ML artifacts off the event loop so /health responds immediately
        _t2 = time.time()
        loaded = await asyncio.to_thread(model_manager.load_models)
        if not loaded:
            logger.info(
                "startup_model_train_begin",
                extra={"stage": "model_train", "status": "begin"},
            )
            await asyncio.to_thread(model_manager.train_models)
            logger.info(
                "startup_model_train_complete",
                extra={
                    "stage": "model_train",
                    "status": "complete",
                    "duration_s": round(time.time() - _t2, 2),
                },
            )
        else:
            logger.info(
                "startup_model_loaded",
                extra={
                    "stage": "model_load",
                    "status": "complete",
                    "duration_s": round(time.time() - _t2, 2),
                },
            )
    except Exception as exc:
        logger.error(
            "startup_error",
            extra={"stage": "startup", "status": "error", "error": str(exc)},
            exc_info=True,
        )

    keepalive_handle = asyncio.create_task(keep_alive_task())
    logger.info(
        "startup_complete",
        extra={
            "stage": "startup",
            "status": "complete",
            "total_duration_s": round(time.time() - _t0, 2),
        },
    )
    try:
        yield
    finally:
        if keepalive_handle:
            keepalive_handle.cancel()


app = FastAPI(title="TonyCV API", version="2.0.0", lifespan=lifespan)

# ── CORS Configuration ─────────────────────────────────────────────────────
# Per browser spec: allow_credentials=True is incompatible with allow_origins=["*"].
# We use an explicit allowlist driven by ALLOWED_ORIGINS env var.
# Render sets this via render.yaml; local dev always gets localhost:5173.
_env_origins = os.environ.get("ALLOWED_ORIGINS", "")
_extra_origins = [o.strip() for o in _env_origins.split(",") if o.strip()]

ALLOWED_ORIGINS = list(
    {
        "http://localhost:5173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
        "https://tonycv-ai.vercel.app",
        "https://tonyaicv.netlify.app",
        *_extra_origins,
    }
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

logger.info(
    "CORS configured",
    extra={"allowed_origins": ALLOWED_ORIGINS},
)

# Setup SRE Observability Middleware
app.add_middleware(TimingMiddleware)
app.add_middleware(RequestIDMiddleware)

if HAS_SLOWAPI:
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)


# Global Exception Handler
@app.exception_handler(Exception)
async def global_exception_handler(request, exc):
    logger.error(
        "Unhandled Exception",
        extra={"endpoint": request.url.path, "error": str(exc)},
        exc_info=True,
    )
    return JSONResponse(
        status_code=500,
        content={
            "detail": "An unexpected error occurred. Our team has been notified. Please try again later."
        },
    )


# Initialize routers & observability
app.include_router(auth_router)

app.include_router(features_router)
app.include_router(interview_router)
app.include_router(resume_history_router)
app.include_router(federated.router)


# Routers mounted; ModelManager is initialized above before lifespan


# ── Health / Liveness Endpoint ─────────────────────────────────────────────
# Required by render.yaml (healthCheckPath: /health) and the keepalive workflow.
# MUST remain lightweight — no ML inference, no DB queries, no file I/O.
@app.get("/health", tags=["Health"])
async def health_check():
    """Lightweight liveness probe for Render and the GitHub Actions keepalive cron.

    Returns HTTP 200 with status='healthy' as soon as the application is running.
    The frontend polls this endpoint to detect Render cold-start completion before
    submitting the expensive /analyze request.
    """
    return {
        "status": "healthy",
        "service": "TonyCV API",
        "version": app.version,
        "environment": os.environ.get("RENDER_ENV", "development"),
    }


@app.get("/health/live", tags=["Health"])
async def health_live():
    """Liveness probe — confirms FastAPI process is alive and accepting requests."""
    return {"status": "alive", "timestamp": time.time()}


@app.get("/health/ready", tags=["Health"])
async def health_ready():
    """Readiness probe — confirms application is ready for business requests."""
    db_ok = True
    try:
        auth_db.get_connection().close()
    except Exception:
        db_ok = False

    return {
        "status": "ready" if db_ok else "degraded",
        "database": "connected" if db_ok else "error",
        "models_loaded": (
            model_manager.is_trained if hasattr(model_manager, "is_trained") else True
        ),
        "timestamp": time.time(),
    }


@app.get("/", tags=["Health"])
async def root():
    """Root endpoint — service discovery and warm-up ping."""
    return {
        "service": "TonyCV API",
        "status": "running",
        "docs": "/docs",
        "health": "/health",
    }


class AnalysisRequest(BaseModel):
    cv_text: str
    cgpa: float
    target_company: str
    experience_level: str = "fresher"


# Job categories with required skills and experience weights
JOB_CATEGORIES = {
    "Software Engineer": {
        "skills": [
            "Python",
            "Java",
            "C++",
            "JavaScript",
            "SQL",
            "Git",
            "Data Structures",
        ],
        "weights": {"fresher": 0.85, "experienced": 1.0, "highly_experienced": 0.95},
        "min_cgpa": 7.0,
    },
    "Data Scientist": {
        "skills": [
            "Python",
            "Machine Learning",
            "Data Analysis",
            "SQL",
            "Pandas",
            "NumPy",
            "TensorFlow",
        ],
        "weights": {"fresher": 0.6, "experienced": 0.9, "highly_experienced": 1.0},
        "min_cgpa": 7.5,
    },
    "ML Engineer": {
        "skills": [
            "Python",
            "Machine Learning",
            "Deep Learning",
            "TensorFlow",
            "PyTorch",
            "Docker",
            "AWS",
        ],
        "weights": {"fresher": 0.5, "experienced": 0.85, "highly_experienced": 1.0},
        "min_cgpa": 8.0,
    },
    "Frontend Developer": {
        "skills": [
            "JavaScript",
            "React",
            "TypeScript",
            "HTML",
            "CSS",
            "Vue.js",
            "Angular",
        ],
        "weights": {"fresher": 0.9, "experienced": 1.0, "highly_experienced": 0.9},
        "min_cgpa": 6.5,
    },
    "Backend Developer": {
        "skills": ["Python", "Java", "Node.js", "SQL", "PostgreSQL", "Docker", "AWS"],
        "weights": {"fresher": 0.75, "experienced": 1.0, "highly_experienced": 0.95},
        "min_cgpa": 7.0,
    },
    "DevOps Engineer": {
        "skills": [
            "Docker",
            "Kubernetes",
            "AWS",
            "Terraform",
            "Jenkins",
            "Git",
            "Python",
        ],
        "weights": {"fresher": 0.4, "experienced": 0.85, "highly_experienced": 1.0},
        "min_cgpa": 7.0,
    },
    "Cloud Architect": {
        "skills": [
            "AWS",
            "Azure",
            "GCP",
            "Docker",
            "Kubernetes",
            "Terraform",
            "Python",
        ],
        "weights": {"fresher": 0.3, "experienced": 0.7, "highly_experienced": 1.0},
        "min_cgpa": 7.5,
    },
    "Full Stack Developer": {
        "skills": ["JavaScript", "React", "Node.js", "Python", "SQL", "Git", "Docker"],
        "weights": {"fresher": 0.8, "experienced": 1.0, "highly_experienced": 0.9},
        "min_cgpa": 6.5,
    },
}


def compute_hiring_analysis(candidate_skills, cgpa, experience_level):
    """Compute hiring chance percentages for different job categories."""
    results = []
    exp_key = experience_level.lower().replace(" ", "_")
    if exp_key not in ["fresher", "experienced", "highly_experienced"]:
        exp_key = "fresher"

    for role, config in JOB_CATEGORIES.items():
        req_skills = config["skills"]

        sem_res = semantic_skill_match(
            candidate_skills, req_skills, similarity_threshold=0.55
        )
        skill_match = sem_res["skill_match_pct"]
        matched_display = sem_res["matched_skills"]
        missing_display = sem_res["missing_skills"]

        # Experience weight
        exp_weight = config["weights"].get(exp_key, 0.5)

        # CGPA factor
        cgpa_factor = (
            min(1.0, cgpa / config["min_cgpa"]) if config["min_cgpa"] > 0 else 1.0
        )

        # Composite hiring chance (deterministic — no random noise)
        base_chance = (
            (skill_match * 0.5) + (cgpa_factor * 100 * 0.2) + (exp_weight * 100 * 0.3)
        )
        hiring_chance = max(5.0, min(98.0, base_chance))

        # Determine recommendation level
        if hiring_chance >= 75:
            recommendation = "Highly Recommended"
        elif hiring_chance >= 50:
            recommendation = "Good Fit"
        elif hiring_chance >= 30:
            recommendation = "Moderate Fit"
        else:
            recommendation = "Needs Improvement"

        results.append(
            {
                "role": role,
                "hiring_chance": round(hiring_chance, 1),
                "skill_match": round(skill_match, 1),
                "experience_fit": round(exp_weight * 100, 1),
                "recommendation": recommendation,
                "matched_skills": matched_display,
                "missing_skills": missing_display,
            }
        )

    # Sort by hiring chance descending
    results.sort(key=lambda x: x["hiring_chance"], reverse=True)

    # Determine best fit category
    best_fit = results[0] if results else None

    # Experience category label
    exp_labels = {
        "fresher": "Fresher (0-1 years)",
        "experienced": "Experienced (2-5 years)",
        "highly_experienced": "Highly Experienced (5+ years)",
    }

    return {
        "experience_category": exp_labels.get(exp_key, "Fresher (0-1 years)"),
        "best_fit_role": best_fit["role"] if best_fit else "Unknown",
        "best_fit_chance": best_fit["hiring_chance"] if best_fit else 0,
        "job_analysis": results,
    }


class AnalysisResponse(BaseModel):
    placement_probability: float
    placement_status: str
    skill_match_pct: float
    matched_skills: list[str]
    missing_skills: list[str]
    extracted_entities: dict
    cv_text: str
    keyword_highlights: list[dict]
    github_analysis: list[dict] | None = None
    market_pulse_adjustments: dict | None = None
    hiring_analysis: dict | None = None
    experience_level: str | None = None
    match_details: list[dict] | None = None
    target_role: str | None = None
    file_parser: str | None = None
    jd_context: dict | None = None
    comparison_metrics: dict | None = None
    score_explanation: list[dict] | None = None
    requirement_matches: list[dict] | None = None
    ats_breakdown: dict | None = None
    salary_estimate: dict | None = None


async def keep_alive_task():
    """Background task to keep the Render free tier server awake by pinging its own health endpoint."""
    url = os.environ.get("RENDER_EXTERNAL_URL")
    if not url:
        logger.info("RENDER_EXTERNAL_URL not set. Keep-alive task is disabled.")
        return

    health_url = f"{url}/health"
    logger.info(f"Starting keep-alive task for {health_url}...")

    while True:
        try:
            # Wait 14 minutes (840 seconds) between pings to prevent Render from sleeping (15 min timeout)
            await asyncio.sleep(840)
            logger.info(f"Pinging {health_url} to keep server awake...")
            req = urllib.request.Request(
                health_url, headers={"User-Agent": "KeepAlive/1.0"}
            )

            def _ping():
                with urllib.request.urlopen(req, timeout=10) as response:
                    return response.getcode()

            status = await asyncio.to_thread(_ping)
            logger.info(f"Keep-alive ping successful: HTTP {status}")
        except asyncio.CancelledError:
            logger.info("Keep-alive task cancelled during shutdown.")
            break
        except Exception as e:
            logger.error(f"Keep-alive ping failed: {e}")


@app.get("/companies")
async def get_companies():
    """Returns legacy company list alongside search capability"""
    return {"companies": COMPANIES}


@app.get("/companies/search")
async def search_worldwide_companies(q: str = "", limit: int = 10):
    """Dynamic worldwide tech company search (Clearbit, Greenhouse, Lever, JSearch, Adzuna, SQLite cache)."""
    return await search_companies(q, limit=max(1, min(25, limit)))


@app.get("/metrics")
async def get_metrics():
    """Returns the evaluation metrics of the trained model"""
    if not model_manager.metrics:
        model_manager.load_models()
    if not model_manager.metrics:
        raise HTTPException(
            status_code=503,
            detail="Model metrics are unavailable. Models have not been loaded yet.",
        )
    return model_manager.metrics


@app.get("/market-pulse")
async def get_market_pulse():
    """Returns industry hiring skill demand trends."""
    return {
        "trending": [
            {"skill": "Python / FastAPI", "growth": "+34%"},
            {"skill": "LLMs / RAG", "growth": "+42%"},
            {"skill": "Docker / Kubernetes", "growth": "+28%"},
        ],
        "declining": [
            {"skill": "jQuery", "drop": "-16%"},
            {"skill": "SVN", "drop": "-22%"},
        ],
    }


@app.post("/analyze", response_model=AnalysisResponse)
@limiter.limit(RATE_ANALYZE)
async def analyze_cv(
    request: Request,
    cv_file: UploadFile | str = File(...),
    cgpa: float | None = Form(None),
    target_company: str | None = Form(None),
    target_role: str | None = Form("Software Engineer"),
    job_description: str | None = Form(""),
    github_url: str | None = Form(""),
    experience_level: str | None = Form("fresher"),
):
    # 1. Read and parse multi-format CV (PDF, DOCX, or PNG/JPG/WEBP image)
    MAX_CV_UPLOAD_BYTES = 10 * 1024 * 1024  # 10 MB
    filename = (
        "" if isinstance(cv_file, str) else (cv_file.filename or "").strip().lower()
    )
    content_type = (
        "" if isinstance(cv_file, str) else (cv_file.content_type or "").lower()
    )
    if not filename or not filename.endswith(SUPPORTED_CV_EXTENSIONS):
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are supported natively; please upload a PDF, DOCX, or PNG/JPG/WEBP resume image.",
        )

    try:
        chunks = []
        total = 0
        while True:
            chunk = await cv_file.read(1024 * 1024)
            if not chunk:
                break
            total += len(chunk)
            if total > MAX_CV_UPLOAD_BYTES:
                raise HTTPException(
                    status_code=413,
                    detail="File exceeds the 10 MB upload limit.",
                )
            chunks.append(chunk)
        file_bytes = b"".join(chunks)

        if filename.endswith(".pdf"):
            cv_text = await asyncio.wait_for(
                asyncio.to_thread(extract_text_from_pdf, file_bytes), timeout=20.0
            )
            file_parser = "pymupdf"
        else:
            cv_text, file_parser = await asyncio.wait_for(
                asyncio.to_thread(
                    extract_text_from_file, file_bytes, filename, content_type
                ),
                timeout=25.0,
            )
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except asyncio.TimeoutError:
        logger.error("CV Parsing Timeout", extra={"cv_filename": filename})
        raise HTTPException(
            status_code=408,
            detail="Resume parsing timed out. The file might be too large or complex.",
        )
    except Exception as e:
        logger.error(
            "CV Parsing Error", extra={"error": str(e), "cv_filename": filename}
        )
        raise HTTPException(
            status_code=500, detail=f"Failed to read resume file: {e!s}"
        )

    if not cv_text.strip():
        hint = (
            "Image OCR requires GEMINI_API_KEY, GROQ_API_KEY, or pytesseract installed; try uploading a selectable PDF or DOCX."
            if file_parser == "vision-ocr"
            else "The uploaded file appears to be empty or unreadable."
        )
        raise HTTPException(status_code=400, detail=hint)

    # Offload CPU-heavy NLP parsing so concurrent /auth or /health requests stay non-blocking
    parsed_cv = await asyncio.to_thread(parse_cv_text, cv_text)
    candidate_skills = parsed_cv["skills"]

    # Deterministic CGPA auto-extraction
    if cgpa is None:
        cgpa_match = re.search(
            r"(?:cgpa|gpa)[:\s]+([0-9]+(?:\.[0-9]+)?)(?:\s*/\s*[0-9]+)?",
            cv_text,
            re.IGNORECASE,
        )
        if cgpa_match:
            try:
                cgpa = float(cgpa_match.group(1))
                if cgpa <= 4.0:
                    cgpa = (cgpa / 4.0) * 10.0
            except Exception:
                cgpa = 8.0
        else:
            cgpa = 8.0

    if cgpa < 0 or cgpa > 10:
        cgpa = 8.0

    # Target company resolution (supports arbitrary Greenhouse/Lever companies or defaults)
    if not target_company or target_company in ("null", "undefined"):
        detected_company = next(
            (c for c in COMPANIES if c.lower() in cv_text.lower()), None
        )
        target_company = detected_company or COMPANIES[0]

    # GitHub Profile Auto-extraction
    extracted_github = ""
    github_match = re.search(
        r"(?:github\.com/)([a-zA-Z0-9_\-]+)", cv_text, re.IGNORECASE
    )
    if github_match:
        extracted_github = f"https://github.com/{github_match.group(1)}"
    if not github_url or "github.com" not in github_url.lower():
        github_url = extracted_github or ""

    # 2. Fetch live Company + Role JD + live postings for compensation
    clean_role = (target_role or "Software Engineer").strip()
    jd_ctx, live_postings = await asyncio.gather(
        fetch_company_jd(
            target_company=target_company,
            target_role=clean_role,
            user_jd=(job_description or "").strip(),
            allow_live=True,
        ),
        (
            fetch_company_postings_raw(target_company, clean_role)
            if target_company
            else asyncio.sleep(0, result=[])
        ),
    )

    # 3. 2-Stage Semantic JD Alignment + Calibrated Recruiter ATS Scoring
    jd_match_res = await asyncio.to_thread(
        semantic_jd_match,
        cv_text,
        jd_ctx.get("jd_text", ""),
        candidate_skills,
        jd_ctx.get("required_skills", []),
        jd_ctx.get("responsibilities", []),
        jd_ctx.get("preferred_skills", []),
    )

    matched_skills = jd_match_res["matched_skills"]
    missing_skills = jd_match_res["missing_skills"]
    jd_skill_match = float(
        jd_match_res.get("weighted_skill_match_pct", jd_match_res["skill_match_pct"])
    )
    exp_align_pct = float(jd_match_res.get("experience_alignment_pct", jd_skill_match))

    ats_cal = await asyncio.to_thread(
        calibrate_recruiter_ats_score,
        cv_text,
        jd_ctx.get("jd_text", ""),
        clean_role,
        experience_level or "fresher",
        jd_match_res,
        cgpa,
    )
    blended_prob = float(ats_cal["calibrated_score"])
    placement_status = ats_cal["placement_status"]

    comparison_metrics = {
        "skill_match": round(jd_skill_match, 1),
        "doc_similarity": ats_cal["doc_similarity_pct"],
        "experience_alignment": ats_cal["experience_alignment_pct"],
        "seniority_fit": ats_cal["seniority_fit_pct"],
        "industry_avg": 65.0,
        "top_candidate": 88.0,
    }

    score_explanation = []
    if jd_skill_match < 40:
        score_explanation.append(
            {
                "factor": "Core JD Skill Gap (Recruiter Gate Active)",
                "impact": "Critical",
                "detail": f"Only {jd_skill_match:.0f}% weighted match against required {target_company} {clean_role} skills ({jd_ctx.get('jd_source', 'role_fallback')} JD). Recruiters typically screen out <40% core skill overlap.",
                "pct": min(55, max(15, round(100 - jd_skill_match))),
            }
        )
    elif jd_skill_match < 75:
        score_explanation.append(
            {
                "factor": "Moderate JD Alignment",
                "impact": "High",
                "detail": f"{jd_skill_match:.0f}% weighted skill match against {jd_ctx.get('jd_title', clean_role)}. Reaching 80%+ raises shortlisting odds.",
                "pct": min(30, round(100 - jd_skill_match)),
            }
        )
    else:
        score_explanation.append(
            {
                "factor": "Strong Core Skill Alignment",
                "impact": "Low",
                "detail": f"{jd_skill_match:.0f}% of weighted required skills matched cleanly for {jd_ctx.get('jd_title', clean_role)}.",
                "pct": 10,
            }
        )

    if ats_cal["seniority_gap_years"] >= 2.0:
        score_explanation.append(
            {
                "factor": "Experience / Seniority Gap",
                "impact": "High",
                "detail": f"JD expects ~{ats_cal['jd_required_years_min']:.0f}+ yrs experience while CV reflects ~{ats_cal['candidate_years_est']:.1f} yrs.",
                "pct": min(30, round(ats_cal["seniority_gap_years"] * 5)),
            }
        )

    if missing_skills:
        score_explanation.append(
            {
                "factor": "Missing Target JD Skills",
                "impact": "High" if len(missing_skills) >= 3 else "Medium",
                "detail": f"Key JD skills not highlighted in CV: {', '.join(missing_skills[:5])}.",
                "pct": min(35, len(missing_skills) * 6),
            }
        )

    score_explanation.append(
        {
            "factor": "Full-CV & Bullet Keyword Alignment",
            "impact": "Medium" if exp_align_pct < 65 else "Low",
            "detail": f"Full-document ATS similarity is {ats_cal['doc_similarity_pct']:.0f}% and bullet alignment is {exp_align_pct:.0f}%.",
            "pct": max(5, round(abs(100 - exp_align_pct) * 0.25)),
        }
    )

    salary_task = fetch_live_salary_estimate(
        role=clean_role,
        company=target_company or "",
        location=jd_ctx.get("jd_location") or "Remote",
        experience_years=ats_cal["candidate_years_est"],
        prefetched_postings=live_postings,
    )

    # 4. Build keyword highlights for NLP heatmap
    keyword_highlights = []
    cv_text_lower = cv_text.lower()
    for skill in matched_skills:
        idx = cv_text_lower.find(skill.lower())
        if idx != -1:
            keyword_highlights.append({"word": skill, "type": "matched", "index": idx})
    for skill in missing_skills:
        keyword_highlights.append({"word": skill, "type": "missing", "index": -1})

    # 5. Deterministic GitHub / Profile Check
    github_username = "candidate"
    github_match_user = re.search(r"github\.com/([^/]+)", github_url)
    if github_match_user:
        github_username = github_match_user.group(1)

    github_analysis = []
    if github_url and "github.com" in github_url.lower():
        github_analysis.append(
            {
                "issue": "GitHub Profile Linked",
                "severity": "Info",
                "detail": f"Detected github.com/{github_username} with {len(matched_skills)} JD-aligned skills ready for repository review.",
            }
        )
        if missing_skills:
            github_analysis.append(
                {
                    "issue": f"Showcase {', '.join(missing_skills[:2])}",
                    "severity": "Medium",
                    "detail": f"Pin public repositories demonstrating {', '.join(missing_skills[:2])} on github.com/{github_username}.",
                }
            )
    else:
        github_analysis.append(
            {
                "issue": "No GitHub Link Provided",
                "severity": "Info",
                "detail": "Add a GitHub URL to verify practical project implementations alongside your CV.",
            }
        )

    # 6. Deterministic Market Pulse
    market_pulse = {
        "boost_applied": len(matched_skills) >= 3,
        "trending_matched": matched_skills[0] if matched_skills else "None",
    }

    # 7. Hiring Analysis & Live Salary Lookup concurrently
    hiring_task = asyncio.to_thread(
        compute_hiring_analysis,
        candidate_skills,
        cgpa,
        experience_level or "fresher",
    )
    hiring_analysis, salary_estimate = await asyncio.gather(hiring_task, salary_task)

    return AnalysisResponse(
        placement_probability=blended_prob,
        placement_status=placement_status,
        skill_match_pct=round(jd_skill_match, 1),
        matched_skills=matched_skills,
        missing_skills=missing_skills,
        extracted_entities={
            "organizations": parsed_cv["organizations"],
            "locations": parsed_cv["locations"],
        },
        cv_text=cv_text,
        keyword_highlights=keyword_highlights,
        github_analysis=github_analysis,
        market_pulse_adjustments=market_pulse,
        hiring_analysis=hiring_analysis,
        experience_level=experience_level or "fresher",
        match_details=jd_match_res.get("match_details", []),
        target_role=clean_role,
        file_parser=file_parser,
        jd_context=jd_ctx,
        comparison_metrics=comparison_metrics,
        score_explanation=score_explanation,
        requirement_matches=jd_match_res.get("requirement_matches", []),
        ats_breakdown=ats_cal,
        salary_estimate=salary_estimate,
    )


class EvaluateAnswerRequest(BaseModel):
    question: str
    answer: str
    category: str = "Technical"


@app.post("/evaluate-answer")
async def evaluate_answer(req: EvaluateAnswerRequest):
    """Deterministic rubric-based interview response evaluator (0-100%)."""
    return await grade_answer_against_rubric(
        question=req.question,
        user_answer=req.answer,
        key_concepts=[
            "architecture",
            "testing",
            "tradeoffs",
            "metrics",
            "python",
            "react",
        ],
    )

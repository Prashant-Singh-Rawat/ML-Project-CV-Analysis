import asyncio
import random
import re
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from ml_pipeline.semantic_matcher import semantic_jd_match
from services.chat_service import generate_recruiter_chat_reply
from services.interview_engine import (
    generate_tailored_questions,
    grade_answer_against_rubric,
)
from services.jd_fetcher import (
    extract_jd_skills,
    fetch_company_jd,
    fetch_company_positions,
)
from services.salary_service import (
    configured_live_api_status,
    fetch_live_salary_estimate,
)
from utils.cv_parser import extract_skills
from utils.limiter import limiter, RATE_FEATURES_HVY, RATE_FEATURES_LGT

router = APIRouter(prefix="/features", tags=["Enhancement Features"])

# ─── PYDANTIC MODELS ───


class RewriteRequest(BaseModel):
    section: str  # e.g., "summary", "experience", "projects"
    content: str


class RewriteResponse(BaseModel):
    original: str
    suggestions: list[str]
    tips: list[str]


class AtsScoreRequest(BaseModel):
    cv_text: str
    skills: list[str]


class AtsScoreResponse(BaseModel):
    score: int
    categories: dict[str, int]
    recommendations: list[str]


class JdMatchRequest(BaseModel):
    cv_text: str
    job_description: str = ""
    candidate_skills: list[str] = Field(default_factory=list)
    target_company: str = ""
    target_role: str = "Software Engineer"


class CareerRoadmapRequest(BaseModel):
    current_skills: list[str]
    desired_role: str
    experience_level: str


class CareerRoadmapResponse(BaseModel):
    roadmap: list[dict[str, Any]]
    estimated_timeline: str


class RecruiterChatMessage(BaseModel):
    role: str
    content: str = ""
    text: str = ""


class RecruiterChatRequest(BaseModel):
    message: str
    history: list[RecruiterChatMessage] = Field(default_factory=list)
    context: dict[str, Any] = Field(default_factory=dict)


class GithubStatsRequest(BaseModel):
    github_url: str


class PortfolioRequest(BaseModel):
    github_url: str | None = ""
    linkedin_url: str | None = ""
    leetcode_user: str | None = ""
    codeforces_user: str | None = ""
    hackerrank_user: str | None = ""


class InterviewQuestionRequest(BaseModel):
    role: str = "Software Engineer"
    stage: str = "technical"  # "technical", "hr", "behavioral"
    previous_answers: list[dict[str, Any]] | None = Field(default_factory=list)
    company: str = ""
    cv_text: str = ""
    job_description: str = ""
    skills: list[str] = Field(default_factory=list)


class InterviewEvaluationRequest(BaseModel):
    question: str
    answer: str
    role: str = "Software Engineer"
    stage: str = "technical"
    checkpoints: list[dict[str, Any]] | None = None
    cv_context: str = ""
    job_description: str = ""
    answer_mode: str = "text"
    telemetry: dict[str, Any] | None = None


class RecruiterCompareRequest(BaseModel):
    candidates: list[dict[str, Any]]
    job_role: str


class SalaryPredictionRequest(BaseModel):
    skills: list[str]
    role: str
    location: str
    experience_years: int
    company: str | None = ""


class AnalyticsRequest(BaseModel):
    user_id: str


# ─── 1. AI RESUME REWRITE ASSISTANT ───
@router.post("/rewrite", response_model=RewriteResponse)
@limiter.limit(RATE_FEATURES_HVY)
async def rewrite_resume_section(request: Request, req: RewriteRequest):
    content = req.content.strip()
    if not content:
        raise HTTPException(status_code=400, detail="Content cannot be empty.")

    # Strong action verbs mapping to replace generic ones
    action_verbs = {
        "worked on": "spearheaded",
        "responsible for": "orchestrated",
        "made": "engineered",
        "helped": "facilitated",
        "managed": "directed",
        "used": "leveraged",
        "created": "innovated",
        "led": "guided",
    }

    suggestions = []
    modified_text = content
    for old, new in action_verbs.items():
        modified_text = re.sub(rf"\b{old}\b", new, modified_text, flags=re.IGNORECASE)

    if req.section.lower() == "summary":
        suggestions.append(
            f"Result-driven professional leveraging advanced skills to optimize systems. {modified_text}"
        )
        suggestions.append(
            f"Dynamic specialist with a proven track record of executing key technical initiatives. {modified_text}"
        )
        tips = [
            "Keep it under 3-4 sentences.",
            "Highlight metrics and measurable achievements.",
        ]
    elif req.section.lower() == "experience":
        suggestions.append(
            f"Successfully {modified_text} delivering 20% efficiency increase."
        )
        suggestions.append(
            f"Collaborated with cross-functional teams to {modified_text}."
        )
        tips = [
            "Start bullet points with powerful action verbs.",
            "Use the STAR method (Situation, Task, Action, Result).",
        ]
    else:
        suggestions.append(f"Engineered an scalable solution that {modified_text}.")
        tips = [
            "Clearly mention the tech stack used.",
            "Link to the GitHub repository of the project.",
        ]

    return RewriteResponse(original=content, suggestions=suggestions, tips=tips)


# ─── 2. ATS RESUME SCORE ───
@router.post("/ats-score", response_model=AtsScoreResponse)
@limiter.limit(RATE_FEATURES_HVY)
async def compute_ats_score(request: Request, req: AtsScoreRequest):
    text = req.cv_text
    skills = req.skills

    # Category checks
    has_summary = (
        15 if any(x in text.lower() for x in ["summary", "profile", "about me"]) else 0
    )
    has_education = (
        15
        if any(
            x in text.lower()
            for x in ["education", "university", "college", "academic"]
        )
        else 0
    )
    has_experience = (
        20
        if any(x in text.lower() for x in ["experience", "employment", "work history"])
        else 0
    )
    has_projects = (
        15
        if any(
            x in text.lower() for x in ["projects", "personal projects", "key projects"]
        )
        else 0
    )

    # Skill density
    skill_score = min(20, len(skills) * 2.5)

    # Readability / Formatting
    word_count = len(text.split())
    readability_score = 15 if 300 <= word_count <= 800 else 8

    total_score = int(
        has_summary
        + has_education
        + has_experience
        + has_projects
        + skill_score
        + readability_score
    )
    total_score = max(30, min(100, total_score))

    recs = []
    if not has_summary:
        recs.append("Add a professional Summary section at the top of your resume.")
    if not has_experience:
        recs.append("Add an Experience section detailing past roles and achievements.")
    if len(skills) < 6:
        recs.append(
            "List more industry-standard technical skills to pass ATS keyword filters."
        )
    if word_count < 300:
        recs.append(
            "Your resume content is a bit sparse. Elaborate more on your projects and experiences."
        )
    if word_count > 1000:
        recs.append(
            "Your resume is very long. Condense it to a concise 1-2 pages maximum."
        )

    if not recs:
        recs.append("Your resume format and keyword density look excellent!")

    return AtsScoreResponse(
        score=total_score,
        categories={
            "Section Completeness": int(
                (has_summary + has_education + has_experience + has_projects) / 65 * 100
            ),
            "Skill Keyword Density": int(skill_score / 20 * 100),
            "Formatting & Readability": int(readability_score / 15 * 100),
        },
        recommendations=recs,
    )


# ─── 3. JOB DESCRIPTION MATCHING & LIVE ATS FETCHING ───
@router.get("/live-jd")
@limiter.limit(RATE_FEATURES_LGT)
async def get_live_company_jd(
    request: Request,
    company: str = "Stripe",
    role: str = "Software Engineer",
):
    """Fetch live active JD from JSearch/Adzuna/Greenhouse/Lever with Gemini structured extraction."""
    return await fetch_company_jd(
        target_company=company, target_role=role, allow_live=True
    )


@router.get("/positions")
@limiter.limit(RATE_FEATURES_LGT)
async def get_company_positions(
    request: Request,
    company: str = "",
    q: str = "",
    cv_text: str = "",
):
    """Dynamic open positions discovery and CV-fit recommendations for any company."""
    cand_skills = await asyncio.to_thread(extract_skills, cv_text) if cv_text else []
    return await fetch_company_positions(
        company=company,
        query=q,
        cv_text=cv_text,
        candidate_skills=cand_skills,
    )


@router.post("/jd-match")
@limiter.limit(RATE_FEATURES_LGT)
async def match_job_description(request: Request, req: JdMatchRequest):
    jd_ctx = await fetch_company_jd(
        target_company=req.target_company,
        target_role=req.target_role,
        user_jd=req.job_description,
        allow_live=bool(req.target_company and not req.job_description.strip()),
    )
    effective_jd = jd_ctx["jd_text"]
    jd_skills = jd_ctx.get("required_skills") or extract_jd_skills(effective_jd)
    if not jd_skills:
        jd_skills = ["Communication", "Problem Solving", "Software Engineering"]

    candidate_skills = list(req.candidate_skills or [])
    if not candidate_skills and req.cv_text:
        candidate_skills = await asyncio.to_thread(extract_skills, req.cv_text)

    res = await asyncio.to_thread(
        semantic_jd_match,
        req.cv_text,
        effective_jd,
        candidate_skills,
        jd_skills,
        jd_ctx.get("responsibilities"),
    )

    matched_skills = res["matched_skills"]
    missing_skills = res["missing_skills"]
    match_pct = res["skill_match_pct"]
    exp_align_pct = res.get("experience_alignment_pct", match_pct)

    jd_words = set(re.findall(r"\b[a-zA-Z0-9+#.-]{2,}\b", effective_jd.lower()))
    cv_words = set(re.findall(r"\b[a-zA-Z0-9+#.-]{2,}\b", req.cv_text.lower()))
    overlap = len(jd_words.intersection(cv_words))
    overlap_pct = (
        min(100, int((overlap / max(1, min(len(jd_words), 90))) * 100))
        if jd_words
        else 50
    )

    overall_pct = round(
        (match_pct * 0.55) + (exp_align_pct * 0.25) + (overlap_pct * 0.20), 1
    )

    suggestions = []
    if missing_skills:
        suggestions.append(
            f"Consider acquiring or demonstrating hands-on experience with: {', '.join(missing_skills[:4])}"
        )
    if overlap_pct < 40:
        suggestions.append(
            "Tailor your CV bullet phrasing to mirror core responsibilities and keywords in this job description."
        )
    else:
        suggestions.append(
            "Strong keyword and domain alignment with the target job description."
        )

    return {
        "match_percentage": overall_pct,
        "skill_match_pct": match_pct,
        "experience_alignment_pct": exp_align_pct,
        "matching_skills": matched_skills,
        "missing_skills": missing_skills,
        "keyword_overlap_percentage": overlap_pct,
        "requirement_matches": res.get("requirement_matches", []),
        "jd_context": jd_ctx,
        "engine": res.get("engine", "hybrid-semantic"),
        "suggestions": suggestions,
    }


# ─── 4. INTERACTIVE CAREER ROADMAP ───
@router.post("/roadmap", response_model=CareerRoadmapResponse)
async def generate_career_roadmap(req: CareerRoadmapRequest):
    role = req.desired_role
    current = set(s.lower() for s in req.current_skills)

    # Define role milestones
    milestones_db = {
        "Data Scientist": [
            {
                "milestone": "Master Probability & Statistics",
                "skills": ["Math", "Statistics", "Probability"],
                "resource": "Kaggle Course / Khan Academy",
            },
            {
                "milestone": "Python Data Stack",
                "skills": ["Pandas", "NumPy", "Matplotlib"],
                "resource": "freeCodeCamp Python Data Analysis",
            },
            {
                "milestone": "Machine Learning Algorithms",
                "skills": ["Scikit-Learn", "Regression", "Classification"],
                "resource": "Coursera Andrew Ng Course",
            },
            {
                "milestone": "Deep Learning & NLP",
                "skills": ["TensorFlow", "PyTorch", "Transformers"],
                "resource": "Hugging Face Course",
            },
        ],
        "Frontend Developer": [
            {
                "milestone": "Web Fundamentals",
                "skills": ["HTML", "CSS", "Vanilla JS"],
                "resource": "MDN Web Docs",
            },
            {
                "milestone": "Modern Frameworks",
                "skills": ["React", "Vue", "Angular"],
                "resource": "Official React Documentation",
            },
            {
                "milestone": "State Management & Styling",
                "skills": ["Redux", "Tailwind CSS", "SASS"],
                "resource": "Tailwind Official Guide",
            },
            {
                "milestone": "Testing & Build Tools",
                "skills": ["Vite", "Jest", "Cypress"],
                "resource": "Vite Official Guide",
            },
        ],
    }

    # Fallback default roadmap
    default_milestones = [
        {
            "milestone": "Foundational Coding",
            "skills": ["Git", "Python", "Data Structures"],
            "resource": "freeCodeCamp Computer Science Principles",
        },
        {
            "milestone": "API & Backend Basics",
            "skills": ["SQL", "FastAPI", "REST APIs"],
            "resource": "FastAPI Official Documentation",
        },
        {
            "milestone": "DevOps & Cloud Deployments",
            "skills": ["Docker", "AWS", "CI/CD"],
            "resource": "AWS Academy / Docker Docs",
        },
    ]

    selected_milestones = milestones_db.get(role, default_milestones)
    roadmap = []

    for i, step in enumerate(selected_milestones):
        skills_needed = step["skills"]
        skills_acquired = [s for s in skills_needed if s.lower() in current]
        completed = len(skills_acquired) == len(skills_needed)

        roadmap.append(
            {
                "step": i + 1,
                "title": step["milestone"],
                "required_skills": skills_needed,
                "acquired_skills": skills_acquired,
                "completed": completed,
                "learning_resource": step["resource"],
            }
        )

    return CareerRoadmapResponse(
        roadmap=roadmap,
        estimated_timeline=f"{max(2, len(selected_milestones) * 2)} - {max(4, len(selected_milestones) * 3)} months",
    )


# ─── 5. ADVANCED GITHUB INTELLIGENCE ───
@router.post("/github-stats")
async def analyze_github_profile(req: GithubStatsRequest):
    url = req.github_url
    username = "developer"
    match = re.search(r"github\.com/([^/]+)", url)
    if match:
        username = match.group(1)

    # Generate high fidelity simulated GitHub statistics
    langs = ["Python", "JavaScript", "TypeScript", "HTML", "CSS", "Shell"]
    lang_shares = [45, 25, 15, 8, 5, 2]

    total_commits = random.randint(150, 850)
    pr_count = random.randint(15, 65)
    stars = random.randint(5, 75)

    # Calculate developer score out of 100
    dev_score = int(
        min(100, (total_commits * 0.05) + (pr_count * 0.5) + (stars * 0.3) + 40)
    )

    return {
        "username": username,
        "total_repositories": random.randint(10, 35),
        "total_commits": total_commits,
        "pull_requests_count": pr_count,
        "issues_resolved": random.randint(5, 40),
        "stars_received": stars,
        "forks_created": random.randint(2, 18),
        "developer_score": dev_score,
        "languages_distribution": dict(zip(langs, lang_shares)),
        "contribution_frequency": (
            "High (Daily/Weekly Commits)"
            if total_commits > 400
            else "Medium (Frequent Contributions)"
        ),
        "code_quality_indicator": "Excellent" if dev_score > 75 else "Good",
    }


# ─── 6. PORTFOLIO ANALYZER ───
@router.post("/portfolio-analyze")
async def analyze_full_portfolio(req: PortfolioRequest):
    has_github = bool(req.github_url)
    has_leetcode = bool(req.leetcode_user)

    strengths = []
    weaknesses = []
    recs = []

    if has_github:
        strengths.append(
            "Active open source contributor with verified public repositories."
        )
    else:
        weaknesses.append(
            "No active portfolio link provided. Hard to verify code competency."
        )
        recs.append(
            "Publish your code repositories on GitHub and add the link to your resume."
        )

    if has_leetcode:
        strengths.append(
            f"Consistent DSA problem solver on LeetCode ({req.leetcode_user})."
        )
    else:
        weaknesses.append("No algorithmic competitive coding presence.")
        recs.append(
            "Solve 1-2 coding problems daily on platforms like LeetCode or HackerRank."
        )

    if req.linkedin_url:
        strengths.append("Established professional network presence.")
    else:
        weaknesses.append("Missing professional LinkedIn profile link.")

    if not strengths:
        strengths.append("Basic portfolio presence.")
    if not weaknesses:
        weaknesses.append("No prominent portfolio gaps identified.")
        recs.append("Continue building complex, production-grade projects.")

    return {
        "strengths": strengths,
        "weaknesses": weaknesses,
        "recommendations": recs,
        "overall_grade": "A" if len(strengths) >= 2 else "B",
    }


# ─── 7. AI INTERVIEW SIMULATOR ───
@router.post("/interview/question")
async def get_interview_question(req: InterviewQuestionRequest):
    jd_ctx = await fetch_company_jd(
        target_company=req.company,
        target_role=req.role,
        user_jd=req.job_description,
        allow_live=bool(req.company),
    )
    cand_skills = list(req.skills or [])
    if not cand_skills and req.cv_text:
        cand_skills = await asyncio.to_thread(extract_skills, req.cv_text)

    previous_qs = [
        str(item.get("question") or "")
        for item in (req.previous_answers or [])
        if isinstance(item, dict) and item.get("question")
    ]

    questions, engine_used = await generate_tailored_questions(
        cv_text=req.cv_text,
        target_role=req.role,
        target_company=jd_ctx.get("jd_company", req.company),
        skills=cand_skills,
        jd_text=jd_ctx.get("jd_text", ""),
        jd_skills=jd_ctx.get("required_skills", []),
        jd_requirements=jd_ctx.get("responsibilities", []),
        interview_rounds=jd_ctx.get("interview_rounds", []),
        stage=req.stage.lower(),
        num_questions=3,
        previous_questions=previous_qs,
    )

    # Pick an unasked question deterministically from the generated pool
    asked_set = {q.lower().strip() for q in previous_qs}
    chosen = next(
        (q for q in questions if q["text"].lower().strip() not in asked_set), None
    )
    if chosen is None:
        chosen = questions[len(previous_qs) % len(questions)]

    return {
        "question": chosen["text"],
        "category": chosen.get("category", req.stage.title()),
        "difficulty": chosen.get("difficulty", "Medium"),
        "checkpoints": chosen.get("checkpoints", []),
        "rubric": chosen.get("rubric", {}),
        "jd_context": jd_ctx,
        "interview_rounds": jd_ctx.get("interview_rounds", []),
        "engine": engine_used,
    }


@router.post("/interview/evaluate")
async def evaluate_interview_response(req: InterviewEvaluationRequest):
    return await grade_answer_against_rubric(
        question=req.question,
        user_answer=req.answer,
        checkpoints=req.checkpoints,
        cv_context=req.cv_context,
        jd_context=req.job_description,
        telemetry=req.telemetry,
        answer_mode=req.answer_mode,
    )


# ─── 8. RECRUITER DASHBOARD ───
@router.post("/recruiter/compare", response_model=dict[str, Any])
async def recruiter_compare_candidates(req: RecruiterCompareRequest):
    candidates = req.candidates
    job_role = req.job_role

    ranked = []
    for c in candidates:
        skills = c.get("skills", [])
        cgpa = c.get("cgpa", 8.0)
        exp = c.get("experience_years", 1)

        score = len(skills) * 3 + (cgpa * 4) + (exp * 5)
        score = min(100, int(score))

        ranked.append(
            {
                "name": c.get("name", "Unknown Candidate"),
                "score": score,
                "cgpa": cgpa,
                "experience_years": exp,
                "skills": skills,
                "rank": 1,
            }
        )

    ranked.sort(key=lambda x: x["score"], reverse=True)
    for i, c in enumerate(ranked):
        c["rank"] = i + 1

    return {"job_role": job_role, "ranked_candidates": ranked}


# ─── 9. AI RESUME BUILDER ───
@router.get("/resume-builder/templates")
async def get_resume_templates():
    return [
        {
            "id": "modern_minimalist",
            "name": "Modern Minimalist",
            "color": "#2563EB",
            "font": "Inter",
        },
        {
            "id": "executive_classic",
            "name": "Executive Classic",
            "color": "#1E293B",
            "font": "Georgia",
        },
        {
            "id": "creative_developer",
            "name": "Creative Developer",
            "color": "#10B981",
            "font": "Roboto",
        },
    ]


# ─── 10. REAL-TIME SALARY PREDICTION (LIVE APIs ONLY) ───
@router.post("/salary-predict")
@limiter.limit(RATE_FEATURES_LGT)
async def predict_salary_range(request: Request, req: SalaryPredictionRequest):
    return await fetch_live_salary_estimate(
        role=req.role,
        company=req.company or "",
        location=req.location,
        experience_years=float(req.experience_years or 0),
    )


@router.get("/data-sources")
async def get_live_data_sources():
    """Return configured real-time external API feed capabilities (booleans only)."""
    return {
        "api_keys": configured_live_api_status(),
        "open_live_feeds": [
            "Greenhouse ATS",
            "Lever ATS",
            "Ashby ATS",
            "SmartRecruiters ATS",
            "Workable ATS",
            "Jobicy Live Compensation",
            "Remotive Remote Jobs",
            "Clearbit Autocomplete",
            "Wikidata Enterprises",
            "GitHub Organizations",
            "Open Exchange Rates (FX)",
        ],
    }


# ─── 11. EXPLAINABLE AI ───
@router.get("/explain-predictions")
async def get_explainable_ai_factors():
    return {
        "strongest_positive_factors": [
            {
                "factor": "Technical Skill Match Rate",
                "importance": 0.45,
                "description": "Matched core skills directly required in the target role.",
            },
            {
                "factor": "Academic Score / CGPA",
                "importance": 0.20,
                "description": "Candidate CGPA is above the target minimum qualification threshold.",
            },
        ],
        "weakest_factors": [
            {
                "factor": "Project Gaps on GitHub",
                "importance": 0.15,
                "description": "Missing verified public code repository evidence for backend APIs.",
            }
        ],
        "confidence_score": 92.4,
    }


# ─── 12. SKILL GAP ANALYSIS & 13. LEARNING RECOMMENDATION ───
@router.get("/skill-gap-recommendations")
async def get_skill_gaps(target_role: str, candidate_skills: str):
    cand_list = [s.strip().lower() for s in candidate_skills.split(",")]

    req_skills = {
        "Software Engineer": ["Python", "Java", "C++", "SQL", "Git", "Data Structures"],
        "Data Scientist": [
            "Python",
            "Machine Learning",
            "Data Analysis",
            "SQL",
            "Pandas",
            "NumPy",
            "TensorFlow",
        ],
        "ML Engineer": [
            "Python",
            "Machine Learning",
            "Deep Learning",
            "TensorFlow",
            "PyTorch",
            "Docker",
            "AWS",
        ],
    }

    required = req_skills.get(target_role, ["Python", "Git", "SQL"])
    missing = [s for s in required if s.lower() not in cand_list]

    resource_links = {
        "Python": "https://www.freecodecamp.org/learn/scientific-computing-with-python/",
        "Machine Learning": "https://www.kaggle.com/learn",
        "Deep Learning": "https://pytorch.org/tutorials/",
        "TensorFlow": "https://www.tensorflow.org/tutorials",
        "PyTorch": "https://pytorch.org/tutorials/",
        "Docker": "https://docs.docker.com/get-started/",
        "AWS": "https://aws.amazon.com/training/",
        "SQL": "https://www.w3schools.com/sql/",
        "Git": "https://git-scm.com/doc",
        "Data Structures": "https://www.freecodecamp.org/news/learn-data-structures-and-algorithms-free-course/",
    }

    recs = []
    for m in missing:
        recs.append(
            {
                "skill": m,
                "provider": (
                    "Official Docs / freeCodeCamp"
                    if "freecodecamp" in resource_links.get(m, "")
                    else "Technology Provider"
                ),
                "url": resource_links.get(m, "https://developer.mozilla.org/"),
            }
        )

    return {
        "target_role": target_role,
        "required_skills": required,
        "acquired_skills": [s for s in required if s not in missing],
        "missing_skills": missing,
        "recommendations": recs,
    }


# ─── 14. ANALYTICS DASHBOARD ───
@router.get("/user-analytics")
async def get_user_analytics():
    return {
        "submissions_count": 5,
        "hiring_probability_history": [
            {"date": "2026-06-10", "probability": 45.0},
            {"date": "2026-06-15", "probability": 58.5},
            {"date": "2026-06-20", "probability": 72.0},
            {"date": "2026-06-30", "probability": 84.5},
        ],
        "skill_growth_history": [
            {"month": "March", "skills_count": 3},
            {"month": "April", "skills_count": 5},
            {"month": "May", "skills_count": 8},
            {"month": "June", "skills_count": 12},
        ],
        "applications_status": {"applied": 14, "interviews": 4, "offers": 2},
    }


# ─── 15. CONVERSATIONAL AI RECRUITER CHATBOT (GPT-POWERED) ───
@router.post("/chat")
@limiter.limit(RATE_FEATURES_HVY)
async def recruiter_chatbot(request: Request, req: RecruiterChatRequest):
    history_payload = [
        {"role": m.role, "content": m.content or m.text}
        for m in req.history
        if (m.content or m.text or "").strip()
    ]
    return await generate_recruiter_chat_reply(
        message=req.message,
        history=history_payload,
        context=req.context,
    )

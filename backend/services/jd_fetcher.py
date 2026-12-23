"""
jd_fetcher.py — Live Company Job Description Fetcher, Structured Extractor & Position Recommender

Fetches live open postings for any typed/selected company via:
  1. JSearch (JSEARCH_API_KEY or RAPIDAPI_JSEARCH_KEY) / Adzuna (ADZUNA_APP_ID + ADZUNA_APP_KEY)
  2. Public Greenhouse & Lever ATS boards probed dynamically via company slug variants
  3. L1 In-Memory + L2 SQLite Persistent TTL Cache (cache_db.py)
  4. Structured requirement & interview-round extraction using Gemini 2.5 Flash Pydantic JSON
     (with deterministic NLP extraction fallback when offline or unconfigured)
  5. Dynamic position/post discovery & CV-fit recommendation (zero hardcoded role/company gates)
"""

from __future__ import annotations

import asyncio
import html
import json
import os
import re
from html.parser import HTMLParser
from typing import Any

import httpx
from pydantic import BaseModel, Field

from ml_pipeline.semantic_matcher import semantic_jd_match
from ml_pipeline.skill_taxonomy import extract_canonical_skills
from ml_pipeline.synthetic_data import COMPANY_REQUIREMENTS, SKILLS_DB
from services.cache_db import cache_get, cache_set
from services.company_discovery import slug_variants
from services.salary_service import _annualize_amount, parse_salary_from_text
from utils.logger import logger

EXTENDED_SKILLS = list(
    dict.fromkeys(
        list(SKILLS_DB)
        + [
            "FastAPI",
            "REST APIs",
            "GraphQL",
            "Microservices",
            "System Design",
            "Distributed Systems",
            "Algorithms",
            "Data Structures",
            "CI/CD",
            "GitHub Actions",
            "Linux",
            "Next.js",
            "Tailwind CSS",
            "Python",
            "Spark",
            "Kafka",
            "Snowflake",
            "Airflow",
            "LLMs",
            "RAG",
            "Vector Databases",
            "PyTorch",
            "Prompt Engineering",
            "Cloud",
            "Software Design",
            "Scalability",
            "Testing",
            "Unit Testing",
            "Security",
        ]
    )
)


class ExtractedJDRequirements(BaseModel):
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    role_titles: list[str] = Field(default_factory=list)
    experience_level: str = "Software / Technical"
    key_responsibilities: list[str] = Field(default_factory=list)
    interview_rounds: list[str] = Field(default_factory=list)


class _HTMLTextExtractor(HTMLParser):
    def __init__(self):
        super().__init__()
        self._parts: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        if tag in {"p", "br", "li", "h1", "h2", "h3", "h4", "div", "tr"}:
            self._parts.append("\n")

    def handle_data(self, data: str) -> None:
        self._parts.append(data)

    def get_text(self) -> str:
        raw = html.unescape("".join(self._parts))
        lines = [re.sub(r"\s+", " ", ln).strip() for ln in raw.splitlines()]
        return "\n".join(ln for ln in lines if ln)


def _strip_html(raw_html: str) -> str:
    if not raw_html:
        return ""
    unescaped = html.unescape(raw_html)
    parser = _HTMLTextExtractor()
    try:
        parser.feed(unescaped)
        return parser.get_text()
    except Exception:
        cleaned = re.sub(r"<[^>]+>", " ", unescaped)
        return re.sub(r"\s+", " ", cleaned).strip()


def extract_jd_skills(jd_text: str, extra_skills: list[str] | None = None) -> list[str]:
    if not jd_text:
        return list(extra_skills or [])
    return extract_canonical_skills(jd_text, extra_skills=extra_skills)


def extract_jd_requirements(jd_text: str, max_items: int = 8) -> list[str]:
    if not jd_text:
        return []
    lines = [ln.strip("•-* \t") for ln in jd_text.splitlines()]
    reqs: list[str] = []
    for ln in lines:
        if 28 <= len(ln) <= 260 and not ln.lower().startswith(
            ("equal opportunity", "benefits", "about us", "compensation")
        ):
            if re.search(r"[a-zA-Z]{3,}", ln):
                reqs.append(ln)
                if len(reqs) >= max_items:
                    break
    if not reqs:
        sentences = [
            s.strip()
            for s in re.split(r"(?<=[.!?])\s+", jd_text)
            if 25 <= len(s.strip()) <= 260
        ]
        reqs = sentences[:max_items]
    return reqs


def _infer_rounds_locally(role_title: str, jd_text: str) -> list[str]:
    combined = f"{role_title} {jd_text}".lower()
    rounds = []
    if any(
        k in combined
        for k in (
            "algorithm",
            "data structure",
            "coding",
            "software",
            "intern",
            "sde",
            "backend",
            "frontend",
        )
    ):
        rounds.append("Coding & DSA / Problem Solving")
    if any(
        k in combined
        for k in (
            "distributed",
            "scalab",
            "architecture",
            "system design",
            "microservice",
            "senior",
            "staff",
            "backend",
        )
    ):
        rounds.append("System Design & Architecture")
    if any(
        k in combined
        for k in (
            "react",
            "typescript",
            "python",
            "fastapi",
            "pytorch",
            "sql",
            "kubernetes",
            "ml",
            "frontend",
        )
    ):
        rounds.append("Stack & Framework Internals")
    rounds.append("CV Project Deep-Dive")
    rounds.append("Behavioral & Culture Alignment")
    return list(dict.fromkeys(rounds))


async def extract_structured_jd_requirements(
    jd_text: str,
    company: str = "",
    role: str = "",
) -> ExtractedJDRequirements:
    """
    Use Gemini 2.5 Flash with Pydantic JSON validation to structure raw live JD text
    into required_skills, preferred_skills, role_titles, experience_level,
    key_responsibilities, and expected interview_rounds. Falls back deterministically offline.
    """
    gemini_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if (
        gemini_key
        and jd_text.strip()
        and os.getenv("TESTING", "").lower() not in ("true", "1")
    ):
        cache_key = f"jd_struct::{hash(jd_text[:1800])}"
        cached = cache_get("jd_struct", cache_key)
        if isinstance(cached, dict):
            try:
                return ExtractedJDRequirements(**cached)
            except Exception:
                pass

        prompt = f"""Extract structured hiring requirements from this live job posting for {company} ({role}).
Return JSON strictly conforming to this schema:
{{
  "required_skills": ["skill1", "skill2"],
  "preferred_skills": ["nice1", "nice2"],
  "role_titles": ["Exact Job Title"],
  "experience_level": "Intern | Junior | Mid-Level | Senior",
  "key_responsibilities": ["resp 1", "resp 2"],
  "interview_rounds": ["Coding / DSA", "System Design", "Stack Internals", "CV Project Deep-Dive", "Behavioral"]
}}

Job Description:
\"\"\"
{jd_text[:4500]}
\"\"\""""
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={gemini_key}"
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    url,
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {
                            "temperature": 0.15,
                            "responseMimeType": "application/json",
                        },
                    },
                )
                if resp.status_code == 200:
                    candidates = resp.json().get("candidates") or []
                    if candidates:
                        raw_txt = (
                            candidates[0]
                            .get("content", {})
                            .get("parts", [{}])[0]
                            .get("text", "")
                        )
                        parsed = json.loads(raw_txt.strip())
                        validated = ExtractedJDRequirements(**parsed)
                        if validated.required_skills or validated.key_responsibilities:
                            cache_set(
                                "jd_struct",
                                cache_key,
                                validated.model_dump(),
                                ttl_seconds=3600,
                            )
                            return validated
        except Exception as exc:
            logger.info(
                "Gemini structured JD extraction fallback", extra={"error": str(exc)}
            )

    skills = extract_jd_skills(jd_text)
    comp_skills = list(COMPANY_REQUIREMENTS.get(company, {}).get("required_skills", []))
    req_skills = list(dict.fromkeys(skills or comp_skills))[:10]
    resps = extract_jd_requirements(jd_text)
    rounds = _infer_rounds_locally(role, jd_text)
    exp_lvl = (
        "Intern / Entry"
        if "intern" in role.lower()
        else "Senior" if "senior" in role.lower() else "Mid / Software"
    )
    return ExtractedJDRequirements(
        required_skills=req_skills,
        preferred_skills=skills[10:15],
        role_titles=[role] if role else [],
        experience_level=exp_lvl,
        key_responsibilities=resps,
        interview_rounds=rounds,
    )


def _title_priority(title: str, role_hint: str = "") -> int:
    tl = (title or "").lower()
    score = 0
    for tok in re.findall(r"[a-z0-9]+", (role_hint or "").lower()):
        if len(tok) > 1 and tok in tl:
            score += 5
    if any(
        k in tl
        for k in (
            "engineer",
            "developer",
            "scientist",
            "analyst",
            "intern",
            "architect",
            "sre",
            "devops",
            "ml",
            "ai",
            "data",
        )
    ):
        score += 3
    if any(
        k in tl
        for k in (
            "account executive",
            "sales",
            "recruiter",
            "counsel",
            "accounting",
            "tax",
        )
    ):
        score -= 2
    return score


async def _fetch_all_greenhouse_postings(
    company: str, role_hint: str = ""
) -> list[dict[str, Any]]:
    slugs = slug_variants(company)
    async with httpx.AsyncClient(timeout=6.5) as client:
        for slug in slugs[:2]:
            try:
                resp = await client.get(
                    f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true"
                )
                if resp.status_code == 200:
                    jobs = resp.json().get("jobs") or []
                    jobs_sorted = sorted(
                        jobs,
                        key=lambda j: _title_priority(j.get("title") or "", role_hint),
                        reverse=True,
                    )
                    postings = []
                    for j in jobs_sorted[:30]:
                        txt = _strip_html(j.get("content") or "")
                        if txt:
                            postings.append(
                                {
                                    "jd_company": company,
                                    "jd_title": j.get("title") or "Engineering Role",
                                    "jd_source": "greenhouse",
                                    "jd_url": j.get("absolute_url")
                                    or f"https://boards.greenhouse.io/{slug}",
                                    "jd_location": (j.get("location") or {}).get(
                                        "name", ""
                                    ),
                                    "jd_text": txt[:6000],
                                    "required_skills": extract_jd_skills(txt)[:12],
                                    "responsibilities": extract_jd_requirements(txt),
                                }
                            )
                    if postings:
                        return postings
            except Exception:
                pass
    return []


async def _fetch_all_lever_postings(company: str) -> list[dict[str, Any]]:
    slugs = slug_variants(company)
    async with httpx.AsyncClient(timeout=4.5) as client:
        for slug in slugs[:2]:
            try:
                resp = await client.get(
                    f"https://api.lever.co/v0/postings/{slug}?mode=json"
                )
                if resp.status_code == 200:
                    jobs = resp.json()
                    if isinstance(jobs, list) and jobs:
                        postings = []
                        for j in jobs[:40]:
                            parts = [
                                j.get("descriptionPlain")
                                or _strip_html(j.get("description") or "")
                            ]
                            for lst in j.get("lists") or []:
                                header = lst.get("text") or ""
                                body = _strip_html(lst.get("content") or "")
                                if header or body:
                                    parts.append(f"{header}\n{body}".strip())
                            txt = "\n\n".join(p for p in parts if p).strip()
                            if txt:
                                postings.append(
                                    {
                                        "jd_company": company,
                                        "jd_title": j.get("text") or "Engineering Role",
                                        "jd_source": "lever",
                                        "jd_url": j.get("hostedUrl")
                                        or f"https://jobs.lever.co/{slug}",
                                        "jd_location": (j.get("categories") or {}).get(
                                            "location", ""
                                        ),
                                        "jd_text": txt[:6000],
                                        "required_skills": extract_jd_skills(txt)[:12],
                                        "responsibilities": extract_jd_requirements(
                                            txt
                                        ),
                                    }
                                )
                        if postings:
                            return postings
            except Exception:
                pass
    return []


async def _fetch_all_ashby_postings(
    company: str, role_hint: str = ""
) -> list[dict[str, Any]]:
    slugs = slug_variants(company)
    async with httpx.AsyncClient(timeout=5.5) as client:
        for slug in slugs[:2]:
            try:
                resp = await client.get(
                    f"https://api.ashbyhq.com/posting-api/job-board/{slug}",
                    params={"includeCompensation": "true"},
                )
                if resp.status_code == 200:
                    jobs = resp.json().get("jobs") or []
                    jobs_sorted = sorted(
                        jobs,
                        key=lambda j: _title_priority(j.get("title") or "", role_hint),
                        reverse=True,
                    )
                    postings = []
                    for j in jobs_sorted[:25]:
                        txt = _strip_html(
                            j.get("descriptionHtml") or j.get("descriptionPlain") or ""
                        )
                        if not txt:
                            continue
                        comp_info = j.get("compensation") or {}
                        comp_summary = comp_info.get("compensationTierSummary") or ""
                        parsed_sal = parse_salary_from_text(
                            f"{comp_summary}\n{txt}", "USD"
                        )
                        postings.append(
                            {
                                "jd_company": company,
                                "jd_title": j.get("title") or "Engineering Role",
                                "jd_source": "ashby",
                                "jd_url": j.get("jobUrl")
                                or f"https://jobs.ashbyhq.com/{slug}",
                                "jd_location": j.get("location") or "",
                                "jd_text": txt[:6000],
                                "required_skills": extract_jd_skills(txt)[:14],
                                "responsibilities": extract_jd_requirements(txt),
                                "salary_min": parsed_sal[0] if parsed_sal else None,
                                "salary_max": parsed_sal[1] if parsed_sal else None,
                                "salary_currency": (
                                    parsed_sal[2] if parsed_sal else "USD"
                                ),
                            }
                        )
                    if postings:
                        return postings
            except Exception:
                pass
    return []


async def _fetch_all_smartrecruiters_postings(
    company: str, role_hint: str = ""
) -> list[dict[str, Any]]:
    slugs = slug_variants(company)
    async with httpx.AsyncClient(timeout=5.5) as client:
        for base_slug in slugs[:2]:
            for slug in (base_slug, base_slug.capitalize()):
                try:
                    resp = await client.get(
                        f"https://api.smartrecruiters.com/v1/companies/{slug}/postings",
                        params={"limit": 20},
                    )
                    if resp.status_code == 200:
                        items = resp.json().get("content") or []
                        items_sorted = sorted(
                            items,
                            key=lambda j: _title_priority(
                                j.get("name") or "", role_hint
                            ),
                            reverse=True,
                        )
                        postings = []
                        for j in items_sorted[:12]:
                            jid = j.get("id")
                            title = j.get("name") or "Engineering Role"
                            loc = (j.get("location") or {}).get("city") or ""
                            txt = title
                            if jid:
                                try:
                                    det = await client.get(
                                        f"https://api.smartrecruiters.com/v1/companies/{slug}/postings/{jid}"
                                    )
                                    if det.status_code == 200:
                                        secs = (
                                            det.json()
                                            .get("jobAd", {})
                                            .get("sections", {})
                                        )
                                        parts = [
                                            _strip_html(
                                                (secs.get(k) or {}).get("text") or ""
                                            )
                                            for k in (
                                                "jobDescription",
                                                "qualifications",
                                                "additionalInformation",
                                            )
                                        ]
                                        joined = "\n".join(p for p in parts if p)
                                        if joined:
                                            txt = joined
                                except Exception:
                                    pass
                            if len(txt) >= 40:
                                postings.append(
                                    {
                                        "jd_company": company,
                                        "jd_title": title,
                                        "jd_source": "smartrecruiters",
                                        "jd_url": j.get("ref") or "",
                                        "jd_location": loc,
                                        "jd_text": txt[:6000],
                                        "required_skills": extract_jd_skills(txt)[:14],
                                        "responsibilities": extract_jd_requirements(
                                            txt
                                        ),
                                    }
                                )
                        if postings:
                            return postings
                except Exception:
                    pass
    return []


async def _fetch_job_api_postings(
    company: str, role_hint: str = ""
) -> list[dict[str, Any]]:
    """Fetch live postings from JSearch, Adzuna (US/IN), and Remotive."""
    postings: list[dict[str, Any]] = []
    jsearch_key = os.getenv("JSEARCH_API_KEY") or os.getenv("RAPIDAPI_JSEARCH_KEY")
    q_str = f"{role_hint} at {company}".strip() if role_hint else f"{company} jobs"

    if jsearch_key:
        try:
            async with httpx.AsyncClient(timeout=5.5) as client:
                resp = await client.get(
                    "https://jsearch.p.rapidapi.com/search",
                    headers={
                        "X-RapidAPI-Key": jsearch_key,
                        "X-RapidAPI-Host": "jsearch.p.rapidapi.com",
                    },
                    params={"query": q_str, "num_pages": "1"},
                )
                if resp.status_code == 200:
                    for top in (resp.json().get("data") or [])[:15]:
                        txt = (top.get("job_description") or "").strip()
                        if len(txt) >= 60:
                            lo = top.get("job_min_salary")
                            hi = top.get("job_max_salary") or lo
                            period = top.get("job_salary_period") or "YEAR"
                            curr = (top.get("job_salary_currency") or "USD").upper()
                            postings.append(
                                {
                                    "jd_company": top.get("employer_name") or company,
                                    "jd_title": top.get("job_title")
                                    or role_hint
                                    or "Technical Role",
                                    "jd_source": "jsearch",
                                    "jd_url": top.get("job_apply_link") or "",
                                    "jd_location": top.get("job_city") or "",
                                    "jd_text": txt[:6000],
                                    "required_skills": extract_jd_skills(txt)[:14],
                                    "responsibilities": extract_jd_requirements(txt),
                                    "salary_min": (
                                        _annualize_amount(float(lo), period)
                                        if lo
                                        else None
                                    ),
                                    "salary_max": (
                                        _annualize_amount(float(hi), period)
                                        if hi
                                        else None
                                    ),
                                    "salary_currency": curr,
                                }
                            )
        except Exception as exc:
            logger.info("JSearch JD fetch skipped", extra={"error": str(exc)})

    adzuna_id = os.getenv("ADZUNA_APP_ID")
    adzuna_key = os.getenv("ADZUNA_APP_KEY")
    if adzuna_id and adzuna_key and not postings:
        for country in ("in", "us"):
            try:
                async with httpx.AsyncClient(timeout=5.5) as client:
                    resp = await client.get(
                        f"https://api.adzuna.com/v1/api/jobs/{country}/search/1",
                        params={
                            "app_id": adzuna_id,
                            "app_key": adzuna_key,
                            "what": f"{company} {role_hint}".strip(),
                            "results_per_page": 12,
                        },
                    )
                    if resp.status_code == 200:
                        for top in (resp.json().get("results") or [])[:12]:
                            txt = _strip_html(top.get("description") or "")
                            if len(txt) >= 50:
                                postings.append(
                                    {
                                        "jd_company": top.get("company", {}).get(
                                            "display_name"
                                        )
                                        or company,
                                        "jd_title": top.get("title")
                                        or role_hint
                                        or "Technical Role",
                                        "jd_source": f"adzuna_{country}",
                                        "jd_url": top.get("redirect_url") or "",
                                        "jd_location": top.get("location", {}).get(
                                            "display_name", ""
                                        ),
                                        "jd_text": txt[:6000],
                                        "required_skills": extract_jd_skills(txt)[:14],
                                        "responsibilities": extract_jd_requirements(
                                            txt
                                        ),
                                        "salary_min": top.get("salary_min"),
                                        "salary_max": top.get("salary_max")
                                        or top.get("salary_min"),
                                        "salary_currency": (
                                            "INR" if country == "in" else "USD"
                                        ),
                                    }
                                )
                        if postings:
                            break
            except Exception as exc:
                logger.info("Adzuna JD fetch skipped", extra={"error": str(exc)})

    return postings


def _select_best_posting(
    postings: list[dict[str, Any]], target_role: str
) -> dict[str, Any] | None:
    if not postings:
        return None
    role_tokens = [
        t
        for t in re.findall(r"[a-z0-9]+", (target_role or "software engineer").lower())
        if len(t) > 1
    ]
    best = None
    best_score = -1
    for p in postings:
        title = str(p.get("jd_title") or "").lower()
        score = sum(3 if tok in title else 0 for tok in role_tokens)
        if any(
            k in title
            for k in (
                "engineer",
                "developer",
                "scientist",
                "analyst",
                "intern",
                "architect",
            )
        ):
            score += 1
        if score > best_score:
            best_score = score
            best = p
    return best or postings[0]


def _build_role_fallback_jd(target_company: str, target_role: str) -> dict[str, Any]:
    """Synthesize a structured role/company fallback JD only when live APIs return none."""
    display_company = (target_company or "Target Company").strip()
    display_role = (target_role or "Software Engineer").strip()
    role_lower = display_role.lower()

    if any(k in role_lower for k in ("ml", "ai", "machine learning", "nlp")):
        skills = [
            "Python",
            "PyTorch",
            "TensorFlow",
            "Scikit-Learn",
            "NLP",
            "LLMs",
            "SQL",
            "Docker",
            "FastAPI",
        ]
    elif "data scien" in role_lower:
        skills = [
            "Python",
            "SQL",
            "Pandas",
            "NumPy",
            "Scikit-Learn",
            "Machine Learning",
            "Data Analysis",
            "Statistics",
        ]
    elif "frontend" in role_lower or "react" in role_lower:
        skills = [
            "TypeScript",
            "JavaScript",
            "React",
            "Next.js",
            "HTML",
            "CSS",
            "Testing",
            "Git",
        ]
    elif "backend" in role_lower:
        skills = [
            "Python",
            "Java",
            "Go",
            "FastAPI",
            "SQL",
            "PostgreSQL",
            "Redis",
            "Docker",
            "Microservices",
            "REST APIs",
        ]
    elif "devops" in role_lower or "sre" in role_lower or "cloud" in role_lower:
        skills = [
            "AWS",
            "Docker",
            "Kubernetes",
            "Terraform",
            "CI/CD",
            "Linux",
            "GitHub Actions",
            "Python",
        ]
    elif "analyst" in role_lower:
        skills = [
            "SQL",
            "Python",
            "Pandas",
            "Data Analysis",
            "Tableau",
            "Power BI",
            "Communication",
        ]
    else:
        skills = [
            "Python",
            "JavaScript",
            "TypeScript",
            "React",
            "SQL",
            "REST APIs",
            "Docker",
            "Git",
            "System Design",
        ]

    comp_skills = list(
        COMPANY_REQUIREMENTS.get(display_company, {}).get("required_skills", [])
    )
    combined_skills = list(dict.fromkeys(comp_skills + skills))[:10]
    responsibilities = [
        f"Design, implement, and test production features and services as a {display_role} at {display_company}.",
        f"Apply strong fundamentals in {', '.join(combined_skills[:4])} to build scalable and maintainable systems.",
        "Collaborate with cross-functional teams on architecture reviews, performance optimization, and reliability.",
    ]
    jd_text = (
        f"Position: {display_role} at {display_company}\n\n"
        + "Key Responsibilities:\n"
        + "\n".join(f"- {r}" for r in responsibilities)
        + f"\n\nRequired Skills: {', '.join(combined_skills)}."
    )
    return {
        "jd_company": display_company,
        "jd_title": display_role,
        "jd_source": "role_fallback",
        "jd_url": "",
        "jd_location": "Flexible / Remote",
        "jd_text": jd_text,
        "required_skills": combined_skills,
        "responsibilities": responsibilities,
    }


async def fetch_company_postings_raw(
    company: str, role_hint: str = ""
) -> list[dict[str, Any]]:
    """Fetch & SQLite-cache all live postings discovered for a company."""
    comp = (company or "").strip()
    if not comp or os.getenv("TESTING", "").lower() in ("true", "1"):
        return []

    cache_key = f"postings_v3::{comp.lower()}::{role_hint.lower()}"
    cached = cache_get("company_postings", cache_key)
    if isinstance(cached, list) and cached:
        return cached

    api_posts, gh_posts, lv_posts, ash_posts, sr_posts = await asyncio.gather(
        _fetch_job_api_postings(comp, role_hint),
        _fetch_all_greenhouse_postings(comp, role_hint),
        _fetch_all_lever_postings(comp),
        _fetch_all_ashby_postings(comp, role_hint),
        _fetch_all_smartrecruiters_postings(comp, role_hint),
    )
    all_posts = api_posts or gh_posts or lv_posts or ash_posts or sr_posts
    if all_posts:
        cache_set("company_postings", cache_key, all_posts[:25], ttl_seconds=1800)
    return all_posts


async def fetch_company_jd(
    target_company: str = "",
    target_role: str = "Software Engineer",
    user_jd: str = "",
    allow_live: bool = True,
) -> dict[str, Any]:
    """
    Resolve effective live/custom JD + Gemini structured requirements for a company & role.
    Uses L1/L2 SQLite TTL cache (30 min).
    """
    clean_jd = (user_jd or "").strip()
    comp = (target_company or "").strip()
    role = (target_role or "Software Engineer").strip()

    if clean_jd:
        structured = await extract_structured_jd_requirements(clean_jd, comp, role)
        return {
            "jd_company": comp or "Custom Company",
            "jd_title": (structured.role_titles[0] if structured.role_titles else role),
            "jd_source": "user_provided",
            "jd_url": "",
            "jd_location": "",
            "jd_text": clean_jd[:6000],
            "required_skills": structured.required_skills
            or extract_jd_skills(clean_jd),
            "preferred_skills": structured.preferred_skills,
            "responsibilities": structured.key_responsibilities
            or extract_jd_requirements(clean_jd),
            "interview_rounds": structured.interview_rounds,
            "experience_level": structured.experience_level,
        }

    cache_key = f"{comp.lower()}::{role.lower()}"
    cached = cache_get("resolved_jd", cache_key)
    if isinstance(cached, dict):
        return dict(cached)

    chosen = None
    if allow_live and comp:
        postings = await fetch_company_postings_raw(comp, role)
        chosen = _select_best_posting(postings, role)

    base = chosen or _build_role_fallback_jd(comp or "Target Company", role)
    structured = await extract_structured_jd_requirements(
        base.get("jd_text", ""),
        base.get("jd_company", comp),
        base.get("jd_title", role),
    )
    enriched = {
        **base,
        "required_skills": structured.required_skills
        or base.get("required_skills", []),
        "preferred_skills": structured.preferred_skills,
        "responsibilities": structured.key_responsibilities
        or base.get("responsibilities", []),
        "interview_rounds": structured.interview_rounds
        or _infer_rounds_locally(base.get("jd_title", role), base.get("jd_text", "")),
        "experience_level": structured.experience_level,
    }
    cache_set("resolved_jd", cache_key, enriched, ttl_seconds=1800)
    return enriched


async def fetch_company_positions(
    company: str = "",
    query: str = "",
    cv_text: str = "",
    candidate_skills: list[str] | None = None,
) -> dict[str, Any]:
    """
    Dynamically discover open positions for a company & recommend roles matched
    against the user's CV and optional search query. Never restricts users to a
    static hardcoded role list.
    """
    comp = (company or "").strip()
    q = (query or "").strip()
    skills = list(candidate_skills or [])

    raw_posts = await fetch_company_postings_raw(comp, q) if comp else []

    def _score_live_postings() -> list[dict[str, Any]]:
        scored: list[dict[str, Any]] = []
        for post in raw_posts[:25]:
            title = post.get("jd_title") or "Technical Role"
            if q and q.lower() not in title.lower():
                q_tokens = [
                    tok for tok in re.findall(r"[a-z0-9]+", q.lower()) if len(tok) > 1
                ]
                title_l = title.lower()
                if q_tokens and not any(tok in title_l for tok in q_tokens):
                    continue

            req_skills = post.get("required_skills") or []
            sem = semantic_jd_match(
                cv_text=cv_text or "",
                jd_text=post.get("jd_text", ""),
                candidate_skills=skills,
                required_skills=req_skills,
                jd_requirements=post.get("responsibilities", []),
            )
            if req_skills:
                fit_pct = round(
                    0.75 * float(sem["skill_match_pct"])
                    + 0.25
                    * float(
                        sem.get("experience_alignment_pct", sem["skill_match_pct"])
                    ),
                    1,
                )
            else:
                fit_pct = round(
                    min(25.0, float(sem.get("experience_alignment_pct", 0.0)) * 0.4), 1
                )

            scored.append(
                {
                    "title": title,
                    "company": post.get("jd_company") or comp,
                    "location": post.get("jd_location") or "",
                    "source": post.get("jd_source") or "live",
                    "url": post.get("jd_url") or "",
                    "match_pct": fit_pct,
                    "matched_skills": sem["matched_skills"][:6],
                    "missing_skills": sem["missing_skills"][:5],
                    "required_skills": req_skills[:8],
                    "interview_rounds": _infer_rounds_locally(
                        title, post.get("jd_text", "")
                    ),
                    "jd_text": post.get("jd_text", "")[:2500],
                }
            )
        scored.sort(key=lambda r: r["match_pct"], reverse=True)
        return scored

    recommendations = await asyncio.to_thread(_score_live_postings) if raw_posts else []

    # If live company ATS returned 0 jobs or company is small/offline, propose CV-derived or Gemini positions
    if not recommendations:
        gemini_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
        suggested_titles: list[str] = []
        if q:
            suggested_titles.append(q)
        if gemini_key and os.getenv("TESTING", "").lower() not in ("true", "1"):
            try:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={gemini_key}"
                prompt = (
                    f"Suggest 5 realistic job titles at '{comp or 'a tech company'}' tailored to this CV/query '{q}'. "
                    f"CV excerpt: {(cv_text or '')[:1500]}. Return STRICT JSON: {{\"titles\": [\"Title 1\", ...]}}"
                )
                async with httpx.AsyncClient(timeout=12.0) as client:
                    resp = await client.post(
                        url,
                        json={
                            "contents": [{"parts": [{"text": prompt}]}],
                            "generationConfig": {
                                "responseMimeType": "application/json"
                            },
                        },
                    )
                    if resp.status_code == 200:
                        txt = resp.json()["candidates"][0]["content"]["parts"][0][
                            "text"
                        ]
                        parsed = json.loads(txt)
                        for t in parsed.get("titles") or []:
                            if t and t not in suggested_titles:
                                suggested_titles.append(str(t))
            except Exception:
                pass

        if len(suggested_titles) < 3:
            # Infer candidate domains dynamically from their CV skills instead of a closed list
            sk_lower = (
                " ".join(s.lower() for s in skills) + " " + (cv_text or "").lower()
            )
            if any(
                k in sk_lower
                for k in ("pytorch", "tensorflow", "machine learning", "nlp")
            ):
                suggested_titles.extend(
                    ["ML Engineer", "AI Software Engineer", "Data Scientist"]
                )
            if any(k in sk_lower for k in ("react", "typescript", "css", "next.js")):
                suggested_titles.extend(["Frontend Engineer", "Full Stack Developer"])
            if any(
                k in sk_lower
                for k in ("fastapi", "django", "spring boot", "postgresql", "go")
            ):
                suggested_titles.extend(
                    ["Backend Engineer", "Software Development Engineer"]
                )
            if any(k in sk_lower for k in ("kubernetes", "terraform", "aws", "docker")):
                suggested_titles.append("DevOps / Platform Engineer")
            if not suggested_titles:
                suggested_titles.extend(
                    ["Software Engineer", "Full Stack Engineer", "Backend Developer"]
                )

        for title in list(dict.fromkeys(suggested_titles))[:6]:
            fb = _build_role_fallback_jd(comp or "Target Company", title)
            sem = semantic_jd_match(
                cv_text=cv_text or "",
                jd_text=fb["jd_text"],
                candidate_skills=skills,
                required_skills=fb["required_skills"],
                jd_requirements=fb["responsibilities"],
            )
            recommendations.append(
                {
                    "title": title,
                    "company": fb["jd_company"],
                    "location": fb["jd_location"],
                    "source": "cv_recommended",
                    "url": "",
                    "match_pct": round(float(sem["skill_match_pct"]), 1),
                    "matched_skills": sem["matched_skills"][:6],
                    "missing_skills": sem["missing_skills"][:5],
                    "required_skills": fb["required_skills"][:8],
                    "interview_rounds": _infer_rounds_locally(title, fb["jd_text"]),
                    "jd_text": fb["jd_text"],
                }
            )
        recommendations.sort(key=lambda r: r["match_pct"], reverse=True)

    return {
        "company": comp,
        "query": q,
        "positions": recommendations[:12],
        "source": "live_ats" if raw_posts else "cv_recommended",
    }

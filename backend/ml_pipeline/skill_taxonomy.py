"""
skill_taxonomy.py — Canonical Engineering Skill Normalization & Experience Parsers

Shared across CV parsing, live JD requirement extraction, and calibrated
Recruiter ATS matching so aliases (e.g. ReactJS/React.js, K8s/Kubernetes,
Postgres/PostgreSQL, REST/RESTful) align accurately without false negatives
or synthetic-model inflation.
"""

from __future__ import annotations

import datetime as _dt
import re

CANONICAL_SKILLS: list[str] = [
    # Languages
    "Python",
    "Java",
    "C++",
    "C#",
    "C",
    "Go",
    "Rust",
    "Swift",
    "Kotlin",
    "TypeScript",
    "JavaScript",
    "Scala",
    "Ruby",
    "PHP",
    "Dart",
    "R",
    "Shell",
    # Frontend & Mobile
    "React",
    "Next.js",
    "Angular",
    "Vue.js",
    "Tailwind CSS",
    "HTML",
    "CSS",
    "Redux",
    "React Native",
    "Flutter",
    "Webpack",
    "Vite",
    # Backend & APIs
    "Node.js",
    "Express",
    "FastAPI",
    "Django",
    "Flask",
    "Spring Boot",
    ".NET",
    "Ruby on Rails",
    "Laravel",
    "REST APIs",
    "GraphQL",
    "gRPC",
    "WebSockets",
    "Microservices",
    "Celery",
    # Databases & Caching
    "SQL",
    "PostgreSQL",
    "MySQL",
    "SQLite",
    "MongoDB",
    "Redis",
    "Cassandra",
    "Elasticsearch",
    "DynamoDB",
    "Snowflake",
    "BigQuery",
    # Cloud & DevOps
    "AWS",
    "Azure",
    "GCP",
    "Docker",
    "Kubernetes",
    "Terraform",
    "Ansible",
    "Jenkins",
    "GitHub Actions",
    "CI/CD",
    "Linux",
    "Nginx",
    "Prometheus",
    "Grafana",
    # Data & AI / ML
    "Machine Learning",
    "Deep Learning",
    "NLP",
    "Computer Vision",
    "TensorFlow",
    "PyTorch",
    "Scikit-Learn",
    "LLMs",
    "RAG",
    "LangChain",
    "Hugging Face",
    "Vector Databases",
    "Prompt Engineering",
    "Data Analysis",
    "Pandas",
    "NumPy",
    "Matplotlib",
    "Spark",
    "Kafka",
    "Airflow",
    "dbt",
    "Databricks",
    "Tableau",
    "Power BI",
    "Statistics",
    # Engineering Practices & Architecture
    "System Design",
    "Distributed Systems",
    "Software Design",
    "Data Structures",
    "Algorithms",
    "Testing",
    "Unit Testing",
    "Pytest",
    "Jest",
    "Playwright",
    "Cypress",
    "Git",
    "GitHub",
    "Security",
    "OAuth",
    "JWT",
    "Agile",
    "Scrum",
    "Jira",
    "Communication",
    "Leadership",
    "Problem Solving",
]

# Lowercased alias -> Canonical Skill Name
SKILL_ALIASES: dict[str, str] = {
    "reactjs": "React",
    "react.js": "React",
    "react js": "React",
    "nextjs": "Next.js",
    "next.js": "Next.js",
    "next js": "Next.js",
    "vuejs": "Vue.js",
    "vue.js": "Vue.js",
    "vue": "Vue.js",
    "angularjs": "Angular",
    "tailwindcss": "Tailwind CSS",
    "tailwind": "Tailwind CSS",
    "html5": "HTML",
    "css3": "CSS",
    "nodejs": "Node.js",
    "node.js": "Node.js",
    "node js": "Node.js",
    "expressjs": "Express",
    "express.js": "Express",
    "fast api": "FastAPI",
    "springboot": "Spring Boot",
    "spring boot": "Spring Boot",
    "spring": "Spring Boot",
    "dotnet": ".NET",
    "asp.net": ".NET",
    "rails": "Ruby on Rails",
    "rest": "REST APIs",
    "restful": "REST APIs",
    "restful apis": "REST APIs",
    "rest api": "REST APIs",
    "microservice": "Microservices",
    "websocket": "WebSockets",
    "postgres": "PostgreSQL",
    "postgresql": "PostgreSQL",
    "mssql": "SQL",
    "t-sql": "SQL",
    "pl/sql": "SQL",
    "mongo": "MongoDB",
    "elastic": "Elasticsearch",
    "golang": "Go",
    "ts": "TypeScript",
    "typescript": "TypeScript",
    "js": "JavaScript",
    "javascript": "JavaScript",
    "ecmascript": "JavaScript",
    "cpp": "C++",
    "c/c++": "C++",
    "csharp": "C#",
    "bash": "Shell",
    "shell scripting": "Shell",
    "amazon web services": "AWS",
    "aws lambda": "AWS",
    "ec2": "AWS",
    "s3": "AWS",
    "google cloud": "GCP",
    "google cloud platform": "GCP",
    "microsoft azure": "Azure",
    "k8s": "Kubernetes",
    "helm": "Kubernetes",
    "github action": "GitHub Actions",
    "ci cd": "CI/CD",
    "ci/cd": "CI/CD",
    "continuous integration": "CI/CD",
    "ml": "Machine Learning",
    "machine learning": "Machine Learning",
    "dl": "Deep Learning",
    "deep learning": "Deep Learning",
    "natural language processing": "NLP",
    "cv": "Computer Vision",
    "opencv": "Computer Vision",
    "sklearn": "Scikit-Learn",
    "scikit learn": "Scikit-Learn",
    "scikit-learn": "Scikit-Learn",
    "llm": "LLMs",
    "large language models": "LLMs",
    "generative ai": "LLMs",
    "genai": "LLMs",
    "retrieval augmented generation": "RAG",
    "huggingface": "Hugging Face",
    "transformers": "Hugging Face",
    "pinecone": "Vector Databases",
    "qdrant": "Vector Databases",
    "chromadb": "Vector Databases",
    "faiss": "Vector Databases",
    "pyspark": "Spark",
    "apache spark": "Spark",
    "apache kafka": "Kafka",
    "apache airflow": "Airflow",
    "powerbi": "Power BI",
    "dsa": "Data Structures",
    "data structures and algorithms": "Data Structures",
    "oop": "Software Design",
    "object oriented programming": "Software Design",
    "design patterns": "Software Design",
    "distributed system": "Distributed Systems",
    "unit test": "Unit Testing",
    "unit tests": "Unit Testing",
    "automated testing": "Testing",
    "qa": "Testing",
    "vitest": "Testing",
    "oauth2": "OAuth",
    "oauth 2.0": "OAuth",
    "json web token": "JWT",
    "cybersecurity": "Security",
    "application security": "Security",
}

_CANONICAL_LOWER: dict[str, str] = {s.lower(): s for s in CANONICAL_SKILLS}


def normalize_skill(skill: str) -> str:
    """Map raw skill variation to canonical engineering skill name."""
    raw = (skill or "").strip()
    if not raw:
        return ""
    low = re.sub(r"\s+", " ", raw.lower())
    if low in SKILL_ALIASES:
        return SKILL_ALIASES[low]
    if low in _CANONICAL_LOWER:
        return _CANONICAL_LOWER[low]
    compact = re.sub(r"[._\-]+", " ", low).strip()
    if compact in SKILL_ALIASES:
        return SKILL_ALIASES[compact]
    if compact in _CANONICAL_LOWER:
        return _CANONICAL_LOWER[compact]
    return raw


def _compile_term_pattern(term: str) -> re.Pattern[str]:
    escaped = re.escape(term.lower())
    # Allow flexible separator between spaces/hyphens/dots for multi-token skills
    escaped = escaped.replace(r"\ ", r"[\s\-/.]+")
    return re.compile(rf"(?<![a-z0-9_+#]){escaped}(?![a-z0-9_+#])", re.IGNORECASE)


_SCAN_PATTERNS: list[tuple[re.Pattern[str], str]] = []
for _alias, _canon in SKILL_ALIASES.items():
    if len(_alias) >= 2:
        _SCAN_PATTERNS.append((_compile_term_pattern(_alias), _canon))
for _canon in CANONICAL_SKILLS:
    # Avoid matching single-letter "C" or "R" aggressively unless explicit
    if _canon in ("C", "R"):
        _SCAN_PATTERNS.append(
            (re.compile(rf"(?<![a-zA-Z0-9_]){re.escape(_canon)}(?=[,\s/;)|])"), _canon)
        )
    else:
        _SCAN_PATTERNS.append((_compile_term_pattern(_canon), _canon))


def extract_canonical_skills(
    text: str, extra_skills: list[str] | None = None
) -> list[str]:
    """Extract deduplicated canonical skills from raw CV or JD text."""
    if not text:
        return [normalize_skill(s) for s in (extra_skills or []) if s]

    found: list[str] = []
    seen: set[str] = set()

    for pattern, canon in _SCAN_PATTERNS:
        if canon.lower() in seen:
            continue
        if pattern.search(text):
            seen.add(canon.lower())
            found.append(canon)

    for extra in extra_skills or []:
        norm = normalize_skill(extra)
        if norm and norm.lower() not in seen:
            seen.add(norm.lower())
            found.append(norm)

    return found


def extract_required_years(jd_text: str, role_title: str = "") -> tuple[float, float]:
    """
    Extract (min_years, max_years) expected by a job description.
    Returns (0.0, 1.5) for intern/new-grad, or parsed numeric ranges.
    """
    combined = f"{role_title}\n{jd_text}".lower()
    if any(k in role_title.lower() for k in ("intern", "trainee", "apprentice")):
        return (0.0, 1.0)

    matches: list[tuple[float, float]] = []
    for m in re.finditer(
        r"(\d{1,2})\s*(?:\+|to|-|–)?\s*(\d{1,2})?\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:[a-z]+\s+){0,3}(?:experience|work|development|engineering)",
        combined,
    ):
        lo = float(m.group(1))
        hi = float(m.group(2)) if m.group(2) else lo + 2.0
        if 0 <= lo <= 20:
            matches.append((lo, min(20.0, hi)))

    if not matches:
        for m in re.finditer(
            r"(?:minimum|at\s+least|min\.?)\s+(\d{1,2})\s*\+?\s*(?:years?|yrs?)",
            combined,
        ):
            lo = float(m.group(1))
            if 0 <= lo <= 20:
                matches.append((lo, lo + 2.0))

    if matches:
        lo = min(x[0] for x in matches)
        hi = max(x[1] for x in matches)
        return (lo, hi)

    rl = (role_title or "").lower()
    if any(k in rl for k in ("staff", "principal", "architect", "lead")):
        return (5.0, 10.0)
    if any(k in rl for k in ("senior", "sr.", "iii", "sde-3", "sde 3")):
        return (4.0, 8.0)
    if any(k in rl for k in ("junior", "entry", "graduate", "fresher", "sde-1")):
        return (0.0, 2.0)
    return (1.0, 3.0)


def estimate_cv_experience_years(
    cv_text: str, experience_level: str = "fresher"
) -> float:
    """Estimate candidate years of experience from CV text and explicit level."""
    text = (cv_text or "").lower()
    explicit_years = [
        float(m.group(1))
        for m in re.finditer(
            r"(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|industry|software|engineering|work)",
            text,
        )
        if float(m.group(1)) <= 35
    ]

    span_years = 0.0
    now_yr = float(_dt.datetime.now().year)
    for m in re.finditer(
        r"\b(20\d{2}|19\d{2})\s*[-–to]+\s*(20\d{2}|present|current|now)\b",
        text,
    ):
        start_y = float(m.group(1))
        end_y = (
            now_yr if m.group(2) in ("present", "current", "now") else float(m.group(2))
        )
        if 1995 <= start_y <= end_y <= now_yr + 1:
            span_years = max(span_years, min(20.0, end_y - start_y))

    level_map = {
        "fresher": 0.5,
        "experienced": 3.0,
        "highly_experienced": 6.0,
        "senior": 5.5,
    }
    lvl_key = (experience_level or "fresher").lower().replace(" ", "_")
    base_est = level_map.get(lvl_key, 0.5)

    parsed_est = max(explicit_years or [0.0])
    if span_years > parsed_est and "b.tech" not in text[: text.find("20") + 40]:
        parsed_est = max(parsed_est, span_years)

    return round(max(base_est, parsed_est), 1)

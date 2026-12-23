"""
interview_engine.py — CV + JD Question/Rubric Generator & Deterministic 0-100% Grader

Generates interview questions grounded in BOTH the candidate's CV and target
company/role/JD with atomic rubric checkpoints whose weights sum strictly to 100%.
Grades answers against those checkpoints using Qwen 2.5/3.3 -> Llama 3.3 70B ->
Gemini 2.5 Flash -> deterministic synonym/semantic evaluator, computing the exact
0-100% technical score and classification deterministically in Python while
keeping camera monitoring / delivery signals completely separate.
"""

from __future__ import annotations

import json
import os
import re
from typing import Any

import httpx

from utils.logger import logger


def classify_score(score: float) -> str:
    """Deterministic classification band:
    0-39%  -> Incorrect
    40-74% -> Partially Correct
    75-100% -> Correct
    """
    val = round(max(0.0, min(100.0, float(score))))
    if val < 40:
        return "Incorrect"
    if val < 75:
        return "Partially Correct"
    return "Correct"


def normalize_checkpoints(
    raw_checkpoints: list[dict[str, Any]] | None,
    fallback_concepts: list[str] | None = None,
) -> list[dict[str, Any]]:
    """Normalize atomic rubric checkpoints so integer weights sum strictly to 100."""
    items: list[dict[str, Any]] = []
    for idx, cp in enumerate(raw_checkpoints or []):
        if not isinstance(cp, dict):
            continue
        criterion = str(
            cp.get("criterion") or cp.get("description") or cp.get("point") or ""
        ).strip()
        if not criterion:
            continue
        raw_kw = cp.get("keywords") or cp.get("concepts") or []
        keywords = (
            [str(k).strip() for k in raw_kw if str(k).strip()]
            if isinstance(raw_kw, list)
            else []
        )
        weight = max(1.0, float(cp.get("weight") or 20.0))
        items.append(
            {
                "id": str(cp.get("id") or f"cp_{idx + 1}"),
                "criterion": criterion,
                "keywords": keywords[:6],
                "weight": weight,
            }
        )

    if not items:
        concepts = [c.strip() for c in (fallback_concepts or []) if c and c.strip()][:4]
        if not concepts:
            concepts = [
                "architecture & technical approach",
                "concrete implementation details",
                "edge cases & tradeoffs",
                "measurable outcomes",
            ]
        for idx, concept in enumerate(concepts):
            items.append(
                {
                    "id": f"cp_{idx + 1}",
                    "criterion": f"Explains {concept} clearly with concrete technical specifics",
                    "keywords": [concept],
                    "weight": 100.0 / len(concepts),
                }
            )

    total_w = sum(x["weight"] for x in items) or 100.0
    int_weights = [max(1, int(round((x["weight"] / total_w) * 100))) for x in items]
    diff = 100 - sum(int_weights)
    if int_weights:
        int_weights[-1] = max(1, int_weights[-1] + diff)

    for cp, w in zip(items, int_weights):
        cp["weight"] = w

    return items


def _extract_json_block(raw_text: str) -> Any:
    cleaned = (raw_text or "").strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()
    return json.loads(cleaned)


async def _call_gemini(prompt: str, model: str = "gemini-2.5-flash") -> str | None:
    api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not api_key or os.getenv("TESTING", "").lower() in ("true", "1"):
        return None
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {
            "temperature": 0.25,
            "responseMimeType": "application/json",
        },
    }
    try:
        async with httpx.AsyncClient(timeout=28.0) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code == 200:
                candidates = resp.json().get("candidates") or []
                if candidates:
                    parts = candidates[0].get("content", {}).get("parts", [])
                    if parts:
                        return parts[0].get("text")
            else:
                logger.warning(
                    "Gemini API non-200 response", extra={"status": resp.status_code}
                )
    except Exception as exc:
        logger.warning("Gemini API call failed", extra={"error": str(exc)})
    return None


async def _call_openai_compat(
    base_url: str,
    api_key: str,
    model: str,
    system_prompt: str,
    user_prompt: str,
    extra_headers: dict[str, str] | None = None,
) -> str | None:
    if not api_key or os.getenv("TESTING", "").lower() in ("true", "1"):
        return None
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    if extra_headers:
        headers.update(extra_headers)
    payload = {
        "model": model,
        "temperature": 0.2,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(
                f"{base_url.rstrip('/')}/chat/completions",
                headers=headers,
                json=payload,
            )
            if resp.status_code == 200:
                choices = resp.json().get("choices") or []
                if choices:
                    return choices[0].get("message", {}).get("content")
            else:
                logger.warning(
                    "OpenAI-compat LLM non-200",
                    extra={"model": model, "status": resp.status_code},
                )
    except Exception as exc:
        logger.warning("LLM request failed", extra={"model": model, "error": str(exc)})
    return None


async def _call_llama_70b(
    system_prompt: str, user_prompt: str
) -> tuple[str | None, str]:
    groq_key = os.getenv("GROQ_API_KEY")
    if groq_key:
        out = await _call_openai_compat(
            "https://api.groq.com/openai/v1",
            groq_key,
            "llama-3.3-70b-versatile",
            system_prompt,
            user_prompt,
        )
        if out:
            return out, "llama-3.3-70b-versatile"

    or_key = os.getenv("OPENROUTER_API_KEY")
    if or_key:
        out = await _call_openai_compat(
            "https://openrouter.ai/api/v1",
            or_key,
            "meta-llama/llama-3.3-70b-instruct:free",
            system_prompt,
            user_prompt,
        )
        if out:
            return out, "llama-3.3-70b-instruct"
    return None, ""


async def _call_qwen(system_prompt: str, user_prompt: str) -> tuple[str | None, str]:
    groq_key = os.getenv("GROQ_API_KEY")
    if groq_key:
        for model in ("qwen/qwen3-32b", "qwen-2.5-32b"):
            out = await _call_openai_compat(
                "https://api.groq.com/openai/v1",
                groq_key,
                model,
                system_prompt,
                user_prompt,
            )
            if out:
                return out, model

    or_key = os.getenv("OPENROUTER_API_KEY")
    if or_key:
        for model in ("qwen/qwen-2.5-72b-instruct:free", "qwen/qwen3-32b:free"):
            out = await _call_openai_compat(
                "https://openrouter.ai/api/v1",
                or_key,
                model,
                system_prompt,
                user_prompt,
            )
            if out:
                return out, model
    return None, ""


def _build_local_questions(
    cv_text: str,
    target_role: str,
    target_company: str,
    skills: list[str],
    jd_skills: list[str],
    jd_requirements: list[str],
    stage: str = "technical",
    num_questions: int = 5,
) -> list[dict[str, Any]]:
    """Deterministic CV + JD aligned questions with atomic 100%-weighted checkpoints."""
    cv_skills = skills[:4] or ["Python", "SQL", "APIs"]
    jd_focus = jd_skills[:4] or ["System Design", "Testing", "Scalability"]
    primary = cv_skills[0]
    secondary = cv_skills[1] if len(cv_skills) > 1 else jd_focus[0]
    gap_skill = next(
        (s for s in jd_skills if s.lower() not in {c.lower() for c in skills}),
        jd_focus[0],
    )
    req_hint = (
        (jd_requirements[0][:110] + "...")
        if jd_requirements
        else f"core {target_role} responsibilities"
    )
    comp_label = target_company or "the target team"

    pool = [
        {
            "id": 1,
            "category": "Technical Deep-Dive",
            "difficulty": "Medium",
            "duration": 240,
            "text": (
                f"Drawing from your CV experience with {primary} and {secondary}, how would you architect a "
                f"scalable service for {comp_label}'s {target_role} team addressing: {req_hint}?"
            ),
            "checkpoints": normalize_checkpoints(
                [
                    {
                        "id": "cp_1",
                        "criterion": f"Explains concrete architecture and data flow using {primary}/{secondary}",
                        "keywords": [
                            primary,
                            secondary,
                            "architecture",
                            "api",
                            "service",
                            "database",
                        ],
                        "weight": 30,
                    },
                    {
                        "id": "cp_2",
                        "criterion": "Addresses scalability, caching, concurrency, or latency bottlenecks",
                        "keywords": [
                            "scale",
                            "scalability",
                            "cache",
                            "redis",
                            "latency",
                            "async",
                            "queue",
                        ],
                        "weight": 25,
                    },
                    {
                        "id": "cp_3",
                        "criterion": "Discusses technical tradeoffs and failure/error handling",
                        "keywords": [
                            "tradeoff",
                            "fallback",
                            "retry",
                            "timeout",
                            "error",
                            "fault",
                        ],
                        "weight": 25,
                    },
                    {
                        "id": "cp_4",
                        "criterion": "Covers automated testing, validation, or measurable outcomes",
                        "keywords": [
                            "test",
                            "testing",
                            "pytest",
                            "metric",
                            "latency",
                            "uptime",
                        ],
                        "weight": 20,
                    },
                ]
            ),
        },
        {
            "id": 2,
            "category": "JD Alignment & Problem Solving",
            "difficulty": "Hard",
            "duration": 240,
            "text": (
                f"This {target_role} role emphasizes {gap_skill} alongside {primary}. "
                f"Walk through how you diagnose a production performance bottleneck or accuracy regression end-to-end."
            ),
            "checkpoints": normalize_checkpoints(
                [
                    {
                        "id": "cp_1",
                        "criterion": "Outlines systematic reproduction and profiling/telemetry steps",
                        "keywords": [
                            "profile",
                            "profiling",
                            "log",
                            "logs",
                            "trace",
                            "metrics",
                            "reproduce",
                        ],
                        "weight": 30,
                    },
                    {
                        "id": "cp_2",
                        "criterion": f"Applies relevant {gap_skill} / {primary} techniques to isolate root cause",
                        "keywords": [
                            gap_skill,
                            primary,
                            "root cause",
                            "bottleneck",
                            "query",
                            "index",
                        ],
                        "weight": 30,
                    },
                    {
                        "id": "cp_3",
                        "criterion": "Explains concrete fix and compares alternative solutions",
                        "keywords": [
                            "optimize",
                            "index",
                            "cache",
                            "refactor",
                            "batch",
                            "algorithm",
                        ],
                        "weight": 20,
                    },
                    {
                        "id": "cp_4",
                        "criterion": "Verifies resolution with before/after benchmarks and safeguards",
                        "keywords": [
                            "benchmark",
                            "before",
                            "after",
                            "monitor",
                            "alert",
                            "regression",
                            "%",
                            "ms",
                        ],
                        "weight": 20,
                    },
                ]
            ),
        },
        {
            "id": 3,
            "category": "Behavioral (STAR)",
            "difficulty": "Medium",
            "duration": 240,
            "text": (
                f"Tell me about a high-stakes project or disagreement from your CV work when requirements changed late. "
                f"What actions did you take, and how does that prepare you for {comp_label}?"
            ),
            "checkpoints": normalize_checkpoints(
                [
                    {
                        "id": "cp_1",
                        "criterion": "Clearly frames Situation & Task with project constraints",
                        "keywords": [
                            "project",
                            "team",
                            "deadline",
                            "requirement",
                            "constraint",
                            "context",
                        ],
                        "weight": 25,
                    },
                    {
                        "id": "cp_2",
                        "criterion": "Describes concrete individual technical/communication Actions",
                        "keywords": [
                            "designed",
                            "built",
                            "discussed",
                            "aligned",
                            "prioritized",
                            "implemented",
                            "tested",
                        ],
                        "weight": 35,
                    },
                    {
                        "id": "cp_3",
                        "criterion": "Explains collaboration and stakeholder alignment",
                        "keywords": [
                            "collaborat",
                            "stakeholder",
                            "teammate",
                            "review",
                            "feedback",
                            "tradeoff",
                        ],
                        "weight": 20,
                    },
                    {
                        "id": "cp_4",
                        "criterion": "States measurable final Result and engineering takeaway",
                        "keywords": [
                            "result",
                            "delivered",
                            "shipped",
                            "improved",
                            "reduced",
                            "learned",
                        ],
                        "weight": 20,
                    },
                ]
            ),
        },
        {
            "id": 4,
            "category": "System Reliability & Security",
            "difficulty": "Hard",
            "duration": 240,
            "text": (
                f"How do you enforce authentication, input validation, and fault tolerance when shipping "
                f"{primary} services for a {target_role} role?"
            ),
            "checkpoints": normalize_checkpoints(
                [
                    {
                        "id": "cp_1",
                        "criterion": "Covers authentication/authorization (JWT, OAuth, RBAC) and secret hygiene",
                        "keywords": [
                            "auth",
                            "jwt",
                            "oauth",
                            "token",
                            "permission",
                            "secret",
                            "env",
                        ],
                        "weight": 30,
                    },
                    {
                        "id": "cp_2",
                        "criterion": "Addresses strict input validation, size limits, and injection prevention",
                        "keywords": [
                            "validation",
                            "pydantic",
                            "schema",
                            "sanitize",
                            "limit",
                            "rate limit",
                        ],
                        "weight": 25,
                    },
                    {
                        "id": "cp_3",
                        "criterion": "Explains graceful degradation, timeouts, and observability",
                        "keywords": [
                            "timeout",
                            "retry",
                            "fallback",
                            "logging",
                            "monitoring",
                            "circuit",
                        ],
                        "weight": 25,
                    },
                    {
                        "id": "cp_4",
                        "criterion": "Includes automated CI security/integration test verification",
                        "keywords": ["ci", "test", "pytest", "integration", "staging"],
                        "weight": 20,
                    },
                ]
            ),
        },
        {
            "id": 5,
            "category": "HR & Career Fit",
            "difficulty": "Easy",
            "duration": 180,
            "text": (
                f"Looking at your background ({', '.join(cv_skills[:3])}) and {comp_label}'s expectations "
                f"for a {target_role}, where can you add value in your first 90 days?"
            ),
            "checkpoints": normalize_checkpoints(
                [
                    {
                        "id": "cp_1",
                        "criterion": "Connects verified CV strengths directly to target role needs",
                        "keywords": [
                            primary,
                            secondary,
                            "experience",
                            "built",
                            "project",
                        ],
                        "weight": 35,
                    },
                    {
                        "id": "cp_2",
                        "criterion": "Outlines realistic 30-60-90 day onboarding and delivery plan",
                        "keywords": [
                            "codebase",
                            "onboarding",
                            "mentor",
                            "ship",
                            "feature",
                            "metrics",
                            "first",
                        ],
                        "weight": 35,
                    },
                    {
                        "id": "cp_3",
                        "criterion": f"Shows honest growth plan around {gap_skill} or domain gaps",
                        "keywords": [
                            gap_skill,
                            "learn",
                            "improve",
                            "deepen",
                            "roadmap",
                        ],
                        "weight": 30,
                    },
                ]
            ),
        },
    ]

    if stage == "hr":
        pool = [pool[4], pool[2], pool[0], pool[1], pool[3]]
    elif stage == "behavioral":
        pool = [pool[2], pool[4], pool[0], pool[1], pool[3]]

    out = []
    for q in pool[: max(1, min(num_questions, len(pool)))]:
        cps = q["checkpoints"]
        concepts = [kw for cp in cps for kw in cp["keywords"][:2]][:6]
        out.append(
            {
                **q,
                "rubric": {
                    "key_concepts": concepts,
                    "expected_depth": f"Satisfies all {len(cps)} atomic checkpoints weighted to 100%.",
                    "ideal_answer_points": [cp["criterion"] for cp in cps],
                    "evaluation_criteria": f"Weighted rubric coverage across CV & {target_role} expectations.",
                    "checkpoints": cps,
                },
            }
        )
    return out


async def generate_tailored_questions(
    cv_text: str,
    target_role: str = "Software Engineer",
    target_company: str = "",
    skills: list[str] | None = None,
    jd_text: str = "",
    jd_skills: list[str] | None = None,
    jd_requirements: list[str] | None = None,
    interview_rounds: list[str] | None = None,
    stage: str = "technical",
    num_questions: int = 5,
    previous_questions: list[str] | None = None,
) -> tuple[list[dict[str, Any]], str]:
    """Generate CV + JD grounded questions aligned to typical company/position rounds with 100%-weighted atomic checkpoints."""
    skill_list = skills or []
    jd_skill_list = jd_skills or []
    rounds_list = interview_rounds or [
        "Coding & DSA / Problem Solving",
        "System Design & Architecture",
        "Stack & Framework Internals",
        "CV Project Deep-Dive",
        "Behavioral & Culture Alignment",
    ]
    cv_snippet = (cv_text or "")[:3200] or f"Skills: {', '.join(skill_list)}"
    jd_snippet = (jd_text or "")[
        :2400
    ] or f"Target role: {target_role} at {target_company}"
    avoid_block = (
        f"\nAvoid repeating: {previous_questions[-4:]}" if previous_questions else ""
    )

    prompt = f"""You are a principal technical interviewer hiring for {target_company or 'a tech company'} ({target_role}).
Generate {num_questions} tailored interview questions aligned to BOTH the candidate's CV and the Target Job Description (focus stage: {stage}).
Expected interview rounds for this role: {', '.join(rounds_list)}.{avoid_block}

Candidate Skills: {', '.join(skill_list) if skill_list else 'General Engineering'}
Candidate CV:
\"\"\"
{cv_snippet}
\"\"\"

Target Job Description ({target_company} - {target_role}):
\"\"\"
{jd_snippet}
\"\"\"

Return STRICT JSON ONLY:
{{
  "questions": [
    {{
      "id": 1,
      "category": "Coding / DSA | System Design | Stack Internals | CV Deep-Dive | Behavioral",
      "round": "Matching interview round name",
      "difficulty": "Easy | Medium | Hard",
      "duration": 240,
      "text": "Specific question connecting the candidate's CV projects/skills to the target company JD & role",
      "checkpoints": [
        {{"id": "cp_1", "criterion": "Atomic testable requirement 1", "keywords": ["kw1", "kw2"], "weight": 30}},
        {{"id": "cp_2", "criterion": "Atomic testable requirement 2", "keywords": ["kw3", "kw4"], "weight": 35}},
        {{"id": "cp_3", "criterion": "Atomic testable requirement 3", "keywords": ["kw5", "kw6"], "weight": 35}}
      ]
    }}
  ]
}}"""

    engine_used = "cv-jd-rubric-local"
    parsed_questions = None

    gem_raw = await _call_gemini(prompt, model="gemini-2.5-flash")
    if gem_raw:
        try:
            data = _extract_json_block(gem_raw)
            if (
                isinstance(data, dict)
                and isinstance(data.get("questions"), list)
                and data["questions"]
            ):
                parsed_questions = data["questions"]
                engine_used = "gemini-2.5-flash"
        except Exception as exc:
            logger.warning(
                "Gemini question JSON parse failed", extra={"error": str(exc)}
            )

    if parsed_questions is None:
        llama_raw, llama_name = await _call_llama_70b(
            "You are an expert interviewer. Always output valid JSON with atomic checkpoints summing to weight 100.",
            prompt,
        )
        if llama_raw:
            try:
                data = _extract_json_block(llama_raw)
                if (
                    isinstance(data, dict)
                    and isinstance(data.get("questions"), list)
                    and data["questions"]
                ):
                    parsed_questions = data["questions"]
                    engine_used = llama_name
            except Exception as exc:
                logger.warning(
                    "Llama 3.3 70B question JSON parse failed",
                    extra={"error": str(exc)},
                )

    if parsed_questions is not None:
        normalized: list[dict[str, Any]] = []
        for idx, raw_q in enumerate(parsed_questions[:num_questions]):
            if not isinstance(raw_q, dict) or not raw_q.get("text"):
                continue
            raw_rubric = raw_q.get("rubric") or {}
            cps = normalize_checkpoints(
                raw_q.get("checkpoints") or raw_rubric.get("checkpoints"),
                raw_rubric.get("key_concepts"),
            )
            concepts = list(
                dict.fromkeys(
                    [kw for cp in cps for kw in cp.get("keywords", [])][:6]
                    + list(raw_rubric.get("key_concepts") or [])
                )
            )[:6]
            normalized.append(
                {
                    "id": raw_q.get("id") or (idx + 1),
                    "category": raw_q.get("category") or stage.title(),
                    "difficulty": raw_q.get("difficulty") or "Medium",
                    "duration": int(raw_q.get("duration") or 240),
                    "text": str(raw_q["text"]).strip(),
                    "checkpoints": cps,
                    "rubric": {
                        "key_concepts": concepts,
                        "expected_depth": raw_rubric.get("expected_depth")
                        or f"Covers {len(cps)} rubric checkpoints weighted to 100%.",
                        "ideal_answer_points": [cp["criterion"] for cp in cps],
                        "evaluation_criteria": raw_rubric.get("evaluation_criteria")
                        or "Weighted checkpoint evaluation.",
                        "checkpoints": cps,
                    },
                }
            )
        if normalized:
            return normalized, engine_used

    return (
        _build_local_questions(
            cv_text=cv_text,
            target_role=target_role,
            target_company=target_company,
            skills=skill_list,
            jd_skills=jd_skill_list,
            jd_requirements=jd_requirements or [],
            stage=stage,
            num_questions=num_questions,
        ),
        engine_used,
    )


def compute_camera_telemetry_summary(
    telemetry: dict[str, Any] | None
) -> dict[str, Any] | None:
    """Compute camera integrity & delivery summary strictly SEPARATE from technical score."""
    if not telemetry or int(telemetry.get("frames_analyzed") or 0) <= 0:
        return None
    eye = round(max(0.0, min(100.0, float(telemetry.get("eye_contact_pct") or 0.0))), 1)
    head = round(
        max(0.0, min(100.0, float(telemetry.get("head_stability_pct") or 0.0))), 1
    )
    pres = round(
        max(0.0, min(100.0, float(telemetry.get("face_presence_pct") or 0.0))), 1
    )
    delivery = round(0.45 * eye + 0.30 * head + 0.25 * pres, 1)
    return {
        "delivery_score": delivery,
        "eye_contact_pct": eye,
        "head_stability_pct": head,
        "face_presence_pct": pres,
        "frames_analyzed": int(telemetry.get("frames_analyzed") or 0),
        "integrity_status": (
            "Verified Camera Presence" if pres >= 65 else "Low Face Visibility"
        ),
    }


def _evaluate_checkpoints_offline(
    answer_text: str, checkpoints: list[dict[str, Any]]
) -> tuple[list[dict[str, Any]], str]:
    ans = (answer_text or "").strip()
    ans_lower = ans.lower()
    ans_words = set(re.findall(r"[a-z0-9_+#.-]+", ans_lower))

    if len(ans_words) < 4 or "no answer provided" in ans_lower:
        results = [
            {
                "id": cp["id"],
                "criterion": cp["criterion"],
                "weight": cp["weight"],
                "coverage": 0.0,
                "earned": 0.0,
                "status": "missing",
            }
            for cp in checkpoints
        ]
        return results, "rubric-checkpoint-evaluator-local"

    # Light word-stem & technical cues to evaluate partial vs full coverage deterministically
    results: list[dict[str, Any]] = []
    substantive_bonus = min(0.15, len(ans_words) / 350.0)
    for cp in checkpoints:
        crit_tokens = {
            w
            for w in re.findall(r"[a-z0-9]+", cp["criterion"].lower())
            if len(w) > 3
            and w
            not in {
                "with",
                "that",
                "this",
                "from",
                "using",
                "explains",
                "discusses",
                "covers",
                "addresses",
            }
        }
        kws = [k.lower() for k in cp.get("keywords", []) if k]
        kw_hits = (
            sum(1 for k in kws if (k in ans_lower or k[:5] in ans_lower)) if kws else 0
        )
        kw_ratio = (kw_hits / len(kws)) if kws else 0.0
        crit_hits = sum(
            1 for t in crit_tokens if (t in ans_lower or t[:5] in ans_lower)
        )
        crit_ratio = (crit_hits / max(1, len(crit_tokens))) if crit_tokens else 0.0

        raw_cov = min(
            1.0,
            (0.72 * kw_ratio)
            + (0.28 * crit_ratio)
            + (substantive_bonus if (kw_hits > 0 or crit_hits > 0) else 0.0),
        )
        if raw_cov >= 0.58 or kw_hits >= 2:
            cov = 1.0
            status = "covered"
        elif raw_cov >= 0.25 or kw_hits == 1 or crit_hits >= 2:
            cov = 0.5
            status = "partial"
        else:
            cov = 0.0
            status = "missing"

        earned = round(cp["weight"] * cov, 1)
        results.append(
            {
                "id": cp["id"],
                "criterion": cp["criterion"],
                "weight": cp["weight"],
                "coverage": cov,
                "earned": earned,
                "status": status,
            }
        )

    return results, "rubric-checkpoint-evaluator-local"


async def grade_answer_against_rubric(
    question: str,
    user_answer: str,
    checkpoints: list[dict[str, Any]] | None = None,
    key_concepts: list[str] | None = None,
    ideal_points: list[str] | None = None,
    cv_context: str = "",
    jd_context: str = "",
    telemetry: dict[str, Any] | None = None,
    answer_mode: str = "text",
) -> dict[str, Any]:
    """
    Grades an interview answer against atomic 100%-weighted rubric checkpoints.
    Technical score (0-100%) is computed deterministically in Python from checkpoint
    coverages and kept strictly separate from camera monitoring signals.
    """
    norm_cps = normalize_checkpoints(checkpoints, fallback_concepts=key_concepts)
    camera_summary = compute_camera_telemetry_summary(telemetry)
    ans = (user_answer or "").strip()

    checkpoint_results = None
    communication_score = None
    feedback_covered: list[str] = []
    feedback_missing: list[str] = []
    improvement_advice = ""
    engine_used = "rubric-checkpoint-evaluator-local"

    words = re.findall(r"\b\w+\b", ans.lower())
    word_count = len(words)

    if word_count >= 4:
        cp_spec = [
            {"id": c["id"], "criterion": c["criterion"], "weight": c["weight"]}
            for c in norm_cps
        ]
        grading_prompt = f"""You are a strict technical interview grader.
Evaluate the candidate's answer strictly against EACH atomic rubric checkpoint below.
For each checkpoint, score `coverage` as ONLY 0.0 (not covered), 0.5 (partially covered), or 1.0 (clearly covered).
Do NOT compute total percentage — return structured checkpoint coverages ONLY.

Question: {question}
Answer Mode: {answer_mode}
Atomic Checkpoints: {json.dumps(cp_spec)}
Candidate CV Context: {cv_context[:900]}
Target JD Context: {jd_context[:900]}

Candidate Answer:
\"\"\"
{ans}
\"\"\"

Return STRICT JSON ONLY:
{{
  "checkpoint_scores": [
    {{"id": "cp_1", "coverage": 0.0 | 0.5 | 1.0, "note": "short reason"}}
  ],
  "communication_score": <number 0-100>,
  "covered_points": ["..."],
  "missing_points": ["..."],
  "improvement_advice": "2 concise, actionable sentences referencing what the candidate actually wrote or said."
}}"""

        sys_prompt = "You are an objective interview rubric grader. Respond with valid JSON only."
        llm_parsed = None

        qwen_raw, qwen_name = await _call_qwen(sys_prompt, grading_prompt)
        if qwen_raw:
            try:
                parsed = _extract_json_block(qwen_raw)
                if isinstance(parsed, dict) and isinstance(
                    parsed.get("checkpoint_scores"), list
                ):
                    llm_parsed = parsed
                    engine_used = qwen_name
            except Exception as exc:
                logger.warning(
                    "Qwen checkpoint JSON parse failed", extra={"error": str(exc)}
                )

        if llm_parsed is None:
            llama_raw, llama_name = await _call_llama_70b(sys_prompt, grading_prompt)
            if llama_raw:
                try:
                    parsed = _extract_json_block(llama_raw)
                    if isinstance(parsed, dict) and isinstance(
                        parsed.get("checkpoint_scores"), list
                    ):
                        llm_parsed = parsed
                        engine_used = llama_name
                except Exception as exc:
                    logger.warning(
                        "Llama checkpoint JSON parse failed", extra={"error": str(exc)}
                    )

        if llm_parsed is None:
            gem_raw = await _call_gemini(grading_prompt, model="gemini-2.5-flash")
            if gem_raw:
                try:
                    parsed = _extract_json_block(gem_raw)
                    if isinstance(parsed, dict) and isinstance(
                        parsed.get("checkpoint_scores"), list
                    ):
                        llm_parsed = parsed
                        engine_used = "gemini-2.5-flash"
                except Exception as exc:
                    logger.warning(
                        "Gemini checkpoint JSON parse failed", extra={"error": str(exc)}
                    )

        if llm_parsed is not None:
            score_map = {
                str(item.get("id")): item
                for item in llm_parsed.get("checkpoint_scores", [])
                if isinstance(item, dict)
            }
            built_results = []
            for cp in norm_cps:
                entry = score_map.get(cp["id"], {})
                raw_c = float(entry.get("coverage", 0.0))
                cov = 1.0 if raw_c >= 0.75 else (0.5 if raw_c >= 0.35 else 0.0)
                status = (
                    "covered"
                    if cov == 1.0
                    else ("partial" if cov == 0.5 else "missing")
                )
                built_results.append(
                    {
                        "id": cp["id"],
                        "criterion": cp["criterion"],
                        "weight": cp["weight"],
                        "coverage": cov,
                        "earned": round(cp["weight"] * cov, 1),
                        "status": status,
                        "note": str(entry.get("note") or ""),
                    }
                )
            checkpoint_results = built_results
            communication_score = round(
                max(
                    0.0, min(100.0, float(llm_parsed.get("communication_score", 70.0)))
                ),
                1,
            )
            feedback_covered = [
                str(x) for x in llm_parsed.get("covered_points", []) if str(x).strip()
            ]
            feedback_missing = [
                str(x) for x in llm_parsed.get("missing_points", []) if str(x).strip()
            ]
            improvement_advice = str(llm_parsed.get("improvement_advice") or "").strip()

    if checkpoint_results is None:
        checkpoint_results, engine_used = _evaluate_checkpoints_offline(ans, norm_cps)
        depth_pct = min(100.0, (word_count / 70.0) * 100.0)
        fillers = len(
            re.findall(r"\b(?:uh|um|basically|actually|so yeah)\b", ans.lower())
        )
        communication_score = (
            round(max(15.0, min(95.0, 42.0 + 0.53 * depth_pct - fillers * 3.0)), 1)
            if word_count >= 4
            else 15.0
        )

    # Deterministic technical score (0-100%) strictly from checkpoint weights!
    technical_score = round(
        max(
            0.0,
            min(
                100.0,
                sum(item["weight"] * item["coverage"] for item in checkpoint_results),
            ),
        ),
        1,
    )
    classification = classify_score(technical_score)
    rubric_coverage_pct = technical_score

    if not feedback_covered:
        feedback_covered = [
            item["criterion"] for item in checkpoint_results if item["coverage"] >= 0.5
        ]
    if not feedback_missing:
        feedback_missing = [
            item["criterion"] for item in checkpoint_results if item["coverage"] < 1.0
        ]

    # Concept-level pills (matched vs missing)
    matched_concepts = [c for c in (key_concepts or []) if c.lower() in ans.lower()]
    missing_concepts = [c for c in (key_concepts or []) if c.lower() not in ans.lower()]
    if not matched_concepts and not missing_concepts:
        matched_concepts = [
            (
                item["criterion"].split()[0]
                if len(item["criterion"]) > 40
                else item["criterion"]
            )
            for item in checkpoint_results
            if item["coverage"] >= 0.5
        ]
        missing_concepts = [
            (
                item["criterion"].split()[0]
                if len(item["criterion"]) > 40
                else item["criterion"]
            )
            for item in checkpoint_results
            if item["coverage"] < 0.5
        ]

    if not improvement_advice:
        if word_count < 4:
            improvement_advice = "No substantive answer was provided. Address each rubric checkpoint with concrete technical details and examples."
        else:
            parts = []
            if feedback_covered:
                parts.append(
                    f"Covered {len(feedback_covered)}/{len(checkpoint_results)} rubric checkpoints."
                )
            if feedback_missing:
                parts.append(
                    f"To improve your score, directly address: {feedback_missing[0]}."
                )
            if word_count < 35:
                parts.append(
                    "Add specific implementation steps, tradeoffs, and measurable impact."
                )
            improvement_advice = (
                " ".join(parts)
                or "Clear, well-structured answer aligned to the rubric."
            )

    biometric_score = camera_summary["delivery_score"] if camera_summary else None
    hiring_rec = (
        "Strong Hire"
        if technical_score >= 75
        else "Proceed / Follow-up" if technical_score >= 40 else "Needs Preparation"
    )

    return {
        # Exact deterministic 0-100% technical answer score (camera kept strictly separate!)
        "score": technical_score,
        "technical_score": technical_score,
        "classification": classification,
        "content_score": technical_score,
        "communication_score": communication_score,
        "rubric_coverage_pct": rubric_coverage_pct,
        "checkpoint_results": checkpoint_results,
        "covered_points": feedback_covered,
        "missing_points": feedback_missing,
        "matched_concepts": matched_concepts,
        "missing_concepts": missing_concepts,
        "feedback": improvement_advice,
        "improvement_advice": improvement_advice,
        # Separate camera monitoring telemetry (never alters technical_score)
        "biometric_score": biometric_score,
        "camera_monitoring": camera_summary,
        "telemetry": telemetry,
        "answer_mode": answer_mode,
        "engine": engine_used,
        # Compatibility fields for /features/interview/evaluate & /evaluate-answer
        "confidence_score": communication_score,
        "relevance_score": technical_score,
        "grammar_score": round(min(98.0, 58.0 + 0.4 * communication_score), 1),
        "speaking_improvement": improvement_advice,
        "hiring_recommendation": hiring_rec,
        "keywords_detected": matched_concepts,
        "sentiment": classification,
    }

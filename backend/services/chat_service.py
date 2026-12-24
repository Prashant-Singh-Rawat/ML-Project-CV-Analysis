"""Conversational AI Assistant & Career Coach service (GPT, Claude, Gemini, AI Gateway, Groq)."""

from __future__ import annotations

import logging
import os
import re
from typing import Any

import httpx

logger = logging.getLogger("tonycv.chat")

MAX_HISTORY_MESSAGES = 12
MAX_CV_CHARS = 3500


def _clean_text(value: Any, limit: int = 500) -> str:
    text = str(value or "").strip()
    if len(text) > limit:
        return text[:limit].rstrip() + "..."
    return text


def _build_student_context_block(ctx: dict[str, Any]) -> str:
    """Summarize the student's CV, target role, ATS score, and JD into prompt context."""
    parts: list[str] = []

    company = _clean_text(ctx.get("target_company") or "", 120)
    role = _clean_text(ctx.get("target_role") or "", 120)
    if company or role:
        parts.append(
            f"Target Application: {role or 'Software / Tech Role'}"
            + (f" at {company}" if company else "")
        )

    prob = ctx.get("placement_probability")
    skill_pct = ctx.get("skill_match_pct")
    if prob is not None:
        parts.append(f"Placement Probability: {round(float(prob))}%")
    if skill_pct is not None:
        parts.append(f"Skill Match Percentage: {round(float(skill_pct))}%")

    matched = [str(s) for s in (ctx.get("matched_skills") or []) if s][:18]
    missing = [str(s) for s in (ctx.get("missing_skills") or []) if s][:14]
    if matched:
        parts.append(f"Matched Skills on CV: {', '.join(matched)}")
    if missing:
        parts.append(f"Missing / Gap Skills vs Target JD: {', '.join(missing)}")

    exp_list = ctx.get("score_explanation") or []
    if exp_list:
        parts.append("Score Drivers: " + " | ".join(str(x) for x in exp_list[:4]))

    ats = ctx.get("ats_breakdown") or {}
    if isinstance(ats, dict) and ats:
        ats_bits = [f"{k}: {v}" for k, v in list(ats.items())[:6]]
        parts.append("ATS Breakdown: " + ", ".join(ats_bits))

    salary = ctx.get("salary_estimate") or {}
    if isinstance(salary, dict) and salary.get("summary"):
        parts.append(
            f"Live Salary Benchmark: {_clean_text(salary.get('summary'), 220)}"
        )

    jd_ctx = ctx.get("jd_context") or {}
    if isinstance(jd_ctx, dict) and jd_ctx:
        jd_bits = []
        if jd_ctx.get("source"):
            jd_bits.append(f"source={jd_ctx['source']}")
        if jd_ctx.get("matched_role"):
            jd_bits.append(f"matched_role={jd_ctx['matched_role']}")
        if jd_ctx.get("summary"):
            jd_bits.append(_clean_text(jd_ctx["summary"], 350))
        if jd_bits:
            parts.append("Target JD Context: " + " | ".join(jd_bits))

    cv_text = _clean_text(ctx.get("cv_text") or "", MAX_CV_CHARS)
    if cv_text:
        parts.append(f"Candidate CV Excerpt:\n{cv_text}")

    return (
        "\n".join(parts)
        if parts
        else "No CV uploaded yet; user is asking a general question."
    )


def _build_system_prompt(ctx: dict[str, Any]) -> str:
    context_block = _build_student_context_block(ctx)
    return (
        "You are Tony, an intelligent, versatile AI assistant and senior career mentor "
        "built into TonyCV—combining the broad reasoning of ChatGPT/Claude/Gemini with "
        "personalized awareness of the user's resume profile below.\n\n"
        "How to respond:\n"
        "1. Answer ANY question the user asks directly, thoughtfully, and accurately—whether "
        "it's career strategy (e.g., job vs startup, MS vs job, switching domains), coding & DSA, "
        "system design, CV/soft-skill improvements, interview prep, salary negotiation, mindset, "
        "writing, or general knowledge.\n"
        "2. Speak naturally like a smart, warm human mentor having a real conversation. Avoid robotic "
        "templates and never deflect to unrelated CV skills (like AWS) unless asked.\n"
        "3. Personalize using the student's profile below whenever it genuinely adds value "
        "(e.g., weighing startup vs job given their skills, or rewriting CV bullets using their stack), "
        "without forcing CV stats into unrelated general questions.\n"
        "4. Give clear, structured, actionable reasoning (trade-offs, concrete examples, or step-by-step "
        "guidance) and end cleanly without repetitive filler.\n\n"
        f"--- OPTIONAL USER PROFILE CONTEXT ---\n{context_block}"
    )


async def _call_gpt_compatible(
    *,
    base_url: str,
    api_key: str,
    model: str,
    messages: list[dict[str, str]],
    extra_headers: dict[str, str] | None = None,
) -> str | None:
    if not api_key or os.getenv("TESTING", "").lower() in ("true", "1"):
        return None
    headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
    if extra_headers:
        headers.update(extra_headers)
    payload = {
        "model": model,
        "temperature": 0.65,
        "max_tokens": 900,
        "messages": messages,
    }
    try:
        async with httpx.AsyncClient(timeout=28.0) as client:
            resp = await client.post(
                f"{base_url.rstrip('/')}/chat/completions",
                headers=headers,
                json=payload,
            )
            if resp.status_code == 200:
                choices = resp.json().get("choices") or []
                if choices:
                    content = (choices[0].get("message") or {}).get("content", "")
                    if content and content.strip():
                        return content.strip()
            else:
                logger.warning(
                    "Chat LLM non-200 response",
                    extra={"model": model, "status": resp.status_code},
                )
    except Exception as exc:
        logger.warning(
            "Chat LLM request failed", extra={"model": model, "error": str(exc)}
        )
    return None


async def _call_anthropic_chat(
    system_prompt: str, history_msgs: list[dict[str, str]]
) -> tuple[str | None, str]:
    api_key = os.getenv("ANTHROPIC_API_KEY", "").strip()
    if not api_key or os.getenv("TESTING", "").lower() in ("true", "1"):
        return None, ""
    model = os.getenv("ANTHROPIC_CHAT_MODEL", "claude-sonnet-4-20250514").strip()
    headers = {
        "x-api-key": api_key,
        "anthropic-version": "2023-06-01",
        "Content-Type": "application/json",
    }
    payload = {
        "model": model,
        "max_tokens": 900,
        "temperature": 0.65,
        "system": system_prompt,
        "messages": history_msgs,
    }
    try:
        async with httpx.AsyncClient(timeout=28.0) as client:
            resp = await client.post(
                "https://api.anthropic.com/v1/messages",
                headers=headers,
                json=payload,
            )
            if resp.status_code == 200:
                blocks = resp.json().get("content") or []
                texts = [b.get("text", "") for b in blocks if b.get("type") == "text"]
                joined = "\n".join(t for t in texts if t).strip()
                if joined:
                    return joined, model
            else:
                logger.warning(
                    "Anthropic chat non-200 response",
                    extra={"model": model, "status": resp.status_code},
                )
    except Exception as exc:
        logger.warning("Anthropic chat failed", extra={"error": str(exc)})
    return None, ""


async def _call_gemini_chat(
    system_prompt: str, history_msgs: list[dict[str, str]]
) -> tuple[str | None, str]:
    api_key = (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip()
    if not api_key or os.getenv("TESTING", "").lower() in ("true", "1"):
        return None, ""
    model = os.getenv("GEMINI_CHAT_MODEL", "gemini-2.5-flash").strip()
    contents = []
    for m in history_msgs:
        role = "model" if m["role"] == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": m["content"]}]})
    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": contents,
        "generationConfig": {"temperature": 0.65, "maxOutputTokens": 900},
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    try:
        async with httpx.AsyncClient(timeout=28.0) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code == 200:
                candidates = resp.json().get("candidates") or []
                if candidates:
                    parts = (candidates[0].get("content") or {}).get("parts") or []
                    if parts and parts[0].get("text"):
                        return parts[0]["text"].strip(), model
            else:
                logger.warning(
                    "Gemini chat non-200 response",
                    extra={"model": model, "status": resp.status_code},
                )
    except Exception as exc:
        logger.warning("Gemini chat failed", extra={"error": str(exc)})
    return None, ""


def _analyze_cv_signals(cv_text: str) -> dict[str, Any]:
    text = cv_text or ""
    has_numbers = bool(
        re.search(r"\b\d+(\.\d+)?\s*(%|x|ms|s|users|k|\+)\b", text, re.I)
    )
    has_soft_buzzwords = bool(
        re.search(
            r"\b(hardworking|team player|good communication|fast learner|passionate|self[- ]motivated)\b",
            text,
            re.I,
        )
    )
    return {
        "has_numbers": has_numbers,
        "has_soft_buzzwords": has_soft_buzzwords,
        "has_github": "github.com" in text.lower(),
        "word_count": len(text.split()),
    }


def _smart_career_coach_fallback(
    message: str,
    history: list[dict[str, str]],
    ctx: dict[str, Any],
) -> tuple[str, list[str]]:
    """Contextual fallback advisor covering career decisions, CV strategy, and setup guidance."""
    q = message.strip()
    ql = q.lower()
    role = _clean_text(ctx.get("target_role") or "Software / Full Stack Engineer", 80)
    company = _clean_text(ctx.get("target_company") or "", 80)
    role_label = f"{role} at {company}" if company else role
    matched = [str(s) for s in (ctx.get("matched_skills") or []) if s]
    missing = [str(s) for s in (ctx.get("missing_skills") or []) if s]
    prob = ctx.get("placement_probability")
    cv_text = str(ctx.get("cv_text") or "")
    cv_sig = _analyze_cv_signals(cv_text)
    lead_skill = matched[0] if matched else "your core stack"
    second_skill = matched[1] if len(matched) > 1 else "backend systems"

    # 1. Career Dilemma: Job vs Startup / Entrepreneurship
    if ("startup" in ql or "business" in ql or "entrepreneur" in ql) and (
        "job" in ql or "or" in ql or "vs" in ql or "should i" in ql
    ):
        skills_note = (
            f"With strengths like {', '.join(matched[:4])}, you already have tools to build real products."
            if matched
            else "Your technical base gives you options in both paths."
        )
        reply = (
            f"Choosing between a job and building a startup comes down to **risk tolerance, financial runway, and how fast you want structured mentorship**:\n\n"
            f"1. **When a Job (especially at an early-stage/growth startup or strong product company) makes more sense first:**\n"
            "• You learn production engineering, how teams ship, sales/distribution, and user feedback—while getting paid and building savings.\n"
            "• Zero financial pressure lets you validate startup ideas on nights/weekends without rushing.\n\n"
            "2. **When going straight into a Startup makes sense:**\n"
            "• You already have a specific painful problem, a few real users willing to test/pay, and 12–18 months of financial runway.\n"
            "• You're okay doing customer interviews, sales, and debugging end-to-end every day.\n\n"
            f"3. **Best hybrid move right now:** Take a strong **{role}** offer first (or join a 10–50 person startup as an early engineer) for 1–2 years so you get paid to learn how companies scale. {skills_note}\n\n"
            "Tell me your current situation (final-year student, financial pressure, or do you already have an idea?) and I'll help you weigh your exact choice!"
        )
        return reply, [
            "Joining an early-stage startup vs big tech?",
            "How to validate my startup idea cheaply?",
            "How do I maximize my job placement odds?",
        ]

    # 2. Career Dilemma: Masters / Higher Studies vs Job, Service vs Product, Switching domains
    if any(
        k in ql
        for k in (
            "masters",
            "ms vs",
            "mba",
            "gate",
            "higher studies",
            "service based",
            "product based",
            "freelanc",
            "switch career",
            "stuck",
            "confused",
            "burnout",
            "stress",
            "motivat",
            "reject",
        )
    ):
        reply = (
            "That's a super common crossroads—let's break it down practically instead of overthinking:\n\n"
            "• **Separate reversible decisions from permanent ones:** Taking a 1-year job, trying freelancing, or applying to roles is reversible; locking into heavy tuition debt without clarity is harder to undo.\n"
            f"• **Use a 90-day experiment:** Focus on shipping 1 real project in {lead_skill}, applying consistently to targeted roles, and tracking interviews vs rejections.\n"
            "• **Protect momentum:** Consistency (2 focused hours daily) beats bursts of 12-hour panic followed by burnout.\n\n"
            "Share a bit more about the two options you're torn between—timeline, budget, or current offer—and I'll give you a concrete pros/cons comparison."
        )
        return reply, [
            "Compare Masters abroad vs gaining work experience",
            "How to recover from interview rejections?",
            "Build a focused 30-day action plan",
        ]

    # 3. Soft skills in CV / Resume
    if any(
        k in ql
        for k in (
            "soft skill",
            "softskill",
            "soft-skill",
            "communication",
            "leadership",
            "teamwork",
            "interpersonal",
            "collaboration",
            "people skill",
        )
    ):
        buzz_note = (
            "Generic phrases like 'team player' or 'good communication' get skimmed past unless you prove them inside your bullets. "
            if cv_sig["has_soft_buzzwords"]
            else "Recruiters rarely trust a standalone list like 'Communication, Teamwork'—they look for proof inside your project and work bullets. "
        )
        reply = (
            f"Great question! {buzz_note}"
            f"Here is how to make soft skills stand out for {role_label}:\n\n"
            "1. **Replace labels with evidence (Action + Context + Outcome):**\n"
            "• Weak: Good communication and teamwork skills\n"
            f"• Strong: Collaborated with 3 teammates via Git reviews and sprint standups to ship a {lead_skill} module 2 weeks ahead of deadline\n\n"
            "2. **Show ownership in projects:**\n"
            f"• Weak: Worked on {second_skill} project\n"
            "• Strong: Owned API debugging and wrote clear architecture docs that cut onboarding time for teammates\n\n"
            "Paste 1 or 2 bullets from your current CV here and I'll rewrite them cleanly for you!"
        )
        return reply, [
            "Rewrite one of my project bullets",
            "How should I structure my CV summary?",
            "What soft skills do recruiters test in interviews?",
        ]

    # 4. Resume formatting / summary / bullets / projects / ATS optimization
    if any(
        k in ql
        for k in (
            "bullet",
            "summary",
            "headline",
            "format",
            "template",
            "section",
            "project",
            "resume",
            "cv",
            "rewrite",
            "ats",
            "keyword",
            "quantif",
            "metric",
        )
    ) and not any(k in ql for k in ("salary", "package", "ctc", "pay", "interview")):
        metric_tip = (
            "Your CV already shows some measurable numbers—keep leading bullets with them."
            if cv_sig["has_numbers"]
            else "Adding measurable outcomes (latency %, users served, accuracy, or hours saved) will immediately boost recruiter impact."
        )
        gap_hint = (
            f" Naturally include {', '.join(missing[:3])} only where you actually built something with them."
            if missing
            else ""
        )
        reply = (
            f"To level up your CV for {role_label}, focus on three high-impact changes:\n\n"
            f"1. **XYZ Impact Bullets:** Start each bullet with a strong action verb (Built, Reduced, Automated) and follow Accomplished X as measured by Y by doing Z. {metric_tip}\n"
            f"2. **Sharp 3-line Summary:** Highlight your strongest stack ({', '.join(matched[:4]) if matched else lead_skill}) and the problems you solve.{gap_hint}\n"
            "3. **Clean ATS layout:** Single-column structure, standard headings (Experience, Projects, Skills, Education), and working GitHub links.\n\n"
            "Paste any paragraph or bullet from your CV and I'll rewrite it line by line!"
        )
        return reply, [
            "How do I quantify a college project?",
            "How to improve soft skills in my CV?",
            "Check my missing skills priority",
        ]

    # 5. Placement score / why is my score X%
    if any(
        k in ql
        for k in (
            "score",
            "chance",
            "probability",
            "percent",
            "%",
            "why is my",
            "how is",
            "match",
        )
    ):
        prob_str = f"{round(float(prob))}%" if prob is not None else "your current"
        drivers = ctx.get("score_explanation") or []
        driver_line = (
            f" Key factors: {'; '.join(str(d) for d in drivers[:3])}."
            if drivers
            else ""
        )
        matched_line = (
            f"Strong matches found: {', '.join(matched[:5])}."
            if matched
            else "Upload your CV text for a skill-by-skill breakdown."
        )
        gap_line = (
            f" Highest-leverage gaps to close: {', '.join(missing[:3])}."
            if missing
            else ""
        )
        reply = (
            f"Your **{prob_str}** placement estimate for {role_label} measures how closely your verified skills and CV signals match current recruiter expectations.{driver_line}\n\n"
            f"{matched_line}{gap_line}"
        )
        return reply, [
            "Which skill gap should I close first?",
            "How do I improve my CV bullets?",
            "Prep me for interviews at this company",
        ]

    # 6. Salary / package / CTC / negotiation
    if any(
        k in ql
        for k in ("salary", "package", "ctc", "compensation", "pay", "lpa", "negoti")
    ):
        sal = ctx.get("salary_estimate") or {}
        sal_summary = sal.get("summary") if isinstance(sal, dict) else None
        sal_block = (
            f"Live market benchmark for {role_label}: **{sal_summary}**.\n\n"
            if sal_summary
            else f"Compensation for {role_label} varies by city, company stage, and base + bonus/equity split.\n\n"
        )
        reply = (
            f"{sal_block}**Negotiation tips:**\n"
            "• Ask for the full fixed base vs variable/equity breakdown before committing.\n"
            "• Anchor on market ranges and your real project impact rather than current stipend.\n"
            "• Early career: high-ownership teams accelerate your year-2 compensation jump."
        )
        return reply, [
            "How should I answer expected CTC?",
            "Prepare me for HR negotiation",
            "How can I raise my placement odds?",
        ]

    # 7. Interview prep / DSA / mock / HR / behavioral
    if any(
        k in ql
        for k in (
            "interview",
            "mock",
            "dsa",
            "coding",
            "system design",
            "behavioral",
            "hr",
            "tell me about yourself",
            "question",
        )
    ):
        reply = (
            f"Let's prep for {role_label} interviews! Panels focus on three areas:\n\n"
            f"1. **CV Deep-Dive:** Know the architecture, trade-offs, and one tough bug you fixed in your top {lead_skill} project.\n"
            "2. **Problem Solving / DSA:** Talk through brute-force first, edge cases second, then optimize cleanly.\n"
            "3. **60-Second Intro:** Who you are, 1–2 concrete builds with outcomes, and why this team.\n\n"
            "Want to try answering Tell me about yourself right now? I'll critique it honestly."
        )
        return reply, [
            "Review my 'Tell me about yourself' pitch",
            "What questions will they ask from my CV?",
            "How to handle a question I don't know?",
        ]

    # 8. Skill gaps / roadmap / what to learn
    if any(
        k in ql
        for k in ("gap", "learn", "roadmap", "skill", "missing", "course", "study")
    ):
        if missing:
            reply = (
                f"For {role_label}, you already have {', '.join(matched[:4]) if matched else 'a solid start'}. "
                f"Best order to close gaps ({', '.join(missing[:4])}):\n\n"
                f"• **First ({missing[0]}):** Spend 5–7 days building one working feature using {missing[0]} + {lead_skill} and push it to GitHub.\n"
                + (
                    f"• **Next ({missing[1]}):** Plug it into that same project so your CV demonstrates real system integration."
                    if len(missing) > 1
                    else ""
                )
            )
        else:
            reply = f"Your core skill alignment for {role_label} looks solid! Focus on polishing one flagship deployed project with tests, metrics, and clean documentation."
        return reply, [
            "Suggest a weekend project for my top gap",
            "How to frame this skill on my CV?",
            "Practice interview questions now",
        ]

    # 9. Greeting
    if ql in {
        "hi",
        "hello",
        "hey",
        "hii",
        "hola",
        "namaste",
        "good morning",
        "good evening",
    }:
        reply = (
            f"Hey! I'm Tony. I've got your context loaded for {role_label}"
            + (f" ({round(float(prob))}% current match)" if prob is not None else "")
            + ". Ask me anything—career decisions (job vs startup, MS vs work), CV/soft skills, coding, or interview strategy!"
        )
        return reply, [
            "Should I take a job or build a startup?",
            "How can I improve soft skills in my CV?",
            "Why is my placement score at this level?",
        ]

    # 10. Arbitrary open-ended questions when running WITHOUT a live LLM API key
    reply = (
        f"Right now TonyCV's live GPT/Claude/Gemini API key isn't connected on the server yet, "
        f'so I can\'t run full open-ended generative reasoning on "{ _clean_text(q, 80) }" like ChatGPT/Claude/Gemini.\n\n'
        "**What I can already help with immediately here:**\n"
        "• Career decisions (e.g., job vs startup, MS vs job, service vs product)\n"
        "• CV & soft-skill bullet rewrites, ATS score breakdown, missing skills & salary benchmarks\n"
        "• Mock interview strategy & STAR answers\n\n"
        "**To unlock full ChatGPT / Claude / Gemini answers for every topic:** add one API key in Vercel (`GEMINI_API_KEY` from Google AI Studio free tier, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY`, or verify Vercel AI Gateway)."
    )
    return reply, [
        "Should I take a job or build a startup?",
        "How to improve soft skills in my CV?",
        "Why is my placement score at this level?",
    ]


def _default_followups(message: str) -> list[str]:
    ql = (message or "").lower()
    if "startup" in ql or "job" in ql:
        return [
            "Compare early-stage startup vs big tech",
            "How to validate an idea while working a job?",
            "Optimize my CV for product startups",
        ]
    if "soft" in ql or "bullet" in ql or "cv" in ql or "resume" in ql:
        return [
            "Rewrite one of my CV bullets",
            "How do I quantify project impact?",
            "Check my interview readiness",
        ]
    if "interview" in ql:
        return [
            "Ask me a tough CV follow-up question",
            "How to structure STAR behavioral answers?",
            "What questions should I ask the interviewer?",
        ]
    return [
        "How can I improve my CV bullets?",
        "Explain my placement score breakdown",
        "Give me a 1-week action plan",
    ]


async def generate_recruiter_chat_reply(
    *,
    message: str,
    history: list[dict[str, str]] | None = None,
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Generate a live LLM conversational reply (GPT/Claude/Gemini/Gateway) or contextual fallback."""
    ctx = context or {}
    clean_msg = (message or "").strip()
    if not clean_msg:
        return {
            "reply": "Hey! Ask me anything—CV improvements, coding doubts, job vs startup decisions, salary, or interview prep.",
            "provider": "tony-coach",
            "model": "contextual-career-coach",
            "mode": "offline-coach",
            "suggested_followups": _default_followups(""),
        }

    normalized_history: list[dict[str, str]] = []
    for item in (history or [])[-MAX_HISTORY_MESSAGES:]:
        if not isinstance(item, dict):
            continue
        raw_role = str(item.get("role") or "user").lower()
        role = "assistant" if raw_role in ("ai", "assistant", "model") else "user"
        content = str(item.get("content") or item.get("text") or "").strip()
        if content:
            normalized_history.append({"role": role, "content": content[:2000]})

    if (
        not normalized_history
        or normalized_history[-1]["role"] != "user"
        or normalized_history[-1]["content"] != clean_msg
    ):
        convo = [*normalized_history, {"role": "user", "content": clean_msg}]
    else:
        convo = normalized_history

    system_prompt = _build_system_prompt(ctx)
    llm_messages = [{"role": "system", "content": system_prompt}, *convo]

    # 1. OpenAI GPT
    openai_key = os.getenv("OPENAI_API_KEY", "").strip()
    if openai_key:
        openai_base = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1").strip()
        openai_model = (
            os.getenv("OPENAI_CHAT_MODEL") or os.getenv("OPENAI_MODEL") or "gpt-4o-mini"
        ).strip()
        reply = await _call_gpt_compatible(
            base_url=openai_base,
            api_key=openai_key,
            model=openai_model,
            messages=llm_messages,
        )
        if reply:
            return {
                "reply": reply,
                "provider": "openai",
                "model": openai_model,
                "mode": "live-llm",
                "suggested_followups": _default_followups(clean_msg),
            }

    # 2. Anthropic Claude
    claude_reply, claude_model = await _call_anthropic_chat(system_prompt, convo)
    if claude_reply:
        return {
            "reply": claude_reply,
            "provider": "anthropic",
            "model": claude_model,
            "mode": "live-llm",
            "suggested_followups": _default_followups(clean_msg),
        }

    # 3. Google Gemini
    gemini_reply, gemini_model = await _call_gemini_chat(system_prompt, convo)
    if gemini_reply:
        return {
            "reply": gemini_reply,
            "provider": "gemini",
            "model": gemini_model,
            "mode": "live-llm",
            "suggested_followups": _default_followups(clean_msg),
        }

    # 4. Vercel AI Gateway (AI_GATEWAY_API_KEY or VERCEL_OIDC_TOKEN on https://ai-gateway.vercel.sh/v1)
    gateway_key = (
        os.getenv("AI_GATEWAY_API_KEY") or os.getenv("VERCEL_OIDC_TOKEN") or ""
    ).strip()
    if gateway_key:
        gw_model = os.getenv("AI_GATEWAY_MODEL", "openai/gpt-4o-mini").strip()
        reply = await _call_gpt_compatible(
            base_url="https://ai-gateway.vercel.sh/v1",
            api_key=gateway_key,
            model=gw_model,
            messages=llm_messages,
        )
        if reply:
            return {
                "reply": reply,
                "provider": "vercel-ai-gateway",
                "model": gw_model,
                "mode": "live-llm",
                "suggested_followups": _default_followups(clean_msg),
            }

    # 5. Groq (Llama 3.3 70B fast free-tier fallback)
    groq_key = os.getenv("GROQ_API_KEY", "").strip()
    if groq_key:
        groq_model = os.getenv("GROQ_CHAT_MODEL", "llama-3.3-70b-versatile").strip()
        reply = await _call_gpt_compatible(
            base_url="https://api.groq.com/openai/v1",
            api_key=groq_key,
            model=groq_model,
            messages=llm_messages,
        )
        if reply:
            return {
                "reply": reply,
                "provider": "groq",
                "model": groq_model,
                "mode": "live-llm",
                "suggested_followups": _default_followups(clean_msg),
            }

    # 6. OpenRouter fallback
    or_key = os.getenv("OPENROUTER_API_KEY", "").strip()
    if or_key:
        or_model = os.getenv("OPENROUTER_CHAT_MODEL", "openai/gpt-4o-mini").strip()
        reply = await _call_gpt_compatible(
            base_url="https://openrouter.ai/api/v1",
            api_key=or_key,
            model=or_model,
            messages=llm_messages,
            extra_headers={"X-Title": "TonyCV-AI-Assistant"},
        )
        if reply:
            return {
                "reply": reply,
                "provider": "openrouter",
                "model": or_model,
                "mode": "live-llm",
                "suggested_followups": _default_followups(clean_msg),
            }

    # 7. Offline Contextual Career Coach fallback
    fallback_reply, followups = _smart_career_coach_fallback(clean_msg, convo, ctx)
    return {
        "reply": fallback_reply,
        "provider": "tony-coach",
        "model": "contextual-career-coach",
        "mode": "offline-coach",
        "suggested_followups": followups,
    }

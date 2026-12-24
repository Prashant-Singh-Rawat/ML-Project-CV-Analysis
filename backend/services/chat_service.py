"""Conversational AI Recruiter & Career Coach chat service (GPT-first with fallbacks)."""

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
        else "No CV uploaded yet; student is asking general career/CV questions."
    )


def _build_system_prompt(ctx: dict[str, Any]) -> str:
    context_block = _build_student_context_block(ctx)
    return (
        "You are Tony, an empathetic, experienced senior technical recruiter and career coach "
        "inside TonyCV. Speak naturally like a real human mentor talking one-on-one with a student—"
        "warm, clear, encouraging, honest, and practical.\n\n"
        "Conversation rules:\n"
        "1. Answer the student's EXACT question or doubt directly first. Never deflect to unrelated "
        "technical skill gaps (like AWS) unless they specifically ask about skill gaps or cloud skills.\n"
        "2. When they ask how to improve part of their CV (such as soft skills, summary, projects, "
        "impact bullets, or formatting), explain WHY recruiters care and give 2-3 concrete "
        "'Before -> After' wording examples tailored to their CV and target role.\n"
        "3. Use the student's real context below whenever helpful, without inventing fake numbers, "
        "fake jobs, or fake experience. If something is missing from their CV context, acknowledge "
        "it honestly and tell them how to strengthen it.\n"
        "4. Keep replies conversational, structured for easy reading (short paragraphs or crisp "
        "bullets where useful), and end with one natural, helpful follow-up question or next step "
        "when appropriate.\n\n"
        f"--- STUDENT CONTEXT ---\n{context_block}"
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
        "temperature": 0.6,
        "max_tokens": 700,
        "messages": messages,
    }
    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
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


async def _call_gemini_chat(
    system_prompt: str, history_msgs: list[dict[str, str]]
) -> tuple[str | None, str]:
    api_key = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")
    if not api_key or os.getenv("TESTING", "").lower() in ("true", "1"):
        return None, ""
    model = os.getenv("GEMINI_CHAT_MODEL", "gemini-2.5-flash")
    contents = []
    for m in history_msgs:
        role = "model" if m["role"] == "assistant" else "user"
        contents.append({"role": role, "parts": [{"text": m["content"]}]})
    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": contents,
        "generationConfig": {"temperature": 0.6, "maxOutputTokens": 700},
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(url, json=payload)
            if resp.status_code == 200:
                candidates = resp.json().get("candidates") or []
                if candidates:
                    parts = (candidates[0].get("content") or {}).get("parts") or []
                    if parts and parts[0].get("text"):
                        return parts[0]["text"].strip(), model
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
    has_github = "github.com" in text.lower()
    has_linkedin = "linkedin.com" in text.lower()
    return {
        "has_numbers": has_numbers,
        "has_soft_buzzwords": has_soft_buzzwords,
        "has_github": has_github,
        "has_linkedin": has_linkedin,
        "word_count": len(text.split()),
    }


def _smart_career_coach_fallback(
    message: str,
    history: list[dict[str, str]],
    ctx: dict[str, Any],
) -> tuple[str, list[str]]:
    """Human-sounding, context-grounded career coach when live LLM API keys aren't set."""
    q = message.strip()
    ql = q.lower()
    role = _clean_text(ctx.get("target_role") or "your target role", 80)
    company = _clean_text(ctx.get("target_company") or "", 80)
    role_label = f"{role} at {company}" if company else role
    matched = [str(s) for s in (ctx.get("matched_skills") or []) if s]
    missing = [str(s) for s in (ctx.get("missing_skills") or []) if s]
    prob = ctx.get("placement_probability")
    cv_text = str(ctx.get("cv_text") or "")
    cv_sig = _analyze_cv_signals(cv_text)
    lead_skill = matched[0] if matched else "your core stack"
    second_skill = matched[1] if len(matched) > 1 else "backend APIs"

    # 1. Soft skills in CV / Resume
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
            "I noticed generic phrases like 'team player' or 'good communication' often get ignored by recruiters unless you prove them inside your experience or projects. "
            if cv_sig["has_soft_buzzwords"]
            else "Recruiters rarely trust a plain list like 'Communication, Teamwork' on its own—they look for proof inside your project and experience bullets. "
        )
        reply = (
            f"Great question! {buzz_note}"
            f"Here is the easiest way to make your soft skills stand out for {role_label}:\n\n"
            "1. **Replace standalone labels with evidence** (Action + Context + Outcome):\n"
            f'• Weak: "Good communication and teamwork skills"\n'
            f'• Strong: "Collaborated with 3 teammates using Git reviews and sprint standups to ship a {lead_skill} feature 2 weeks ahead of deadline"\n\n'
            "2. **Show ownership & problem-solving in projects:**\n"
            f'• Weak: "Worked on {second_skill} project"\n'
            '• Strong: "Owned API debugging and wrote clear architecture docs that helped onboard new contributors smoothly"\n\n'
            "3. **Keep a compact, specific Skills line** (only if relevant, e.g., Cross-Functional Collaboration, Technical Documentation, Agile Sprint Delivery, Stakeholder Communication).\n\n"
            "If you paste 1 or 2 bullets from your current CV here, I can rewrite them for you right now!"
        )
        return reply, [
            "Rewrite one of my project bullets",
            "How should I structure my CV summary?",
            "What soft skills do recruiters test in interviews?",
        ]

    # 2. Resume formatting / summary / bullets / projects / ATS optimization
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
            "Your CV already includes some measurable numbers—double down on them at the start of each bullet."
            if cv_sig["has_numbers"]
            else "Right now your CV could use more measurable outcomes (latency %, users served, accuracy, or hours saved) so recruiters immediately feel the impact."
        )
        link_tip = ""
        if not cv_sig["has_github"]:
            link_tip = " Also add a clickable GitHub link next to your top 2 projects so hiring managers can verify your code in 10 seconds."
        gap_hint = (
            f" Naturally weave missing keywords like {', '.join(missing[:3])} only where you genuinely used them."
            if missing
            else ""
        )
        reply = (
            f"To make your CV noticeably stronger for {role_label}, focus on three high-leverage upgrades:\n\n"
            f"1. **Lead with impact, not duties (XYZ formula):** Start bullets with strong verbs (*Built, Reduced, Automated, Designed*) and follow *'Accomplished X as measured by Y by doing Z'*. {metric_tip}\n"
            f"2. **Tailor your top 3-line Summary:** Mention your core strengths ({', '.join(matched[:4]) if matched else lead_skill}) and the exact kind of problems you solve.{gap_hint}\n"
            f"3. **ATS readability:** Stick to a clean single-column layout, standard headings (*Experience, Projects, Skills, Education*), and avoid tables or icons inside text.{link_tip}\n\n"
            "Want to paste your Summary or a Project description so we can polish it together?"
        )
        return reply, [
            "How do I quantify a college project?",
            "How to improve soft skills in my CV?",
            "Check my missing skills priority",
        ]

    # 3. Placement score / why is my score X%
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
            f"You already cover strong matches like {', '.join(matched[:5])}."
            if matched
            else "Uploading or refreshing your CV text will give an exact skill-by-skill breakdown."
        )
        gap_line = (
            f" The biggest boosters to raise this score are demonstrating hands-on work with {', '.join(missing[:3])}."
            if missing
            else " Your core technical keyword alignment looks healthy—now focus on quantified impact and mock interview readiness."
        )
        reply = (
            f"Your **{prob_str}** placement estimate for {role_label} reflects how closely your CV's verified skills, project depth, and profile signals align with real recruiter criteria.{driver_line}\n\n"
            f"{matched_line}{gap_line}\n\n"
            "Remember, an ATS/match score gets you shortlisted—your project depth and clarity in the interview are what win the offer."
        )
        return reply, [
            "Which skill gap should I close first?",
            "How do I improve my CV bullets?",
            "Prep me for interviews at this company",
        ]

    # 4. Salary / package / CTC / negotiation
    if any(
        k in ql
        for k in ("salary", "package", "ctc", "compensation", "pay", "lpa", "negoti")
    ):
        sal = ctx.get("salary_estimate") or {}
        sal_summary = sal.get("summary") if isinstance(sal, dict) else None
        sal_block = (
            f"Based on the current market benchmark for {role_label}: **{sal_summary}**.\n\n"
            if sal_summary
            else f"For {role_label}, compensation varies significantly by location, level (fresher vs. experienced), and base + bonus/equity split.\n\n"
        )
        reply = (
            f"{sal_block}When discussing compensation:\n"
            "• Ask about the full breakdown (base pay, performance bonus, equity/RSUs, and relocation/benefits) before locking a number.\n"
            "• Anchor on market ranges and your verified project/internship impact rather than past stipend alone.\n"
            "• If you are early-career, prioritize roles with strong mentorship and production ownership—your second jump rewards that hugely."
        )
        return reply, [
            "How should I answer expected CTC?",
            "How can I raise my placement odds?",
            "Prepare me for HR negotiation",
        ]

    # 5. Interview prep / questions / mock / HR / behavioral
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
            f"Let's get you ready for {role_label} interviews! Hiring panels usually test three pillars:\n\n"
            f"1. **Your CV deep-dive:** Expect them to pick your top project ({lead_skill}) and ask *why* you chose that architecture, trade-offs you faced, and one bug you solved.\n"
            "2. **Role fundamentals & problem solving:** Practice explaining your thought process out loud before coding or answering—interviewers hire clarity as much as correctness.\n"
            "3. **Behavioral / 'Tell me about yourself' (60–90 sec pitch):** Cover who you are today, 1–2 concrete builds/results, and why this team excites you.\n\n"
            "Want to try answering *'Tell me about yourself'* or *'Walk me through your hardest project'* right here? I'll give you honest feedback!"
        )
        return reply, [
            "Review my 'Tell me about yourself' pitch",
            "What questions will they ask from my CV?",
            "How to handle a question I don't know?",
        ]

    # 6. Skill gaps / roadmap / what to learn
    if any(
        k in ql
        for k in ("gap", "learn", "roadmap", "skill", "missing", "course", "study")
    ):
        if missing:
            reply = (
                f"Looking closely at your profile for {role_label}, your strongest foundation is already {', '.join(matched[:4]) if matched else 'on your CV'}. "
                f"The most practical order to tackle your gaps ({', '.join(missing[:4])}) is:\n\n"
                f"• **Start with {missing[0]}:** Spend 5–7 days building one small, real feature using {missing[0]} paired with {lead_skill}, then push it to GitHub with a clean README.\n"
                + (
                    f"• **Next add {missing[1]}:** Integrate it into the same mini-project so your CV shows connected production thinking, not isolated tutorials.\n"
                    if len(missing) > 1
                    else ""
                )
                + "• **Skip passive certificate hoarding:** One working repo + 2 metric-driven CV bullets beats five watched courses every time."
            )
        else:
            reply = (
                f"You already have solid skill coverage for {role_label}! "
                "To stand out further, pick one flagship project on your CV, add tests/deployment/metrics, and document architectural trade-offs clearly."
            )
        return reply, [
            "Suggest a weekend project for my top gap",
            "How to frame this skill on my CV?",
            "Practice interview questions now",
        ]

    # 7. Cover letter / LinkedIn / job search / cold email / doubts
    if any(
        k in ql
        for k in ("cover letter", "linkedin", "referral", "apply", "cold", "job search")
    ):
        reply = (
            f"Applying smartly makes just as much difference as a polished CV for {role_label}:\n\n"
            "• **Targeted applications over spray-and-pray:** Tailor the top 3 bullets and summary keywords to each JD.\n"
            f"• **Short referral / recruiter message (3 sentences):** Who you are, 1 relevant achievement in {lead_skill}, and the specific role ID/link.\n"
            "• **LinkedIn alignment:** Make sure your LinkedIn headline, GitHub pinned repos, and CV tell the exact same story."
        )
        return reply, [
            "Write a short referral message for me",
            "How to improve my CV summary?",
            "How to prepare for screening calls?",
        ]

    # 8. Greeting / conversational catch-all / student doubts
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
            f"Hey! Glad you're here. I've got your profile loaded for {role_label}"
            + (
                f" ({round(float(prob))}% current placement match)"
                if prob is not None
                else ""
            )
            + ". You can ask me literally anything—rewriting CV sections, soft skills, projects, why your score is what it is, salary expectations, or mock interview prep. What would help you most right now?"
        )
        return reply, [
            "How can I improve my soft skills in my CV?",
            "Why is my placement score at this level?",
            "Quiz me on my CV projects",
        ]

    # 9. General open-ended student doubt handler
    recent_user = [m["content"] for m in history if m.get("role") == "user"]
    continuity = "Building on what we were discussing, " if len(recent_user) > 0 else ""
    reply = (
        f'{continuity}here is how I\'d approach your question (*"{ _clean_text(q, 90) }"*) as a recruiter coaching you for {role_label}:\n\n'
        "• **Focus on clarity & proof:** Whatever section or topic you're working on, hiring managers look for concrete examples—what problem existed, what *you* specifically did, and what measurable result followed.\n"
        f"• **Connect it back to your strengths:** Anchor your answer or CV update around your verified strengths ({', '.join(matched[:3]) if matched else 'your core technical skills'}) and the actual needs of {role_label}.\n\n"
        "Share a bit more detail (for example, paste a paragraph from your CV or tell me the exact confusion you're facing) and I'll walk through it step by step with you!"
    )
    return reply, [
        "Paste a CV bullet for me to improve",
        "Ask about soft skills or summary",
        "Practice an interview question",
    ]


def _default_followups(message: str) -> list[str]:
    ql = (message or "").lower()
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
    """Generate a GPT-powered, human-like conversational reply grounded in student CV context."""
    ctx = context or {}
    clean_msg = (message or "").strip()
    if not clean_msg:
        return {
            "reply": "Hey! Ask me anything about your CV, soft skills, projects, target role, or interview prep.",
            "provider": "tony-coach",
            "model": "contextual",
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

    # Ensure current user turn is at the end without duplicating if caller appended it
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

    # 1. Primary: OpenAI GPT model (configurable via OPENAI_CHAT_MODEL / OPENAI_MODEL / OPENAI_BASE_URL)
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
                "suggested_followups": _default_followups(clean_msg),
            }

    # 2. Vercel AI Gateway (GPT routing)
    gateway_key = os.getenv("AI_GATEWAY_API_KEY", "").strip()
    if gateway_key:
        gw_model = os.getenv("AI_GATEWAY_MODEL", "openai/gpt-4o-mini").strip()
        reply = await _call_gpt_compatible(
            base_url="https://ai-gateway.vercel.app/v1",
            api_key=gateway_key,
            model=gw_model,
            messages=llm_messages,
        )
        if reply:
            return {
                "reply": reply,
                "provider": "vercel-ai-gateway",
                "model": gw_model,
                "suggested_followups": _default_followups(clean_msg),
            }

    # 3. OpenRouter (GPT-4o-mini / free Llama fallback)
    or_key = os.getenv("OPENROUTER_API_KEY", "").strip()
    if or_key:
        or_model = os.getenv("OPENROUTER_CHAT_MODEL", "openai/gpt-4o-mini").strip()
        reply = await _call_gpt_compatible(
            base_url="https://openrouter.ai/api/v1",
            api_key=or_key,
            model=or_model,
            messages=llm_messages,
            extra_headers={"X-Title": "TonyCV-Recruiter-Chat"},
        )
        if reply:
            return {
                "reply": reply,
                "provider": "openrouter",
                "model": or_model,
                "suggested_followups": _default_followups(clean_msg),
            }

    # 4. Groq fast chat fallback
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
                "suggested_followups": _default_followups(clean_msg),
            }

    # 5. Gemini chat fallback
    gemini_reply, gemini_model = await _call_gemini_chat(system_prompt, convo)
    if gemini_reply:
        return {
            "reply": gemini_reply,
            "provider": "gemini",
            "model": gemini_model,
            "suggested_followups": _default_followups(clean_msg),
        }

    # 6. Smart, human-tone contextual career coach fallback (offline / unkeyed env)
    fallback_reply, followups = _smart_career_coach_fallback(clean_msg, convo, ctx)
    return {
        "reply": fallback_reply,
        "provider": "tony-coach",
        "model": "contextual-career-coach",
        "suggested_followups": followups,
    }

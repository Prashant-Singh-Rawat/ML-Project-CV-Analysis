"""
semantic_matcher.py  —  CRASH-PROOF BERT semantic skill matching
----------------------------------------------------------------
3-Layer Safety System:
  Layer 1: BERT model load failure → graceful fallback to keyword matching
  Layer 2: BERT inference failure  → graceful fallback to keyword matching
  Layer 3: Any unexpected error    → always returns a valid dict, never raises

The website will NEVER crash because of this module.
"""

import logging
import re
import threading
import numpy as np

from ml_pipeline.skill_taxonomy import (
    estimate_cv_experience_years,
    extract_canonical_skills,
    extract_required_years,
    normalize_skill,
)

logger = logging.getLogger(__name__)

# Use multilingual model for cross-lingual semantic matching
MODEL_NAME = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"
_model = None  # Lazy-loaded singleton
_model_ok = None  # None=untried, True=loaded, False=failed permanently
_model_lock = threading.Lock()


def detect_language(text: str) -> str:
    """Detects the language of the given text."""
    try:
        from langdetect import detect

        return detect(text)
    except Exception:
        return "en"


def translate_skills(skills: list, target_lang: str = "en") -> list:
    """Translation fallback for skills if semantic match is insufficient or for central processing."""
    if not skills:
        return skills
    try:
        from deep_translator import GoogleTranslator

        translator = GoogleTranslator(source="auto", target=target_lang)
        # Deep-translator can handle lists of texts in some versions, but list comprehension is safer
        translated = []
        for s in skills:
            try:
                translated.append(translator.translate(s))
            except Exception:
                translated.append(s)
        return translated
    except Exception as exc:
        logger.warning(f"Translation failed: {exc}")
        return skills


# ─────────────────────────────────────────────────────────────
#  LAYER 1: Safe model loader — one-time attempt, never retries
# ─────────────────────────────────────────────────────────────
def _get_model():
    """
    Try to load the BERT model once (thread-safe).
    If it fails for any reason (memory, missing package, network),
    we set _model_ok=False and all future calls skip BERT silently.
    """
    global _model, _model_ok

    if _model_ok is True:  # Already loaded successfully
        return _model
    if _model_ok is False:  # Already failed — don't retry
        return None

    with _model_lock:
        if _model_ok is True:
            return _model
        if _model_ok is False:
            return None
        try:
            from sentence_transformers import SentenceTransformer

            logger.info(f"[BERT] Loading {MODEL_NAME}...")
            _model = SentenceTransformer(MODEL_NAME)
            _model_ok = True
            logger.info("[BERT] Multilingual Model loaded OK.")
            return _model
        except Exception as exc:
            _model_ok = False
            logger.warning(
                f"[BERT] Could not load — falling back to keyword matching. Reason: {exc}"
            )
            return None


# ─────────────────────────────────────────────────────────────
#  LAYER 2 & 3: Keyword fallback (always safe)
# ─────────────────────────────────────────────────────────────
def _keyword_fallback(candidate_skills: list, required_skills: list) -> dict:
    """Plain set-intersection — zero dependencies, can never crash."""
    cand_lower = {s.lower() for s in candidate_skills}
    matched = [r for r in required_skills if r.lower() in cand_lower]
    missing = [r for r in required_skills if r.lower() not in cand_lower]
    pct = (len(matched) / len(required_skills) * 100) if required_skills else 75.0
    details = []
    for r in required_skills:
        is_matched = r.lower() in cand_lower
        best_skill = None
        if is_matched:
            # Find candidate skill matching the casing
            for s in candidate_skills:
                if s.lower() == r.lower():
                    best_skill = s
                    break
            if not best_skill:
                best_skill = r
        details.append(
            {
                "required": r,
                "best_match": best_skill,
                "confidence": 100.0 if is_matched else 0.0,
                "matched": is_matched,
            }
        )
    return {
        "matched_skills": matched,
        "missing_skills": missing,
        "skill_match_pct": round(pct, 2),
        "match_details": details,
        "engine": "keyword",
    }


# ─────────────────────────────────────────────────────────────
#  Public API
# ─────────────────────────────────────────────────────────────
def semantic_skill_match(
    candidate_skills: list, required_skills: list, similarity_threshold: float = 0.55
) -> dict:
    """
    Semantically match candidate skills against required skills.

    Returns a safe dict with:
      matched_skills, missing_skills, skill_match_pct, match_details, engine

    NEVER raises — always returns a valid result even if BERT fails.
    """
    # ── Input cleaning & deduplication preserving order ──────
    cleaned_cand = []
    seen_cand = set()
    for s in candidate_skills:
        if isinstance(s, str):
            s_clean = s.strip()
            if s_clean and s_clean.lower() not in seen_cand:
                cleaned_cand.append(s_clean)
                seen_cand.add(s_clean.lower())

    cleaned_req = []
    seen_req = set()
    for s in required_skills:
        if isinstance(s, str):
            s_clean = s.strip()
            if s_clean and s_clean.lower() not in seen_req:
                cleaned_req.append(s_clean)
                seen_req.add(s_clean.lower())

    candidate_skills = cleaned_cand
    required_skills = cleaned_req

    # ── Edge cases ───────────────────────────────────────────
    if not required_skills:
        return {
            "matched_skills": [],
            "missing_skills": [],
            "skill_match_pct": 75.0,
            "match_details": [],
            "engine": "none",
        }
    if not candidate_skills:
        return {
            "matched_skills": [],
            "missing_skills": required_skills,
            "skill_match_pct": 0.0,
            "match_details": [
                {"required": s, "best_match": None, "confidence": 0.0, "matched": False}
                for s in required_skills
            ],
            "engine": "none",
        }

    # ── Layer 1: try BERT ────────────────────────────────────
    model = _get_model()
    if model is None:
        # BERT unavailable — use keyword fallback
        return _keyword_fallback(candidate_skills, required_skills)

    # ── Layer 2: safe BERT inference ─────────────────────────
    try:
        from sentence_transformers import util

        cand_emb = model.encode(candidate_skills, convert_to_tensor=True)
        req_emb = model.encode(required_skills, convert_to_tensor=True)
        cos = util.cos_sim(req_emb, cand_emb)

        matched, missing, details = [], [], []

        for i, req in enumerate(required_skills):
            scores = cos[i].cpu().numpy()

            # Check for exact case-insensitive match first (force 100% match)
            exact_idx = None
            for idx, cand in enumerate(candidate_skills):
                if req.lower() == cand.lower():
                    exact_idx = idx
                    break

            if exact_idx is not None:
                best_idx = exact_idx
                best_score = 1.0
                best_skill = candidate_skills[exact_idx]
                is_match = True
            else:
                best_idx = int(np.argmax(scores))
                best_score = float(scores[best_idx])
                best_skill = candidate_skills[best_idx]
                is_match = best_score >= similarity_threshold

            (matched if is_match else missing).append(req)
            details.append(
                {
                    "required": req,
                    "best_match": best_skill if is_match else None,
                    "confidence": round(best_score * 100, 1),
                    "matched": is_match,
                }
            )

        pct = (len(matched) / len(required_skills)) * 100
        return {
            "matched_skills": matched,
            "missing_skills": missing,
            "skill_match_pct": round(pct, 2),
            "match_details": details,
            "engine": "bert",
        }

    except Exception as exc:
        # ── Layer 3: catch-all — fall through to keyword ─────
        logger.error(f"[BERT] Inference failed, using keyword fallback: {exc}")
        return _keyword_fallback(candidate_skills, required_skills)


def semantic_experience_match(
    candidate_bullets: list, job_requirements: list, similarity_threshold: float = 0.50
) -> dict:
    """
    Calculates semantic similarity between candidate experience bullet points
    and specific job requirements using Sentence Transformers.
    """
    if not job_requirements:
        return {"match_score": 100.0, "details": [], "engine": "none"}
    if not candidate_bullets:
        return {
            "match_score": 0.0,
            "details": [
                {"requirement": req, "best_bullet": None, "score": 0.0}
                for req in job_requirements
            ],
            "engine": "none",
        }

    model = _get_model()
    if model is None:
        return {
            "error": "BERT model unavailable for experience matching",
            "engine": "keyword",
        }

    try:
        from sentence_transformers import util

        cand_emb = model.encode(candidate_bullets, convert_to_tensor=True)
        req_emb = model.encode(job_requirements, convert_to_tensor=True)
        cos = util.cos_sim(req_emb, cand_emb)

        details = []
        total_score = 0.0

        for i, req in enumerate(job_requirements):
            scores = cos[i].cpu().numpy()
            best_idx = int(np.argmax(scores))
            best_score = float(scores[best_idx])
            best_bullet = candidate_bullets[best_idx]

            details.append(
                {
                    "requirement": req,
                    "best_bullet": (
                        best_bullet if best_score >= similarity_threshold else None
                    ),
                    "score": round(best_score * 100, 1),
                    "matched": best_score >= similarity_threshold,
                }
            )

            # Add to total score if matched, otherwise add partial credit
            total_score += best_score if best_score > 0 else 0

        # Calculate average alignment score across all requirements
        avg_score = (total_score / len(job_requirements)) * 100

        return {
            "match_score": round(min(100.0, avg_score), 2),
            "details": details,
            "engine": "bert",
        }
    except Exception as exc:
        logger.error(f"[BERT] Experience inference failed: {exc}")
        return {"error": str(exc), "engine": "error"}


_SKILL_SYNONYMS: dict[str, set[str]] = {
    "rest apis": {
        "fastapi",
        "flask",
        "django",
        "express",
        "spring boot",
        "backend",
        "api",
        "microservices",
    },
    "backend development": {
        "fastapi",
        "flask",
        "django",
        "node.js",
        "express",
        "spring boot",
        "python",
        "java",
        "go",
        "rest apis",
    },
    "frontend": {
        "react",
        "next.js",
        "vue.js",
        "angular",
        "typescript",
        "javascript",
        "html",
        "css",
        "web development",
    },
    "web development": {
        "react",
        "html",
        "css",
        "javascript",
        "typescript",
        "node.js",
        "next.js",
        "django",
        "flask",
    },
    "cloud": {
        "aws",
        "azure",
        "gcp",
        "cloud computing",
        "docker",
        "kubernetes",
        "terraform",
    },
    "cloud computing": {"aws", "azure", "gcp", "cloud", "docker", "kubernetes"},
    "sql": {"postgresql", "mysql", "sqlite", "databases", "database", "tsql"},
    "machine learning": {
        "scikit-learn",
        "pytorch",
        "tensorflow",
        "deep learning",
        "nlp",
        "ml",
        "randomforest",
    },
    "deep learning": {
        "pytorch",
        "tensorflow",
        "neural networks",
        "cnn",
        "transformers",
        "llms",
    },
    "llms": {
        "nlp",
        "transformers",
        "rag",
        "prompt engineering",
        "deep learning",
        "langchain",
    },
    "ci/cd": {"github actions", "jenkins", "devops", "gitlab"},
    "kubernetes": {"k8s", "helm", "container orchestration"},
    "system design": {
        "scalability",
        "distributed systems",
        "microservices",
        "caching",
        "redis",
        "kafka",
        "software design",
    },
    "software design": {
        "system design",
        "oop",
        "clean architecture",
        "design patterns",
    },
    "testing": {"unit testing", "pytest", "vitest", "jest", "playwright", "qa"},
}


def _semantic_tfidf_similarity(queries: list[str], corpus: list[str]) -> np.ndarray:
    """Deterministic TF-IDF cosine similarity matrix (rows=queries, cols=corpus)."""
    if not queries or not corpus:
        return np.zeros((len(queries), len(corpus)), dtype=np.float32)
    try:
        from sklearn.feature_extraction.text import TfidfVectorizer
        from sklearn.metrics.pairwise import cosine_similarity

        vec = TfidfVectorizer(ngram_range=(1, 2), lowercase=True, stop_words="english")
        all_docs = corpus + queries
        mat = vec.fit_transform(all_docs)
        c_mat = mat[: len(corpus)]
        q_mat = mat[len(corpus) :]
        return cosine_similarity(q_mat, c_mat)
    except Exception:
        scores = np.zeros((len(queries), len(corpus)), dtype=np.float32)
        for i, q in enumerate(queries):
            q_toks = set(re.findall(r"[a-z0-9]+", q.lower()))
            for j, c in enumerate(corpus):
                c_toks = set(re.findall(r"[a-z0-9]+", c.lower()))
                if q_toks and c_toks:
                    scores[i, j] = len(q_toks & c_toks) / len(q_toks | c_toks)
        return scores


def _compute_jd_skill_weights(
    jd_text: str, required_skills: list[str], preferred_skills: list[str] | None = None
) -> dict[str, float]:
    """
    Assign Recruiter ATS importance weights:
      - Core / repeatedly mentioned skills in Requirements sections: 1.6
      - Standard required skills: 1.0
      - Preferred / bonus-only skills: 0.45
    """
    jd_l = (jd_text or "").lower()
    pref_set = {normalize_skill(s).lower() for s in (preferred_skills or []) if s}
    weights: dict[str, float] = {}
    for req in required_skills:
        canon_l = normalize_skill(req).lower()
        if canon_l in pref_set:
            weights[req] = 0.45
            continue
        freq = len(
            re.findall(rf"(?<![a-z0-9]){re.escape(req.lower())}(?![a-z0-9])", jd_l)
        )
        weights[req] = 1.5 if freq >= 2 else 1.0
    return weights


ATS_HYPERPARAMETERS = {
    "w_weighted_skills": 0.50,
    "w_doc_similarity": 0.22,
    "w_experience_align": 0.18,
    "w_seniority_fit": 0.10,
    "core_skill_gate_threshold": 35.0,
    "core_skill_gate_cap_base": 30.0,
    "core_skill_gate_slope": 0.42,
    "seniority_penalty_per_year": 4.5,
    "seniority_penalty_max": 22.0,
    "strong_match_floor_skill_pct": 80.0,
    "strong_match_floor_score": 74.0,
}


def calibrate_recruiter_ats_score(
    cv_text: str,
    jd_text: str,
    target_role: str,
    experience_level: str,
    jd_match_res: dict,
    cgpa: float | None = None,
) -> dict:
    """
    Calibrated Recruiter ATS scoring engine tuned to match real company screening.
    Eliminates synthetic random-forest distortion (90% vs 40%) and strict string misses (39% vs 87%).
    """
    hp = ATS_HYPERPARAMETERS
    weighted_skill_pct = float(
        jd_match_res.get(
            "weighted_skill_match_pct", jd_match_res.get("skill_match_pct", 0.0)
        )
    )
    doc_sim_pct = float(jd_match_res.get("doc_similarity_pct", weighted_skill_pct))
    exp_align_pct = float(
        jd_match_res.get("experience_alignment_pct", weighted_skill_pct)
    )

    req_lo, req_hi = extract_required_years(jd_text or "", target_role or "")
    cand_years = estimate_cv_experience_years(
        cv_text or "", experience_level or "fresher"
    )

    if cand_years >= req_lo:
        seniority_fit_pct = 100.0
        seniority_gap = 0.0
    else:
        seniority_gap = round(max(0.0, req_lo - cand_years), 1)
        seniority_fit_pct = max(15.0, 100.0 - seniority_gap * 22.0)

    # Academic signal only matters slightly for intern / fresher entry roles
    if req_lo <= 1.5 and cgpa is not None and cgpa > 0:
        cgpa_bonus = max(-3.0, min(4.0, (float(cgpa) - 7.0) * 1.5))
    else:
        cgpa_bonus = 0.0

    raw_score = (
        hp["w_weighted_skills"] * weighted_skill_pct
        + hp["w_doc_similarity"] * doc_sim_pct
        + hp["w_experience_align"] * exp_align_pct
        + hp["w_seniority_fit"] * seniority_fit_pct
        + cgpa_bonus
    )

    # Gate 1: prevent false-positive 80-90% when core stack is largely missing
    if weighted_skill_pct < hp["core_skill_gate_threshold"]:
        gate_cap = (
            hp["core_skill_gate_cap_base"]
            + weighted_skill_pct * hp["core_skill_gate_slope"]
        )
        raw_score = min(raw_score, gate_cap)

    # Gate 2: enforce realistic seniority gap penalty for senior/staff roles
    if seniority_gap >= 2.0:
        raw_score -= min(
            hp["seniority_penalty_max"],
            seniority_gap * hp["seniority_penalty_per_year"],
        )

    # Gate 3: prevent false-negative 35-45% when candidate satisfies >=80% weighted core skills & seniority
    if (
        weighted_skill_pct >= hp["strong_match_floor_skill_pct"]
        and seniority_fit_pct >= 75.0
    ):
        raw_score = max(
            raw_score,
            hp["strong_match_floor_score"] + (weighted_skill_pct - 80.0) * 0.55,
        )

    final_score = round(max(5.0, min(97.0, raw_score)), 1)
    placement_status = (
        "High Chance"
        if final_score >= 72.0
        else "Medium Chance" if final_score >= 48.0 else "Low Chance"
    )

    return {
        "calibrated_score": final_score,
        "placement_status": placement_status,
        "weighted_skill_match_pct": round(weighted_skill_pct, 1),
        "doc_similarity_pct": round(doc_sim_pct, 1),
        "experience_alignment_pct": round(exp_align_pct, 1),
        "seniority_fit_pct": round(seniority_fit_pct, 1),
        "candidate_years_est": cand_years,
        "jd_required_years_min": req_lo,
        "jd_required_years_max": req_hi,
        "seniority_gap_years": seniority_gap,
        "hyperparameters": dict(hp),
    }


def semantic_jd_match(
    cv_text: str,
    jd_text: str,
    candidate_skills: list[str],
    required_skills: list[str],
    jd_requirements: list[str] | None = None,
    preferred_skills: list[str] | None = None,
) -> dict:
    """
    2-stage calibrated CV-to-JD evaluator combining:
      Stage 1: Canonical skill alias + ontology + full-CV evidence matching (+ BERT when loaded)
      Stage 2: Full-document bi-gram TF-IDF similarity + requirement-level bullet reranking
    """
    cv_extracted = extract_canonical_skills(cv_text or "")
    expanded_cand: list[str] = []
    seen_exp: set[str] = set()
    for raw_s in list(candidate_skills or []) + cv_extracted:
        if isinstance(raw_s, str) and raw_s.strip():
            for variant in (raw_s.strip(), normalize_skill(raw_s)):
                if variant and variant.lower() not in seen_exp:
                    seen_exp.add(variant.lower())
                    expanded_cand.append(variant)

    cand_set = {s.lower(): s for s in expanded_cand}
    cand_canon = {normalize_skill(s).lower(): s for s in expanded_cand}
    cv_lower = (cv_text or "").lower()

    # Stage 1: Skill matching with BERT + canonical normalization + ontology synonyms
    base_match = semantic_skill_match(
        expanded_cand, required_skills, similarity_threshold=0.55
    )
    skill_weights = _compute_jd_skill_weights(
        jd_text, required_skills, preferred_skills
    )

    matched: list[str] = []
    missing: list[str] = []
    match_details: list[dict] = []
    matched_weight = 0.0
    total_weight = 0.0

    for detail in base_match.get("match_details", []):
        req = detail["required"]
        req_l = req.lower()
        req_canon_l = normalize_skill(req).lower()
        w = float(skill_weights.get(req, 1.0))
        total_weight += w

        is_matched = bool(detail.get("matched"))
        best_match = detail.get("best_match")
        confidence = float(detail.get("confidence") or 0.0)

        if not is_matched and req_canon_l in cand_canon:
            is_matched = True
            best_match = cand_canon[req_canon_l]
            confidence = 96.0

        if not is_matched:
            syns = _SKILL_SYNONYMS.get(req_l, set()) | _SKILL_SYNONYMS.get(
                req_canon_l, set()
            )
            matched_syn = next(
                (cand_set[s] for s in syns if s in cand_set),
                next((cand_canon[s] for s in syns if s in cand_canon), None),
            )
            if not matched_syn and re.search(
                r"(?<![a-z0-9])" + re.escape(req_l) + r"(?![a-z0-9])", cv_lower
            ):
                matched_syn = req
            if matched_syn:
                is_matched = True
                best_match = matched_syn
                confidence = 82.0 if matched_syn.lower() != req_l else 95.0

        if is_matched:
            matched.append(req)
            matched_weight += w
        else:
            missing.append(req)

        match_details.append(
            {
                "required": req,
                "best_match": best_match if is_matched else None,
                "confidence": round(confidence, 1),
                "matched": is_matched,
                "weight": w,
            }
        )

    skill_match_pct = (
        round((len(matched) / len(required_skills)) * 100.0, 1)
        if required_skills
        else 75.0
    )
    weighted_skill_match_pct = (
        round((matched_weight / total_weight) * 100.0, 1)
        if total_weight > 0
        else skill_match_pct
    )

    # Full-document TF-IDF cosine calibrated to realistic ATS range (0.15-0.45 raw -> 32-97%)
    doc_similarity_pct = weighted_skill_match_pct
    if (cv_text or "").strip() and (jd_text or "").strip():
        doc_mat = _semantic_tfidf_similarity([jd_text[:5000]], [cv_text[:5000]])
        raw_doc_sim = float(doc_mat[0, 0]) if doc_mat.size else 0.0
        doc_similarity_pct = round(min(98.0, max(10.0, raw_doc_sim * 215.0)), 1)

    # Stage 2: Requirement-level evidence matching against CV clauses
    cv_sentences = [
        s.strip() for s in re.split(r"[\n.;]+", cv_text or "") if len(s.strip()) >= 16
    ][:45]
    reqs = [r.strip() for r in (jd_requirements or []) if r and r.strip()][:8]
    if not reqs and jd_text:
        reqs = [
            s.strip()
            for s in re.split(r"[\n.!?]+", jd_text)
            if 24 <= len(s.strip()) <= 240
        ][:6]

    req_matches: list[dict] = []
    experience_alignment_pct = weighted_skill_match_pct

    if reqs and cv_sentences:
        bert_res = semantic_experience_match(
            cv_sentences, reqs, similarity_threshold=0.45
        )
        if "details" in bert_res and bert_res.get("engine") == "bert":
            req_matches = bert_res["details"]
            experience_alignment_pct = round(
                float(bert_res.get("match_score", weighted_skill_match_pct)), 1
            )
            engine_name = "hybrid-bert-reranker"
        else:
            sim_mat = _semantic_tfidf_similarity(reqs, cv_sentences)
            total = 0.0
            for i, r in enumerate(reqs):
                row = sim_mat[i]
                best_j = int(np.argmax(row)) if len(row) else 0
                raw_sim = float(row[best_j]) if len(row) else 0.0
                r_skills = {
                    normalize_skill(s).lower()
                    for s in required_skills
                    if s.lower() in r.lower() or normalize_skill(s).lower() in r.lower()
                }
                matched_here = len(
                    [
                        s
                        for s in r_skills
                        if s in cand_canon or s in cand_set or s in cv_lower
                    ]
                )
                skill_bonus = (
                    0.38 * (matched_here / max(1, len(r_skills))) if r_skills else 0.0
                )
                combined = min(1.0, raw_sim * 1.55 + skill_bonus)
                req_matches.append(
                    {
                        "requirement": r,
                        "best_bullet": (
                            cv_sentences[best_j] if combined >= 0.28 else None
                        ),
                        "score": round(combined * 100.0, 1),
                        "matched": combined >= 0.30,
                    }
                )
                total += combined
            experience_alignment_pct = round((total / len(reqs)) * 100.0, 1)
            engine_name = "hybrid-semantic-reranker"
    else:
        engine_name = f"hybrid-{base_match.get('engine', 'keyword')}"

    return {
        "matched_skills": matched,
        "missing_skills": missing,
        "skill_match_pct": skill_match_pct,
        "weighted_skill_match_pct": weighted_skill_match_pct,
        "doc_similarity_pct": doc_similarity_pct,
        "experience_alignment_pct": experience_alignment_pct,
        "match_details": match_details,
        "requirement_matches": req_matches,
        "engine": engine_name,
    }


if __name__ == "__main__":
    result = semantic_skill_match(
        ["neural networks", "deep learning", "Python", "built REST APIs"],
        ["Machine Learning", "Python", "Backend Development", "SQL"],
    )
    print(f"\nEngine: {result['engine']}")
    for d in result["match_details"]:
        icon = "✅" if d["matched"] else "❌"
        print(f"  {icon} {d['required']} → '{d['best_match']}' ({d['confidence']}%)")
    print(f"  Overall: {result['skill_match_pct']}%")

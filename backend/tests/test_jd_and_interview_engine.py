"""Tests for multi-format CV parsing, JD fetching, semantic JD matching, and deterministic 0-100% interview grading."""

import asyncio
import io
import os
import sys

import docx

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fastapi.testclient import TestClient

from main import app
from ml_pipeline.semantic_matcher import semantic_jd_match
from services.interview_engine import (
    classify_score,
    grade_answer_against_rubric,
    normalize_checkpoints,
)
from services.jd_fetcher import fetch_company_jd
from utils.cv_parser import extract_text_from_file


def _make_sample_docx(text: str) -> bytes:
    d = docx.Document()
    for line in text.splitlines():
        d.add_paragraph(line)
    buf = io.BytesIO()
    d.save(buf)
    return buf.getvalue()


def test_docx_extraction_and_analyze_endpoint():
    cv_bytes = _make_sample_docx(
        "Alex Rivera\nSkills: Python, FastAPI, SQL, Docker, React, AWS\n"
        "Built microservices handling 50k requests/day with automated pytest suites."
    )
    extracted, parser_used = extract_text_from_file(cv_bytes, "alex_cv.docx")
    assert parser_used == "python-docx"
    assert "FastAPI" in extracted and "Docker" in extracted

    client = TestClient(app)
    resp = client.post(
        "/analyze",
        files={
            "cv_file": (
                "alex_cv.docx",
                cv_bytes,
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
        data={
            "target_company": "Google",
            "target_role": "Backend Engineer",
            "cgpa": "8.7",
        },
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["file_parser"] == "python-docx"
    assert body["jd_context"]["jd_title"]
    assert body["comparison_metrics"]["industry_avg"] == 72.0
    assert body["comparison_metrics"]["top_candidate"] == 92.0
    assert (
        isinstance(body["score_explanation"], list)
        and len(body["score_explanation"]) >= 2
    )


def test_semantic_jd_match_and_fallback_jd():
    jd = asyncio.run(fetch_company_jd("Stripe", "Backend Engineer", allow_live=False))
    assert jd["jd_source"] == "role_fallback"
    assert "Python" in jd["required_skills"] or "SQL" in jd["required_skills"]

    match_res = semantic_jd_match(
        cv_text="Developed FastAPI REST APIs with PostgreSQL and Docker on AWS cloud infrastructure.",
        jd_text=jd["jd_text"],
        candidate_skills=["FastAPI", "PostgreSQL", "Docker", "AWS"],
        required_skills=["REST APIs", "SQL", "Cloud", "Kubernetes"],
        jd_requirements=jd["responsibilities"],
    )
    # FastAPI->REST APIs, PostgreSQL->SQL, AWS->Cloud matched via ontology!
    assert "REST APIs" in match_res["matched_skills"]
    assert "SQL" in match_res["matched_skills"]
    assert "Cloud" in match_res["matched_skills"]
    assert "Kubernetes" in match_res["missing_skills"]
    assert match_res["skill_match_pct"] == 75.0


def test_atomic_checkpoints_sum_to_100_and_camera_kept_separate():
    cps = normalize_checkpoints(
        [
            {
                "id": "a",
                "criterion": "Explains API design and architecture",
                "keywords": ["api", "architecture"],
                "weight": 3,
            },
            {
                "id": "b",
                "criterion": "Explains database indexing and SQL caching",
                "keywords": ["sql", "index", "cache"],
                "weight": 4,
            },
            {
                "id": "c",
                "criterion": "Covers automated unit testing and monitoring",
                "keywords": ["test", "pytest", "monitor"],
                "weight": 3,
            },
        ]
    )
    assert sum(c["weight"] for c in cps) == 100

    assert classify_score(0) == "Incorrect"
    assert classify_score(39) == "Incorrect"
    assert classify_score(40) == "Partially Correct"
    assert classify_score(74) == "Partially Correct"
    assert classify_score(75) == "Correct"
    assert classify_score(100) == "Correct"

    # Strong answer with poor camera telemetry vs zero telemetry must yield IDENTICAL technical score
    strong_ans = (
        "We designed a modular REST API architecture with PostgreSQL indexing and Redis cache, "
        "backed by pytest unit testing and production latency monitoring dashboards."
    )
    r_no_cam = asyncio.run(
        grade_answer_against_rubric(
            question="Q1", user_answer=strong_ans, checkpoints=cps, telemetry=None
        )
    )
    r_low_cam = asyncio.run(
        grade_answer_against_rubric(
            question="Q1",
            user_answer=strong_ans,
            checkpoints=cps,
            telemetry={
                "eye_contact_pct": 12,
                "head_stability_pct": 15,
                "face_presence_pct": 20,
                "frames_analyzed": 50,
            },
        )
    )
    assert r_no_cam["technical_score"] == r_low_cam["technical_score"] == 100.0
    assert r_no_cam["classification"] == "Correct"
    assert r_low_cam["camera_monitoring"]["delivery_score"] < 20.0

    weak = asyncio.run(
        grade_answer_against_rubric(
            question="Q1", user_answer="I do not know", checkpoints=cps
        )
    )
    assert weak["technical_score"] == 0.0
    assert weak["classification"] == "Incorrect"


def test_company_search_and_dynamic_position_discovery():
    from services.cache_db import cache_get, cache_set

    # Verify L1/L2 SQLite TTL cache persistence
    cache_set("unit_test_ns", "k1", {"company": "Atlassian"}, ttl_seconds=60)
    assert cache_get("unit_test_ns", "k1") == {"company": "Atlassian"}

    client = TestClient(app)

    # Dynamic company search endpoint never restricts to a static list
    r_search = client.get("/companies/search", params={"q": "Razorpay"})
    assert r_search.status_code == 200
    data = r_search.json()
    assert data["query"] == "Razorpay"
    assert any("Razorpay" in item["name"] for item in data["companies"])

    # Dynamic position discovery for CV + company returns ranked recommendations + rounds
    r_pos = client.post(
        "/interview/discover-positions",
        data={
            "company": "Stripe",
            "query": "",
            "cv_text": "Built scalable Python FastAPI microservices with PostgreSQL, Redis, Docker and React.",
        },
    )
    assert r_pos.status_code == 200
    pos_body = r_pos.json()
    assert len(pos_body["positions"]) >= 1
    first_pos = pos_body["positions"][0]
    assert "title" in first_pos and "match_pct" in first_pos
    assert (
        isinstance(first_pos.get("interview_rounds"), list)
        and len(first_pos["interview_rounds"]) >= 2
    )

    r_feat_pos = client.get(
        "/features/positions",
        params={
            "company": "Atlassian",
            "q": "Frontend",
            "cv_text": "React TypeScript CSS",
        },
    )
    assert r_feat_pos.status_code == 200
    assert len(r_feat_pos.json()["positions"]) >= 1

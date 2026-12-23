import os

import httpx
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from services.interview_engine import (
    generate_tailored_questions,
    grade_answer_against_rubric,
)
from services.jd_fetcher import (
    extract_jd_skills,
    fetch_company_jd,
    fetch_company_positions,
)
from utils.cv_parser import extract_skills, extract_text_from_file
from utils.logger import logger

router = APIRouter(prefix="/interview", tags=["AI Mock Interview"])


@router.post("/discover-positions")
async def discover_interview_positions(
    company: str = Form(""),
    query: str = Form(""),
    cv_text: str = Form(""),
    skills: str = Form(""),
    cv_file: UploadFile | None = File(None),
):
    """
    Accepts an optional CV upload (or cv_text) + target company + position query,
    and dynamically returns open/matching positions ranked by CV fit alongside inferred
    interview rounds (never restricted to a hardcoded role list).
    """
    extracted_text = (cv_text or "").strip()
    parser_used = "provided_text"

    if cv_file is not None:
        raw_bytes = await cv_file.read()
        if not raw_bytes:
            raise HTTPException(status_code=400, detail="Uploaded CV file is empty.")
        try:
            text_out, parser_used = extract_text_from_file(
                raw_bytes, cv_file.filename or "resume.pdf", cv_file.content_type or ""
            )
            extracted_text = text_out.strip()
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    skill_list = [s.strip() for s in skills.split(",") if s.strip()]
    if not skill_list and extracted_text:
        skill_list = extract_skills(extracted_text)

    discovery = await fetch_company_positions(
        company=company,
        query=query,
        cv_text=extracted_text,
        candidate_skills=skill_list,
    )
    return {
        **discovery,
        "extracted_skills": skill_list,
        "cv_excerpt": extracted_text[:1200],
        "parser_used": parser_used,
    }


@router.post("/generate-questions")
async def generate_interview_questions(
    cv_file: UploadFile | None = File(None),
    cv_text: str = Form(""),
    target_role: str = Form("Software Engineer"),
    target_company: str = Form(""),
    job_description: str = Form(""),
    skills: str = Form(""),
    stage: str = Form("technical"),
    num_questions: int = Form(5),
):
    """
    Extracts CV text (PyMuPDF for PDF, python-docx for DOCX, Vision/OCR for images),
    resolves live/fallback JD for (target_company, target_role), and generates CV + JD
    grounded questions with 100%-weighted atomic rubric checkpoints.
    """
    extracted_text = (cv_text or "").strip()
    parser_used = "provided_text"

    if cv_file is not None:
        raw_bytes = await cv_file.read()
        if not raw_bytes:
            raise HTTPException(status_code=400, detail="Uploaded CV file is empty.")
        try:
            text_out, parser_used = extract_text_from_file(
                raw_bytes, cv_file.filename or "resume.pdf", cv_file.content_type or ""
            )
            extracted_text = text_out.strip()
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    skill_list = [s.strip() for s in skills.split(",") if s.strip()]
    if not skill_list and extracted_text:
        skill_list = extract_skills(extracted_text)

    jd_ctx = await fetch_company_jd(
        target_company=target_company,
        target_role=target_role,
        user_jd=job_description,
        allow_live=bool(target_company),
    )

    questions, engine_used = await generate_tailored_questions(
        cv_text=extracted_text,
        target_role=target_role,
        target_company=jd_ctx.get("jd_company", target_company),
        skills=skill_list,
        jd_text=jd_ctx.get("jd_text", ""),
        jd_skills=jd_ctx.get("required_skills", [])
        or extract_jd_skills(jd_ctx.get("jd_text", "")),
        jd_requirements=jd_ctx.get("responsibilities", []),
        interview_rounds=jd_ctx.get("interview_rounds", []),
        stage=stage,
        num_questions=num_questions,
    )

    return {
        "questions": questions,
        "extracted_skills": skill_list,
        "cv_excerpt": extracted_text[:600],
        "cv_length": len(extracted_text),
        "pdf_parser": parser_used,
        "jd_context": jd_ctx,
        "interview_rounds": jd_ctx.get("interview_rounds", []),
        "engine": engine_used,
    }


@router.post("/transcribe")
async def transcribe_interview_audio(audio: UploadFile = File(...)):
    """
    Transcribes recorded webcam interview audio using Whisper Large v3 Turbo
    (via Groq free API or HuggingFace Inference API), returning a graceful
    fallback flag if no transcription key is configured.
    """
    audio_bytes = await audio.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Audio recording is empty.")

    filename = audio.filename or "answer.webm"
    content_type = audio.content_type or "audio/webm"

    groq_key = os.getenv("GROQ_API_KEY")
    if groq_key:
        try:
            async with httpx.AsyncClient(timeout=45.0) as client:
                resp = await client.post(
                    "https://api.groq.com/openai/v1/audio/transcriptions",
                    headers={"Authorization": f"Bearer {groq_key}"},
                    files={"file": (filename, audio_bytes, content_type)},
                    data={"model": "whisper-large-v3-turbo", "response_format": "json"},
                )
                if resp.status_code == 200:
                    text = (resp.json().get("text") or "").strip()
                    if text:
                        return {
                            "transcript": text,
                            "model": "whisper-large-v3-turbo",
                            "provider": "groq",
                            "fallback_required": False,
                        }
        except Exception as exc:
            logger.warning(
                "Groq Whisper transcription failed", extra={"error": str(exc)}
            )

    hf_token = os.getenv("HF_TOKEN") or os.getenv("HUGGINGFACE_API_KEY")
    if hf_token:
        try:
            async with httpx.AsyncClient(timeout=45.0) as client:
                resp = await client.post(
                    "https://router.huggingface.co/hf-inference/models/openai/whisper-large-v3-turbo",
                    headers={
                        "Authorization": f"Bearer {hf_token}",
                        "Content-Type": content_type,
                    },
                    content=audio_bytes,
                )
                if resp.status_code == 200:
                    text = (resp.json().get("text") or "").strip()
                    if text:
                        return {
                            "transcript": text,
                            "model": "whisper-large-v3-turbo",
                            "provider": "huggingface",
                            "fallback_required": False,
                        }
        except Exception as exc:
            logger.warning(
                "HuggingFace Whisper transcription failed", extra={"error": str(exc)}
            )

    return {
        "transcript": "",
        "model": "browser-speech-fallback",
        "provider": "local",
        "fallback_required": True,
        "message": "Whisper API key (GROQ_API_KEY or HF_TOKEN) not configured; using live browser speech transcript.",
    }


class RubricCheckpointModel(BaseModel):
    id: str = "cp_1"
    criterion: str
    keywords: list[str] = Field(default_factory=list)
    weight: float = 25.0


class RubricModel(BaseModel):
    key_concepts: list[str] = Field(default_factory=list)
    expected_depth: str = ""
    ideal_answer_points: list[str] = Field(default_factory=list)
    evaluation_criteria: str = ""
    checkpoints: list[RubricCheckpointModel] = Field(default_factory=list)


class TelemetryModel(BaseModel):
    eye_contact_pct: float | None = None
    head_stability_pct: float | None = None
    face_presence_pct: float | None = None
    frames_analyzed: int = 0


class GradeInterviewRequest(BaseModel):
    question: str
    user_answer: str
    rubric: RubricModel = Field(default_factory=RubricModel)
    checkpoints: list[RubricCheckpointModel] = Field(default_factory=list)
    cv_context: str = ""
    jd_context: str = ""
    answer_mode: str = "voice"
    telemetry: TelemetryModel | None = None


@router.post("/grade")
async def grade_interview_answer(req: GradeInterviewRequest):
    """
    Grades the student's spoken/written/code answer deterministically (0-100%)
    against atomic rubric checkpoints (0-39% Incorrect, 40-74% Partially Correct,
    75-100% Correct). MediaPipe camera telemetry is returned separately.
    """
    raw_cps = req.checkpoints or req.rubric.checkpoints
    cps_dicts = [cp.model_dump() for cp in raw_cps]
    telemetry_dict = req.telemetry.model_dump() if req.telemetry else None

    return await grade_answer_against_rubric(
        question=req.question,
        user_answer=req.user_answer,
        checkpoints=cps_dicts,
        key_concepts=req.rubric.key_concepts,
        ideal_points=req.rubric.ideal_answer_points,
        cv_context=req.cv_context,
        jd_context=req.jd_context,
        telemetry=telemetry_dict,
        answer_mode=req.answer_mode,
    )

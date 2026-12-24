"""Tests for GPT-powered conversational recruiter chatbot endpoint (/features/chat)."""

from unittest.mock import AsyncMock, MagicMock, patch

from fastapi.testclient import TestClient

from main import app

client = TestClient(app)


def test_chat_soft_skills_question_gives_relevant_cv_advice():
    res = client.post(
        "/features/chat",
        json={
            "message": "how to improve softskill part in cv",
            "history": [],
            "context": {
                "target_role": "Software Engineer",
                "target_company": "Google",
                "placement_probability": 72,
                "matched_skills": ["Python", "React", "SQL"],
                "missing_skills": ["AWS", "Docker"],
                "cv_text": "B.Tech CS student. Built React and Python web app. Good communication and team player.",
            },
        },
    )
    assert res.status_code == 200
    data = res.json()
    reply_lower = data["reply"].lower()
    assert (
        "soft skill" in reply_lower
        or "action" in reply_lower
        or "evidence" in reply_lower
    )
    assert "prioritize aws immediately" not in reply_lower
    assert isinstance(data.get("suggested_followups"), list)
    assert len(data["suggested_followups"]) > 0


def test_chat_uses_openai_gpt_when_api_key_configured(monkeypatch):
    monkeypatch.delenv("TESTING", raising=False)
    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-openai-key")
    monkeypatch.setenv("OPENAI_CHAT_MODEL", "gpt-4o-mini")

    captured = {}

    class DummyResponse:
        status_code = 200

        @staticmethod
        def json():
            return {
                "choices": [
                    {
                        "message": {
                            "content": "Instead of writing 'good communication', describe how you led sprint demos for your React + Python project."
                        }
                    }
                ]
            }

    async def fake_post(url, headers=None, json=None):
        captured["url"] = url
        captured["headers"] = headers
        captured["json"] = json
        return DummyResponse()

    mock_client = MagicMock()
    mock_client.post = AsyncMock(side_effect=fake_post)
    mock_cm = MagicMock()
    mock_cm.__aenter__ = AsyncMock(return_value=mock_client)
    mock_cm.__aexit__ = AsyncMock(return_value=None)

    with patch("services.chat_service.httpx.AsyncClient", return_value=mock_cm):
        res = client.post(
            "/features/chat",
            json={
                "message": "how to improve softskill part in cv",
                "history": [
                    {"role": "user", "content": "Hi Tony"},
                    {
                        "role": "assistant",
                        "content": "Hey! How can I help with your CV today?",
                    },
                ],
                "context": {
                    "target_role": "Frontend Engineer",
                    "target_company": "Stripe",
                    "placement_probability": 81,
                    "matched_skills": ["React", "TypeScript"],
                    "missing_skills": ["GraphQL"],
                    "cv_text": "Frontend Engineer intern with React and TypeScript projects.",
                },
            },
        )

    assert res.status_code == 200
    data = res.json()
    assert data["provider"] == "openai"
    assert data["model"] == "gpt-4o-mini"
    assert "sprint demos" in data["reply"]
    assert captured["url"] == "https://api.openai.com/v1/chat/completions"
    assert captured["json"]["model"] == "gpt-4o-mini"
    # System prompt + 2 history msgs + 1 new user message
    assert len(captured["json"]["messages"]) == 4
    assert captured["json"]["messages"][0]["role"] == "system"
    assert "Stripe" in captured["json"]["messages"][0]["content"]

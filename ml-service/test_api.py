"""Integration tests for the FeedGuard FastAPI ML service."""

from fastapi.testclient import TestClient
from main import app

client = TestClient(app)


def test_health():
    res = client.get("/")
    assert res.status_code == 200
    assert res.json()["message"] == "Spam Detector API is running"


def test_predict_all_shape():
    res = client.post("/predict-all", json={"text": "you are a complete idiot and loser"})
    assert res.status_code == 200
    body = res.json()
    assert body["toxic"]["label"] == "TOXIC"
    assert 0 <= body["toxic"]["confidence"] <= 100
    assert body["spam"]["label"] in ("SPAM", "HAM")
    assert 0 <= body["spam"]["confidence"] <= 100


def test_predict_rejects_empty_text():
    res = client.post("/predict-all", json={"text": ""})
    assert res.status_code == 422

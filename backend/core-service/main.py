import os
from datetime import datetime, timedelta, timezone
from typing import Optional

import jwt
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field


JWT_SECRET = os.getenv("JWT_SECRET", "baca-secret-key-ubah-di-env")
PARTNER_API_KEY = os.getenv("PARTNER_API_KEY", "baca-partner-key-2026")
ALGORITHM = "HS256"

app = FastAPI(
    title="Baca Core Microservice API",
    description="API Belajar Membaca Interaktif & Adaptif untuk Anak (Kelas K01)",
    version="1.0.0",
    docs_url="/api/docs",
    openapi_url="/api/openapi.json",
    redoc_url="/api/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Seed data in memory; data is reset when the container restarts.
USERS = {"ortu@baca.id": {"password": "password123", "name": "Budi Santoso"}}
CHILDREN = [
    {"id": "child-1", "parent": "ortu@baca.id", "name": "Alya", "age": 6, "pin": "1234", "level": 1, "stars": 15}
]
LIBRARY = [
    {"id": "story-1", "level": 1, "tema": "hewan", "title": "Kancil dan Siput", "words": 45, "text": "Kancil berlari cepat di tepi sungai."},
    {"id": "story-2", "level": 2, "tema": "budaya", "title": "Legenda Danau Toba", "words": 120, "text": "Dahulu kala di Sumatera Utara hiduplah seorang pemuda bernama Toba."},
    {"id": "story-3", "level": 3, "tema": "sains", "title": "Mengapa Langit Biru?", "words": 210, "text": "Cahaya matahari terdiri dari berbagai warna yang dihamburkan atmosfer."},
]


class AuthRequest(BaseModel):
    email: str
    password: str
    name: Optional[str] = "Orang Tua"


class ChildCreate(BaseModel):
    name: str
    age: int = Field(ge=1, le=18)
    pin: str = Field(min_length=4, max_length=4)


class QuizAnswer(BaseModel):
    child_id: str
    question_id: str
    is_correct: bool
    letter_focus: Optional[str] = None


class ReadingPractice(BaseModel):
    child_id: str
    story_id: str
    spoken_text: str


def verify_jwt(authorization: Optional[str] = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Token Bearer diperlukan")
    token = authorization.split(" ", 1)[1]
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[ALGORITHM])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Token tidak valid atau kedaluwarsa")


def verify_api_key(x_api_key: Optional[str] = Header(None)):
    if x_api_key != PARTNER_API_KEY:
        raise HTTPException(status_code=401, detail="X-API-Key tidak valid")
    return x_api_key


@app.get("/api/health", tags=["System"])
ndef health_check():
    return {"status": "ok", "service": "baca-core", "timestamp": datetime.now(timezone.utc).isoformat()}


@app.post("/api/auth/register", tags=["Auth"])
def register(req: AuthRequest):
    if req.email in USERS:
        raise HTTPException(status_code=400, detail="Email sudah terdaftar")
    USERS[req.email] = {"password": req.password, "name": req.name}
    return {"message": "Registrasi berhasil", "email": req.email}


@app.post("/api/auth/login", tags=["Auth"])
def login(req: AuthRequest):
    user = USERS.get(req.email)
    if not user or user["password"] != req.password:
        raise HTTPException(status_code=401, detail="Email atau password salah")
    token = jwt.encode(
        {"sub": req.email, "exp": datetime.now(timezone.utc) + timedelta(hours=24)},
        JWT_SECRET,
        algorithm=ALGORITHM,
    )
    return {"access_token": token, "token_type": "bearer"}


@app.post("/api/children", tags=["Profile"])
def add_child(req: ChildCreate, user=Depends(verify_jwt)):
    level = 1 if req.age <= 6 else (2 if req.age <= 9 else 3)
    child = {
        "id": f"child-{len(CHILDREN) + 1}",
        "parent": user["sub"],
        "name": req.name,
        "age": req.age,
        "pin": req.pin,
        "level": level,
        "stars": 0,
    }
    CHILDREN.append(child)
    return child


@app.get("/api/path/{child_id}/next", tags=["Learning Path"])
def get_next_lesson(child_id: str):
    return {
        "child_id": child_id,
        "level": 1,
        "module": "Huruf A-E",
        "lesson": "Mengenal Bunyi Huruf B dan D",
        "target_words": ["bola", "buku", "daun", "dada"],
    }


@app.get("/api/library", tags=["Reading Library"])
def get_library(level: Optional[int] = None, tema: Optional[str] = None):
    results = LIBRARY
    if level is not None:
        results = [story for story in results if story["level"] == level]
    if tema:
        results = [story for story in results if story["tema"].lower() == tema.lower()]
    return {"count": len(results), "stories": results}


@app.get("/api/quiz/next", tags=["Adaptive Quiz"])
def get_next_quiz(child_id: str, difficulty: int = 1):
    return {
        "question_id": "q-101",
        "child_id": child_id,
        "difficulty": difficulty,
        "prompt": "Manakah kata yang diawali huruf 'B'?",
        "options": ["Bola", "Daun", "Kucing"],
        "answer": "Bola",
    }


@app.post("/api/quiz/answer", tags=["Adaptive Quiz"])
def submit_quiz_answer(req: QuizAnswer):
    next_diff = 2 if req.is_correct else 1
    return {
        "child_id": req.child_id,
        "recorded": True,
        "next_difficulty": next_diff,
        "recommendation": "Latih pembedaan huruf b dan d" if not req.is_correct else "Lanjut ke suku kata berikutnya!",
    }


@app.post("/api/practice/reading", tags=["Reading Practice"])
def log_reading_practice(req: ReadingPractice):
    story = next((item for item in LIBRARY if item["id"] == req.story_id), LIBRARY[0])
    target_words = story["text"].lower().replace(".", "").split()
    spoken_words = req.spoken_text.lower().replace(".", "").split()
    matched = len(set(target_words) & set(spoken_words))
    accuracy = round((matched / max(len(target_words), 1)) * 100, 1)
    return {"child_id": req.child_id, "story_id": req.story_id, "accuracy_percent": accuracy}


@app.get("/api/progress/{child_id}", tags=["Progress"])
def get_progress(child_id: str):
    return {
        "child_id": child_id,
        "streak_days": 4,
        "stars": 15,
        "mastered_words": 32,
        "weak_letters": ["b", "d"],
        "badges": ["Pembaca Pemula", "Bintang Fonik"],
    }


@app.get("/api/partner/progress-summary", tags=["Partner Integration"])
def partner_summary(api_key: str = Depends(verify_api_key)):
    return {
        "platform": "Baca (K01)",
        "active_learners": len(CHILDREN),
        "recommended_topics": ["hewan", "budaya", "sains"],
        "available_levels": [1, 2, 3],
    }

"""Unified REST API v1 routes for Guru Digital (Auth, Classrooms, Lesson Plans, RAG, E-Books, Chat, Exams, Portals)."""
from __future__ import annotations

import secrets
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, List, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.auth import create_access_token, get_current_user, hash_password, require_roles, verify_password
from app.core.config import settings
from app.core.database import get_db
from app.core.gemini_pool import gemini_pool
from app.models.entities import (
    AiUsageLog,
    Announcement,
    AnnouncementComment,
    Assignment,
    AssignmentSubmission,
    ChatMessage,
    Classroom,
    Ebook,
    EbookChapter,
    Enrollment,
    Exam,
    ExamSession,
    ExamViolation,
    LessonPlan,
    ParentStudentLink,
    PracticeQuiz,
    PracticeQuizAttempt,
    RagResponseCache,
    SourceDocument,
    StudentReadProgress,
    TeacherAgentMessage,
    Topic,
    User,
)
from app.services.chatbot_service import ask_classroom_chatbot
from app.services.curriculum_templates import (
    extract_text_from_upload,
    generate_lesson_plan_with_ai,
)
from app.services.drive_service import save_ebook_to_teacher_drive, save_lesson_plan_to_teacher_drive
from app.services.rps_pdf_service import render_lesson_plan_pdf_bytes
from app.services.ebook_service import (
    BOOK_STYLES,
    build_outline_from_lesson_plan,
    generate_chapter,
    generate_chapter_hero_image,
    generate_ebook_cover_image,
    generate_section_concept_image,
    revise_chapter_with_ai,
    save_uploaded_ebook_image,
)
from app.services.teacher_agent_service import ask_teacher_agent, build_teacher_dashboard_stats
from app.services.exam_service import (
    generate_exam_questions_with_ai,
    grade_and_submit_session,
    make_exam_code,
    prepare_questions_for_session,
    record_violation,
    settle_if_expired,
)
from app.services.rag_service import hybrid_search, ingest_document

router = APIRouter(prefix="/api/v1")


# ---------- Pydantic Schemas ----------
class RegisterIn(BaseModel):
    name: str
    email: str
    password: str = Field(min_length=6)
    role: str = "teacher"  # teacher | student | parent | principal
    school_name: str = "SMA Negeri 1 Nusantara"


class LoginIn(BaseModel):
    email: str
    password: str


class ProfileUpdateIn(BaseModel):
    name: Optional[str] = None
    school_name: Optional[str] = None


class ClassroomCreateIn(BaseModel):
    name: str
    subject: str
    level: str = "SMA"
    grade_phase: str = "Fase E / Kelas X"
    banner_color: str = "teal"
    chatbot_days: int = 60


class AnnouncementCreateIn(BaseModel):
    content: str


class TopicCreateIn(BaseModel):
    name: str


class AssignmentCreateIn(BaseModel):
    title: str
    instructions: str = ""
    topic_id: Optional[int] = None
    due_days: Optional[int] = 7
    max_score: float = 100.0


class SubmissionGradeIn(BaseModel):
    score: float
    feedback: str = ""


class QuizCreateIn(BaseModel):
    title: str
    description: str = ""
    topic_id: Optional[int] = None
    topic_keyword: str = ""
    question_count: int = 4
    questions_json: Optional[List[dict]] = None


class QuizAttemptIn(BaseModel):
    answers: dict[str, int]


class JoinClassIn(BaseModel):
    class_code: str


class LessonPlanGenerateIn(BaseModel):
    classroom_id: int
    plan_type: str = "modul_ajar_sma_smk"  # modul_ajar_sma_smk | rps_pt
    topic: str
    meetings_count: int = 4
    extra_instructions: str = ""


class LessonPlanUpdateIn(BaseModel):
    title: Optional[str] = None
    content_json: Optional[dict] = None


class PublishToggleIn(BaseModel):
    is_published: bool


class EbookCreateIn(BaseModel):
    classroom_id: int
    lesson_plan_id: Optional[int] = None
    title: str
    subtitle: str = ""
    book_style: str = "kurikulum_merdeka"
    cover_accent: str = "teal"
    chapters_count: int = 4


class EbookStyleUpdateIn(BaseModel):
    book_style: str
    cover_accent: Optional[str] = None


class ChapterGenerateIn(BaseModel):
    chapter_number: int
    title: str
    focus: str = ""
    auto_generate_image: bool = False


class ChapterUpdateIn(BaseModel):
    title: Optional[str] = None
    content_json: Optional[dict] = None


class ChapterReviseIn(BaseModel):
    instruction: str
    target_section_index: Optional[int] = None
    apply_immediately: bool = False


class QuestionsUpdateIn(BaseModel):
    questions_json: List[dict]


class TeacherAgentAskIn(BaseModel):
    classroom_id: Optional[int] = None
    message: str


class ReadProgressIn(BaseModel):
    mini_quiz_score: Optional[float] = None


class ChatAskIn(BaseModel):
    classroom_id: Optional[int] = None
    question: str


class ExamCreateIn(BaseModel):
    classroom_id: int
    title: str
    topic: str = ""
    duration_minutes: int = 30
    penalty_per_violation: float = 5.0
    max_violations_before_lock: int = 3
    shuffle_questions: bool = True
    unlock_code: str = "BUKA123"
    auto_generate_mcq: int = 5
    auto_generate_essay: int = 1
    questions_json: Optional[List[dict]] = None


class ExamStartIn(BaseModel):
    exam_code: str
    student_email: Optional[str] = None
    student_name: Optional[str] = None


class ExamSaveIn(BaseModel):
    answers: dict[str, Any]


class ExamViolationIn(BaseModel):
    event_type: str
    detail: str = ""


class ExamUnlockIn(BaseModel):
    unlock_code: str


# ---------- Auth & Drive ----------
def _user_dict(u: User) -> dict:
    return {
        "id": u.id,
        "name": u.name,
        "email": u.email,
        "role": u.role,
        "school_name": u.school_name,
        "drive_connected": u.drive_connected,
        "drive_email": u.drive_email,
        "subscription_plan": u.subscription_plan,
    }


@router.post("/auth/register")
def register(body: RegisterIn, db: Session = Depends(get_db)):
    if body.role not in ("teacher", "student", "parent", "principal"):
        raise HTTPException(400, "Peran tidak valid.")
    if db.query(User).filter(User.email == body.email.lower().strip()).first():
        raise HTTPException(409, "Email sudah terdaftar.")
    u = User(
        name=body.name.strip(),
        email=body.email.lower().strip(),
        password_hash=hash_password(body.password),
        role=body.role,
        school_name=body.school_name.strip(),
        subscription_expires_at=datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(days=60),
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    return {"access_token": create_access_token(u.id, u.role), "user": _user_dict(u)}


@router.post("/auth/login")
def login(body: LoginIn, db: Session = Depends(get_db)):
    u = db.query(User).filter(User.email == body.email.lower().strip()).first()
    if not u or not verify_password(body.password, u.password_hash):
        raise HTTPException(401, "Email atau kata sandi salah.")
    return {"access_token": create_access_token(u.id, u.role), "user": _user_dict(u)}


@router.get("/auth/me")
def me(user: User = Depends(get_current_user)):
    return _user_dict(user)


@router.patch("/auth/profile")
def update_profile(body: ProfileUpdateIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.name is not None:
        clean_name = body.name.strip()
        if not clean_name:
            raise HTTPException(400, "Nama lengkap tidak boleh kosong.")
        user.name = clean_name[:120]
    if body.school_name is not None:
        clean_school = body.school_name.strip()
        if not clean_school:
            raise HTTPException(400, "Nama sekolah tidak boleh kosong.")
        user.school_name = clean_school[:160]
    db.commit()
    db.refresh(user)
    return _user_dict(user)


@router.post("/drive/connect")
def connect_drive(drive_email: Optional[str] = None, user: User = Depends(require_roles("teacher", "principal")), db: Session = Depends(get_db)):
    user.drive_connected = True
    user.drive_email = drive_email or user.email
    db.commit()
    return {"connected": True, "drive_email": user.drive_email, "mode": "oauth" if settings.GOOGLE_CLIENT_ID else "local_drive_mirror"}


# ---------- Classrooms ----------
@router.get("/classrooms")
def list_classrooms(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "teacher":
        rows = db.query(Classroom).filter(Classroom.teacher_id == user.id).all()
    elif user.role == "student":
        ids = [e.classroom_id for e in db.query(Enrollment).filter(Enrollment.student_id == user.id).all()]
        rows = db.query(Classroom).filter(Classroom.id.in_(ids)).all() if ids else []
    else:
        rows = db.query(Classroom).all()

    out = []
    for c in rows:
        student_count = db.query(Enrollment).filter(Enrollment.classroom_id == c.id).count()
        teacher = db.get(User, c.teacher_id)
        out.append(
            {
                "id": c.id,
                "name": c.name,
                "subject": c.subject,
                "level": c.level,
                "grade_phase": c.grade_phase,
                "class_code": c.class_code,
                "banner_color": c.banner_color or "teal",
                "teacher_name": teacher.name if teacher else "Guru",
                "student_count": student_count,
                "chatbot_active_until": c.chatbot_active_until.isoformat() if c.chatbot_active_until else None,
            }
        )
    return out


@router.post("/classrooms")
def create_classroom(body: ClassroomCreateIn, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    code = secrets.token_hex(3).upper()
    c = Classroom(
        teacher_id=user.id,
        name=body.name.strip(),
        subject=body.subject.strip(),
        level=body.level,
        grade_phase=body.grade_phase,
        banner_color=body.banner_color or "teal",
        class_code=code,
        chatbot_active_until=datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(days=body.chatbot_days),
    )
    db.add(c)
    db.flush()
    for pos, tname in enumerate(["Panduan & RPS", "Materi & E-Book", "Tugas", "Kuis Latihan", "Penilaian / Ujian"], start=1):
        db.add(Topic(classroom_id=c.id, name=tname, position=pos))
    db.commit()
    db.refresh(c)
    return {"id": c.id, "name": c.name, "subject": c.subject, "class_code": c.class_code, "level": c.level, "grade_phase": c.grade_phase, "banner_color": c.banner_color}


@router.post("/classrooms/join")
def join_classroom(body: JoinClassIn, user: User = Depends(require_roles("student")), db: Session = Depends(get_db)):
    c = db.query(Classroom).filter(Classroom.class_code == body.class_code.strip().upper()).first()
    if not c:
        raise HTTPException(404, "Kode kelas tidak ditemukan.")
    exists = db.query(Enrollment).filter(Enrollment.classroom_id == c.id, Enrollment.student_id == user.id).first()
    if not exists:
        db.add(Enrollment(classroom_id=c.id, student_id=user.id))
        db.commit()
    return {"joined": True, "classroom_id": c.id, "name": c.name}


# ---------- Lesson Plans (Modul Ajar SMA/SMK & RPS PT) ----------
@router.get("/lesson-plans")
def list_lesson_plans(classroom_id: Optional[int] = None, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(LessonPlan)
    if classroom_id:
        q = q.filter(LessonPlan.classroom_id == classroom_id)
    elif user.role == "teacher":
        q = q.filter(LessonPlan.teacher_id == user.id)
    if user.role == "student":
        q = q.filter(LessonPlan.is_published == True)
    rows = q.order_by(LessonPlan.id.desc()).all()
    return [
        {
            "id": p.id,
            "classroom_id": p.classroom_id,
            "plan_type": p.plan_type,
            "title": p.title,
            "topic": p.topic,
            "meetings_count": p.meetings_count,
            "content_json": p.content_json,
            "is_published": bool(p.is_published),
            "drive_web_link": p.drive_web_link,
            "created_at": p.created_at.isoformat(),
        }
        for p in rows
    ]


@router.post("/lesson-plans/generate")
def generate_lesson_plan(body: LessonPlanGenerateIn, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    c = db.get(Classroom, body.classroom_id)
    if not c or c.teacher_id != user.id:
        raise HTTPException(404, "Kelas tidak ditemukan.")
    hits = hybrid_search(db, classroom_id=c.id, query=body.topic, top_k=3)
    ref_ctx = "\n".join(h["text"] for h in hits)
    content = generate_lesson_plan_with_ai(
        db,
        user_id=user.id,
        classroom_id=c.id,
        plan_type=body.plan_type,
        teacher_name=user.name,
        school_name=user.school_name,
        subject=c.subject,
        level=c.level,
        grade_phase=c.grade_phase,
        topic=body.topic,
        meetings_count=body.meetings_count,
        extra_instructions=body.extra_instructions,
        reference_context=ref_ctx,
    )
    prefix = "RPS" if body.plan_type == "rps_pt" else "Modul Ajar"
    lp = LessonPlan(
        classroom_id=c.id,
        teacher_id=user.id,
        plan_type=body.plan_type,
        title=f"{prefix}: {body.topic}",
        topic=body.topic,
        meetings_count=body.meetings_count,
        content_json=content,
        is_published=False,
    )
    db.add(lp)
    db.commit()
    db.refresh(lp)
    return {"id": lp.id, "title": lp.title, "plan_type": lp.plan_type, "is_published": lp.is_published, "content_json": lp.content_json}


@router.post("/lesson-plans/import")
async def import_lesson_plan_file(
    classroom_id: int = Form(...),
    plan_type: str = Form("modul_ajar_sma_smk"),
    topic: str = Form(...),
    file: UploadFile = File(...),
    user: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
):
    c = db.get(Classroom, classroom_id)
    if not c or c.teacher_id != user.id:
        raise HTTPException(404, "Kelas tidak ditemukan.")
    raw = await file.read()
    pages = extract_text_from_upload(file.filename or "rps.txt", raw)
    extracted = "\n".join(p[1] for p in pages)[:2500]
    content = generate_lesson_plan_with_ai(
        db,
        user_id=user.id,
        classroom_id=c.id,
        plan_type=plan_type,
        teacher_name=user.name,
        school_name=user.school_name,
        subject=c.subject,
        level=c.level,
        grade_phase=c.grade_phase,
        topic=topic,
        meetings_count=4,
        extra_instructions="Adaptasi struktur & gaya dari dokumen RPS/Modul Ajar lama yang diunggah guru berikut.",
        reference_context=extracted,
    )
    lp = LessonPlan(
        classroom_id=c.id,
        teacher_id=user.id,
        plan_type=plan_type,
        title=f"Adaptasi Template: {topic}",
        topic=topic,
        meetings_count=4,
        content_json=content,
        is_template=True,
        is_published=False,
    )
    db.add(lp)
    db.commit()
    db.refresh(lp)
    return {"id": lp.id, "title": lp.title, "is_published": lp.is_published, "content_json": lp.content_json}


@router.put("/lesson-plans/{plan_id}")
def update_lesson_plan(plan_id: int, body: LessonPlanUpdateIn, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    lp = db.get(LessonPlan, plan_id)
    if not lp or lp.teacher_id != user.id:
        raise HTTPException(404, "Modul Ajar / RPS tidak ditemukan.")
    if body.title is not None:
        lp.title = body.title
    if body.content_json is not None:
        lp.content_json = body.content_json
    db.commit()
    db.refresh(lp)
    return {"id": lp.id, "title": lp.title, "content_json": lp.content_json}


@router.post("/lesson-plans/{plan_id}/export-drive")
def export_plan_drive(plan_id: int, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    lp = db.get(LessonPlan, plan_id)
    if not lp or lp.teacher_id != user.id:
        raise HTTPException(404, "Modul Ajar / RPS tidak ditemukan.")
    fid, link = save_lesson_plan_to_teacher_drive(user, lp)
    lp.drive_file_id, lp.drive_web_link = fid, link
    db.commit()
    return {"drive_file_id": fid, "drive_web_link": link}


@router.patch("/lesson-plans/{plan_id}/publish")
def toggle_lesson_plan_publish(
    plan_id: int,
    body: PublishToggleIn,
    user: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
):
    lp = db.get(LessonPlan, plan_id)
    if not lp or lp.teacher_id != user.id:
        raise HTTPException(404, "Modul Ajar / RPS tidak ditemukan.")
    lp.is_published = body.is_published
    db.commit()
    db.refresh(lp)
    return {"id": lp.id, "is_published": bool(lp.is_published)}


@router.get("/lesson-plans/{plan_id}/pdf")
def download_lesson_plan_pdf(plan_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    lp = db.get(LessonPlan, plan_id)
    if not lp:
        raise HTTPException(404, "Modul Ajar / RPS tidak ditemukan.")
    if user.role == "teacher" and lp.teacher_id != user.id:
        raise HTTPException(403, "Anda tidak memiliki akses ke dokumen ini.")
    if user.role == "student" and not lp.is_published:
        raise HTTPException(403, "Dokumen ini belum diterbitkan oleh guru.")
    pdf_bytes = render_lesson_plan_pdf_bytes(lp)
    safe_name = "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in (lp.title or "RPS"))[:60].strip("_") or "RPS"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}.pdf"'},
    )


# ---------- Reference Documents (RAG) ----------
@router.get("/documents")
def list_documents(classroom_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    docs = db.query(SourceDocument).filter(SourceDocument.classroom_id == classroom_id).order_by(SourceDocument.id.desc()).all()
    return [
        {
            "id": d.id,
            "title": d.title,
            "filename": d.filename,
            "author_citation": d.author_citation,
            "page_count": d.page_count,
            "chunk_count": d.chunk_count,
            "created_at": d.created_at.isoformat(),
        }
        for d in docs
    ]


@router.post("/documents/upload")
async def upload_document(
    classroom_id: int = Form(...),
    title: str = Form(...),
    author_citation: str = Form("Materi Guru"),
    file: UploadFile = File(...),
    user: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
):
    c = db.get(Classroom, classroom_id)
    if not c or c.teacher_id != user.id:
        raise HTTPException(404, "Kelas tidak ditemukan.")
    raw = await file.read()
    doc = ingest_document(
        db,
        classroom_id=classroom_id,
        teacher_id=user.id,
        title=title.strip(),
        filename=file.filename or "referensi.txt",
        author_citation=author_citation.strip(),
        raw_bytes=raw,
    )
    return {"id": doc.id, "title": doc.title, "page_count": doc.page_count, "chunk_count": doc.chunk_count}


# ---------- Dynamic E-Books (Kurikulum Style) ----------
@router.get("/ebooks/styles")
def get_book_styles():
    return BOOK_STYLES


@router.get("/ebooks")
def list_ebooks(classroom_id: Optional[int] = None, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(Ebook)
    if classroom_id:
        q = q.filter(Ebook.classroom_id == classroom_id)
    elif user.role == "teacher":
        q = q.filter(Ebook.teacher_id == user.id)
    if user.role == "student":
        q = q.filter(Ebook.is_published == True)
    rows = q.order_by(Ebook.id.desc()).all()
    return [
        {
            "id": b.id,
            "classroom_id": b.classroom_id,
            "classroom_name": (db.get(Classroom, b.classroom_id).name if db.get(Classroom, b.classroom_id) else "Kelas"),
            "subject": (db.get(Classroom, b.classroom_id).subject if db.get(Classroom, b.classroom_id) else ""),
            "title": b.title,
            "subtitle": b.subtitle,
            "book_style": b.book_style,
            "cover_accent": b.cover_accent,
            "cover_image_url": b.cover_image_url,
            "outline_json": b.outline_json,
            "chapter_count": len(b.chapters),
            "is_published": bool(b.is_published),
            "drive_web_link": b.drive_web_link,
        }
        for b in rows
    ]


@router.post("/ebooks")
def create_ebook(body: EbookCreateIn, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    c = db.get(Classroom, body.classroom_id)
    if not c or c.teacher_id != user.id:
        raise HTTPException(404, "Kelas tidak ditemukan.")
    lp = db.get(LessonPlan, body.lesson_plan_id) if body.lesson_plan_id else None
    outline = build_outline_from_lesson_plan(lp, body.title, body.chapters_count)
    eb = Ebook(
        classroom_id=c.id,
        lesson_plan_id=lp.id if lp else None,
        teacher_id=user.id,
        title=body.title.strip(),
        subtitle=body.subtitle.strip() or f"Buku Ajar {c.subject} • {c.level} {c.grade_phase}",
        book_style=body.book_style if body.book_style in BOOK_STYLES else "kurikulum_merdeka",
        cover_accent=body.cover_accent,
        outline_json=outline,
        is_published=False,
    )
    db.add(eb)
    db.commit()
    db.refresh(eb)
    return {"id": eb.id, "title": eb.title, "book_style": eb.book_style, "is_published": eb.is_published, "outline_json": eb.outline_json}


@router.get("/ebooks/{ebook_id}")
def get_ebook_detail(ebook_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    eb = db.get(Ebook, ebook_id)
    if not eb:
        raise HTTPException(404, "E-Book tidak ditemukan.")
    if user.role == "student" and not eb.is_published:
        raise HTTPException(403, "E-Book ini belum diterbitkan oleh guru.")
    completed_ids = set()
    if user.role == "student":
        completed_ids = {
            r.chapter_id
            for r in db.query(StudentReadProgress)
            .filter(StudentReadProgress.student_id == user.id, StudentReadProgress.ebook_id == eb.id)
            .all()
        }
    return {
        "id": eb.id,
        "classroom_id": eb.classroom_id,
        "title": eb.title,
        "subtitle": eb.subtitle,
        "book_style": eb.book_style,
        "cover_accent": eb.cover_accent,
        "cover_image_url": eb.cover_image_url,
        "outline_json": eb.outline_json,
        "bibliography_json": eb.bibliography_json,
        "is_published": bool(eb.is_published),
        "drive_web_link": eb.drive_web_link,
        "chapters": [
            {
                "id": ch.id,
                "chapter_number": ch.chapter_number,
                "title": ch.title,
                "content_json": ch.content_json,
                "hero_image_url": ch.hero_image_url,
                "image_ocr_status": ch.image_ocr_status,
                "completed": ch.id in completed_ids,
            }
            for ch in eb.chapters
        ],
    }


@router.patch("/ebooks/{ebook_id}/style")
def update_ebook_style(ebook_id: int, body: EbookStyleUpdateIn, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    eb = db.get(Ebook, ebook_id)
    if not eb or eb.teacher_id != user.id:
        raise HTTPException(404, "E-Book tidak ditemukan.")
    if body.book_style in BOOK_STYLES:
        eb.book_style = body.book_style
    if body.cover_accent:
        eb.cover_accent = body.cover_accent
    db.commit()
    return {"id": eb.id, "book_style": eb.book_style, "cover_accent": eb.cover_accent}


@router.patch("/ebooks/{ebook_id}/publish")
def toggle_ebook_publish(
    ebook_id: int,
    body: PublishToggleIn,
    user: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
):
    eb = db.get(Ebook, ebook_id)
    if not eb or eb.teacher_id != user.id:
        raise HTTPException(404, "E-Book tidak ditemukan.")
    if body.is_published and len(eb.chapters) == 0:
        raise HTTPException(400, "Susun minimal 1 bab terlebih dahulu sebelum menerbitkan buku ke siswa.")
    eb.is_published = body.is_published
    db.commit()
    db.refresh(eb)
    return {"id": eb.id, "is_published": bool(eb.is_published)}


@router.post("/ebooks/{ebook_id}/chapters/generate")
def generate_ebook_chapter(ebook_id: int, body: ChapterGenerateIn, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    eb = db.get(Ebook, ebook_id)
    if not eb or eb.teacher_id != user.id:
        raise HTTPException(404, "E-Book tidak ditemukan.")
    ch = generate_chapter(
        db,
        ebook=eb,
        chapter_number=body.chapter_number,
        chapter_title=body.title,
        focus=body.focus or body.title,
        user_id=user.id,
    )
    if body.auto_generate_image:
        ch = generate_chapter_hero_image(db, chapter=ch, ebook=eb, user_id=user.id)
    return {
        "id": ch.id,
        "chapter_number": ch.chapter_number,
        "title": ch.title,
        "content_json": ch.content_json,
        "hero_image_url": ch.hero_image_url,
    }


@router.put("/ebooks/{ebook_id}/chapters/{chapter_id}")
def update_ebook_chapter(ebook_id: int, chapter_id: int, body: ChapterUpdateIn, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    eb = db.get(Ebook, ebook_id)
    ch = db.get(EbookChapter, chapter_id)
    if not eb or not ch or ch.ebook_id != eb.id or eb.teacher_id != user.id:
        raise HTTPException(404, "Bab E-Book tidak ditemukan.")
    if body.title is not None:
        ch.title = body.title.strip()
    if body.content_json is not None:
        ch.content_json = body.content_json
    db.commit()
    db.refresh(ch)
    return {"id": ch.id, "title": ch.title, "content_json": ch.content_json}


@router.post("/ebooks/{ebook_id}/chapters/{chapter_id}/revise")
def revise_ebook_chapter(
    ebook_id: int,
    chapter_id: int,
    body: ChapterReviseIn,
    user: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
):
    eb = db.get(Ebook, ebook_id)
    ch = db.get(EbookChapter, chapter_id)
    if not eb or not ch or ch.ebook_id != eb.id or eb.teacher_id != user.id:
        raise HTTPException(404, "Bab E-Book tidak ditemukan.")
    try:
        result = revise_chapter_with_ai(
            db,
            ebook=eb,
            chapter=ch,
            instruction=body.instruction,
            target_section_index=body.target_section_index,
            user_id=user.id,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    if body.apply_immediately:
        ch.title = result["draft_title"]
        ch.content_json = result["draft_content_json"]
        db.commit()
        db.refresh(ch)
        result["applied"] = True
    else:
        result["applied"] = False
    return result


@router.post("/ebooks/{ebook_id}/upload-cover")
async def upload_ebook_cover(
    ebook_id: int,
    file: UploadFile = File(...),
    user: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
):
    eb = db.get(Ebook, ebook_id)
    if not eb or eb.teacher_id != user.id:
        raise HTTPException(404, "E-Book tidak ditemukan.")
    raw = await file.read()
    try:
        url = save_uploaded_ebook_image(raw, file.filename or "cover.png", prefix=f"cover_eb{eb.id}")
    except ValueError as exc:
        raise HTTPException(400, str(exc))
    eb.cover_image_url = url
    db.commit()
    db.refresh(eb)
    return {"id": eb.id, "cover_image_url": eb.cover_image_url}


@router.post("/ebooks/{ebook_id}/chapters/{chapter_id}/upload-image")
async def upload_chapter_image(
    ebook_id: int,
    chapter_id: int,
    file: UploadFile = File(...),
    section_index: Optional[int] = Form(None),
    user: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
):
    eb = db.get(Ebook, ebook_id)
    ch = db.get(EbookChapter, chapter_id)
    if not eb or not ch or ch.ebook_id != eb.id or eb.teacher_id != user.id:
        raise HTTPException(404, "Bab E-Book tidak ditemukan.")
    raw = await file.read()
    prefix = f"eb{eb.id}_ch{ch.chapter_number}" + (f"_s{section_index}" if section_index is not None else "")
    try:
        url = save_uploaded_ebook_image(raw, file.filename or "ilustrasi.png", prefix=prefix)
    except ValueError as exc:
        raise HTTPException(400, str(exc))

    if section_index is not None:
        content = dict(ch.content_json or {})
        sections = [dict(s) for s in (content.get("sections") or [])]
        if section_index < 0 or section_index >= len(sections):
            raise HTTPException(400, "Nomor sub-bab tidak ditemukan.")
        sections[section_index]["image_url"] = url
        sections[section_index]["image_ocr_status"] = "uploaded_by_teacher"
        content["sections"] = sections
        ch.content_json = content
    else:
        ch.hero_image_url = url
        ch.image_ocr_status = "uploaded_by_teacher"
    db.commit()
    db.refresh(ch)
    return {
        "id": ch.id,
        "hero_image_url": ch.hero_image_url,
        "content_json": ch.content_json,
        "image_url": url,
    }


@router.post("/ebooks/{ebook_id}/chapters/{chapter_id}/generate-section-image")
def generate_ebook_section_image(
    ebook_id: int,
    chapter_id: int,
    section_index: int = 0,
    user: User = Depends(require_roles("teacher")),
    db: Session = Depends(get_db),
):
    eb = db.get(Ebook, ebook_id)
    ch = db.get(EbookChapter, chapter_id)
    if not eb or not ch or ch.ebook_id != eb.id or eb.teacher_id != user.id:
        raise HTTPException(404, "Bab E-Book tidak ditemukan.")
    ch = generate_section_concept_image(db, chapter=ch, ebook=eb, section_index=section_index, user_id=user.id)
    return {"id": ch.id, "content_json": ch.content_json}


@router.post("/ebooks/{ebook_id}/generate-cover")
def generate_ebook_cover(ebook_id: int, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    eb = db.get(Ebook, ebook_id)
    if not eb or eb.teacher_id != user.id:
        raise HTTPException(404, "E-Book tidak ditemukan.")
    eb = generate_ebook_cover_image(db, ebook=eb, user_id=user.id)
    return {"id": eb.id, "cover_image_url": eb.cover_image_url}


@router.post("/ebooks/{ebook_id}/chapters/{chapter_id}/generate-image")
def generate_chapter_image(ebook_id: int, chapter_id: int, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    eb = db.get(Ebook, ebook_id)
    ch = db.get(EbookChapter, chapter_id)
    if not eb or not ch or ch.ebook_id != eb.id or eb.teacher_id != user.id:
        raise HTTPException(404, "Bab E-Book tidak ditemukan.")
    ch = generate_chapter_hero_image(db, chapter=ch, ebook=eb, user_id=user.id)
    return {"id": ch.id, "hero_image_url": ch.hero_image_url, "image_ocr_status": ch.image_ocr_status}


@router.post("/ebooks/{ebook_id}/export-drive")
def export_ebook_drive(ebook_id: int, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    eb = db.get(Ebook, ebook_id)
    if not eb or eb.teacher_id != user.id:
        raise HTTPException(404, "E-Book tidak ditemukan.")
    fid, link = save_ebook_to_teacher_drive(user, eb)
    eb.drive_file_id, eb.drive_web_link = fid, link
    db.commit()
    return {"drive_file_id": fid, "drive_web_link": link}


@router.post("/ebooks/{ebook_id}/chapters/{chapter_id}/progress")
def mark_chapter_read(ebook_id: int, chapter_id: int, body: ReadProgressIn, user: User = Depends(require_roles("student")), db: Session = Depends(get_db)):
    row = (
        db.query(StudentReadProgress)
        .filter(StudentReadProgress.student_id == user.id, StudentReadProgress.chapter_id == chapter_id)
        .first()
    )
    if row:
        if body.mini_quiz_score is not None:
            row.mini_quiz_score = body.mini_quiz_score
    else:
        db.add(
            StudentReadProgress(
                student_id=user.id,
                ebook_id=ebook_id,
                chapter_id=chapter_id,
                mini_quiz_score=body.mini_quiz_score,
            )
        )
    db.commit()
    return {"saved": True}


# ---------- Grounded RAG Chatbot (Umum OR Class-Focused) ----------
@router.get("/chat/history")
def chat_history(classroom_id: Optional[int] = None, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(ChatMessage).filter(ChatMessage.user_id == user.id)
    q = q.filter(ChatMessage.classroom_id == classroom_id) if classroom_id is not None else q.filter(ChatMessage.classroom_id.is_(None))
    msgs = q.order_by(ChatMessage.id.asc()).limit(40).all()
    return [
        {
            "id": m.id,
            "role": m.role,
            "content": m.content,
            "citations": m.citations_json,
            "cache_hit": m.cache_hit,
            "created_at": m.created_at.isoformat(),
        }
        for m in msgs
    ]


@router.post("/chat/ask")
def chat_ask(body: ChatAskIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = db.get(Classroom, body.classroom_id) if body.classroom_id is not None else None
    if body.classroom_id is not None and not c:
        raise HTTPException(404, "Kelas tidak ditemukan.")
    return ask_classroom_chatbot(db, classroom=c, user=user, question=body.question)


# ---------- Classroom LMS: Forum, Topics, Assignments, Quizzes, People, Gradebook ----------
@router.get("/classrooms/{cid}/announcements")
def list_announcements(cid: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(Announcement).filter(Announcement.classroom_id == cid).order_by(Announcement.id.desc()).all()
    out = []
    for a in rows:
        author = db.get(User, a.author_id)
        comments = db.query(AnnouncementComment).filter(AnnouncementComment.announcement_id == a.id).order_by(AnnouncementComment.id.asc()).all()
        out.append(
            {
                "id": a.id,
                "author_name": author.name if author else "Pengguna",
                "author_role": author.role if author else "teacher",
                "content": a.content,
                "created_at": a.created_at.isoformat(),
                "comments": [
                    {
                        "id": cm.id,
                        "author_name": (db.get(User, cm.author_id).name if db.get(User, cm.author_id) else "Pengguna"),
                        "content": cm.content,
                        "created_at": cm.created_at.isoformat(),
                    }
                    for cm in comments
                ],
            }
        )
    return out


@router.post("/classrooms/{cid}/announcements")
def create_announcement(cid: int, body: AnnouncementCreateIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not body.content.strip():
        raise HTTPException(400, "Isi pengumuman tidak boleh kosong.")
    a = Announcement(classroom_id=cid, author_id=user.id, content=body.content.strip())
    db.add(a)
    db.commit()
    db.refresh(a)
    return {"id": a.id, "content": a.content, "created_at": a.created_at.isoformat()}


@router.post("/announcements/{aid}/comments")
def add_comment(aid: int, body: AnnouncementCreateIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not db.get(Announcement, aid):
        raise HTTPException(404, "Pengumuman tidak ditemukan.")
    cm = AnnouncementComment(announcement_id=aid, author_id=user.id, content=body.content.strip())
    db.add(cm)
    db.commit()
    return {"id": cm.id, "author_name": user.name, "content": cm.content}


@router.get("/classrooms/{cid}/topics")
def list_topics(cid: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(Topic).filter(Topic.classroom_id == cid).order_by(Topic.position.asc(), Topic.id.asc()).all()
    return [{"id": t.id, "name": t.name, "position": t.position} for t in rows]


@router.post("/classrooms/{cid}/topics")
def create_topic(cid: int, body: TopicCreateIn, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    cnt = db.query(Topic).filter(Topic.classroom_id == cid).count()
    t = Topic(classroom_id=cid, name=body.name.strip(), position=cnt + 1)
    db.add(t)
    db.commit()
    db.refresh(t)
    return {"id": t.id, "name": t.name, "position": t.position}


@router.get("/classrooms/{cid}/assignments")
def list_assignments(cid: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(Assignment).filter(Assignment.classroom_id == cid).order_by(Assignment.id.desc()).all()
    out = []
    for a in rows:
        my_sub = (
            db.query(AssignmentSubmission)
            .filter(AssignmentSubmission.assignment_id == a.id, AssignmentSubmission.student_id == user.id)
            .first()
            if user.role == "student"
            else None
        )
        sub_count = db.query(AssignmentSubmission).filter(AssignmentSubmission.assignment_id == a.id).count()
        out.append(
            {
                "id": a.id,
                "classroom_id": a.classroom_id,
                "topic_id": a.topic_id,
                "title": a.title,
                "instructions": a.instructions,
                "due_at": a.due_at.isoformat() if a.due_at else None,
                "max_score": a.max_score,
                "submission_count": sub_count,
                "my_submission": (
                    {
                        "id": my_sub.id,
                        "answer_text": my_sub.answer_text,
                        "attachment_url": my_sub.attachment_url,
                        "attachment_name": my_sub.attachment_name,
                        "score": my_sub.score,
                        "feedback": my_sub.feedback,
                        "submitted_at": my_sub.submitted_at.isoformat(),
                    }
                    if my_sub
                    else None
                ),
                "created_at": a.created_at.isoformat(),
            }
        )
    return out


@router.post("/classrooms/{cid}/assignments")
def create_assignment(cid: int, body: AssignmentCreateIn, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    due = datetime.now(timezone.utc).replace(tzinfo=None) + timedelta(days=body.due_days) if body.due_days else None
    a = Assignment(
        classroom_id=cid,
        topic_id=body.topic_id,
        teacher_id=user.id,
        title=body.title.strip(),
        instructions=body.instructions.strip(),
        due_at=due,
        max_score=body.max_score,
    )
    db.add(a)
    db.commit()
    db.refresh(a)
    return {"id": a.id, "title": a.title, "due_at": a.due_at.isoformat() if a.due_at else None}


@router.post("/assignments/{aid}/submit")
async def submit_assignment(
    aid: int,
    answer_text: str = Form(""),
    file: Optional[UploadFile] = File(None),
    user: User = Depends(require_roles("student")),
    db: Session = Depends(get_db),
):
    a = db.get(Assignment, aid)
    if not a:
        raise HTTPException(404, "Tugas tidak ditemukan.")
    att_url, att_name = None, None
    if file and file.filename:
        sub_dir = Path(settings.UPLOAD_DIR) / "submissions"
        sub_dir.mkdir(parents=True, exist_ok=True)
        safe_name = f"sub_{aid}_{user.id}_{uuid.uuid4().hex[:6]}_{Path(file.filename).name}"
        (sub_dir / safe_name).write_bytes(await file.read())
        att_url = f"/uploads/submissions/{safe_name}"
        att_name = file.filename

    sub = db.query(AssignmentSubmission).filter(AssignmentSubmission.assignment_id == aid, AssignmentSubmission.student_id == user.id).first()
    if sub:
        sub.answer_text = answer_text
        if att_url:
            sub.attachment_url, sub.attachment_name = att_url, att_name
        sub.submitted_at = datetime.now(timezone.utc).replace(tzinfo=None)
    else:
        sub = AssignmentSubmission(
            assignment_id=aid,
            student_id=user.id,
            answer_text=answer_text,
            attachment_url=att_url,
            attachment_name=att_name,
        )
        db.add(sub)
    db.commit()
    db.refresh(sub)
    return {"id": sub.id, "submitted": True, "attachment_url": sub.attachment_url}


@router.get("/assignments/{aid}/submissions")
def list_submissions(aid: int, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    rows = db.query(AssignmentSubmission).filter(AssignmentSubmission.assignment_id == aid).order_by(AssignmentSubmission.id.desc()).all()
    return [
        {
            "id": s.id,
            "student_id": s.student_id,
            "student_name": (db.get(User, s.student_id).name if db.get(User, s.student_id) else "Siswa"),
            "answer_text": s.answer_text,
            "attachment_url": s.attachment_url,
            "attachment_name": s.attachment_name,
            "score": s.score,
            "feedback": s.feedback,
            "submitted_at": s.submitted_at.isoformat(),
        }
        for s in rows
    ]


@router.post("/submissions/{sid}/grade")
def grade_submission(sid: int, body: SubmissionGradeIn, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    sub = db.get(AssignmentSubmission, sid)
    if not sub:
        raise HTTPException(404, "Pengumpulan tugas tidak ditemukan.")
    sub.score = max(0.0, min(100.0, body.score))
    sub.feedback = body.feedback.strip()
    sub.graded_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()
    return {"id": sub.id, "score": sub.score, "feedback": sub.feedback}


@router.get("/classrooms/{cid}/quizzes")
def list_quizzes(cid: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(PracticeQuiz).filter(PracticeQuiz.classroom_id == cid).order_by(PracticeQuiz.id.desc()).all()
    out = []
    for q in rows:
        last_attempt = (
            db.query(PracticeQuizAttempt)
            .filter(PracticeQuizAttempt.quiz_id == q.id, PracticeQuizAttempt.student_id == user.id)
            .order_by(PracticeQuizAttempt.id.desc())
            .first()
            if user.role == "student"
            else None
        )
        out.append(
            {
                "id": q.id,
                "classroom_id": q.classroom_id,
                "topic_id": q.topic_id,
                "title": q.title,
                "description": q.description,
                "questions": q.questions_json,
                "last_score": last_attempt.score if last_attempt else None,
                "created_at": q.created_at.isoformat(),
            }
        )
    return out


@router.post("/classrooms/{cid}/quizzes")
def create_quiz(cid: int, body: QuizCreateIn, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    qs = body.questions_json
    if not qs:
        qs = generate_exam_questions_with_ai(
            db,
            classroom_id=cid,
            user_id=user.id,
            topic=body.topic_keyword or body.title,
            mcq_count=body.question_count,
            essay_count=0,
        )
    q = PracticeQuiz(
        classroom_id=cid,
        topic_id=body.topic_id,
        teacher_id=user.id,
        title=body.title.strip(),
        description=body.description.strip() or "Kuis latihan formatif (non-ujian) dengan pembahasan instan.",
        questions_json=qs,
    )
    db.add(q)
    db.commit()
    db.refresh(q)
    return {"id": q.id, "title": q.title, "question_count": len(qs)}


@router.post("/quizzes/{qid}/attempt")
def attempt_quiz(qid: int, body: QuizAttemptIn, user: User = Depends(require_roles("student")), db: Session = Depends(get_db)):
    q = db.get(PracticeQuiz, qid)
    if not q:
        raise HTTPException(404, "Kuis tidak ditemukan.")
    qs = q.questions_json or []
    correct = sum(1 for item in qs if body.answers.get(str(item.get("id"))) == int(item.get("correct_index", -1)))
    score = round((correct / max(len(qs), 1)) * 100.0, 1)
    att = PracticeQuizAttempt(quiz_id=qid, student_id=user.id, answers_json=body.answers, score=score)
    db.add(att)
    db.commit()
    return {"score": score, "correct": correct, "total": len(qs)}


@router.get("/classrooms/{cid}/people")
def classroom_people(cid: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = db.get(Classroom, cid)
    if not c:
        raise HTTPException(404, "Kelas tidak ditemukan.")
    teacher = db.get(User, c.teacher_id)
    enrolls = db.query(Enrollment).filter(Enrollment.classroom_id == cid).order_by(Enrollment.joined_at.asc()).all()
    students = []
    for e in enrolls:
        stu = db.get(User, e.student_id)
        if stu:
            students.append({"id": stu.id, "name": stu.name, "email": stu.email, "joined_at": e.joined_at.isoformat()})
    return {
        "class_code": c.class_code,
        "teacher": {"id": teacher.id, "name": teacher.name, "email": teacher.email} if teacher else None,
        "students": students,
    }


@router.get("/classrooms/{cid}/gradebook")
def classroom_gradebook(cid: int, user: User = Depends(require_roles("teacher", "principal")), db: Session = Depends(get_db)):
    enrolls = db.query(Enrollment).filter(Enrollment.classroom_id == cid).all()
    assignments = db.query(Assignment).filter(Assignment.classroom_id == cid).all()
    exams = db.query(Exam).filter(Exam.classroom_id == cid).all()
    rows = []
    for e in enrolls:
        stu = db.get(User, e.student_id)
        if not stu:
            continue
        a_scores = {}
        for a in assignments:
            sub = db.query(AssignmentSubmission).filter(AssignmentSubmission.assignment_id == a.id, AssignmentSubmission.student_id == stu.id).first()
            a_scores[a.title] = sub.score if sub else None
        e_scores = {}
        for ex in exams:
            sess = db.query(ExamSession).filter(ExamSession.exam_id == ex.id, ExamSession.student_id == stu.id).first()
            e_scores[ex.title] = {"score": sess.final_score, "violations": sess.violation_count} if sess else None
        rows.append({"student_id": stu.id, "student_name": stu.name, "assignments": a_scores, "exams": e_scores})
    return {"assignments": [a.title for a in assignments], "exams": [ex.title for ex in exams], "rows": rows}


@router.get("/student/upcoming")
def student_upcoming(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if user.role == "teacher":
        cids = [c.id for c in db.query(Classroom).filter(Classroom.teacher_id == user.id).all()]
    else:
        cids = [e.classroom_id for e in db.query(Enrollment).filter(Enrollment.student_id == user.id).all()]
    if not cids:
        return []
    items = []
    for a in db.query(Assignment).filter(Assignment.classroom_id.in_(cids)).order_by(Assignment.due_at.asc()).limit(8).all():
        cls = db.get(Classroom, a.classroom_id)
        sub = (
            db.query(AssignmentSubmission)
            .filter(AssignmentSubmission.assignment_id == a.id, AssignmentSubmission.student_id == user.id)
            .first()
            if user.role == "student"
            else None
        )
        items.append(
            {
                "kind": "assignment",
                "id": a.id,
                "classroom_id": a.classroom_id,
                "classroom_name": cls.name if cls else "Kelas",
                "title": a.title,
                "due_at": a.due_at.isoformat() if a.due_at else None,
                "completed": sub is not None,
            }
        )
    for ex in db.query(Exam).filter(Exam.classroom_id.in_(cids), Exam.is_active == True).limit(4).all():
        cls = db.get(Classroom, ex.classroom_id)
        items.append(
            {
                "kind": "exam",
                "id": ex.id,
                "classroom_id": ex.classroom_id,
                "classroom_name": cls.name if cls else "Kelas",
                "title": ex.title,
                "exam_code": ex.exam_code,
                "exam_url": f"{settings.EXAM_APP_URL}/?code={ex.exam_code}",
                "completed": False,
            }
        )
    return items


# ---------- Anti-Cheat Exam System (Main API + Subdomain Exam PWA) ----------
@router.get("/exams")
def list_exams(classroom_id: Optional[int] = None, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    q = db.query(Exam)
    if classroom_id:
        q = q.filter(Exam.classroom_id == classroom_id)
    elif user.role == "teacher":
        q = q.filter(Exam.teacher_id == user.id)
    rows = q.order_by(Exam.id.desc()).all()
    return [
        {
            "id": e.id,
            "classroom_id": e.classroom_id,
            "title": e.title,
            "exam_code": e.exam_code,
            "exam_url": f"{settings.EXAM_APP_URL}/?code={e.exam_code}",
            "duration_minutes": e.duration_minutes,
            "penalty_per_violation": e.penalty_per_violation,
            "max_violations_before_lock": e.max_violations_before_lock,
            "unlock_code": e.unlock_code if user.role == "teacher" else None,
            "question_count": len(e.questions_json or []),
            "questions_json": e.questions_json if user.role == "teacher" else None,
            "is_active": e.is_active,
        }
        for e in rows
    ]


@router.post("/exams")
def create_exam(body: ExamCreateIn, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    c = db.get(Classroom, body.classroom_id)
    if not c or c.teacher_id != user.id:
        raise HTTPException(404, "Kelas tidak ditemukan.")
    questions = body.questions_json
    if not questions:
        questions = generate_exam_questions_with_ai(
            db,
            classroom_id=c.id,
            user_id=user.id,
            topic=body.topic or body.title,
            mcq_count=body.auto_generate_mcq,
            essay_count=body.auto_generate_essay,
        )
    e = Exam(
        classroom_id=c.id,
        teacher_id=user.id,
        title=body.title.strip(),
        exam_code=make_exam_code(),
        duration_minutes=body.duration_minutes,
        penalty_per_violation=body.penalty_per_violation,
        max_violations_before_lock=body.max_violations_before_lock,
        shuffle_questions=body.shuffle_questions,
        unlock_code=body.unlock_code.strip() or "BUKA123",
        questions_json=questions,
    )
    db.add(e)
    db.commit()
    db.refresh(e)
    return {
        "id": e.id,
        "exam_code": e.exam_code,
        "exam_url": f"{settings.EXAM_APP_URL}/?code={e.exam_code}",
        "question_count": len(questions),
    }


@router.get("/exams/{exam_id}/proctor")
def exam_proctor_board(exam_id: int, user: User = Depends(require_roles("teacher", "principal")), db: Session = Depends(get_db)):
    e = db.get(Exam, exam_id)
    if not e:
        raise HTTPException(404, "Ujian tidak ditemukan.")
    sessions = db.query(ExamSession).filter(ExamSession.exam_id == e.id).order_by(ExamSession.id.desc()).all()
    items = []
    for s in sessions:
        settle_if_expired(db, exam=e, session=s)
        stu = db.get(User, s.student_id)
        viols = db.query(ExamViolation).filter(ExamViolation.session_id == s.id).order_by(ExamViolation.id.desc()).limit(10).all()
        items.append(
            {
                "session_id": s.id,
                "student_name": stu.name if stu else f"Siswa #{s.student_id}",
                "status": s.status,
                "violation_count": s.violation_count,
                "penalty_points": s.penalty_points,
                "raw_score": s.raw_score,
                "final_score": s.final_score,
                "violations": [{"event_type": v.event_type, "detail": v.detail, "at": v.created_at.isoformat()} for v in viols],
            }
        )
    return {"exam_id": e.id, "title": e.title, "exam_code": e.exam_code, "unlock_code": e.unlock_code, "sessions": items}


@router.post("/exam-runner/start")
def start_exam_session(body: ExamStartIn, db: Session = Depends(get_db)):
    """Subdomain Exam PWA entrypoint: joins an exam via exam_code + student email (token-based)."""
    exam = db.query(Exam).filter(Exam.exam_code == body.exam_code.strip().upper(), Exam.is_active == True).first()
    if not exam:
        raise HTTPException(404, "Kode ujian tidak ditemukan atau sudah ditutup.")

    email = (body.student_email or "siswa@sekolah.id").lower().strip()
    student = db.query(User).filter(User.email == email).first()
    if not student:
        student = User(
            name=(body.student_name or email.split("@")[0]).strip(),
            email=email,
            password_hash=hash_password("exam-guest-pass"),
            role="student",
        )
        db.add(student)
        db.flush()

    session = db.query(ExamSession).filter(ExamSession.exam_id == exam.id, ExamSession.student_id == student.id).first()
    if not session:
        session = ExamSession(
            exam_id=exam.id,
            student_id=student.id,
            session_token=secrets.token_urlsafe(24),
            status="IN_PROGRESS",
            answers_json={},
        )
        db.add(session)
        db.commit()
        db.refresh(session)
    else:
        settle_if_expired(db, exam=exam, session=session)

    deadline = session.started_at + timedelta(minutes=exam.duration_minutes)
    remaining_s = max(0, int((deadline - datetime.now(timezone.utc).replace(tzinfo=None)).total_seconds()))

    return {
        "session_token": session.session_token,
        "status": session.status,
        "exam_title": exam.title,
        "student_name": student.name,
        "duration_minutes": exam.duration_minutes,
        "remaining_seconds": remaining_s,
        "penalty_per_violation": exam.penalty_per_violation,
        "max_violations_before_lock": exam.max_violations_before_lock,
        "violation_count": session.violation_count,
        "penalty_points": session.penalty_points,
        "answers": session.answers_json,
        "raw_score": session.raw_score,
        "final_score": session.final_score,
        "questions": prepare_questions_for_session(exam, session),
    }


@router.post("/exam-runner/{session_token}/save")
def save_exam_answers(session_token: str, body: ExamSaveIn, db: Session = Depends(get_db)):
    session = db.query(ExamSession).filter(ExamSession.session_token == session_token).first()
    if not session:
        raise HTTPException(404, "Sesi ujian tidak ditemukan.")
    if session.status != "IN_PROGRESS":
        return {"saved": False, "status": session.status}
    session.answers_json = body.answers
    db.commit()
    return {"saved": True, "status": session.status}


@router.post("/exam-runner/{session_token}/violation")
def report_exam_violation(session_token: str, body: ExamViolationIn, db: Session = Depends(get_db)):
    session = db.query(ExamSession).filter(ExamSession.session_token == session_token).first()
    if not session:
        raise HTTPException(404, "Sesi ujian tidak ditemukan.")
    exam = db.get(Exam, session.exam_id)
    assert exam is not None
    return record_violation(db, exam=exam, session=session, event_type=body.event_type, detail=body.detail)


@router.post("/exam-runner/{session_token}/unlock")
def unlock_exam_session(session_token: str, body: ExamUnlockIn, db: Session = Depends(get_db)):
    session = db.query(ExamSession).filter(ExamSession.session_token == session_token).first()
    if not session:
        raise HTTPException(404, "Sesi ujian tidak ditemukan.")
    exam = db.get(Exam, session.exam_id)
    assert exam is not None
    if body.unlock_code.strip().upper() != exam.unlock_code.strip().upper():
        raise HTTPException(403, "Kode buka kunci dari guru salah.")
    if session.status == "LOCKED":
        session.status = "IN_PROGRESS"
        db.commit()
    return {"unlocked": True, "status": session.status}


@router.post("/exam-runner/{session_token}/submit")
def submit_exam_session(session_token: str, body: Optional[ExamSaveIn] = None, db: Session = Depends(get_db)):
    session = db.query(ExamSession).filter(ExamSession.session_token == session_token).first()
    if not session:
        raise HTTPException(404, "Sesi ujian tidak ditemukan.")
    exam = db.get(Exam, session.exam_id)
    assert exam is not None
    if body and body.answers:
        session.answers_json = body.answers
    session = grade_and_submit_session(db, exam=exam, session=session)
    return {
        "status": session.status,
        "raw_score": session.raw_score,
        "penalty_points": session.penalty_points,
        "final_score": session.final_score,
        "violation_count": session.violation_count,
    }


# ---------- Parent & Principal Portals + AI Token Usage ----------
@router.get("/portal/parent")
def parent_dashboard(user: User = Depends(require_roles("parent")), db: Session = Depends(get_db)):
    links = db.query(ParentStudentLink).filter(ParentStudentLink.parent_id == user.id).all()
    children = []
    for lk in links:
        stu = db.get(User, lk.student_id)
        if not stu:
            continue
        read_count = db.query(StudentReadProgress).filter(StudentReadProgress.student_id == stu.id).count()
        sessions = db.query(ExamSession).filter(ExamSession.student_id == stu.id).all()
        exam_rows = []
        for s in sessions:
            ex = db.get(Exam, s.exam_id)
            exam_rows.append(
                {
                    "exam_title": ex.title if ex else "Ujian",
                    "status": s.status,
                    "final_score": s.final_score,
                    "violation_count": s.violation_count,
                    "penalty_points": s.penalty_points,
                }
            )
        children.append(
            {
                "student_id": stu.id,
                "student_name": stu.name,
                "chapters_completed": read_count,
                "exams": exam_rows,
            }
        )
    return {"parent": user.name, "children": children}


@router.get("/portal/principal")
def principal_dashboard(user: User = Depends(require_roles("principal")), db: Session = Depends(get_db)):
    teachers = db.query(User).filter(User.role == "teacher").all()
    teacher_stats = []
    for t in teachers:
        classes = db.query(Classroom).filter(Classroom.teacher_id == t.id).count()
        plans = db.query(LessonPlan).filter(LessonPlan.teacher_id == t.id).count()
        ebooks = db.query(Ebook).filter(Ebook.teacher_id == t.id).count()
        exams = db.query(Exam).filter(Exam.teacher_id == t.id).count()
        teacher_stats.append(
            {
                "teacher_id": t.id,
                "name": t.name,
                "drive_connected": t.drive_connected,
                "classrooms": classes,
                "lesson_plans": plans,
                "ebooks": ebooks,
                "exams": exams,
            }
        )

    avg_score = db.query(func.avg(ExamSession.final_score)).filter(ExamSession.final_score != None).scalar()
    total_students = db.query(User).filter(User.role == "student").count()
    return {
        "school_name": user.school_name,
        "summary": {
            "total_teachers": len(teachers),
            "total_students": total_students,
            "total_lesson_plans": db.query(LessonPlan).count(),
            "total_ebooks": db.query(Ebook).count(),
            "total_exams": db.query(Exam).count(),
            "avg_exam_score": round(float(avg_score), 1) if avg_score is not None else None,
        },
        "teachers": teacher_stats,
    }


@router.put("/quizzes/{quiz_id}/questions")
def update_quiz_questions(quiz_id: int, body: QuestionsUpdateIn, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    q = db.get(PracticeQuiz, quiz_id)
    if not q or q.teacher_id != user.id:
        raise HTTPException(404, "Kuis tidak ditemukan.")
    q.questions_json = body.questions_json
    db.commit()
    return {"id": q.id, "question_count": len(body.questions_json)}


@router.put("/exams/{exam_id}/questions")
def update_exam_questions(exam_id: int, body: QuestionsUpdateIn, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    e = db.get(Exam, exam_id)
    if not e or e.teacher_id != user.id:
        raise HTTPException(404, "Ujian tidak ditemukan.")
    e.questions_json = body.questions_json
    db.commit()
    return {"id": e.id, "question_count": len(body.questions_json)}


# ---------- Teacher Dashboard Statistics & Context-Aware AI Agent ----------
@router.get("/teacher/dashboard")
def teacher_dashboard(user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    return build_teacher_dashboard_stats(db, user)


@router.get("/teacher/agent/history")
def teacher_agent_history(user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    rows = (
        db.query(TeacherAgentMessage)
        .filter(TeacherAgentMessage.teacher_id == user.id)
        .order_by(TeacherAgentMessage.id.asc())
        .limit(40)
        .all()
    )
    return [
        {
            "id": m.id,
            "role": m.role,
            "content": m.content,
            "classroom_id": m.classroom_id,
            "suggested_action": m.suggested_action_json,
            "created_at": m.created_at.isoformat(),
        }
        for m in rows
    ]


@router.post("/teacher/agent/ask")
def teacher_agent_ask(body: TeacherAgentAskIn, user: User = Depends(require_roles("teacher")), db: Session = Depends(get_db)):
    return ask_teacher_agent(db, teacher=user, message=body.message, classroom_id=body.classroom_id)


@router.get("/ai/status")
def ai_pool_and_token_status(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    total_prompt = db.query(func.coalesce(func.sum(AiUsageLog.prompt_tokens), 0)).scalar() or 0
    total_output = db.query(func.coalesce(func.sum(AiUsageLog.output_tokens), 0)).scalar() or 0
    cache_hits = db.query(AiUsageLog).filter(AiUsageLog.cache_hit == True).count()
    total_calls = db.query(AiUsageLog).count()
    cached_entries = db.query(RagResponseCache).count()
    return {
        "pool": gemini_pool.status_summary(),
        "image_gen_configured": bool((settings.IMAGE_GEN_API_KEY or "").strip()),
        "tokens": {
            "prompt_tokens": int(total_prompt),
            "output_tokens": int(total_output),
            "total_tokens": int(total_prompt + total_output),
            "cache_hits": cache_hits,
            "total_calls": total_calls,
            "cache_hit_rate_pct": round((cache_hits / total_calls) * 100, 1) if total_calls else 0.0,
            "cached_qa_entries": cached_entries,
        },
    }

"""SQLAlchemy ORM models for Guru Digital (Project RPS)."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[str] = mapped_column(String(180), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(30), default="teacher", index=True)  # teacher, student, parent, principal
    school_name: Mapped[str] = mapped_column(String(180), default="SMA Negeri 1 Nusantara")
    drive_connected: Mapped[bool] = mapped_column(Boolean, default=False)
    drive_email: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    subscription_plan: Mapped[str] = mapped_column(String(40), default="guru_pro")
    subscription_expires_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class ParentStudentLink(Base):
    __tablename__ = "parent_student_links"
    __table_args__ = (UniqueConstraint("parent_id", "student_id", name="uq_parent_student"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    parent_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Classroom(Base):
    __tablename__ = "classrooms"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    subject: Mapped[str] = mapped_column(String(120), nullable=False)
    level: Mapped[str] = mapped_column(String(40), default="SMA")  # SMA, SMK, PT
    grade_phase: Mapped[str] = mapped_column(String(60), default="Fase E / Kelas X")
    class_code: Mapped[str] = mapped_column(String(16), unique=True, index=True)
    banner_color: Mapped[str] = mapped_column(String(24), default="teal")
    chatbot_active_until: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Enrollment(Base):
    __tablename__ = "enrollments"
    __table_args__ = (UniqueConstraint("classroom_id", "student_id", name="uq_enrollment"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    classroom_id: Mapped[int] = mapped_column(ForeignKey("classrooms.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    joined_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class LessonPlan(Base):
    """Stores both Kurikulum Merdeka Modul Ajar (SMA/SMK) and SN-Dikti RPS (PT)."""
    __tablename__ = "lesson_plans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    classroom_id: Mapped[int] = mapped_column(ForeignKey("classrooms.id"), index=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    plan_type: Mapped[str] = mapped_column(String(40), default="modul_ajar_sma_smk")  # modul_ajar_sma_smk | rps_pt
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    topic: Mapped[str] = mapped_column(String(220), nullable=False)
    meetings_count: Mapped[int] = mapped_column(Integer, default=4)
    content_json: Mapped[dict] = mapped_column(JSON, default=dict)
    is_template: Mapped[bool] = mapped_column(Boolean, default=False)
    is_published: Mapped[bool] = mapped_column(Boolean, default=False)
    drive_file_id: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    drive_web_link: Mapped[Optional[str]] = mapped_column(String(400), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow, onupdate=utcnow)


class SourceDocument(Base):
    __tablename__ = "source_documents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    classroom_id: Mapped[int] = mapped_column(ForeignKey("classrooms.id"), index=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    filename: Mapped[str] = mapped_column(String(260), nullable=False)
    author_citation: Mapped[str] = mapped_column(String(260), default="Materi Guru")
    page_count: Mapped[int] = mapped_column(Integer, default=1)
    chunk_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class VectorChunk(Base):
    """Stores page-indexed chunks with 768-dim embeddings (portable SQLite -> pgvector)."""
    __tablename__ = "vector_chunks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    classroom_id: Mapped[int] = mapped_column(ForeignKey("classrooms.id"), index=True)
    document_id: Mapped[int] = mapped_column(ForeignKey("source_documents.id"), index=True)
    doc_title: Mapped[str] = mapped_column(String(220), nullable=False)
    page_number: Mapped[int] = mapped_column(Integer, default=1)
    chunk_index: Mapped[int] = mapped_column(Integer, default=0)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[list] = mapped_column(JSON, default=list)


class Ebook(Base):
    __tablename__ = "ebooks"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    classroom_id: Mapped[int] = mapped_column(ForeignKey("classrooms.id"), index=True)
    lesson_plan_id: Mapped[Optional[int]] = mapped_column(ForeignKey("lesson_plans.id"), nullable=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    subtitle: Mapped[str] = mapped_column(String(300), default="")
    # 3 distinct textbook design styles: kurikulum_merdeka | akademik_klasik | modul_smk_tech
    book_style: Mapped[str] = mapped_column(String(40), default="kurikulum_merdeka")
    cover_accent: Mapped[str] = mapped_column(String(30), default="teal")
    cover_image_url: Mapped[Optional[str]] = mapped_column(String(400), nullable=True)
    outline_json: Mapped[list] = mapped_column(JSON, default=list)
    bibliography_json: Mapped[list] = mapped_column(JSON, default=list)
    is_published: Mapped[bool] = mapped_column(Boolean, default=False)
    drive_file_id: Mapped[Optional[str]] = mapped_column(String(180), nullable=True)
    drive_web_link: Mapped[Optional[str]] = mapped_column(String(400), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    chapters: Mapped[list["EbookChapter"]] = relationship(
        back_populates="ebook", cascade="all, delete-orphan", order_by="EbookChapter.chapter_number"
    )


class EbookChapter(Base):
    __tablename__ = "ebook_chapters"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    ebook_id: Mapped[int] = mapped_column(ForeignKey("ebooks.id"), index=True)
    chapter_number: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(String(240), nullable=False)
    # Rich Kurikulum Merdeka textbook structure:
    # learning_objectives, apersepsi, concept_map_mermaid, sections[], did_you_know, case_study,
    # activity_lkpd, summary, mini_quiz[], glossary[], citations[]
    content_json: Mapped[dict] = mapped_column(JSON, default=dict)
    rolling_summary: Mapped[str] = mapped_column(Text, default="")
    hero_image_url: Mapped[Optional[str]] = mapped_column(String(400), nullable=True)
    image_ocr_status: Mapped[str] = mapped_column(String(40), default="not_generated")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

    ebook: Mapped["Ebook"] = relationship(back_populates="chapters")


class StudentReadProgress(Base):
    __tablename__ = "student_read_progress"
    __table_args__ = (UniqueConstraint("student_id", "chapter_id", name="uq_read_progress"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    ebook_id: Mapped[int] = mapped_column(ForeignKey("ebooks.id"), index=True)
    chapter_id: Mapped[int] = mapped_column(ForeignKey("ebook_chapters.id"), index=True)
    mini_quiz_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    completed_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class RagResponseCache(Base):
    """Semantic + exact response cache to serve repeated student questions at 0 tokens."""
    __tablename__ = "rag_response_cache"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    classroom_id: Mapped[Optional[int]] = mapped_column(ForeignKey("classrooms.id"), nullable=True, index=True)
    question_norm: Mapped[str] = mapped_column(String(500), index=True)
    question_embedding: Mapped[list] = mapped_column(JSON, default=list)
    answer: Mapped[str] = mapped_column(Text, nullable=False)
    citations_json: Mapped[list] = mapped_column(JSON, default=list)
    hit_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    classroom_id: Mapped[Optional[int]] = mapped_column(ForeignKey("classrooms.id"), nullable=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    role: Mapped[str] = mapped_column(String(20), nullable=False)  # user | assistant
    content: Mapped[str] = mapped_column(Text, nullable=False)
    citations_json: Mapped[list] = mapped_column(JSON, default=list)
    cache_hit: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Announcement(Base):
    __tablename__ = "announcements"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    classroom_id: Mapped[int] = mapped_column(ForeignKey("classrooms.id"), index=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class AnnouncementComment(Base):
    __tablename__ = "announcement_comments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    announcement_id: Mapped[int] = mapped_column(ForeignKey("announcements.id"), index=True)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Topic(Base):
    __tablename__ = "topics"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    classroom_id: Mapped[int] = mapped_column(ForeignKey("classrooms.id"), index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    position: Mapped[int] = mapped_column(Integer, default=0)


class Assignment(Base):
    __tablename__ = "assignments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    classroom_id: Mapped[int] = mapped_column(ForeignKey("classrooms.id"), index=True)
    topic_id: Mapped[Optional[int]] = mapped_column(ForeignKey("topics.id"), nullable=True, index=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    instructions: Mapped[str] = mapped_column(Text, default="")
    due_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    max_score: Mapped[float] = mapped_column(Float, default=100.0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class AssignmentSubmission(Base):
    __tablename__ = "assignment_submissions"
    __table_args__ = (UniqueConstraint("assignment_id", "student_id", name="uq_assignment_student"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    assignment_id: Mapped[int] = mapped_column(ForeignKey("assignments.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    answer_text: Mapped[str] = mapped_column(Text, default="")
    attachment_url: Mapped[Optional[str]] = mapped_column(String(400), nullable=True)
    attachment_name: Mapped[Optional[str]] = mapped_column(String(240), nullable=True)
    score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    feedback: Mapped[str] = mapped_column(Text, default="")
    submitted_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    graded_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)


class PracticeQuiz(Base):
    """Formative practice quiz inside Main PWA (non-exam, relaxed with instant explanations)."""
    __tablename__ = "practice_quizzes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    classroom_id: Mapped[int] = mapped_column(ForeignKey("classrooms.id"), index=True)
    topic_id: Mapped[Optional[int]] = mapped_column(ForeignKey("topics.id"), nullable=True, index=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="")
    questions_json: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class PracticeQuizAttempt(Base):
    __tablename__ = "practice_quiz_attempts"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    quiz_id: Mapped[int] = mapped_column(ForeignKey("practice_quizzes.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    answers_json: Mapped[dict] = mapped_column(JSON, default=dict)
    score: Mapped[float] = mapped_column(Float, default=0.0)
    submitted_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Exam(Base):
    __tablename__ = "exams"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    classroom_id: Mapped[int] = mapped_column(ForeignKey("classrooms.id"), index=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    exam_code: Mapped[str] = mapped_column(String(20), unique=True, index=True)
    duration_minutes: Mapped[int] = mapped_column(Integer, default=45)
    penalty_per_violation: Mapped[float] = mapped_column(Float, default=5.0)
    max_violations_before_lock: Mapped[int] = mapped_column(Integer, default=3)
    shuffle_questions: Mapped[bool] = mapped_column(Boolean, default=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    unlock_code: Mapped[str] = mapped_column(String(16), default="BUKA123")
    questions_json: Mapped[list] = mapped_column(JSON, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class ExamSession(Base):
    __tablename__ = "exam_sessions"
    __table_args__ = (UniqueConstraint("exam_id", "student_id", name="uq_exam_student"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    exam_id: Mapped[int] = mapped_column(ForeignKey("exams.id"), index=True)
    student_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    session_token: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    status: Mapped[str] = mapped_column(String(24), default="IN_PROGRESS")  # IN_PROGRESS | LOCKED | SUBMITTED | GRADED
    answers_json: Mapped[dict] = mapped_column(JSON, default=dict)
    violation_count: Mapped[int] = mapped_column(Integer, default=0)
    penalty_points: Mapped[float] = mapped_column(Float, default=0.0)
    raw_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    final_score: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    started_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    submitted_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)


class ExamViolation(Base):
    __tablename__ = "exam_violations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    session_id: Mapped[int] = mapped_column(ForeignKey("exam_sessions.id"), index=True)
    event_type: Mapped[str] = mapped_column(String(40), nullable=False)  # TAB_SWITCH, FULLSCREEN_EXIT, SPLIT_SCREEN, COPY_ATTEMPT
    detail: Mapped[str] = mapped_column(String(260), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class AiUsageLog(Base):
    """Tracks every Gemini call's token count and key slot (1..5) for cost visibility."""
    __tablename__ = "ai_usage_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    classroom_id: Mapped[Optional[int]] = mapped_column(ForeignKey("classrooms.id"), nullable=True, index=True)
    feature: Mapped[str] = mapped_column(String(60), nullable=False)
    model: Mapped[str] = mapped_column(String(80), nullable=False)
    key_slot: Mapped[int] = mapped_column(Integer, default=0)  # 0 = cache hit / fallback
    prompt_tokens: Mapped[int] = mapped_column(Integer, default=0)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0)
    cache_hit: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class TeacherAgentMessage(Base):
    """Stores Teacher AI Co-Pilot Agent conversation separately from Student AI Tutor."""
    __tablename__ = "teacher_agent_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    teacher_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    classroom_id: Mapped[Optional[int]] = mapped_column(ForeignKey("classrooms.id"), nullable=True, index=True)
    role: Mapped[str] = mapped_column(String(20), nullable=False)  # user | assistant
    content: Mapped[str] = mapped_column(Text, nullable=False)
    suggested_action_json: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)

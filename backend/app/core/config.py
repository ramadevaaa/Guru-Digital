"""Application configuration loaded from backend/.env."""
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Guru Digital"
    APP_ENV: str = "development"
    JWT_SECRET: str = "dev-secret-change-in-production-32chars"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60 * 24 * 7

    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'data' / 'guru_digital.db').as_posix()}"
    UPLOAD_DIR: str = str(BASE_DIR / "uploads")
    EXAM_APP_URL: str = "http://localhost:5174"
    WEB_APP_URL: str = "http://localhost:5173"

    # 5-Key Free Gemini Pool
    GEMINI_API_KEY: str = ""
    GEMINI_API_KEY_2: str = ""
    GEMINI_API_KEY_3: str = ""
    GEMINI_API_KEY_4: str = ""
    GEMINI_API_KEY_5: str = ""
    # Optional dedicated billed key ONLY for AI image generation (Gemini Free Tier has limit: 0 for image models)
    IMAGE_GEN_API_KEY: str = ""

    # 3-Tier Token-Saving Model Routing
    AI_MODEL_LITE: str = "gemini-2.5-flash-lite"
    AI_MODEL_STANDARD: str = "gemini-2.5-flash"
    AI_EMBED_MODEL: str = "gemini-embedding-001"
    AI_EMBED_DIM: int = 768
    AI_IMAGE_MODEL: str = "gemini-2.5-flash-image"

    # Token Economy Guardrails
    DAILY_STUDENT_CHAT_LIMIT: int = 25
    RAG_CACHE_SIMILARITY_THRESHOLD: float = 0.94

    # Optional Google Drive OAuth
    GOOGLE_CLIENT_ID: str = ""
    GOOGLE_CLIENT_SECRET: str = ""
    GOOGLE_REDIRECT_URI: str = "http://localhost:8000/api/v1/drive/callback"


settings = Settings()
Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
(BASE_DIR / "data").mkdir(parents=True, exist_ok=True)

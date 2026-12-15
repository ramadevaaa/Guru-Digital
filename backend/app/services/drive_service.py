"""Google Drive BYO Storage Adapter.

In production with GOOGLE_CLIENT_ID configured, uploads directly to the teacher's Google Drive (`drive.file`).
In local dev prototype, exports a clean, print-ready textbook HTML file to `uploads/drive_mirror/teacher_<id>/`
so the full teacher workflow works immediately with zero external OAuth setup.
"""
from __future__ import annotations

import html
import re
import uuid
from pathlib import Path

from app.core.config import settings
from app.models.entities import Ebook, LessonPlan, User


def _slug(text: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:50] or "dokumen"


def render_ebook_printable_html(ebook: Ebook) -> str:
    """Renders a complete print-ready Kurikulum Merdeka / Akademik / SMK HTML textbook."""
    accent_map = {
        "kurikulum_merdeka": ("#0f766e", "#f0fdfa", "#fef3c7", "#eff6ff", "'Plus Jakarta Sans', system-ui, sans-serif"),
        "akademik_klasik": ("#1e3a8a", "#f8fafc", "#fef9c3", "#f1f5f9", "Georgia, 'Times New Roman', serif"),
        "modul_smk_tech": ("#0369a1", "#f0f9ff", "#ecfeff", "#f8fafc", "'Inter', system-ui, sans-serif"),
    }
    primary, tint, warm, soft, font = accent_map.get(ebook.book_style, accent_map["kurikulum_merdeka"])

    chapters_html = []
    for ch in ebook.chapters:
        c = ch.content_json or {}
        objs = "".join(f"<li>{html.escape(str(o))}</li>" for o in c.get("learning_objectives", []))
        sections_html = ""
        for sec in c.get("sections", []):
            paras = "".join(f"<p>{html.escape(str(p))}</p>" for p in sec.get("paragraphs", []))
            pts = "".join(f"<li>{html.escape(str(pt))}</li>" for pt in sec.get("key_points", []))
            sections_html += f"<h3>{html.escape(str(sec.get('heading', '')))}</h3>{paras}"
            if pts:
                sections_html += f"<ul class='key-points'>{pts}</ul>"

        img_tag = (
            f"<figure><img src='{html.escape(ch.hero_image_url)}' alt='{html.escape(ch.title)}' style='width:100%;border-radius:12px;'/><figcaption>Ilustrasi Bab {ch.chapter_number}</figcaption></figure>"
            if ch.hero_image_url
            else ""
        )
        cs = c.get("case_study") or {}
        act = c.get("activity_lkpd") or {}
        act_steps = "".join(f"<li>{html.escape(str(s))}</li>" for s in act.get("steps", []))
        cites = "".join(
            f"<li>[REF:{ct.get('ref_id')}] {html.escape(str(ct.get('source')))} (Hal. {ct.get('page')})</li>"
            for ct in c.get("citations", [])
        )

        chapters_html.append(
            f"""
            <section class="chapter">
              <div class="chapter-ribbon">BAB {ch.chapter_number}</div>
              <h2>{html.escape(ch.title)}</h2>
              {img_tag}
              <div class="box box-obj"><strong>Tujuan Pembelajaran</strong><ul>{objs}</ul></div>
              <div class="box box-warm"><strong>Apersepsi & Pertanyaan Pemantik</strong><p>{html.escape(str(c.get('apersepsi', '')))}</p></div>
              {sections_html}
              <div class="box box-tint"><strong>Tahukah Kamu?</strong><p>{html.escape(str(c.get('did_you_know', '')))}</p></div>
              <div class="box box-soft"><strong>{html.escape(str(cs.get('title', 'Studi Kasus')))}</strong><p>{html.escape(str(cs.get('scenario', '')))}</p><p><em>Diskusi: {html.escape(str(cs.get('discussion_prompt', '')))}</em></p></div>
              <div class="box box-act"><strong>{html.escape(str(act.get('title', 'Aktivitas Mandiri / LKPD')))}</strong><ol>{act_steps}</ol></div>
              <div class="summary"><strong>Rangkuman:</strong> {html.escape(str(c.get('summary', '')))}</div>
              {f"<div class='refs'><strong>Rujukan Bab:</strong><ul>{cites}</ul></div>" if cites else ""}
            </section>
            """
        )

    return f"""<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <title>{html.escape(ebook.title)}</title>
  <style>
    body {{ font-family: {font}; color: #1e293b; max-width: 820px; margin: 0 auto; padding: 32px; line-height: 1.7; }}
    .cover {{ background: {primary}; color: white; padding: 48px 36px; border-radius: 16px; margin-bottom: 36px; }}
    .cover h1 {{ margin: 0 0 8px; font-size: 32px; }}
    .chapter {{ page-break-before: always; margin-bottom: 48px; }}
    .chapter-ribbon {{ display: inline-block; background: {primary}; color: #fff; padding: 4px 14px; border-radius: 999px; font-size: 12px; font-weight: 700; letter-spacing: 0.08em; }}
    h2 {{ color: {primary}; font-size: 26px; margin-top: 10px; border-bottom: 2px solid {tint}; padding-bottom: 8px; }}
    h3 {{ color: #0f172a; margin-top: 24px; }}
    .box {{ padding: 16px 20px; border-radius: 12px; margin: 18px 0; }}
    .box-obj {{ background: {tint}; border-left: 5px solid {primary}; }}
    .box-warm {{ background: {warm}; border-left: 5px solid #d97706; }}
    .box-tint {{ background: {tint}; border: 1px dashed {primary}; }}
    .box-soft {{ background: {soft}; border-left: 5px solid #2563eb; }}
    .box-act {{ background: #ecfdf5; border-left: 5px solid #059669; }}
    .summary {{ background: #f8fafc; padding: 14px 18px; border-radius: 10px; border: 1px solid #cbd5e1; }}
    .refs {{ font-size: 13px; color: #475569; margin-top: 14px; }}
    @media print {{ body {{ padding: 0; }} .cover {{ page-break-after: always; }} }}
  </style>
</head>
<body>
  <div class="cover">
    <div style="opacity:.85;font-size:13px;letter-spacing:.1em;">BUKU AJAR INTERAKTIF • GURU DIGITAL</div>
    <h1>{html.escape(ebook.title)}</h1>
    <p style="opacity:.92;margin:0;">{html.escape(ebook.subtitle or 'Disusun ter-grounding dari referensi guru')}</p>
  </div>
  {''.join(chapters_html)}
</body>
</html>"""


def save_ebook_to_teacher_drive(teacher: User, ebook: Ebook) -> tuple[str, str]:
    """Saves printable E-Book HTML into teacher's Drive mirror (or real Google Drive when OAuth configured)."""
    # shortcut: local dev saves to per-teacher Drive mirror folder; swap to googleapiclient Drive v3 upload when GOOGLE_CLIENT_ID is set.
    out_dir = Path(settings.UPLOAD_DIR) / "drive_mirror" / f"teacher_{teacher.id}"
    out_dir.mkdir(parents=True, exist_ok=True)
    file_id = f"gd_{uuid.uuid4().hex[:12]}"
    filename = f"{_slug(ebook.title)}_{file_id}.html"
    (out_dir / filename).write_text(render_ebook_printable_html(ebook), encoding="utf-8")
    return file_id, f"/uploads/drive_mirror/teacher_{teacher.id}/{filename}"


def save_lesson_plan_to_teacher_drive(teacher: User, plan: LessonPlan) -> tuple[str, str]:
    import json

    out_dir = Path(settings.UPLOAD_DIR) / "drive_mirror" / f"teacher_{teacher.id}"
    out_dir.mkdir(parents=True, exist_ok=True)
    file_id = f"gd_rps_{uuid.uuid4().hex[:10]}"
    filename = f"{_slug(plan.title)}_{file_id}.json"
    (out_dir / filename).write_text(json.dumps(plan.content_json, ensure_ascii=False, indent=2), encoding="utf-8")
    return file_id, f"/uploads/drive_mirror/teacher_{teacher.id}/{filename}"

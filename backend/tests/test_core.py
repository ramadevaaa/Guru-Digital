"""Automated verification suite for 5-Key Gemini Pool, Token-Saving RAG Cache, Curriculum, E-Book, and Anti-Cheat Exam."""
from __future__ import annotations

import os
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient

# Force in-memory SQLite before importing app
os.environ["DATABASE_URL"] = "sqlite:///:memory:"

from app.core.gemini_pool import GeminiKeyPool
from app.main import app


class FakeQuotaError(Exception):
    code = 429


def test_gemini_5key_rotation_and_429_failover(monkeypatch):
    """Verifies round-robin across 5 keys, 429 cooldown failover, and zero key leakage."""
    monkeypatch.setenv("GEMINI_API_KEY", "AIza_FAKE_KEY_ONE_111111")
    monkeypatch.setenv("GEMINI_API_KEY_2", "AIza_FAKE_KEY_TWO_222222")
    monkeypatch.setenv("GEMINI_API_KEY_3", "AIza_FAKE_KEY_THREE_333333")
    monkeypatch.setenv("GEMINI_API_KEY_4", "AIza_FAKE_KEY_FOUR_444444")
    monkeypatch.setenv("GEMINI_API_KEY_5", "AIza_FAKE_KEY_FIVE_555555")

    now = [100.0]
    pool = GeminiKeyPool(sleep_fn=lambda _: None, time_fn=lambda: now[0])
    pool._make_client = lambda k: f"client:{k[-6:]}"  # type: ignore[method-assign]

    assert len(pool.configured_slots()) == 5

    # Simulate keys 1..4 returning 429 -> must fail over cleanly to slot 5
    def call_fail_first_four(client):
        if not client.endswith("555555"):
            raise FakeQuotaError("RESOURCE_EXHAUSTED")
        return "ok-from-slot-5"

    res, slot = pool.execute(call_fail_first_four)
    assert res == "ok-from-slot-5"
    assert slot == 5

    # Status summary must never expose raw key values
    summary = pool.status_summary()
    assert summary["configured_keys"] == 5
    assert "AIza_FAKE" not in str(summary)
    cooldown_slots = [s["slot"] for s in summary["slots"] if s["status"] == "cooldown"]
    assert set(cooldown_slots) == {1, 2, 3, 4}


def test_end_to_end_demo_flow_and_token_cache(monkeypatch):
    """Tests login, Modul Ajar, E-Book Kurikulum reader, 0-token RAG cache hit, Anti-Cheat Exam & Portals."""
    # Disable real network calls during unit tests so tests are fast & spend 0 real tokens
    monkeypatch.setattr("app.services.chatbot_service.gemini_pool.execute", MagicMock(side_effect=RuntimeError("offline-test")))
    monkeypatch.setattr("app.services.rag_service.gemini_pool.execute", MagicMock(side_effect=RuntimeError("offline-test")))

    with TestClient(app) as client:
        # 1. Login as seeded teacher
        r = client.post("/api/v1/auth/login", json={"email": "guru@sekolah.id", "password": "demo1234"})
        assert r.status_code == 200
        teacher_headers = {"Authorization": f"Bearer {r.json()['access_token']}"}

        # 2. Check seeded classroom, lesson plan, ebook
        classes = client.get("/api/v1/classrooms", headers=teacher_headers).json()
        assert len(classes) >= 1
        cid = classes[0]["id"]

        ebooks = client.get(f"/api/v1/ebooks?classroom_id={cid}", headers=teacher_headers).json()
        assert len(ebooks) >= 1
        ebook_id = ebooks[0]["id"]

        detail = client.get(f"/api/v1/ebooks/{ebook_id}", headers=teacher_headers).json()
        assert detail["book_style"] == "kurikulum_merdeka"
        assert len(detail["chapters"]) == 2
        assert "concept_map_mermaid" in detail["chapters"][0]["content_json"]

        # Switch book style
        sr = client.patch(f"/api/v1/ebooks/{ebook_id}/style", json={"book_style": "modul_smk_tech"}, headers=teacher_headers)
        assert sr.status_code == 200 and sr.json()["book_style"] == "modul_smk_tech"

        # Export E-Book to teacher Drive mirror
        dr = client.post(f"/api/v1/ebooks/{ebook_id}/export-drive", headers=teacher_headers)
        assert dr.status_code == 200 and dr.json()["drive_web_link"].endswith(".html")

        # 3. Student RAG Chatbot -> 2nd identical question MUST hit 0-token cache
        rs = client.post("/api/v1/auth/login", json={"email": "siswa@sekolah.id", "password": "demo1234"})
        student_headers = {"Authorization": f"Bearer {rs.json()['access_token']}"}

        q1 = client.post("/api/v1/chat/ask", json={"classroom_id": cid, "question": "Apa perbedaan DDL dan DML pada SQL?"}, headers=student_headers)
        assert q1.status_code == 200
        assert q1.json()["cache_hit"] is False

        q2 = client.post("/api/v1/chat/ask", json={"classroom_id": cid, "question": "Apa perbedaan DDL dan DML pada SQL?"}, headers=student_headers)
        assert q2.status_code == 200
        assert q2.json()["cache_hit"] is True
        assert q2.json()["tokens_used"] == 0

        # 4. Anti-Cheat Exam Runner: start -> 3 violations -> LOCKED -> teacher unlock -> submit with penalty
        start = client.post("/api/v1/exam-runner/start", json={"exam_code": "EXM-DEMO01", "student_email": "siswa@sekolah.id"})
        assert start.status_code == 200
        tok = start.json()["session_token"]

        for i in range(3):
            v = client.post(f"/api/v1/exam-runner/{tok}/violation", json={"event_type": "TAB_SWITCH", "detail": f"Keluar tab #{i+1}"})
            assert v.status_code == 200
        assert v.json()["locked"] is True
        assert v.json()["penalty_points"] == 15.0

        # Unlock with teacher code
        ul = client.post(f"/api/v1/exam-runner/{tok}/unlock", json={"unlock_code": "BUKA123"})
        assert ul.status_code == 200 and ul.json()["unlocked"] is True

        # Submit with all 4 MCQs right (80 pts) + essay >=20 chars (14 pts) = 94 raw -> minus 15 penalty = 79.0
        sub = client.post(
            f"/api/v1/exam-runner/{tok}/submit",
            json={"answers": {"q1": 0, "q2": 0, "q3": 0, "q4": 0, "q5": "Primary key unik tiap baris, foreign key penghubung antar tabel perpustakaan."}},
        )
        assert sub.status_code == 200
        assert sub.json()["raw_score"] == 94.0
        assert sub.json()["final_score"] == 79.0

        # 5. Parent & Principal Portals
        rp = client.post("/api/v1/auth/login", json={"email": "ortu@sekolah.id", "password": "demo1234"})
        parent_data = client.get("/api/v1/portal/parent", headers={"Authorization": f"Bearer {rp.json()['access_token']}"}).json()
        assert parent_data["children"][0]["exams"][0]["final_score"] == 79.0

        rk = client.post("/api/v1/auth/login", json={"email": "kepsek@sekolah.id", "password": "demo1234"})
        kepsek_data = client.get("/api/v1/portal/principal", headers={"Authorization": f"Bearer {rk.json()['access_token']}"}).json()
        assert kepsek_data["summary"]["total_ebooks"] >= 2

        # 6. Classroom LMS: Forum comment, Assignment submit + grade, Formative Quiz, People, AI General Mode
        anns = client.get(f"/api/v1/classrooms/{cid}/announcements", headers=student_headers).json()
        assert len(anns) >= 1
        cm = client.post(f"/api/v1/announcements/{anns[0]['id']}/comments", json={"content": "Terima kasih Bu!"}, headers=student_headers)
        assert cm.status_code == 200

        asgs = client.get(f"/api/v1/classrooms/{cid}/assignments", headers=student_headers).json()
        assert len(asgs) >= 1
        sub_r = client.post(f"/api/v1/assignments/{asgs[0]['id']}/submit", data={"answer_text": "Tabel Buku, Anggota, Peminjaman."}, headers=student_headers)
        assert sub_r.status_code == 200
        gr = client.post(f"/api/v1/submissions/{sub_r.json()['id']}/grade", json={"score": 92, "feedback": "Bagus sekali!"}, headers=teacher_headers)
        assert gr.status_code == 200 and gr.json()["score"] == 92.0

        quizzes = client.get(f"/api/v1/classrooms/{cid}/quizzes", headers=student_headers).json()
        assert len(quizzes) >= 1
        qa = client.post(f"/api/v1/quizzes/{quizzes[0]['id']}/attempt", json={"answers": {"pq1": 0, "pq2": 0, "pq3": 0}}, headers=student_headers)
        assert qa.status_code == 200 and qa.json()["score"] == 100.0

        ppl = client.get(f"/api/v1/classrooms/{cid}/people", headers=student_headers).json()
        assert len(ppl["students"]) >= 3

        gen_chat = client.post("/api/v1/chat/ask", json={"classroom_id": None, "question": "Apa itu fotosintesis?"}, headers=student_headers)
        assert gen_chat.status_code == 200 and gen_chat.json()["mode"] == "general"

        # 7. Teacher Dashboard Stats + Context-Aware AI Agent Guru + Chapter Edit
        monkeypatch.setattr("app.services.teacher_agent_service.gemini_pool.execute", MagicMock(side_effect=RuntimeError("offline-test")))
        td = client.get("/api/v1/teacher/dashboard", headers=teacher_headers)
        assert td.status_code == 200
        assert td.json()["summary"]["total_classes"] >= 2
        assert td.json()["summary"]["total_students"] >= 3

        ag = client.post("/api/v1/teacher/agent/ask", json={"classroom_id": cid, "message": "Buatkan draf pengumuman persiapan ujian minggu depan"}, headers=teacher_headers)
        assert ag.status_code == 200
        assert ag.json()["suggested_action"]["type"] == "post_announcement"

        first_ch = detail["chapters"][0]
        ed = client.put(f"/api/v1/ebooks/{ebook_id}/chapters/{first_ch['id']}", json={"title": "Bab 1 Revisi Guru"}, headers=teacher_headers)
        assert ed.status_code == 200 and ed.json()["title"] == "Bab 1 Revisi Guru"

        # 8. Teacher Profile Update (Pengaturan)
        prof = client.patch(
            "/api/v1/auth/profile",
            json={"name": "Dra. Sari Wijaya, M.Pd.", "school_name": "SMA Negeri 1 Nusantara Jaya"},
            headers=teacher_headers,
        )
        assert prof.status_code == 200
        assert prof.json()["name"] == "Dra. Sari Wijaya, M.Pd."
        assert prof.json()["school_name"] == "SMA Negeri 1 Nusantara Jaya"
        me_check = client.get("/api/v1/auth/me", headers=teacher_headers).json()
        assert me_check["name"] == "Dra. Sari Wijaya, M.Pd."

        # 9. Targeted AI Chapter Revision (mocked LLM = 0 tokens)
        class _FakeResp:
            text = '{"heading": "1.1 Basis Data untuk Kehidupan Sehari-hari", "paragraphs": ["Bayangkan daftar belanja di kantin sekolah [REF:1]."], "key_points": ["Lebih sederhana"], "revision_note": "Disimplifikasi dengan contoh kantin sekolah."}'
            usage_metadata = None

        monkeypatch.setattr("app.services.ebook_service.gemini_pool.execute", MagicMock(return_value=(_FakeResp(), 1)))
        rev = client.post(
            f"/api/v1/ebooks/{ebook_id}/chapters/{first_ch['id']}/revise",
            json={"instruction": "Sederhanakan dan tambah contoh kantin sekolah", "target_section_index": 0},
            headers=teacher_headers,
        )
        assert rev.status_code == 200
        rev_data = rev.json()
        assert rev_data["fallback"] is False
        assert rev_data["draft_content_json"]["sections"][0]["heading"] == "1.1 Basis Data untuk Kehidupan Sehari-hari"
        assert rev_data["applied"] is False

        # Fallback offline test (still returns valid draft)
        monkeypatch.setattr("app.services.ebook_service.gemini_pool.execute", MagicMock(side_effect=RuntimeError("offline-test")))
        rev_fb = client.post(
            f"/api/v1/ebooks/{ebook_id}/chapters/{first_ch['id']}/revise",
            json={"instruction": "Tambahkan ringkasan penutup", "apply_immediately": True},
            headers=teacher_headers,
        )
        assert rev_fb.status_code == 200 and rev_fb.json()["fallback"] is True and rev_fb.json()["applied"] is True

        # 10. Manual Upload Cover & Chapter Illustration (hero + sub-chapter + invalid ext rejection)
        tiny_png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde"
        up_cov = client.post(
            f"/api/v1/ebooks/{ebook_id}/upload-cover",
            files={"file": ("sampul.png", tiny_png, "image/png")},
            headers=teacher_headers,
        )
        assert up_cov.status_code == 200 and up_cov.json()["cover_image_url"].endswith(".png")

        up_hero = client.post(
            f"/api/v1/ebooks/{ebook_id}/chapters/{first_ch['id']}/upload-image",
            files={"file": ("bab1.png", tiny_png, "image/png")},
            headers=teacher_headers,
        )
        assert up_hero.status_code == 200 and up_hero.json()["hero_image_url"].endswith(".png")

        up_sec = client.post(
            f"/api/v1/ebooks/{ebook_id}/chapters/{first_ch['id']}/upload-image",
            data={"section_index": "0"},
            files={"file": ("sub1.png", tiny_png, "image/png")},
            headers=teacher_headers,
        )
        assert up_sec.status_code == 200 and up_sec.json()["content_json"]["sections"][0]["image_url"].endswith(".png")

        bad_up = client.post(
            f"/api/v1/ebooks/{ebook_id}/upload-cover",
            files={"file": ("malware.exe", b"MZ", "application/octet-stream")},
            headers=teacher_headers,
        )
        assert bad_up.status_code == 400

        # 11. General Teacher AI Agent auto-detects mentioned classroom without classroom_id filter
        bio_cls = next(c for c in classes if "Biologi" in c["name"])
        ag_auto = client.post(
            "/api/v1/teacher/agent/ask",
            json={"message": "Buatkan draf pengumuman praktikum sel untuk kelas Biologi XI-IPA 1"},
            headers=teacher_headers,
        )
        assert ag_auto.status_code == 200
        assert ag_auto.json()["detected_classroom"]["id"] == bio_cls["id"]
        assert ag_auto.json()["suggested_action"]["classroom_id"] == bio_cls["id"]

        # 12. Formal A4 RPS PDF Download (real PDF bytes, not HTML web page print)
        plans = client.get("/api/v1/lesson-plans", headers=teacher_headers).json()
        assert len(plans) >= 1
        pdf_res = client.get(f"/api/v1/lesson-plans/{plans[0]['id']}/pdf", headers=teacher_headers)
        assert pdf_res.status_code == 200
        assert pdf_res.headers["content-type"] == "application/pdf"
        assert pdf_res.content.startswith(b"%PDF-")
        assert len(pdf_res.content) > 1500

        # 13. Draft -> Publish workflow for RPS & E-Book (students cannot see drafts!)
        monkeypatch.setattr("app.services.curriculum_templates.gemini_pool.execute", MagicMock(side_effect=RuntimeError("offline-test")))
        draft_lp = client.post(
            "/api/v1/lesson-plans/generate",
            json={"classroom_id": cid, "plan_type": "modul_ajar_sma_smk", "topic": "Keamanan Jaringan Draf", "meetings_count": 2},
            headers=teacher_headers,
        )
        assert draft_lp.status_code == 200 and draft_lp.json()["is_published"] is False
        draft_lp_id = draft_lp.json()["id"]

        # Student must NOT see unpublished RPS or download its PDF
        stu_plans_before = client.get(f"/api/v1/lesson-plans?classroom_id={cid}", headers=student_headers).json()
        assert all(p["id"] != draft_lp_id for p in stu_plans_before)
        assert client.get(f"/api/v1/lesson-plans/{draft_lp_id}/pdf", headers=student_headers).status_code == 403

        # Teacher publishes RPS -> student can now see it
        pub_lp = client.patch(f"/api/v1/lesson-plans/{draft_lp_id}/publish", json={"is_published": True}, headers=teacher_headers)
        assert pub_lp.status_code == 200 and pub_lp.json()["is_published"] is True
        stu_plans_after = client.get(f"/api/v1/lesson-plans?classroom_id={cid}", headers=student_headers).json()
        assert any(p["id"] == draft_lp_id for p in stu_plans_after)

        # New E-Book starts as Draft -> cannot publish with 0 chapters -> add 1 chapter -> publish -> student sees it
        draft_eb = client.post(
            "/api/v1/ebooks",
            json={"classroom_id": cid, "title": "Buku Draf Jaringan", "chapters_count": 2},
            headers=teacher_headers,
        )
        assert draft_eb.status_code == 200 and draft_eb.json()["is_published"] is False
        draft_eb_id = draft_eb.json()["id"]

        assert client.get(f"/api/v1/ebooks/{draft_eb_id}", headers=student_headers).status_code == 403
        assert client.patch(f"/api/v1/ebooks/{draft_eb_id}/publish", json={"is_published": True}, headers=teacher_headers).status_code == 400

        ch_gen = client.post(
            f"/api/v1/ebooks/{draft_eb_id}/chapters/generate",
            json={"chapter_number": 1, "title": "Bab 1 Draf", "focus": "Pengenalan"},
            headers=teacher_headers,
        )
        assert ch_gen.status_code == 200
        pub_eb = client.patch(f"/api/v1/ebooks/{draft_eb_id}/publish", json={"is_published": True}, headers=teacher_headers)
        assert pub_eb.status_code == 200 and pub_eb.json()["is_published"] is True
        assert client.get(f"/api/v1/ebooks/{draft_eb_id}", headers=student_headers).status_code == 200

"""Formal Indonesian RPS (SN-Dikti) & Modul Ajar (Kurikulum Merdeka) A4 PDF generator using PyMuPDF."""
from __future__ import annotations

import html
import io
from datetime import datetime
from typing import Any

import pymupdf

from app.models.entities import LessonPlan


def _esc(val: Any) -> str:
    return html.escape(str(val or "-")).replace("\n", "<br/>")


def build_lesson_plan_formal_html(plan: LessonPlan) -> str:
    """Builds a formal A4 print-ready HTML document for PyMuPDF Story rendering."""
    c = plan.content_json or {}
    is_pt = plan.plan_type == "rps_pt"
    today_str = datetime.now().strftime("%d %B %Y")

    if is_pt:
        ident = c.get("identitas") or {}
        cap = c.get("capaian") or {}
        meetings = c.get("pertemuan") or []
        bobot = c.get("bobot_penilaian") or {}
        pustaka = c.get("daftar_pustaka") or []

        institusi = _esc(ident.get("institusi") or "Perguruan Tinggi")
        penyusun = _esc(ident.get("dosen_pengampu") or "Dosen Pengampu")

        ident_rows = [
            ("Institusi / Fakultas", ident.get("institusi")),
            ("Program Studi", ident.get("program_studi")),
            ("Mata Kuliah / Kode", f"{ident.get('mata_kuliah', '-')} ({ident.get('kode_mk', '-')})"),
            ("Bobot SKS", ident.get("sks")),
            ("Dosen Pengampu", ident.get("dosen_pengampu")),
            ("Topik / Fokus Kajian", ident.get("topik_fokus") or plan.topic),
        ]

        cpmk_items = "".join(f"<li>{_esc(x)}</li>" for x in (cap.get("cpmk") or []))
        outcomes_html = f"""
        <p><strong>Capaian Pembelajaran Lulusan (CPL):</strong><br/>{_esc(cap.get('cpl'))}</p>
        <p><strong>Capaian Pembelajaran Mata Kuliah (CPMK):</strong></p>
        <ol>{cpmk_items or '<li>-</li>'}</ol>
        """

        meeting_rows = "".join(
            f"""<tr>
                <td class="center">{_esc(m.get('pertemuan_ke') or idx)}</td>
                <td><strong>{_esc(m.get('judul_pertemuan'))}</strong><br/>{_esc(m.get('sub_cpmk'))}</td>
                <td>{_esc(m.get('bahan_kajian'))}</td>
                <td>{_esc(m.get('metode'))}<br/><em>{_esc(m.get('estimasi_waktu'))}</em></td>
                <td class="center">{_esc(m.get('bobot_persen', '-'))}%</td>
            </tr>"""
            for idx, m in enumerate(meetings, start=1)
        )
        meetings_table = f"""
        <table>
            <thead>
                <tr>
                    <th style="width:7%">Mg.</th>
                    <th style="width:26%">Judul &amp; Sub-CPMK</th>
                    <th style="width:34%">Bahan Kajian / Materi</th>
                    <th style="width:23%">Metode &amp; Waktu</th>
                    <th style="width:10%">Bobot</th>
                </tr>
            </thead>
            <tbody>{meeting_rows}</tbody>
        </table>
        """

        pustaka_li = "".join(f"<li>{_esc(d)}</li>" for d in pustaka)
        assessment_html = f"""
        <table>
            <thead>
                <tr><th>Komponen Penilaian</th><th>Bobot (%)</th></tr>
            </thead>
            <tbody>
                <tr><td>Partisipasi &amp; Tugas Terstruktur</td><td class="center">{_esc(bobot.get('partisipasi_tugas', 30))}%</td></tr>
                <tr><td>Ujian Tengah Semester (UTS)</td><td class="center">{_esc(bobot.get('uts', 30))}%</td></tr>
                <tr><td>Ujian Akhir Semester (UAS)</td><td class="center">{_esc(bobot.get('uas', 40))}%</td></tr>
            </tbody>
        </table>
        <p><strong>Daftar Pustaka:</strong></p>
        <ol>{pustaka_li or '<li>-</li>'}</ol>
        """
        doc_subtitle = "RENCANA PEMBELAJARAN SEMESTER (RPS) — STANDAR SN-DIKTI / OBE"
        left_signer = "Ketua Program Studi"
        right_signer = "Dosen Pengampu"
    else:
        info = c.get("informasi_umum") or {}
        inti = c.get("komponen_inti") or {}
        meetings = inti.get("pertemuan") or []
        asesmen = inti.get("asesmen") or {}
        pengayaan = inti.get("pengayaan_remedial") or {}
        lampiran = c.get("lampiran") or {}

        institusi = _esc(info.get("satuan_pendidikan") or "Satuan Pendidikan")
        penyusun = _esc(info.get("nama_penyusun") or "Guru Mata Pelajaran")

        ident_rows = [
            ("Nama Penyusun", info.get("nama_penyusun")),
            ("Satuan Pendidikan", info.get("satuan_pendidikan")),
            ("Tahun Penyusunan", info.get("tahun_penyusunan") or "2026/2027"),
            ("Jenjang / Fase / Kelas", f"{info.get('jenjang', 'SMA')} — {info.get('fase_kelas', '-')}"),
            ("Mata Pelajaran", info.get("mata_pelajaran")),
            ("Topik / Materi Pokok", info.get("topik") or plan.topic),
            ("Alokasi Waktu", info.get("alokasi_waktu") or f"{plan.meetings_count} Pertemuan"),
            ("Model Pembelajaran", info.get("model_pembelajaran")),
        ]

        tp_items = "".join(f"<li>{_esc(x)}</li>" for x in (inti.get("tujuan_pembelajaran") or []))
        pemantik_items = "".join(f"<li>{_esc(x)}</li>" for x in (inti.get("pertanyaan_pemantik") or []))
        outcomes_html = f"""
        <p><strong>Capaian Pembelajaran (CP):</strong><br/>{_esc(inti.get('capaian_pembelajaran'))}</p>
        <p><strong>Tujuan Pembelajaran (TP):</strong></p>
        <ol>{tp_items or '<li>-</li>'}</ol>
        <p><strong>Pemahaman Bermakna:</strong><br/>{_esc(inti.get('pemahaman_bermakna'))}</p>
        {f'<p><strong>Pertanyaan Pemantik:</strong></p><ul>{pemantik_items}</ul>' if pemantik_items else ''}
        """

        meeting_rows = "".join(
            f"""<tr>
                <td class="center">{_esc(m.get('pertemuan_ke') or idx)}</td>
                <td><strong>{_esc(m.get('judul_pertemuan'))}</strong></td>
                <td>{_esc(m.get('pendahuluan'))}</td>
                <td>{_esc(m.get('inti'))}</td>
                <td>{_esc(m.get('penutup'))}<br/><em>Diferensiasi: {_esc(m.get('diferensiasi'))}</em></td>
            </tr>"""
            for idx, m in enumerate(meetings, start=1)
        )
        meetings_table = f"""
        <table>
            <thead>
                <tr>
                    <th style="width:7%">Pert.</th>
                    <th style="width:19%">Judul Pertemuan</th>
                    <th style="width:20%">Pendahuluan</th>
                    <th style="width:30%">Kegiatan Inti</th>
                    <th style="width:24%">Penutup &amp; Diferensiasi</th>
                </tr>
            </thead>
            <tbody>{meeting_rows}</tbody>
        </table>
        """

        pustaka_li = "".join(f"<li>{_esc(d)}</li>" for d in (lampiran.get("daftar_pustaka") or []))
        assessment_html = f"""
        <table>
            <thead>
                <tr><th style="width:26%">Jenis Asesmen</th><th>Bentuk &amp; Pelaksanaan</th></tr>
            </thead>
            <tbody>
                <tr><td><strong>Diagnostik</strong></td><td>{_esc(asesmen.get('diagnostik'))}</td></tr>
                <tr><td><strong>Formatif</strong></td><td>{_esc(asesmen.get('formatif'))}</td></tr>
                <tr><td><strong>Sumatif</strong></td><td>{_esc(asesmen.get('sumatif'))}</td></tr>
                <tr><td><strong>Pengayaan</strong></td><td>{_esc(pengayaan.get('pengayaan'))}</td></tr>
                <tr><td><strong>Remedial</strong></td><td>{_esc(pengayaan.get('remedial'))}</td></tr>
            </tbody>
        </table>
        <p><strong>Ringkasan LKPD:</strong> {_esc(lampiran.get('lkpd_ringkas'))}</p>
        {f'<p><strong>Daftar Pustaka:</strong></p><ol>{pustaka_li}</ol>' if pustaka_li else ''}
        """
        doc_subtitle = "MODUL AJAR KURIKULUM MERDEKA"
        left_signer = "Mengetahui, Kepala Sekolah"
        right_signer = "Guru Mata Pelajaran"

    ident_html_rows = "".join(
        f"<tr><td style='width:30%;background:#f5f5f5;'><strong>{_esc(k)}</strong></td><td>{_esc(v)}</td></tr>"
        for k, v in ident_rows
    )

    return f"""<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8"/>
<style>
  body {{ font-family: serif; font-size: 10.5pt; line-height: 1.48; color: #111111; }}
  .kop {{ text-align: center; border-bottom: 2.5px solid #111111; padding-bottom: 8px; margin-bottom: 14px; }}
  .kop-inst {{ font-size: 13pt; font-weight: bold; text-transform: uppercase; letter-spacing: 0.4px; }}
  .kop-sub {{ font-size: 11pt; font-weight: bold; margin-top: 3px; }}
  .kop-title {{ font-size: 10.5pt; margin-top: 2px; color: #333333; }}
  h2 {{ font-size: 11pt; font-weight: bold; text-transform: uppercase; margin: 14px 0 6px 0; border-bottom: 1px solid #444; padding-bottom: 2px; }}
  p {{ margin: 5px 0; text-align: justify; }}
  ol, ul {{ margin: 4px 0 8px 18px; padding: 0; }}
  li {{ margin-bottom: 3px; }}
  table {{ width: 100%; border-collapse: collapse; margin: 6px 0 10px 0; font-size: 9.5pt; }}
  th, td {{ border: 1px solid #222222; padding: 5px 7px; vertical-align: top; text-align: left; }}
  th {{ background: #eeeeee; font-weight: bold; text-align: center; }}
  .center {{ text-align: center; }}
  .sig-table {{ margin-top: 24px; border: none; }}
  .sig-table td {{ border: none; width: 50%; text-align: center; padding: 6px 12px; }}
  .sig-space {{ height: 52px; }}
</style>
</head>
<body>
  <div class="kop">
    <div class="kop-inst">{institusi}</div>
    <div class="kop-sub">{doc_subtitle}</div>
    <div class="kop-title">{_esc(plan.title)}</div>
  </div>

  <h2>A. Identitas Dokumen</h2>
  <table><tbody>{ident_html_rows}</tbody></table>

  <h2>B. Capaian &amp; Tujuan Pembelajaran</h2>
  {outcomes_html}

  <h2>C. Matriks Rencana Pertemuan</h2>
  {meetings_table}

  <h2>D. Asesmen &amp; Lampiran</h2>
  {assessment_html}

  <table class="sig-table">
    <tbody>
      <tr>
        <td>
          {left_signer}<br/>
          <div class="sig-space"></div>
          <strong>( ___________________________ )</strong>
        </td>
        <td>
          {today_str}<br/>
          {right_signer}<br/>
          <div class="sig-space"></div>
          <strong>{penyusun}</strong>
        </td>
      </tr>
    </tbody>
  </table>
</body>
</html>"""


def render_lesson_plan_pdf_bytes(plan: LessonPlan) -> bytes:
    """Renders the formal A4 RPS/Modul Ajar HTML directly to multi-page PDF bytes via PyMuPDF Story."""
    html_str = build_lesson_plan_formal_html(plan)
    story = pymupdf.Story(html=html_str)

    mediabox = pymupdf.paper_rect("a4")
    # Standard formal margins (top/bottom 54pt, left/right 52pt)
    content_rect = mediabox + (52, 54, -52, -56)

    buf = io.BytesIO()
    writer = pymupdf.DocumentWriter(buf)
    more = 1
    while more:
        device = writer.begin_page(mediabox)
        more, _ = story.place(content_rect)
        story.draw(device)
        writer.end_page()
    writer.close()

    # Stamp clean footer page numbers on every A4 page
    doc = pymupdf.open("pdf", buf.getvalue())
    total_pages = len(doc)
    for i, page in enumerate(doc, start=1):
        footer_rect = pymupdf.Rect(52, mediabox.height - 36, mediabox.width - 52, mediabox.height - 18)
        page.insert_textbox(
            footer_rect,
            f"Halaman {i} dari {total_pages}",
            fontsize=8.5,
            fontname="tiro",
            color=(0.35, 0.35, 0.35),
            align=pymupdf.TEXT_ALIGN_CENTER,
        )
    out = doc.tobytes(deflate=True)
    doc.close()
    return out

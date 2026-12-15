import { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  Edit3,
  EyeOff,
  Globe,
  Plus,
  Save,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { EbookDetail } from '../EbookReader';

const STYLE_LABELS: Record<string, string> = {
  kurikulum_merdeka: 'Buku Teks Kurikulum',
  akademik_klasik: 'Buku Ajar Akademik',
  modul_smk_tech: 'Modul Praktikum Vokasi',
};

export function TeacherEbookStudio({
  classrooms,
  prefillLessonPlan,
  imageGenConfigured = false,
  onClearPrefill,
  onOpenBookSpread,
  onNotify,
}: {
  classrooms: any[];
  prefillLessonPlan?: any;
  imageGenConfigured?: boolean;
  onClearPrefill?: () => void;
  onOpenBookSpread: (ebookId: number) => void;
  onNotify: (msg: string) => void;
}) {
  const [books, setBooks] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [activeBook, setActiveBook] = useState<EbookDetail | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [newClassId, setNewClassId] = useState<number>(classrooms[0]?.id || 0);
  const [newPlanId, setNewPlanId] = useState<number | ''>('');
  const [newTitle, setNewTitle] = useState('');
  const [newStyle, setNewStyle] = useState('kurikulum_merdeka');

  // Quick repair modal (Edit Teks / Minta AI Perbaiki)
  const [editingChapter, setEditingChapter] = useState<any>(null);
  const [modalTab, setModalTab] = useState<'text' | 'ai'>('text');
  const [editChTitle, setEditChTitle] = useState('');
  const [editChApersepsi, setEditChApersepsi] = useState('');
  const [editChSummary, setEditChSummary] = useState('');

  const [aiTargetSection, setAiTargetSection] = useState<string>('all');
  const [aiInstruction, setAiInstruction] = useState('');
  const [aiDraft, setAiDraft] = useState<{
    draft_title: string;
    draft_content_json: any;
    revision_note: string;
  } | null>(null);

  const loadBooks = async (selectId?: number) => {
    const [bks, pls] = await Promise.all([api('/api/v1/ebooks'), api('/api/v1/lesson-plans')]);
    setBooks(bks);
    setPlans(pls);
    const idToOpen = selectId || activeBook?.id || bks[0]?.id;
    if (idToOpen) {
      setActiveBook(await api<EbookDetail>(`/api/v1/ebooks/${idToOpen}`));
    }
  };

  useEffect(() => {
    loadBooks().catch((e) => onNotify(e.message));
  }, []);

  useEffect(() => {
    if (prefillLessonPlan) {
      setNewClassId(prefillLessonPlan.classroom_id);
      setNewPlanId(prefillLessonPlan.id);
      setNewTitle(prefillLessonPlan.topic || prefillLessonPlan.title);
      setShowCreate(true);
      onClearPrefill?.();
    }
  }, [prefillLessonPlan]);

  const handleUploadCover = async (file: File) => {
    if (!activeBook) return;
    setBusy('cover');
    try {
      const fd = new FormData();
      fd.append('file', file);
      await api(`/api/v1/ebooks/${activeBook.id}/upload-cover`, { method: 'POST', body: fd });
      await loadBooks(activeBook.id);
      onNotify('Sampul buku berhasil diperbarui.');
    } catch (e: any) {
      onNotify(e.message || 'Gagal mengunggah sampul.');
    } finally {
      setBusy(null);
    }
  };

  const handleUploadChapterImage = async (chId: number, file: File) => {
    if (!activeBook) return;
    setBusy(`img_${chId}`);
    try {
      const fd = new FormData();
      fd.append('file', file);
      await api(`/api/v1/ebooks/${activeBook.id}/chapters/${chId}/upload-image`, { method: 'POST', body: fd });
      await loadBooks(activeBook.id);
      onNotify('Ilustrasi bab berhasil diperbarui.');
    } catch (e: any) {
      onNotify(e.message || 'Gagal mengunggah ilustrasi.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">E-Book Ajar</h1>
          <p className="text-[15px] text-slate-600 mt-1">
            Susun buku ajar bab per bab dari RPS dan buku referensi Anda, lengkap dengan ilustrasi dan tampilan buku cetak 2 halaman.
          </p>
        </div>
        <button
          onClick={() => {
            setNewClassId(classrooms[0]?.id || 0);
            setShowCreate(true);
          }}
          className="inline-flex items-center gap-2 min-h-[46px] rounded-xl bg-teal-700 px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 cursor-pointer"
        >
          <Plus className="w-5 h-5" /> Buat E-Book Baru
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* KIRI: Koleksi Buku Guru */}
        <aside className="lg:col-span-4 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Koleksi Buku Anda ({books.length})
          </div>
          {books.map((b) => {
            const selected = activeBook?.id === b.id;
            return (
              <button
                key={b.id}
                onClick={async () => setActiveBook(await api<EbookDetail>(`/api/v1/ebooks/${b.id}`))}
                className={`w-full text-left rounded-2xl border p-3.5 flex items-center gap-3.5 transition cursor-pointer ${
                  selected ? 'border-teal-700 bg-teal-50/50' : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="w-14 aspect-[3/4] rounded-lg overflow-hidden bg-teal-900 shrink-0 border border-slate-200">
                  {b.cover_image_url && (
                    <img src={b.cover_image_url} alt={b.title} className="w-full h-full object-cover" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-semibold text-teal-700 truncate">{b.classroom_name}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-bold shrink-0 ${
                        b.is_published ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'
                      }`}
                    >
                      {b.is_published ? 'Terbit' : 'Draf'}
                    </span>
                  </div>
                  <div className="text-[15px] font-bold text-slate-900 line-clamp-2 leading-snug mt-0.5">{b.title}</div>
                  <div className="text-xs text-slate-500 mt-1">
                    {b.chapter_count} Bab • {STYLE_LABELS[b.book_style] || 'Buku Teks'}
                  </div>
                </div>
              </button>
            );
          })}
        </aside>

        {/* KANAN: Detail Buku & Daftar Bab */}
        <section className="lg:col-span-8 space-y-5">
          {!activeBook ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-[15px] text-slate-600">
              Pilih buku di sebelah kiri atau klik <strong>Buat E-Book Baru</strong> untuk memulai.
            </div>
          ) : (
            <>
              {/* Kartu Header Buku */}
              <div className="rounded-2xl bg-white border border-slate-200 p-6 flex flex-col sm:flex-row gap-6">
                <div className="w-36 sm:w-40 shrink-0 space-y-2.5">
                  <div className="relative aspect-[3/4] rounded-xl overflow-hidden bg-teal-900 border border-slate-200">
                    {activeBook.cover_image_url && (
                      <img src={activeBook.cover_image_url} alt={activeBook.title} className="w-full h-full object-cover" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-slate-950/35 p-3 flex flex-col justify-end text-white">
                      <div className="text-xs font-bold leading-snug line-clamp-3">{activeBook.title}</div>
                    </div>
                  </div>
                  <label className="w-full inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer">
                    <Upload className="w-4 h-4 text-teal-700" />
                    {busy === 'cover' ? 'Mengunggah...' : 'Ganti Sampul'}
                    <input
                      type="file"
                      accept=".png,.jpg,.jpeg,.webp,.svg"
                      className="hidden"
                      disabled={busy === 'cover'}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleUploadCover(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {imageGenConfigured && (
                    <button
                      disabled={busy === 'cover'}
                      onClick={async () => {
                        setBusy('cover');
                        try {
                          await api(`/api/v1/ebooks/${activeBook.id}/generate-cover`, { method: 'POST' });
                          await loadBooks(activeBook.id);
                          onNotify('Sampul AI baru selesai dibuat.');
                        } finally {
                          setBusy(null);
                        }
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 min-h-[38px] rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" /> Buat Sampul AI
                    </button>
                  )}
                </div>

                <div className="flex-1 space-y-4">
                  <div className="space-y-1.5">
                    <span
                      className={`inline-block rounded-lg border px-2.5 py-1 text-xs font-bold ${
                        activeBook.is_published
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-amber-50 border-amber-200 text-amber-800'
                      }`}
                    >
                      {activeBook.is_published
                        ? 'Sudah Diterbitkan ke Siswa'
                        : 'Status Draf (Hanya Guru — Belum Tampil di Siswa)'}
                    </span>
                    <h2 className="text-xl font-bold text-slate-900">{activeBook.title}</h2>
                    <p className="text-[15px] text-slate-600">{activeBook.subtitle}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      onClick={() => onOpenBookSpread(activeBook.id)}
                      className="inline-flex items-center gap-2 min-h-[46px] rounded-xl bg-teal-700 px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 cursor-pointer"
                    >
                      <BookOpen className="w-5 h-5" /> Buka Buku Cetak (2 Halaman)
                    </button>

                    <button
                      disabled={busy === 'publish_book'}
                      onClick={async () => {
                        setBusy('publish_book');
                        try {
                          const nextPub = !activeBook.is_published;
                          await api(`/api/v1/ebooks/${activeBook.id}/publish`, {
                            method: 'PATCH',
                            body: JSON.stringify({ is_published: nextPub }),
                          });
                          await loadBooks(activeBook.id);
                          onNotify(
                            nextPub
                              ? 'E-Book berhasil diterbitkan ke kelas & Perpustakaan Siswa!'
                              : 'E-Book ditarik kembali ke Draf (disembunyikan dari siswa).',
                          );
                        } catch (e: any) {
                          onNotify(e.message || 'Gagal mengubah status terbit buku.');
                        } finally {
                          setBusy(null);
                        }
                      }}
                      className={`inline-flex items-center gap-2 min-h-[46px] rounded-xl px-4 py-2.5 text-[15px] font-semibold cursor-pointer disabled:opacity-50 ${
                        activeBook.is_published
                          ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                          : 'bg-emerald-700 text-white hover:bg-emerald-800'
                      }`}
                    >
                      {activeBook.is_published ? <EyeOff className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
                      {busy === 'publish_book'
                        ? 'Memproses...'
                        : activeBook.is_published
                          ? 'Tarik ke Draf'
                          : 'Terbitkan ke Siswa'}
                    </button>

                    <button
                      disabled={busy === 'drive'}
                      onClick={async () => {
                        setBusy('drive');
                        try {
                          const res = await api(`/api/v1/ebooks/${activeBook.id}/export-drive`, { method: 'POST' });
                          await loadBooks(activeBook.id);
                          onNotify(`E-Book tersimpan ke Google Drive (${res.drive_file_id}).`);
                        } finally {
                          setBusy(null);
                        }
                      }}
                      className="inline-flex items-center gap-2 min-h-[46px] rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[15px] font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                    >
                      <Download className="w-4 h-4 text-teal-700" />
                      {busy === 'drive' ? 'Menyimpan...' : 'Simpan ke Drive'}
                    </button>
                  </div>

                  <div className="pt-1">
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Gaya Kertas & Tata Letak</label>
                    <select
                      value={activeBook.book_style}
                      onChange={async (e) => {
                        await api(`/api/v1/ebooks/${activeBook.id}/style`, {
                          method: 'PATCH',
                          body: JSON.stringify({ book_style: e.target.value }),
                        });
                        await loadBooks(activeBook.id);
                        onNotify('Gaya buku berhasil diperbarui.');
                      }}
                      className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-[15px] text-slate-800"
                    >
                      <option value="kurikulum_merdeka">Buku Teks Kurikulum</option>
                      <option value="akademik_klasik">Buku Ajar Akademik</option>
                      <option value="modul_smk_tech">Modul Praktikum Vokasi</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Daftar Bab */}
              <div className="space-y-3.5">
                <div className="text-sm font-bold uppercase tracking-wider text-slate-600">
                  Daftar Bab Buku ({activeBook.chapters.length} dari {activeBook.outline_json.length} bab selesai)
                </div>

                {activeBook.outline_json.map((item) => {
                  const ch = activeBook.chapters.find((c) => c.chapter_number === item.chapter_number);
                  return (
                    <div key={item.chapter_number} className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <span className="text-xs font-bold uppercase tracking-wider text-teal-700">
                            BAB {item.chapter_number}
                          </span>
                          <h3 className="text-lg font-bold text-slate-900 mt-0.5">{ch?.title || item.title}</h3>
                          <p className="text-sm text-slate-600 mt-0.5">{item.focus}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {!ch ? (
                            <button
                              disabled={busy === `ch_${item.chapter_number}`}
                              onClick={async () => {
                                setBusy(`ch_${item.chapter_number}`);
                                try {
                                  await api(`/api/v1/ebooks/${activeBook.id}/chapters/generate`, {
                                    method: 'POST',
                                    body: JSON.stringify({
                                      chapter_number: item.chapter_number,
                                      title: item.title,
                                      focus: item.focus,
                                      auto_generate_image: imageGenConfigured,
                                    }),
                                  });
                                  await loadBooks(activeBook.id);
                                  onNotify(`Bab ${item.chapter_number} beserta ilustrasinya selesai disusun!`);
                                } finally {
                                  setBusy(null);
                                }
                              }}
                              className="inline-flex items-center gap-2 min-h-[44px] rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                            >
                              <Sparkles className="w-4 h-4" />
                              {busy === `ch_${item.chapter_number}` ? 'Menyusun Bab...' : 'Susun Bab Ini'}
                            </button>
                          ) : (
                            <>
                              <button
                                onClick={() => {
                                  setEditingChapter(ch);
                                  setModalTab('ai');
                                  setEditChTitle(ch.title);
                                  setEditChApersepsi(ch.content_json?.apersepsi || '');
                                  setEditChSummary(ch.content_json?.summary || '');
                                  setAiTargetSection('all');
                                  setAiInstruction('');
                                  setAiDraft(null);
                                }}
                                className="inline-flex items-center gap-1.5 min-h-[42px] rounded-xl border border-teal-700 bg-teal-50 px-3.5 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-100 cursor-pointer"
                              >
                                <Wand2 className="w-4 h-4" /> Minta AI Perbaiki
                              </button>

                              <button
                                onClick={() => {
                                  setEditingChapter(ch);
                                  setModalTab('text');
                                  setEditChTitle(ch.title);
                                  setEditChApersepsi(ch.content_json?.apersepsi || '');
                                  setEditChSummary(ch.content_json?.summary || '');
                                  setAiDraft(null);
                                }}
                                className="inline-flex items-center gap-1.5 min-h-[42px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                              >
                                <Edit3 className="w-4 h-4" /> Edit Teks
                              </button>

                              <label className="inline-flex items-center gap-1.5 min-h-[42px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer">
                                <Upload className="w-4 h-4 text-teal-700" />
                                {busy === `img_${ch.id}` ? 'Mengunggah...' : 'Ganti Gambar'}
                                <input
                                  type="file"
                                  accept=".png,.jpg,.jpeg,.webp,.svg"
                                  className="hidden"
                                  disabled={busy === `img_${ch.id}`}
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) handleUploadChapterImage(ch.id, f);
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                            </>
                          )}
                        </div>
                      </div>

                      {ch && (
                        <div className="grid sm:grid-cols-12 gap-4 pt-3 border-t border-slate-100 items-center">
                          <div className="sm:col-span-4">
                            {ch.hero_image_url ? (
                              <img
                                src={ch.hero_image_url}
                                alt={ch.title}
                                className="w-full h-28 object-cover rounded-xl border border-slate-200 bg-slate-50"
                              />
                            ) : (
                              <div className="w-full h-28 rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center text-sm text-slate-500">
                                Unggah gambar ilustrasi
                              </div>
                            )}
                          </div>
                          <div className="sm:col-span-8 text-sm text-slate-700 space-y-1.5">
                            <div className="font-semibold text-slate-900">
                              {(ch.content_json?.sections || []).length} Sub-Bab
                              {ch.content_json?.concept_map_mermaid ? ' • Peta Konsep Siap' : ''}
                              {(ch.content_json?.citations || []).length > 0
                                ? ` • ${ch.content_json.citations.length} Rujukan Buku`
                                : ''}
                            </div>
                            <p className="line-clamp-2 text-slate-600 leading-relaxed">{ch.content_json?.summary}</p>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Modal Buat E-Book Baru */}
      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Buat E-Book Baru</h3>
              <button onClick={() => setShowCreate(false)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Untuk Kelas</label>
                <select
                  value={newClassId}
                  onChange={(e) => setNewClassId(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                >
                  {classrooms.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.subject})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Ambil Daftar Bab dari RPS / Modul Ajar (Opsional)
                </label>
                <select
                  value={newPlanId}
                  onChange={(e) => setNewPlanId(e.target.value ? Number(e.target.value) : '')}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                >
                  <option value="">— Buat daftar bab otomatis —</option>
                  {plans.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Judul Buku</label>
                <input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="mis. Basis Data Relasional untuk Kelas X"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Gaya Buku</label>
                <select
                  value={newStyle}
                  onChange={(e) => setNewStyle(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                >
                  <option value="kurikulum_merdeka">Buku Teks Kurikulum</option>
                  <option value="akademik_klasik">Buku Ajar Akademik</option>
                  <option value="modul_smk_tech">Modul Praktikum Vokasi</option>
                </select>
              </div>
              <button
                disabled={!newTitle.trim() || !newClassId || busy === 'create_book'}
                onClick={async () => {
                  setBusy('create_book');
                  try {
                    const created = await api('/api/v1/ebooks', {
                      method: 'POST',
                      body: JSON.stringify({
                        classroom_id: newClassId,
                        lesson_plan_id: newPlanId || null,
                        title: newTitle,
                        book_style: newStyle,
                      }),
                    });
                    setShowCreate(false);
                    setNewTitle('');
                    await loadBooks(created.id);
                    onNotify('Draf E-Book dibuat! Susun bab, periksa isinya, lalu klik Terbitkan ke Siswa jika sudah oke.');
                  } finally {
                    setBusy(null);
                  }
                }}
                className="w-full min-h-[46px] rounded-xl bg-teal-700 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
              >
                {busy === 'create_book' ? 'Membuat...' : 'Buat E-Book'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Perbaiki Bab (Edit Teks & Minta AI Perbaiki) */}
      {editingChapter && activeBook && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Perbaiki Bab {editingChapter.chapter_number}
              </h3>
              <button onClick={() => setEditingChapter(null)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-slate-100 p-1 rounded-xl">
              <button
                onClick={() => setModalTab('text')}
                className={`min-h-[40px] rounded-lg text-sm font-semibold cursor-pointer ${
                  modalTab === 'text' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
                }`}
              >
                Edit Teks Langsung
              </button>
              <button
                onClick={() => setModalTab('ai')}
                className={`min-h-[40px] rounded-lg text-sm font-semibold cursor-pointer ${
                  modalTab === 'ai' ? 'bg-white text-teal-800 shadow-xs' : 'text-slate-600'
                }`}
              >
                Minta AI Perbaiki
              </button>
            </div>

            {modalTab === 'text' ? (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Judul Bab</label>
                  <input
                    value={editChTitle}
                    onChange={(e) => setEditChTitle(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Paragraf Pembuka (Apersepsi)</label>
                  <textarea
                    rows={3}
                    value={editChApersepsi}
                    onChange={(e) => setEditChApersepsi(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-3 text-[15px]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Rangkuman Bab</label>
                  <textarea
                    rows={3}
                    value={editChSummary}
                    onChange={(e) => setEditChSummary(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-3 text-[15px]"
                  />
                </div>
                <button
                  onClick={async () => {
                    const nextJson = {
                      ...editingChapter.content_json,
                      apersepsi: editChApersepsi,
                      summary: editChSummary,
                    };
                    await api(`/api/v1/ebooks/${activeBook.id}/chapters/${editingChapter.id}`, {
                      method: 'PUT',
                      body: JSON.stringify({ title: editChTitle, content_json: nextJson }),
                    });
                    setEditingChapter(null);
                    await loadBooks(activeBook.id);
                    onNotify('Perubahan isi bab berhasil disimpan.');
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-teal-700 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 cursor-pointer"
                >
                  <Save className="w-4 h-4" /> Simpan Perubahan Bab
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Bagian yang Diperbaiki</label>
                  <select
                    value={aiTargetSection}
                    onChange={(e) => setAiTargetSection(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                  >
                    <option value="all">Seluruh Bab {editingChapter.chapter_number}</option>
                    {(editingChapter.content_json?.sections || []).map((s: any, idx: number) => (
                      <option key={idx} value={String(idx)}>
                        Hanya {s.heading || `Sub-Bab ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Catatan Perbaikan Anda</label>
                  <textarea
                    rows={4}
                    value={aiInstruction}
                    onChange={(e) => setAiInstruction(e.target.value)}
                    placeholder="Contoh: Bagian 1.2 terlalu sulit, sederhanakan bahasanya dan tambahkan contoh sehari-hari."
                    className="w-full rounded-xl border border-slate-300 p-3 text-[15px]"
                  />
                </div>
                <button
                  disabled={busy === 'revise_ai' || !aiInstruction.trim()}
                  onClick={async () => {
                    setBusy('revise_ai');
                    try {
                      const idx = aiTargetSection === 'all' ? null : Number(aiTargetSection);
                      const res = await api(
                        `/api/v1/ebooks/${activeBook.id}/chapters/${editingChapter.id}/revise`,
                        {
                          method: 'POST',
                          body: JSON.stringify({ instruction: aiInstruction, target_section_index: idx }),
                        },
                      );
                      setAiDraft(res);
                    } finally {
                      setBusy(null);
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-teal-700 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                >
                  <Wand2 className="w-4 h-4" />
                  {busy === 'revise_ai' ? 'AI Sedang Memperbaiki...' : 'Susun Draf Perbaikan'}
                </button>

                {aiDraft && (
                  <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 space-y-3">
                    <div className="text-sm font-semibold text-teal-900">{aiDraft.revision_note}</div>
                    <div className="flex gap-2.5">
                      <button
                        onClick={() => setAiDraft(null)}
                        className="flex-1 min-h-[42px] rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 cursor-pointer"
                      >
                        Batal
                      </button>
                      <button
                        onClick={async () => {
                          await api(`/api/v1/ebooks/${activeBook.id}/chapters/${editingChapter.id}`, {
                            method: 'PUT',
                            body: JSON.stringify({
                              title: aiDraft.draft_title,
                              content_json: aiDraft.draft_content_json,
                            }),
                          });
                          setAiDraft(null);
                          setEditingChapter(null);
                          await loadBooks(activeBook.id);
                          onNotify('Hasil perbaikan AI berhasil diterapkan ke buku!');
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[42px] rounded-xl bg-teal-700 text-sm font-semibold text-white hover:bg-teal-800 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" /> Terapkan ke Buku
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

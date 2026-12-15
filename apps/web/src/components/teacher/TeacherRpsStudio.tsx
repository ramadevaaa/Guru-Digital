import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Download,
  Edit3,
  EyeOff,
  FileText,
  Globe,
  HardDrive,
  Plus,
  Save,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { api, getToken } from '../../lib/api';

type EditTarget =
  | null
  | { section: 'identity' }
  | { section: 'outcomes' }
  | { section: 'meeting'; index: number }
  | { section: 'assessment' };

export function TeacherRpsStudio({
  classrooms,
  onProceedToEbook,
  onNotify,
}: {
  classrooms: any[];
  onProceedToEbook: (lessonPlan: any) => void;
  onNotify: (msg: string) => void;
}) {
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<'list' | 'wizard' | 'document'>('list');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // Wizard state (3 steps)
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3>(1);
  const [sourceMode, setSourceMode] = useState<'template' | 'import'>('template');
  const [classroomId, setClassroomId] = useState<number>(classrooms[0]?.id || 0);
  const [planType, setPlanType] = useState<'modul_ajar_sma_smk' | 'rps_pt'>('modul_ajar_sma_smk');
  const [topic, setTopic] = useState('');
  const [meetingsCount, setMeetingsCount] = useState(4);
  const [extraNote, setExtraNote] = useState('');
  const [importFile, setImportFile] = useState<File | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Single-section edit drawer state
  const [editTarget, setEditTarget] = useState<EditTarget>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftJson, setDraftJson] = useState<any>(null);

  const loadPlans = async (openPlanId?: number) => {
    setLoading(true);
    try {
      const rows = await api('/api/v1/lesson-plans');
      setPlans(rows);
      if (openPlanId) {
        setSelectedId(openPlanId);
        setViewMode('document');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (classrooms.length && !classroomId) setClassroomId(classrooms[0].id);
    loadPlans().catch((e) => onNotify(e.message));
  }, [classrooms.length]);

  const activePlan = plans.find((p) => p.id === selectedId) || null;
  const isRpsPt = activePlan?.plan_type === 'rps_pt';
  const content = activePlan?.content_json || {};
  const meetingsList: any[] = isRpsPt ? content.pertemuan || [] : content.komponen_inti?.pertemuan || [];

  const getClassroomName = (cid: number) => classrooms.find((c) => c.id === cid)?.name || 'Kelas';

  const startWizard = (initialSource: 'template' | 'import') => {
    setSourceMode(initialSource);
    setWizardStep(1);
    setTopic('');
    setMeetingsCount(4);
    setExtraNote('');
    setImportFile(null);
    if (classrooms.length && !classroomId) setClassroomId(classrooms[0].id);
    setViewMode('wizard');
  };

  const openSectionEditor = (target: EditTarget) => {
    if (!activePlan) return;
    setDraftTitle(activePlan.title);
    setDraftJson(JSON.parse(JSON.stringify(activePlan.content_json || {})));
    setEditTarget(target);
  };

  const saveSectionEdit = async () => {
    if (!activePlan || !draftJson) return;
    setBusy('save_section');
    try {
      const updated = await api(`/api/v1/lesson-plans/${activePlan.id}`, {
        method: 'PUT',
        body: JSON.stringify({ title: draftTitle, content_json: draftJson }),
      });
      setPlans((prev) => prev.map((p) => (p.id === activePlan.id ? { ...p, ...updated } : p)));
      setEditTarget(null);
      onNotify('Perubahan bagian dokumen berhasil disimpan.');
    } catch (e: any) {
      onNotify(e.message || 'Gagal menyimpan perubahan.');
    } finally {
      setBusy(null);
    }
  };

  const handleGenerateOrImport = async () => {
    if (!classroomId || !topic.trim()) return;
    if (sourceMode === 'import' && !importFile) {
      onNotify('Pilih file RPS lama terlebih dahulu.');
      return;
    }
    setBusy('create');
    try {
      let created: any;
      if (sourceMode === 'template') {
        created = await api('/api/v1/lesson-plans/generate', {
          method: 'POST',
          body: JSON.stringify({
            classroom_id: classroomId,
            plan_type: planType,
            topic: topic.trim(),
            meetings_count: meetingsCount,
            extra_instructions: extraNote.trim(),
          }),
        });
        onNotify('Draf RPS / Modul Ajar selesai disusun! Periksa isinya lalu klik Terbitkan ke Kelas jika sudah sesuai.');
      } else {
        const fd = new FormData();
        fd.append('classroom_id', String(classroomId));
        fd.append('plan_type', planType);
        fd.append('topic', topic.trim());
        fd.append('file', importFile!);
        created = await api('/api/v1/lesson-plans/import', { method: 'POST', body: fd });
        onNotify('Draf adaptasi RPS lama selesai disusun! Periksa lalu terbitkan jika sudah sesuai.');
      }
      await loadPlans(created.id);
    } catch (e: any) {
      onNotify(e.message || 'Gagal menyusun RPS / Modul Ajar.');
    } finally {
      setBusy(null);
    }
  };

  // ==================== MODE 1: DAFTAR RPS / MODUL AJAR ====================
  if (viewMode === 'list') {
    return (
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">RPS & Modul Ajar</h1>
            <p className="text-[15px] text-slate-600 mt-1">
              Kelola rencana pembelajaran Anda, buat baru dengan panduan langkah demi langkah, lalu turunkan menjadi E-Book.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              onClick={() => startWizard('template')}
              className="inline-flex items-center gap-2 min-h-[46px] rounded-xl bg-teal-700 px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 transition cursor-pointer"
            >
              <Plus className="w-5 h-5" /> Buat RPS / Modul Ajar Baru
            </button>
            <button
              onClick={() => startWizard('import')}
              className="inline-flex items-center gap-2 min-h-[46px] rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[15px] font-semibold text-slate-800 hover:bg-slate-50 transition cursor-pointer"
            >
              <Upload className="w-4 h-4 text-teal-700" /> Unggah RPS Lama
            </button>
          </div>
        </div>

        {loading ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-8 text-[15px] text-slate-600">
            Memuat daftar RPS & Modul Ajar...
          </div>
        ) : plans.length === 0 ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center space-y-4">
            <div className="h-14 w-14 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center mx-auto">
              <FileText className="w-7 h-7" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-slate-900">Belum ada RPS atau Modul Ajar</h2>
              <p className="text-[15px] text-slate-600 max-w-md mx-auto">
                Mulai susun perangkat ajar pertama Anda dari template resmi Kurikulum Merdeka atau unggah file RPS lama Anda.
              </p>
            </div>
            <button
              onClick={() => startWizard('template')}
              className="inline-flex items-center gap-2 min-h-[46px] rounded-xl bg-teal-700 px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 cursor-pointer"
            >
              <Plus className="w-5 h-5" /> Buat RPS Pertama
            </button>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {plans.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4 hover:border-teal-600 transition"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-lg bg-teal-50 border border-teal-100 px-2.5 py-1 text-xs font-bold text-teal-800">
                      {p.plan_type === 'rps_pt' ? 'RPS Perguruan Tinggi' : 'Modul Ajar Kurikulum Merdeka'}
                    </span>
                    <span
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold border ${
                        p.is_published
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : 'bg-amber-50 border-amber-200 text-amber-800'
                      }`}
                    >
                      {p.is_published ? 'Terbit di Kelas' : 'Draf (Hanya Guru)'}
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-slate-900 leading-snug">{p.title}</h2>
                  <p className="text-sm text-slate-600">
                    Kelas: <strong>{getClassroomName(p.classroom_id)}</strong> • {p.meetings_count} Pertemuan
                  </p>
                  {p.drive_web_link && (
                    <div className="inline-flex items-center gap-1.5 text-sm text-emerald-700 font-medium">
                      <CheckCircle2 className="w-4 h-4" /> Sudah tersimpan di Google Drive
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2.5 pt-2 border-t border-slate-100">
                  <button
                    onClick={() => {
                      setSelectedId(p.id);
                      setViewMode('document');
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-teal-700 px-4 py-2 text-[15px] font-semibold text-white hover:bg-teal-800 cursor-pointer"
                  >
                    <FileText className="w-4 h-4" /> Buka Dokumen
                  </button>
                  <button
                    onClick={() => onProceedToEbook(p)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-[15px] font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4 text-teal-700" /> Buat E-Book
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ==================== MODE 2: WIZARD 3 LANGKAH ====================
  if (viewMode === 'wizard') {
    const selectedClassObj = classrooms.find((c) => c.id === classroomId);

    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <button
          onClick={() => setViewMode('list')}
          className="inline-flex items-center gap-2 min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-[15px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Kembali ke Daftar RPS
        </button>

        <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 space-y-6">
          {/* Indikator Langkah */}
          <div className="space-y-2">
            <div className="text-sm font-bold text-teal-700">Langkah {wizardStep} dari 3</div>
            <div className="grid grid-cols-3 gap-2">
              {[1, 2, 3].map((step) => (
                <div
                  key={step}
                  className={`h-2 rounded-full ${wizardStep >= step ? 'bg-teal-700' : 'bg-slate-200'}`}
                />
              ))}
            </div>
            <h1 className="text-2xl font-bold text-slate-900 pt-2">
              {wizardStep === 1 && 'Pilih Jenis Dokumen & Kelas'}
              {wizardStep === 2 && (sourceMode === 'template' ? 'Isi Topik & Jumlah Pertemuan' : 'Unggah File RPS Lama Anda')}
              {wizardStep === 3 && 'Periksa Ringkasan & Susun Dokumen'}
            </h1>
          </div>

          {/* LANGKAH 1 */}
          {wizardStep === 1 && (
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-2">Cara Pembuatan</label>
                <div className="grid sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setSourceMode('template')}
                    className={`text-left rounded-xl border p-4 transition cursor-pointer ${
                      sourceMode === 'template'
                        ? 'border-teal-700 bg-teal-50/70'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-[15px] font-bold text-slate-900">Buat dari Template + AI</div>
                    <p className="text-sm text-slate-600 mt-1">
                      AI mengisi draf tujuan, kegiatan pertemuan, dan asesmen secara otomatis.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSourceMode('import')}
                    className={`text-left rounded-xl border p-4 transition cursor-pointer ${
                      sourceMode === 'import'
                        ? 'border-teal-700 bg-teal-50/70'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-[15px] font-bold text-slate-900">Unggah RPS Lama</div>
                    <p className="text-sm text-slate-600 mt-1">
                      Unggah file PDF atau Word lama Anda untuk diadaptasi ke topik baru.
                    </p>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Untuk Kelas</label>
                <select
                  value={classroomId}
                  onChange={(e) => setClassroomId(Number(e.target.value))}
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-4 py-2.5 text-[15px] text-slate-900"
                >
                  {classrooms.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} — {c.subject} ({c.grade_phase})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">Standar Kurikulum</label>
                <select
                  value={planType}
                  onChange={(e) => setPlanType(e.target.value as any)}
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-4 py-2.5 text-[15px] text-slate-900"
                >
                  <option value="modul_ajar_sma_smk">Modul Ajar Kurikulum Merdeka (SMA / SMK)</option>
                  <option value="rps_pt">RPS Perguruan Tinggi (SN-Dikti / OBE)</option>
                </select>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={!classroomId}
                  onClick={() => setWizardStep(2)}
                  className="inline-flex items-center gap-2 min-h-[46px] rounded-xl bg-teal-700 px-6 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                >
                  Lanjut ke Langkah 2 <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* LANGKAH 2 */}
          {wizardStep === 2 && (
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                  Topik / Materi Pokok
                </label>
                <input
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="mis. Jaringan Komputer & Routing Dasar"
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 px-4 py-2.5 text-[15px] text-slate-900 focus:outline-none focus:border-teal-700"
                />
              </div>

              {sourceMode === 'template' ? (
                <>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Jumlah Pertemuan
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={16}
                      value={meetingsCount}
                      onChange={(e) => setMeetingsCount(Math.max(1, Math.min(16, Number(e.target.value) || 1)))}
                      className="w-full min-h-[46px] rounded-xl border border-slate-300 px-4 py-2.5 text-[15px] text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Catatan Khusus untuk AI (Opsional)
                    </label>
                    <textarea
                      rows={3}
                      value={extraNote}
                      onChange={(e) => setExtraNote(e.target.value)}
                      placeholder="mis. Tekankan praktik kelompok di laboratorium dan proyek sederhana..."
                      className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px] text-slate-900 focus:outline-none focus:border-teal-700"
                    />
                  </div>
                </>
              ) : (
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-slate-700">
                    Pilih File RPS / Modul Ajar Lama (PDF, DOCX, atau TXT)
                  </label>
                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 space-y-2">
                    <input
                      type="file"
                      accept=".pdf,.docx,.txt,.md"
                      onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                      className="text-[15px] text-slate-700 w-full"
                    />
                    {importFile && (
                      <p className="text-sm font-semibold text-teal-800">
                        File dipilih: {importFile.name}
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setWizardStep(1)}
                  className="inline-flex items-center gap-2 min-h-[46px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-[15px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" /> Kembali
                </button>
                <button
                  type="button"
                  disabled={!topic.trim() || (sourceMode === 'import' && !importFile)}
                  onClick={() => setWizardStep(3)}
                  className="inline-flex items-center gap-2 min-h-[46px] rounded-xl bg-teal-700 px-6 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                >
                  Lanjut ke Langkah 3 <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* LANGKAH 3 */}
          {wizardStep === 3 && (
            <div className="space-y-5">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 space-y-2.5 text-[15px]">
                <div className="flex justify-between gap-3">
                  <span className="text-slate-600">Cara Pembuatan</span>
                  <strong className="text-slate-900">
                    {sourceMode === 'template' ? 'Buat dari Template + AI' : 'Adaptasi RPS Lama'}
                  </strong>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-600">Kelas</span>
                  <strong className="text-slate-900">{selectedClassObj?.name || '-'}</strong>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-600">Standar</span>
                  <strong className="text-slate-900">
                    {planType === 'rps_pt' ? 'RPS Perguruan Tinggi (SN-Dikti)' : 'Modul Ajar Kurikulum Merdeka'}
                  </strong>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-600">Topik Pokok</span>
                  <strong className="text-slate-900">{topic}</strong>
                </div>
                {sourceMode === 'template' ? (
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-600">Jumlah Pertemuan</span>
                    <strong className="text-slate-900">{meetingsCount} pertemuan</strong>
                  </div>
                ) : (
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-600">File Sumber</span>
                    <strong className="text-slate-900">{importFile?.name}</strong>
                  </div>
                )}
              </div>

              <p className="text-sm text-slate-600">
                Setelah dokumen selesai disusun, Anda tetap bisa mengubah setiap bagian satu per satu dengan mudah.
              </p>

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  disabled={busy === 'create'}
                  onClick={() => setWizardStep(2)}
                  className="inline-flex items-center gap-2 min-h-[46px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-[15px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" /> Kembali
                </button>
                <button
                  type="button"
                  disabled={busy === 'create'}
                  onClick={handleGenerateOrImport}
                  className="inline-flex items-center gap-2 min-h-[48px] rounded-xl bg-teal-700 px-6 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="w-5 h-5" />
                  {busy === 'create'
                    ? 'Sedang Menyusun Dokumen...'
                    : sourceMode === 'template'
                      ? 'Susun RPS / Modul Ajar Sekarang'
                      : 'Unggah & Adaptasi Sekarang'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const handleDownloadPdf = async (plan: any) => {
    setBusy('pdf');
    try {
      const token = getToken();
      const res = await fetch(`/api/v1/lesson-plans/${plan.id}/pdf`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Gagal membuat dokumen PDF.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = (plan.title || 'RPS').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 55);
      a.download = `${safeName}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify('Dokumen PDF formal berhasil diunduh.');
    } catch (e: any) {
      onNotify(e.message || 'Gagal mengunduh PDF.');
    } finally {
      setBusy(null);
    }
  };

  const handleTogglePublish = async (plan: any, nextPub: boolean) => {
    setBusy('publish');
    try {
      await api(`/api/v1/lesson-plans/${plan.id}/publish`, {
        method: 'PATCH',
        body: JSON.stringify({ is_published: nextPub }),
      });
      setPlans((prev) => prev.map((p) => (p.id === plan.id ? { ...p, is_published: nextPub } : p)));
      onNotify(
        nextPub
          ? 'RPS / Modul Ajar berhasil diterbitkan dan kini dapat dilihat siswa di kelas!'
          : 'RPS / Modul Ajar ditarik kembali ke Draf (disembunyikan dari siswa).',
      );
    } catch (e: any) {
      onNotify(e.message || 'Gagal mengubah status terbit.');
    } finally {
      setBusy(null);
    }
  };

  // ==================== MODE 3: TAMPILAN DOKUMEN FORMAL A4 ====================
  if (!activePlan) {
    setViewMode('list');
    return null;
  }

  const infoUmum = content.informasi_umum || {};
  const identitasPt = content.identitas || {};
  const komponenInti = content.komponen_inti || {};
  const capaianPt = content.capaian || {};
  const asesmen = komponenInti.asesmen || {};
  const pengayaan = komponenInti.pengayaan_remedial || {};
  const instName = isRpsPt
    ? identitasPt.institusi || 'PERGURUAN TINGGI'
    : infoUmum.satuan_pendidikan || 'SATUAN PENDIDIKAN';
  const authorName = isRpsPt
    ? identitasPt.dosen_pengampu || 'Dosen Pengampu'
    : infoUmum.nama_penyusun || 'Guru Mata Pelajaran';

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      {/* Toolbar Atas (di luar kertas A4) */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => setViewMode('list')}
          className="inline-flex items-center gap-2 min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-[15px] font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" /> Daftar RPS
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => handleTogglePublish(activePlan, !activePlan.is_published)}
            disabled={busy === 'publish'}
            className={`inline-flex items-center gap-2 min-h-[44px] rounded-xl px-4 py-2 text-[15px] font-semibold cursor-pointer disabled:opacity-50 ${
              activePlan.is_published
                ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                : 'bg-emerald-700 text-white hover:bg-emerald-800'
            }`}
          >
            {activePlan.is_published ? <EyeOff className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
            {busy === 'publish'
              ? 'Memproses...'
              : activePlan.is_published
                ? 'Tarik ke Draf'
                : 'Terbitkan ke Kelas'}
          </button>

          <button
            onClick={() => handleDownloadPdf(activePlan)}
            disabled={busy === 'pdf'}
            className="inline-flex items-center gap-2 min-h-[44px] rounded-xl bg-slate-900 px-4 py-2 text-[15px] font-semibold text-white hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            {busy === 'pdf' ? 'Menyiapkan PDF...' : 'Unduh PDF Formal'}
          </button>

          <button
            onClick={async () => {
              setBusy('drive');
              try {
                const res = await api(`/api/v1/lesson-plans/${activePlan.id}/export-drive`, { method: 'POST' });
                setPlans((prev) =>
                  prev.map((p) => (p.id === activePlan.id ? { ...p, drive_web_link: res.drive_web_link } : p)),
                );
                onNotify('Dokumen berhasil disimpan ke Google Drive Anda.');
              } catch (e: any) {
                onNotify(e.message || 'Gagal menyimpan ke Drive.');
              } finally {
                setBusy(null);
              }
            }}
            disabled={busy === 'drive'}
            className="inline-flex items-center gap-2 min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-[15px] font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <HardDrive className="w-4 h-4 text-teal-700" />
            {busy === 'drive' ? 'Menyimpan...' : 'Simpan ke Drive'}
          </button>

          <button
            onClick={() => onProceedToEbook(activePlan)}
            className="inline-flex items-center gap-2 min-h-[44px] rounded-xl bg-teal-700 px-5 py-2 text-[15px] font-semibold text-white hover:bg-teal-800 cursor-pointer"
          >
            Buat E-Book dari RPS Ini <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Banner Status Draf / Terbit */}
      <div
        className={`no-print rounded-xl border px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-2 ${
          activePlan.is_published
            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
            : 'bg-amber-50 border-amber-200 text-amber-950'
        }`}
      >
        <span>
          {activePlan.is_published
            ? 'Status: Sudah Diterbitkan — Siswa di kelas dapat melihat panduan RPS ini.'
            : 'Status: Masih Draf (Hanya Guru) — Periksa dan ubah bagian yang perlu, lalu klik "Terbitkan ke Kelas" jika sudah oke.'}
        </span>
      </div>

      {/* Lembar Kertas A4 Formal Resmi */}
      <article className="bg-white border border-stone-300 shadow-sm p-6 sm:p-12 space-y-7 font-editorial text-[#111111]">
        {/* Kop Resmi Dokumen */}
        <header className="relative text-center border-b-4 border-double border-stone-900 pb-4 space-y-1">
          <div className="text-lg sm:text-xl font-bold uppercase tracking-wide">{instName}</div>
          <div className="text-base font-bold uppercase">
            {isRpsPt ? 'RENCANA PEMBELAJARAN SEMESTER (RPS) — SN-DIKTI' : 'MODUL AJAR KURIKULUM MERDEKA'}
          </div>
          <div className="text-[15px] text-stone-700">{activePlan.title}</div>
          <button
            onClick={() => openSectionEditor({ section: 'identity' })}
            className="no-print sm:absolute sm:top-0 sm:right-0 mt-2 sm:mt-0 font-sans inline-flex items-center gap-1.5 min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 hover:border-teal-700 hover:text-teal-800 cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" /> Ubah Identitas
          </button>
        </header>

        {/* A. Tabel Identitas Resmi */}
        <section className="space-y-2.5">
          <h2 className="text-sm font-bold uppercase tracking-wider border-b border-stone-700 pb-1">
            A. Identitas Dokumen
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-stone-800 text-[14.5px]">
              <tbody>
                {(isRpsPt
                  ? [
                      ['Institusi / Fakultas', identitasPt.institusi],
                      ['Program Studi', identitasPt.program_studi],
                      ['Mata Kuliah', `${identitasPt.mata_kuliah || '-'} (${identitasPt.kode_mk || '-'})`],
                      ['Bobot SKS', identitasPt.sks],
                      ['Dosen Pengampu', identitasPt.dosen_pengampu],
                      ['Topik / Fokus Kajian', identitasPt.topik_fokus || activePlan.topic],
                    ]
                  : [
                      ['Nama Penyusun', infoUmum.nama_penyusun],
                      ['Satuan Pendidikan', infoUmum.satuan_pendidikan],
                      ['Tahun Penyusunan', infoUmum.tahun_penyusunan || '2026/2027'],
                      ['Jenjang / Fase / Kelas', `${infoUmum.jenjang || 'SMA'} — ${infoUmum.fase_kelas || '-'}`],
                      ['Mata Pelajaran', infoUmum.mata_pelajaran],
                      ['Topik / Materi Pokok', infoUmum.topik || activePlan.topic],
                      ['Alokasi Waktu', infoUmum.alokasi_waktu || `${activePlan.meetings_count} Pertemuan`],
                      ['Model Pembelajaran', infoUmum.model_pembelajaran],
                    ]
                ).map(([label, val]) => (
                  <tr key={String(label)}>
                    <td className="border border-stone-800 bg-stone-100 px-3.5 py-2 font-bold w-1/3">
                      {label}
                    </td>
                    <td className="border border-stone-800 px-3.5 py-2">{val || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* B. Capaian & Tujuan Pembelajaran */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-stone-700 pb-1">
            <h2 className="text-sm font-bold uppercase tracking-wider">
              {isRpsPt ? 'B. Capaian Pembelajaran (CPL & CPMK)' : 'B. Capaian & Tujuan Pembelajaran'}
            </h2>
            <button
              onClick={() => openSectionEditor({ section: 'outcomes' })}
              className="no-print font-sans inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-teal-700 hover:text-teal-800 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" /> Ubah
            </button>
          </div>

          {isRpsPt ? (
            <div className="space-y-3 text-[15px] leading-relaxed text-justify">
              <p>
                <strong>Capaian Pembelajaran Lulusan (CPL):</strong> {capaianPt.cpl || '-'}
              </p>
              {Array.isArray(capaianPt.cpmk) && capaianPt.cpmk.length > 0 && (
                <div>
                  <strong>Capaian Pembelajaran Mata Kuliah (CPMK):</strong>
                  <ol className="list-decimal pl-6 mt-1 space-y-1">
                    {capaianPt.cpmk.map((c: string, i: number) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 text-[15px] leading-relaxed text-justify">
              <p>
                <strong>Capaian Pembelajaran (CP):</strong> {komponenInti.capaian_pembelajaran || '-'}
              </p>
              {Array.isArray(komponenInti.tujuan_pembelajaran) && komponenInti.tujuan_pembelajaran.length > 0 && (
                <div>
                  <strong>Tujuan Pembelajaran (TP):</strong>
                  <ol className="list-decimal pl-6 mt-1 space-y-1">
                    {komponenInti.tujuan_pembelajaran.map((tp: string, i: number) => (
                      <li key={i}>{tp}</li>
                    ))}
                  </ol>
                </div>
              )}
              {komponenInti.pemahaman_bermakna && (
                <p>
                  <strong>Pemahaman Bermakna:</strong> {komponenInti.pemahaman_bermakna}
                </p>
              )}
            </div>
          )}
        </section>

        {/* C. Matriks Rencana Pertemuan Formal */}
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider border-b border-stone-700 pb-1">
            C. Matriks Rencana Pertemuan ({meetingsList.length} Pertemuan)
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-stone-800 text-[14px] leading-relaxed">
              <thead>
                <tr className="bg-stone-100">
                  <th className="border border-stone-800 px-2.5 py-2 text-center w-14">
                    {isRpsPt ? 'Mg.' : 'Pert.'}
                  </th>
                  <th className="border border-stone-800 px-3 py-2 text-left">
                    {isRpsPt ? 'Judul & Sub-CPMK' : 'Judul Pertemuan'}
                  </th>
                  <th className="border border-stone-800 px-3 py-2 text-left">
                    {isRpsPt ? 'Bahan Kajian / Materi' : 'Pendahuluan & Kegiatan Inti'}
                  </th>
                  <th className="border border-stone-800 px-3 py-2 text-left">
                    {isRpsPt ? 'Metode & Waktu' : 'Penutup & Diferensiasi'}
                  </th>
                  <th className="no-print border border-stone-800 px-2 py-2 text-center font-sans w-20">
                    Ubah
                  </th>
                </tr>
              </thead>
              <tbody>
                {meetingsList.map((m: any, idx: number) => (
                  <tr key={idx} className="align-top">
                    <td className="border border-stone-800 px-2.5 py-2.5 text-center font-bold">
                      {m.pertemuan_ke || idx + 1}
                    </td>
                    <td className="border border-stone-800 px-3 py-2.5">
                      <div className="font-bold">{m.judul_pertemuan || `Pertemuan ${idx + 1}`}</div>
                      {isRpsPt && m.sub_cpmk && <div className="mt-1">{m.sub_cpmk}</div>}
                    </td>
                    <td className="border border-stone-800 px-3 py-2.5">
                      {isRpsPt ? (
                        m.bahan_kajian || '-'
                      ) : (
                        <div className="space-y-1.5">
                          {m.pendahuluan && (
                            <div>
                              <strong>Pendahuluan:</strong> {m.pendahuluan}
                            </div>
                          )}
                          <div>
                            <strong>Inti:</strong> {m.inti || '-'}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="border border-stone-800 px-3 py-2.5">
                      {isRpsPt ? (
                        <div>
                          <div>{m.metode || '-'}</div>
                          {m.estimasi_waktu && <div className="italic text-stone-600 mt-1">{m.estimasi_waktu}</div>}
                        </div>
                      ) : (
                        <div className="space-y-1.5">
                          {m.penutup && (
                            <div>
                              <strong>Penutup:</strong> {m.penutup}
                            </div>
                          )}
                          {m.diferensiasi && (
                            <div className="italic">
                              <strong>Diferensiasi:</strong> {m.diferensiasi}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="no-print border border-stone-800 px-2 py-2.5 text-center font-sans">
                      <button
                        onClick={() => openSectionEditor({ section: 'meeting', index: idx })}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-teal-700 hover:text-teal-800 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Ubah
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* D. Asesmen & Lampiran */}
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2 border-b border-stone-700 pb-1">
            <h2 className="text-sm font-bold uppercase tracking-wider">
              {isRpsPt ? 'D. Komponen Penilaian & Daftar Pustaka' : 'D. Asesmen & Lampiran'}
            </h2>
            <button
              onClick={() => openSectionEditor({ section: 'assessment' })}
              className="no-print font-sans inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-teal-700 hover:text-teal-800 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" /> Ubah
            </button>
          </div>

          {isRpsPt ? (
            <div className="space-y-3 text-[14.5px]">
              <table className="w-full border-collapse border border-stone-800">
                <thead>
                  <tr className="bg-stone-100">
                    <th className="border border-stone-800 px-3 py-2 text-left">Komponen Penilaian</th>
                    <th className="border border-stone-800 px-3 py-2 text-center w-32">Bobot (%)</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-stone-800 px-3 py-2">Partisipasi &amp; Tugas Terstruktur</td>
                    <td className="border border-stone-800 px-3 py-2 text-center">{content.bobot_penilaian?.partisipasi_tugas ?? 30}%</td>
                  </tr>
                  <tr>
                    <td className="border border-stone-800 px-3 py-2">Ujian Tengah Semester (UTS)</td>
                    <td className="border border-stone-800 px-3 py-2 text-center">{content.bobot_penilaian?.uts ?? 30}%</td>
                  </tr>
                  <tr>
                    <td className="border border-stone-800 px-3 py-2">Ujian Akhir Semester (UAS)</td>
                    <td className="border border-stone-800 px-3 py-2 text-center">{content.bobot_penilaian?.uas ?? 40}%</td>
                  </tr>
                </tbody>
              </table>
              {Array.isArray(content.daftar_pustaka) && content.daftar_pustaka.length > 0 && (
                <div>
                  <strong>Daftar Pustaka:</strong>
                  <ol className="list-decimal pl-6 mt-1 space-y-1">
                    {content.daftar_pustaka.map((d: string, i: number) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 text-[14.5px]">
              <table className="w-full border-collapse border border-stone-800">
                <tbody>
                  {[
                    ['Asesmen Diagnostik', asesmen.diagnostik],
                    ['Asesmen Formatif', asesmen.formatif],
                    ['Asesmen Sumatif', asesmen.sumatif],
                    ['Pengayaan', pengayaan.pengayaan],
                    ['Remedial', pengayaan.remedial],
                    ['Ringkasan LKPD', content.lampiran?.lkpd_ringkas],
                  ].map(([k, v]) => (
                    <tr key={String(k)}>
                      <td className="border border-stone-800 bg-stone-100 px-3.5 py-2 font-bold w-1/4">{k}</td>
                      <td className="border border-stone-800 px-3.5 py-2">{v || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Blok Pengesahan / Tanda Tangan Resmi */}
        <footer className="pt-8 grid grid-cols-2 gap-8 text-center text-[14.5px]">
          <div className="space-y-14">
            <div>{isRpsPt ? 'Mengetahui, Ketua Program Studi' : 'Mengetahui, Kepala Sekolah'}</div>
            <div className="font-bold">( ___________________________ )</div>
          </div>
          <div className="space-y-14">
            <div>
              <div>{new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
              <div>{isRpsPt ? 'Dosen Pengampu' : 'Guru Mata Pelajaran'}</div>
            </div>
            <div className="font-bold">{authorName}</div>
          </div>
        </footer>
      </article>

      {/* PANEL EDIT SATU BAGIAN (SLIDE-OVER DRAWER) */}
      {editTarget && draftJson && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/40 flex justify-end">
          <div className="w-full max-w-lg bg-white h-full shadow-xl border-l border-slate-200 flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <h3 className="text-lg font-bold text-slate-900">
                {editTarget.section === 'identity' && 'Ubah Judul & Identitas'}
                {editTarget.section === 'outcomes' && 'Ubah Capaian & Tujuan'}
                {editTarget.section === 'meeting' && `Ubah Pertemuan ${editTarget.index + 1}`}
                {editTarget.section === 'assessment' && 'Ubah Asesmen & Lampiran'}
              </h3>
              <button
                onClick={() => setEditTarget(null)}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {editTarget.section === 'identity' && (
                <>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">Judul Dokumen</label>
                    <input
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                    />
                  </div>
                  {!isRpsPt && draftJson.informasi_umum && (
                    <>
                      <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-1.5">Alokasi Waktu</label>
                        <input
                          value={draftJson.informasi_umum.alokasi_waktu || ''}
                          onChange={(e) =>
                            setDraftJson((p: any) => ({
                              ...p,
                              informasi_umum: { ...p.informasi_umum, alokasi_waktu: e.target.value },
                            }))
                          }
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-1.5">Model Pembelajaran</label>
                        <input
                          value={draftJson.informasi_umum.model_pembelajaran || ''}
                          onChange={(e) =>
                            setDraftJson((p: any) => ({
                              ...p,
                              informasi_umum: { ...p.informasi_umum, model_pembelajaran: e.target.value },
                            }))
                          }
                          className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                        />
                      </div>
                    </>
                  )}
                </>
              )}

              {editTarget.section === 'outcomes' && !isRpsPt && (
                <>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">Capaian Pembelajaran (CP)</label>
                    <textarea
                      rows={4}
                      value={draftJson.komponen_inti?.capaian_pembelajaran || ''}
                      onChange={(e) =>
                        setDraftJson((p: any) => ({
                          ...p,
                          komponen_inti: { ...p.komponen_inti, capaian_pembelajaran: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Tujuan Pembelajaran (1 baris = 1 poin)
                    </label>
                    <textarea
                      rows={5}
                      value={(draftJson.komponen_inti?.tujuan_pembelajaran || []).join('\n')}
                      onChange={(e) =>
                        setDraftJson((p: any) => ({
                          ...p,
                          komponen_inti: {
                            ...p.komponen_inti,
                            tujuan_pembelajaran: e.target.value.split('\n').filter((x) => x.trim()),
                          },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">Pemahaman Bermakna</label>
                    <textarea
                      rows={3}
                      value={draftJson.komponen_inti?.pemahaman_bermakna || ''}
                      onChange={(e) =>
                        setDraftJson((p: any) => ({
                          ...p,
                          komponen_inti: { ...p.komponen_inti, pemahaman_bermakna: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px]"
                    />
                  </div>
                </>
              )}

              {editTarget.section === 'outcomes' && isRpsPt && (
                <>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">Capaian Pembelajaran Lulusan (CPL)</label>
                    <textarea
                      rows={4}
                      value={draftJson.capaian?.cpl || ''}
                      onChange={(e) =>
                        setDraftJson((p: any) => ({ ...p, capaian: { ...p.capaian, cpl: e.target.value } }))
                      }
                      className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">CPMK (1 baris = 1 poin)</label>
                    <textarea
                      rows={4}
                      value={(draftJson.capaian?.cpmk || []).join('\n')}
                      onChange={(e) =>
                        setDraftJson((p: any) => ({
                          ...p,
                          capaian: { ...p.capaian, cpmk: e.target.value.split('\n').filter((x) => x.trim()) },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px]"
                    />
                  </div>
                </>
              )}

              {editTarget.section === 'meeting' && (() => {
                const idx = editTarget.index;
                const arr = isRpsPt ? draftJson.pertemuan || [] : draftJson.komponen_inti?.pertemuan || [];
                const m = arr[idx] || {};
                const patchMeeting = (field: string, val: string) => {
                  setDraftJson((prev: any) => {
                    const next = JSON.parse(JSON.stringify(prev));
                    const targetArr = isRpsPt ? next.pertemuan : next.komponen_inti.pertemuan;
                    targetArr[idx][field] = val;
                    return next;
                  });
                };

                return (
                  <>
                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1.5">Judul Pertemuan</label>
                      <input
                        value={m.judul_pertemuan || ''}
                        onChange={(e) => patchMeeting('judul_pertemuan', e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                      />
                    </div>
                    {isRpsPt ? (
                      <>
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-1.5">Sub-CPMK</label>
                          <textarea
                            rows={3}
                            value={m.sub_cpmk || ''}
                            onChange={(e) => patchMeeting('sub_cpmk', e.target.value)}
                            className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px]"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-1.5">Bahan Kajian / Materi</label>
                          <textarea
                            rows={3}
                            value={m.bahan_kajian || ''}
                            onChange={(e) => patchMeeting('bahan_kajian', e.target.value)}
                            className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px]"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-1.5">Metode Pembelajaran</label>
                          <input
                            value={m.metode || ''}
                            onChange={(e) => patchMeeting('metode', e.target.value)}
                            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-1.5">Pendahuluan</label>
                          <textarea
                            rows={2}
                            value={m.pendahuluan || ''}
                            onChange={(e) => patchMeeting('pendahuluan', e.target.value)}
                            className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px]"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-1.5">Kegiatan Inti</label>
                          <textarea
                            rows={4}
                            value={m.inti || ''}
                            onChange={(e) => patchMeeting('inti', e.target.value)}
                            className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px]"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-1.5">Penutup</label>
                          <textarea
                            rows={2}
                            value={m.penutup || ''}
                            onChange={(e) => patchMeeting('penutup', e.target.value)}
                            className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px]"
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-semibold text-slate-700 mb-1.5">Diferensiasi</label>
                          <textarea
                            rows={2}
                            value={m.diferensiasi || ''}
                            onChange={(e) => patchMeeting('diferensiasi', e.target.value)}
                            className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px]"
                          />
                        </div>
                      </>
                    )}
                  </>
                );
              })()}

              {editTarget.section === 'assessment' && !isRpsPt && (
                <>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">Asesmen Diagnostik</label>
                    <textarea
                      rows={2}
                      value={draftJson.komponen_inti?.asesmen?.diagnostik || ''}
                      onChange={(e) =>
                        setDraftJson((p: any) => ({
                          ...p,
                          komponen_inti: {
                            ...p.komponen_inti,
                            asesmen: { ...(p.komponen_inti?.asesmen || {}), diagnostik: e.target.value },
                          },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">Asesmen Formatif</label>
                    <textarea
                      rows={2}
                      value={draftJson.komponen_inti?.asesmen?.formatif || ''}
                      onChange={(e) =>
                        setDraftJson((p: any) => ({
                          ...p,
                          komponen_inti: {
                            ...p.komponen_inti,
                            asesmen: { ...(p.komponen_inti?.asesmen || {}), formatif: e.target.value },
                          },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">Asesmen Sumatif</label>
                    <textarea
                      rows={2}
                      value={draftJson.komponen_inti?.asesmen?.sumatif || ''}
                      onChange={(e) =>
                        setDraftJson((p: any) => ({
                          ...p,
                          komponen_inti: {
                            ...p.komponen_inti,
                            asesmen: { ...(p.komponen_inti?.asesmen || {}), sumatif: e.target.value },
                          },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">Ringkasan LKPD</label>
                    <textarea
                      rows={3}
                      value={draftJson.lampiran?.lkpd_ringkas || ''}
                      onChange={(e) =>
                        setDraftJson((p: any) => ({
                          ...p,
                          lampiran: { ...(p.lampiran || {}), lkpd_ringkas: e.target.value },
                        }))
                      }
                      className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px]"
                    />
                  </div>
                </>
              )}

              {editTarget.section === 'assessment' && isRpsPt && (
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Daftar Pustaka (1 baris = 1 referensi)
                  </label>
                  <textarea
                    rows={5}
                    value={(draftJson.daftar_pustaka || []).join('\n')}
                    onChange={(e) =>
                      setDraftJson((p: any) => ({
                        ...p,
                        daftar_pustaka: e.target.value.split('\n').filter((x) => x.trim()),
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px]"
                  />
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 flex items-center justify-end gap-2.5 bg-slate-50">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-[15px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={busy === 'save_section'}
                onClick={saveSectionEdit}
                className="inline-flex items-center gap-2 min-h-[44px] rounded-xl bg-teal-700 px-5 py-2 text-[15px] font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {busy === 'save_section' ? 'Menyimpan...' : 'Simpan Bagian Ini'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

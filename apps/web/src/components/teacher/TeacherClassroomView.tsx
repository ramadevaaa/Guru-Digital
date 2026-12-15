import { useEffect, useState } from 'react';
import {
  BookOpen,
  Bot,
  Check,
  ClipboardCheck,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Globe,
  HelpCircle,
  MessageSquare,
  Plus,
  Save,
  Send,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { api, getToken } from '../../lib/api';

const BANNER_COLORS: Record<string, string> = {
  teal: 'bg-teal-700',
  emerald: 'bg-emerald-700',
  blue: 'bg-sky-700',
  amber: 'bg-amber-700',
  slate: 'bg-slate-800',
};

export function TeacherClassroomView({
  classroom,
  onOpenBook,
  onOpenAiAssistant,
  onNotify,
}: {
  classroom: any;
  onOpenBook: (bookId: number) => void;
  onOpenAiAssistant: () => void;
  onNotify: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<'forum' | 'assignments' | 'assessments' | 'materials' | 'students'>('forum');

  // Data states
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [ebooks, setEbooks] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [quizzes, setQuizzes] = useState<any[]>([]);
  const [exams, setExams] = useState<any[]>([]);
  const [people, setPeople] = useState<any>(null);
  const [gradebook, setGradebook] = useState<any>(null);
  const [proctorExamId, setProctorExamId] = useState<number | null>(null);
  const [proctor, setProctor] = useState<any>(null);

  // Forum & copy states
  const [annText, setAnnText] = useState('');
  const [commentDrafts, setCommentDrafts] = useState<Record<number, string>>({});
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Create modal
  const [modal, setModal] = useState<null | 'assignment' | 'quiz' | 'exam'>(null);
  const [fTitle, setFTitle] = useState('');
  const [fBody, setFBody] = useState('');
  const [fCount, setFCount] = useState(5);
  const [fDuration, setFDuration] = useState(30);
  const [fPenalty, setFPenalty] = useState(5);
  const [busy, setBusy] = useState(false);

  // Grading modal
  const [gradingAssignment, setGradingAssignment] = useState<any>(null);
  const [submissions, setSubmissions] = useState<any[]>([]);

  // Question editor modal (for both Quiz and Exam — Teacher NEVER "takes" student quiz!)
  const [editingQuestions, setEditingQuestions] = useState<{
    kind: 'quiz' | 'exam';
    id: number;
    title: string;
    items: any[];
  } | null>(null);
  const [savingQuestions, setSavingQuestions] = useState(false);

  const loadAll = async () => {
    const cid = classroom.id;
    const [anns, pls, ebs, asg, qzs, exs, ppl, gb] = await Promise.all([
      api(`/api/v1/classrooms/${cid}/announcements`),
      api(`/api/v1/lesson-plans?classroom_id=${cid}`),
      api(`/api/v1/ebooks?classroom_id=${cid}`),
      api(`/api/v1/classrooms/${cid}/assignments`),
      api(`/api/v1/classrooms/${cid}/quizzes`),
      api(`/api/v1/exams?classroom_id=${cid}`),
      api(`/api/v1/classrooms/${cid}/people`),
      api(`/api/v1/classrooms/${cid}/gradebook`),
    ]);
    setAnnouncements(anns);
    setPlans(pls);
    setEbooks(ebs);
    setAssignments(asg);
    setQuizzes(qzs);
    setExams(exs);
    setPeople(ppl);
    setGradebook(gb);

    const targetExamId = proctorExamId && exs.some((e: any) => e.id === proctorExamId) ? proctorExamId : exs[0]?.id || null;
    setProctorExamId(targetExamId);
    if (targetExamId) {
      setProctor(await api(`/api/v1/exams/${targetExamId}/proctor`));
    } else {
      setProctor(null);
    }
  };

  useEffect(() => {
    loadAll().catch((e) => onNotify(e.message));
  }, [classroom.id]);

  const copyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(label);
      onNotify(`${label} berhasil disalin.`);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      onNotify(`Salin manual: ${text}`);
    }
  };

  const downloadPlanPdf = async (planId: number, title: string) => {
    try {
      const token = getToken();
      const res = await fetch(`/api/v1/lesson-plans/${planId}/pdf`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Gagal mengunduh PDF dokumen.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 50)}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      onNotify('PDF formal RPS / Modul Ajar berhasil diunduh.');
    } catch (e: any) {
      onNotify(e.message || 'Gagal mengunduh PDF.');
    }
  };

  const bannerCls = BANNER_COLORS[classroom.banner_color] || BANNER_COLORS.teal;

  const tabs: { id: typeof subTab; label: string }[] = [
    { id: 'forum', label: 'Forum' },
    { id: 'assignments', label: 'Tugas & Penilaian' },
    { id: 'assessments', label: 'Kuis & Ujian' },
    { id: 'materials', label: 'RPS & E-Book' },
    { id: 'students', label: 'Siswa & Buku Nilai' },
  ];

  return (
    <div className="space-y-5">
      {/* Tab Bar Pengelolaan Kelas Guru */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white -mx-4 px-4 sm:mx-0 sm:px-0 sm:bg-transparent">
        <div className="flex items-center gap-1 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`min-h-[44px] px-4 py-2.5 text-[15px] font-semibold border-b-2 transition whitespace-nowrap cursor-pointer ${
                subTab === t.id
                  ? 'border-teal-700 text-teal-800'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/60'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          onClick={onOpenAiAssistant}
          className="mb-2 sm:mb-0 inline-flex items-center gap-2 min-h-[40px] rounded-xl bg-teal-50 border border-teal-200 px-3.5 py-1.5 text-sm font-semibold text-teal-900 hover:bg-teal-100 cursor-pointer"
        >
          <Bot className="w-4 h-4 text-teal-700" /> AI Asisten Guru
        </button>
      </div>

      {/* ==================== TAB 1: FORUM & PENGUMUMAN GURU ==================== */}
      {subTab === 'forum' && (
        <div className="space-y-5 max-w-5xl mx-auto">
          <div className={`rounded-2xl p-6 sm:p-7 text-white ${bannerCls} flex flex-wrap items-end justify-between gap-4`}>
            <div className="space-y-1.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-white/80">
                Pengelolaan Kelas • {classroom.subject} • {classroom.grade_phase}
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{classroom.name}</h1>
              <p className="text-[15px] text-white/90">
                {people?.students?.length ?? classroom.student_count ?? 0} siswa terdaftar
              </p>
            </div>

            <div className="rounded-xl bg-white/15 border border-white/25 px-4 py-3 flex items-center gap-3">
              <div>
                <div className="text-xs text-white/80">Kode Undangan Siswa</div>
                <div className="text-xl font-mono font-bold tracking-wider">{classroom.class_code}</div>
              </div>
              <button
                onClick={() => copyText(classroom.class_code, 'Kode kelas')}
                className="inline-flex items-center gap-1.5 min-h-[40px] rounded-lg bg-white text-teal-900 px-3 py-1.5 text-sm font-semibold hover:bg-teal-50 cursor-pointer"
              >
                {copiedCode === 'Kode kelas' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                Salin
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Ringkasan Admin Kelas */}
            <aside className="lg:col-span-4 space-y-4">
              <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
                <h2 className="text-base font-bold text-slate-900">Ringkasan Kelas</h2>
                <div className="space-y-2 text-[15px] text-slate-700">
                  <div className="flex justify-between">
                    <span>Tugas aktif</span>
                    <strong>{assignments.length}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Kuis latihan</span>
                    <strong>{quizzes.length}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Ujian terjadwal</span>
                    <strong>{exams.length}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>RPS & E-Book</span>
                    <strong>{plans.length} RPS · {ebooks.length} Buku</strong>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <button
                    onClick={() => {
                      setFTitle('');
                      setFBody('');
                      setModal('assignment');
                    }}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-teal-700 px-4 py-2 text-[15px] font-semibold text-white hover:bg-teal-800 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Buat Tugas Baru
                  </button>
                  <button
                    onClick={() => setSubTab('assessments')}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-[15px] font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                  >
                    Kelola Kuis & Ujian
                  </button>
                </div>
              </div>
            </aside>

            {/* Pengumuman & Komentar */}
            <div className="lg:col-span-8 space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!annText.trim()) return;
                  await api(`/api/v1/classrooms/${classroom.id}/announcements`, {
                    method: 'POST',
                    body: JSON.stringify({ content: annText }),
                  });
                  setAnnText('');
                  await loadAll();
                  onNotify('Pengumuman berhasil dikirim ke forum kelas.');
                }}
                className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3"
              >
                <label className="block text-sm font-bold text-slate-800">Tulis Pengumuman untuk Siswa</label>
                <textarea
                  rows={3}
                  value={annText}
                  onChange={(e) => setAnnText(e.target.value)}
                  placeholder="Tulis pengumuman jadwal, materi yang perlu dibaca, atau pengingat tugas..."
                  className="w-full rounded-xl border border-slate-300 p-3 text-[15px] text-slate-900 focus:outline-none focus:border-teal-700"
                />
                <div className="flex justify-end">
                  <button
                    disabled={!annText.trim()}
                    className="inline-flex items-center gap-2 min-h-[44px] rounded-xl bg-teal-700 px-5 py-2 text-[15px] font-semibold text-white hover:bg-teal-800 disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="w-4 h-4" /> Posting Pengumuman
                  </button>
                </div>
              </form>

              {announcements.map((a) => (
                <div key={a.id} className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
                  <div className="p-5 space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-10 rounded-full bg-teal-700 text-white flex items-center justify-center text-sm font-bold">
                        {a.author_name?.[0] || 'G'}
                      </div>
                      <div>
                        <div className="text-[15px] font-bold text-slate-900">{a.author_name}</div>
                        <div className="text-xs text-slate-500">
                          {new Date(a.created_at).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                          })}
                        </div>
                      </div>
                    </div>
                    <p className="text-[15px] text-slate-800 leading-relaxed whitespace-pre-line">{a.content}</p>
                  </div>

                  <div className="border-t border-slate-100 bg-slate-50/70 px-5 py-3.5 space-y-3">
                    {a.comments?.length > 0 && (
                      <div className="space-y-2.5">
                        <div className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5" /> {a.comments.length} komentar siswa
                        </div>
                        {a.comments.map((cm: any) => (
                          <div key={cm.id} className="flex items-start gap-2.5">
                            <div className="h-7 w-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-xs font-bold shrink-0">
                              {cm.author_name?.[0]}
                            </div>
                            <div className="text-sm">
                              <span className="font-semibold text-slate-900 mr-2">{cm.author_name}</span>
                              <p className="text-slate-700 mt-0.5">{cm.content}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const txt = (commentDrafts[a.id] || '').trim();
                        if (!txt) return;
                        await api(`/api/v1/announcements/${a.id}/comments`, {
                          method: 'POST',
                          body: JSON.stringify({ content: txt }),
                        });
                        setCommentDrafts((p) => ({ ...p, [a.id]: '' }));
                        await loadAll();
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        value={commentDrafts[a.id] || ''}
                        onChange={(e) => setCommentDrafts((p) => ({ ...p, [a.id]: e.target.value }))}
                        placeholder="Balas komentar siswa..."
                        className="flex-1 min-h-[42px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:outline-none focus:border-teal-700"
                      />
                      <button className="min-h-[42px] rounded-xl bg-white border border-slate-300 px-4 text-sm font-semibold text-teal-800 hover:bg-teal-50 cursor-pointer">
                        Balas
                      </button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: TUGAS & PENILAIAN (KHUSUS GURU) ==================== */}
      {subTab === 'assignments' && (
        <div className="max-w-5xl mx-auto space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Tugas & Penilaian Siswa</h2>
              <p className="text-[15px] text-slate-600">
                Buat tugas untuk siswa, periksa jawaban yang masuk, lalu berikan nilai dan catatan umpan balik.
              </p>
            </div>
            <button
              onClick={() => {
                setFTitle('');
                setFBody('');
                setModal('assignment');
              }}
              className="inline-flex items-center gap-2 min-h-[46px] rounded-xl bg-teal-700 px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 cursor-pointer"
            >
              <Plus className="w-5 h-5" /> Buat Tugas Baru
            </button>
          </div>

          {assignments.length === 0 ? (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-[15px] text-slate-600">
              Belum ada tugas di kelas ini. Klik <strong>Buat Tugas Baru</strong> untuk menambahkan.
            </div>
          ) : (
            <div className="space-y-3.5">
              {assignments.map((a) => (
                <div
                  key={a.id}
                  className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-wrap items-start justify-between gap-4"
                >
                  <div className="space-y-1.5 flex-1 min-w-[240px]">
                    <div className="flex items-center gap-2">
                      <ClipboardCheck className="w-5 h-5 text-teal-700 shrink-0" />
                      <h3 className="text-lg font-bold text-slate-900">{a.title}</h3>
                    </div>
                    <p className="text-[15px] text-slate-700 leading-relaxed">{a.instructions}</p>
                    <div className="text-sm text-slate-600 pt-1">
                      Tenggat:{' '}
                      <strong>
                        {a.due_at ? new Date(a.due_at).toLocaleDateString('id-ID') : 'Tanpa batas waktu'}
                      </strong>{' '}
                      • Sudah mengumpulkan: <strong>{a.submission_count} siswa</strong>
                    </div>
                  </div>
                  <button
                    onClick={async () => {
                      setGradingAssignment(a);
                      setSubmissions(await api(`/api/v1/assignments/${a.id}/submissions`));
                    }}
                    className="inline-flex items-center gap-2 min-h-[46px] rounded-xl bg-teal-700 px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 cursor-pointer shrink-0"
                  >
                    Periksa & Beri Nilai ({a.submission_count})
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: KUIS & UJIAN (100% ADMIN GURU, BUKAN KERJAKAN KUIS) ==================== */}
      {subTab === 'assessments' && (
        <div className="max-w-5xl mx-auto space-y-8">
          {/* Bagian A: Kuis Latihan (Formatif) */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Kelola Kuis Latihan Siswa</h2>
                <p className="text-[15px] text-slate-600">
                  Kuis latihan dikerjakan siswa secara santai dengan pembahasan otomatis. Anda dapat meninjau dan menyunting butir soal serta kunci jawabannya di sini.
                </p>
              </div>
              <button
                onClick={() => {
                  setFTitle('');
                  setFCount(5);
                  setModal('quiz');
                }}
                className="inline-flex items-center gap-2 min-h-[46px] rounded-xl bg-teal-700 px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 cursor-pointer"
              >
                <Plus className="w-5 h-5" /> Buat Kuis Latihan
              </button>
            </div>

            {quizzes.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-6 text-[15px] text-slate-600">
                Belum ada kuis latihan untuk kelas ini.
              </div>
            ) : (
              <div className="space-y-3">
                {quizzes.map((q) => (
                  <div
                    key={q.id}
                    className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="h-11 w-11 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                        <HelpCircle className="w-5 h-5" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-slate-900">{q.title}</h3>
                        <p className="text-sm text-slate-600 mt-0.5">
                          {q.questions?.length || 0} butir soal pilihan ganda • Aktif untuk siswa
                        </p>
                      </div>
                    </div>

                    <button
                      onClick={() =>
                        setEditingQuestions({
                          kind: 'quiz',
                          id: q.id,
                          title: q.title,
                          items: JSON.parse(JSON.stringify(q.questions || [])),
                        })
                      }
                      className="inline-flex items-center gap-2 min-h-[44px] rounded-xl border border-teal-700 bg-white px-4 py-2 text-[15px] font-semibold text-teal-900 hover:bg-teal-50 cursor-pointer"
                    >
                      <Edit3 className="w-4 h-4" /> Kelola & Sunting Soal
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Bagian B: Ujian Anti-Curang */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Kelola Ujian Anti-Curang</h2>
                <p className="text-[15px] text-slate-600">
                  Bagikan kode ujian kepada siswa saat jam ujian dimulai, simpan kode buka kunci khusus guru, dan pantau pengawasan ujian.
                </p>
              </div>
              <button
                onClick={() => {
                  setFTitle('');
                  setFDuration(30);
                  setFPenalty(5);
                  setModal('exam');
                }}
                className="inline-flex items-center gap-2 min-h-[46px] rounded-xl bg-slate-900 px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                <ShieldAlert className="w-5 h-5" /> Buat Ujian Baru
              </button>
            </div>

            {exams.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-6 text-[15px] text-slate-600">
                Belum ada ujian terjadwal di kelas ini.
              </div>
            ) : (
              <div className="space-y-3.5">
                {exams.map((ex) => (
                  <div key={ex.id} className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <h3 className="text-lg font-bold text-slate-900">{ex.title}</h3>
                        <div className="text-sm text-slate-600">
                          {ex.question_count} soal • Durasi {ex.duration_minutes} menit • Penalti -{ex.penalty_per_violation} poin/pelanggaran
                        </div>
                        <div className="flex flex-wrap gap-2.5 pt-1 text-sm">
                          <span className="rounded-lg bg-slate-100 border border-slate-200 px-3 py-1 font-mono font-bold text-slate-900">
                            Kode Ujian Siswa: {ex.exam_code}
                          </span>
                          {ex.unlock_code && (
                            <span className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-1 font-mono font-bold text-amber-900">
                              Kode Buka Kunci Guru: {ex.unlock_code}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() =>
                            copyText(
                              `Kode Ujian: ${ex.exam_code}\nTautan Ujian: ${ex.exam_url}`,
                              `Info Ujian ${ex.exam_code}`,
                            )
                          }
                          className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                        >
                          <Copy className="w-4 h-4 text-teal-700" /> Salin Info Siswa
                        </button>
                        <button
                          onClick={() =>
                            setEditingQuestions({
                              kind: 'exam',
                              id: ex.id,
                              title: ex.title,
                              items: JSON.parse(JSON.stringify(ex.questions_json || [])),
                            })
                          }
                          className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" /> Sunting Soal
                        </button>
                        <button
                          onClick={async () => {
                            setProctorExamId(ex.id);
                            setProctor(await api(`/api/v1/exams/${ex.id}/proctor`));
                            setSubTab('students');
                          }}
                          className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 cursor-pointer"
                        >
                          <Eye className="w-4 h-4" /> Pantau Pengawas Ujian
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 4: RPS & E-BOOK KELAS ==================== */}
      {subTab === 'materials' && (
        <div className="max-w-5xl mx-auto space-y-6">
          <section className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900">RPS / Modul Ajar Kelas Ini</h2>
            {plans.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-6 text-[15px] text-slate-600">
                Belum ada RPS untuk kelas ini. Buat melalui menu <strong>RPS / Modul Ajar</strong> di bilah kiri.
              </div>
            ) : (
              plans.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="h-11 w-11 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-bold text-slate-900">{p.title}</span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-xs font-bold border ${
                            p.is_published
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                              : 'bg-amber-50 border-amber-200 text-amber-800'
                          }`}
                        >
                          {p.is_published ? 'Terbit di Kelas' : 'Draf'}
                        </span>
                      </div>
                      <div className="text-sm text-slate-600">
                        {p.plan_type === 'rps_pt' ? 'RPS Perguruan Tinggi' : 'Modul Ajar Kurikulum Merdeka'} • {p.meetings_count} Pertemuan
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={async () => {
                        const nextPub = !p.is_published;
                        await api(`/api/v1/lesson-plans/${p.id}/publish`, {
                          method: 'PATCH',
                          body: JSON.stringify({ is_published: nextPub }),
                        });
                        await loadAll();
                        onNotify(nextPub ? 'RPS diterbitkan ke siswa!' : 'RPS ditarik kembali ke Draf.');
                      }}
                      className={`inline-flex items-center gap-1.5 min-h-[44px] rounded-xl px-4 py-2 text-sm font-semibold cursor-pointer ${
                        p.is_published
                          ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                          : 'bg-emerald-700 text-white hover:bg-emerald-800'
                      }`}
                    >
                      {p.is_published ? <EyeOff className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
                      {p.is_published ? 'Tarik ke Draf' : 'Terbitkan'}
                    </button>
                    <button
                      onClick={() => downloadPlanPdf(p.id, p.title)}
                      className="inline-flex items-center gap-2 min-h-[44px] rounded-xl border border-teal-700 bg-white px-4 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-50 cursor-pointer"
                    >
                      <Download className="w-4 h-4" /> Unduh PDF Formal
                    </button>
                  </div>
                </div>
              ))
            )}
          </section>

          <section className="space-y-3">
            <h2 className="text-xl font-bold text-slate-900">E-Book Ajar Kelas Ini</h2>
            {ebooks.length === 0 ? (
              <div className="rounded-2xl bg-white border border-slate-200 p-6 text-[15px] text-slate-600">
                Belum ada E-Book di kelas ini. Buat melalui menu <strong>E-Book Ajar</strong> di bilah kiri.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4">
                {ebooks.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-2xl bg-white border border-slate-200 overflow-hidden flex flex-col hover:border-teal-600 transition"
                  >
                    <button
                      onClick={() => onOpenBook(b.id)}
                      className="relative aspect-[3/4] bg-teal-900 text-left cursor-pointer"
                    >
                      {b.cover_image_url && (
                        <img src={b.cover_image_url} alt={b.title} className="w-full h-full object-cover" />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-slate-950/35 p-4 flex flex-col justify-between text-white">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold">{b.chapter_count} Bab</span>
                          <span
                            className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                              b.is_published ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-slate-950'
                            }`}
                          >
                            {b.is_published ? 'Terbit' : 'Draf'}
                          </span>
                        </div>
                        <div>
                          <div className="font-bold text-base leading-snug">{b.title}</div>
                          <div className="text-xs text-slate-200 mt-1 line-clamp-2">{b.subtitle}</div>
                        </div>
                      </div>
                    </button>
                    <div className="p-3 flex items-center justify-between gap-2 border-t border-slate-100">
                      <button
                        onClick={() => onOpenBook(b.id)}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-800 hover:underline cursor-pointer"
                      >
                        <BookOpen className="w-4 h-4" /> Buka Buku
                      </button>
                      <button
                        onClick={async () => {
                          try {
                            const nextPub = !b.is_published;
                            await api(`/api/v1/ebooks/${b.id}/publish`, {
                              method: 'PATCH',
                              body: JSON.stringify({ is_published: nextPub }),
                            });
                            await loadAll();
                            onNotify(nextPub ? 'Buku diterbitkan ke siswa!' : 'Buku ditarik kembali ke Draf.');
                          } catch (err: any) {
                            onNotify(err.message || 'Gagal mengubah status terbit.');
                          }
                        }}
                        className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                          b.is_published
                            ? 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
                            : 'bg-emerald-700 text-white hover:bg-emerald-800'
                        }`}
                      >
                        {b.is_published ? 'Tarik Draf' : 'Terbitkan'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 5: SISWA, BUKU NILAI & PENGAWAS UJIAN ==================== */}
      {subTab === 'students' && (
        <div className="max-w-5xl mx-auto space-y-6">
          {/* Daftar Siswa Terdaftar */}
          {people && (
            <section className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <h2 className="text-lg font-bold text-slate-900">Daftar Siswa Terdaftar</h2>
                <span className="text-sm font-semibold text-slate-600 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-teal-700" /> {people.students.length} siswa
                </span>
              </div>
              <div className="divide-y divide-slate-100">
                {people.students.map((st: any) => (
                  <div key={st.id} className="py-3 flex items-center gap-3.5">
                    <div className="h-9 w-9 rounded-full bg-teal-50 text-teal-800 flex items-center justify-center text-sm font-bold shrink-0">
                      {st.name[0]}
                    </div>
                    <div>
                      <div className="text-[15px] font-semibold text-slate-900">{st.name}</div>
                      <div className="text-sm text-slate-500">{st.email}</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Buku Nilai */}
          {gradebook && (
            <section className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4 overflow-x-auto">
              <h2 className="text-lg font-bold text-slate-900">Buku Nilai Kelas</h2>
              {gradebook.assignments.length === 0 && gradebook.exams.length === 0 ? (
                <p className="text-[15px] text-slate-600">Belum ada tugas atau ujian yang dinilai.</p>
              ) : (
                <table className="w-full text-[15px] text-left">
                  <thead className="bg-slate-50 text-xs text-slate-600 uppercase border-b border-slate-200">
                    <tr>
                      <th className="p-3">Nama Siswa</th>
                      {gradebook.assignments.map((t: string) => (
                        <th key={t} className="p-3">{t}</th>
                      ))}
                      {gradebook.exams.map((t: string) => (
                        <th key={t} className="p-3">{t}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {gradebook.rows.map((r: any) => (
                      <tr key={r.student_id}>
                        <td className="p-3 font-semibold text-slate-900">{r.student_name}</td>
                        {gradebook.assignments.map((t: string) => (
                          <td key={t} className="p-3 text-slate-700">
                            {r.assignments[t] !== null && r.assignments[t] !== undefined ? r.assignments[t] : 'Belum dinilai'}
                          </td>
                        ))}
                        {gradebook.exams.map((t: string) => (
                          <td key={t} className="p-3">
                            {r.exams[t] ? (
                              <span className="font-semibold text-teal-800">
                                {r.exams[t].score ?? 'Sedang mengerjakan'}{' '}
                                {r.exams[t].violations > 0 && (
                                  <span className="text-xs text-rose-700">
                                    ({r.exams[t].violations}x catatan pelanggaran)
                                  </span>
                                )}
                              </span>
                            ) : (
                              <span className="text-sm text-slate-500">Belum ikut</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          )}

          {/* Pengawas Ujian */}
          {proctor && (
            <section className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Pengawas Ujian — {proctor.title}</h2>
                  <p className="text-sm text-slate-600">
                    Pantau kehadiran, catatan pelanggaran, dan nilai siswa secara langsung.
                  </p>
                </div>
                <span className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-sm font-mono font-bold text-amber-900">
                  Kode Buka Kunci Guru: {proctor.unlock_code}
                </span>
              </div>

              {proctor.sessions.length === 0 ? (
                <p className="text-[15px] text-slate-600">Belum ada siswa yang memulai ujian ini.</p>
              ) : (
                <div className="space-y-2.5">
                  {proctor.sessions.map((s: any) => (
                    <div
                      key={s.session_id}
                      className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <span className="text-[15px] font-bold text-slate-900">{s.student_name}</span>
                      <div className="flex flex-wrap items-center gap-3 text-sm">
                        <span
                          className={`font-bold ${
                            s.status === 'LOCKED'
                              ? 'text-rose-700'
                              : s.status === 'SUBMITTED'
                                ? 'text-emerald-700'
                                : 'text-teal-700'
                          }`}
                        >
                          {s.status === 'LOCKED'
                            ? 'Terkunci (Butuh Kode Guru)'
                            : s.status === 'SUBMITTED'
                              ? 'Selesai'
                              : 'Sedang Mengerjakan'}
                        </span>
                        <span>Catatan pelanggaran: {s.violation_count}x</span>
                        <span className="font-bold text-slate-900">
                          Nilai: {s.final_score !== null && s.final_score !== undefined ? s.final_score : 'Belum selesai'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* ==================== MODAL BUAT TUGAS / KUIS / UJIAN ==================== */}
      {modal && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {modal === 'assignment' && 'Buat Tugas Baru'}
                {modal === 'quiz' && 'Buat Kuis Latihan Baru'}
                {modal === 'exam' && 'Buat Ujian Anti-Curang Baru'}
              </h3>
              <button onClick={() => setModal(null)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  {modal === 'assignment' ? 'Judul Tugas' : modal === 'quiz' ? 'Judul / Topik Kuis Latihan' : 'Judul / Topik Ujian'}
                </label>
                <input
                  value={fTitle}
                  onChange={(e) => setFTitle(e.target.value)}
                  placeholder="mis. Latihan Perancangan Tabel Basis Data"
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                />
              </div>

              {modal === 'assignment' && (
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">Instruksi Tugas</label>
                  <textarea
                    rows={3}
                    value={fBody}
                    onChange={(e) => setFBody(e.target.value)}
                    placeholder="Jelaskan langkah pengerjaan tugas untuk siswa..."
                    className="w-full rounded-xl border border-slate-300 p-3 text-[15px]"
                  />
                </div>
              )}

              {modal === 'quiz' && (
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1">
                    Jumlah Soal Pilihan Ganda (disusun otomatis dari materi kelas)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={fCount}
                    onChange={(e) => setFCount(Number(e.target.value))}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                  />
                </div>
              )}

              {modal === 'exam' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Durasi (menit)</label>
                    <input
                      type="number"
                      min={5}
                      max={180}
                      value={fDuration}
                      onChange={(e) => setFDuration(Number(e.target.value))}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1">Penalti / Pelanggaran</label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      value={fPenalty}
                      onChange={(e) => setFPenalty(Number(e.target.value))}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                    />
                  </div>
                </div>
              )}

              <button
                disabled={busy || !fTitle.trim()}
                onClick={async () => {
                  setBusy(true);
                  try {
                    if (modal === 'assignment') {
                      await api(`/api/v1/classrooms/${classroom.id}/assignments`, {
                        method: 'POST',
                        body: JSON.stringify({ title: fTitle, instructions: fBody }),
                      });
                    } else if (modal === 'quiz') {
                      await api(`/api/v1/classrooms/${classroom.id}/quizzes`, {
                        method: 'POST',
                        body: JSON.stringify({ title: fTitle, topic_keyword: fTitle, question_count: fCount }),
                      });
                    } else if (modal === 'exam') {
                      await api('/api/v1/exams', {
                        method: 'POST',
                        body: JSON.stringify({
                          classroom_id: classroom.id,
                          title: fTitle,
                          topic: fTitle,
                          duration_minutes: fDuration,
                          penalty_per_violation: fPenalty,
                        }),
                      });
                    }
                    setModal(null);
                    await loadAll();
                    onNotify('Berhasil ditambahkan ke kelas.');
                  } catch (err: any) {
                    onNotify(err.message);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full min-h-[46px] rounded-xl bg-teal-700 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Menyimpan...' : 'Simpan & Terbitkan ke Kelas'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==================== MODAL PERIKSA & BERI NILAI TUGAS ==================== */}
      {gradingAssignment && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-lg font-bold text-slate-900">Penilaian: {gradingAssignment.title}</h3>
              <button onClick={() => setGradingAssignment(null)} className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {submissions.length === 0 ? (
              <p className="text-[15px] text-slate-600">Belum ada siswa yang mengumpulkan tugas ini.</p>
            ) : (
              submissions.map((s) => (
                <form
                  key={s.id}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const f = e.currentTarget;
                    const score = Number((f.elements.namedItem('score') as HTMLInputElement).value);
                    const feedback = (f.elements.namedItem('feedback') as HTMLInputElement).value;
                    await api(`/api/v1/submissions/${s.id}/grade`, {
                      method: 'POST',
                      body: JSON.stringify({ score, feedback }),
                    });
                    setSubmissions(await api(`/api/v1/assignments/${gradingAssignment.id}/submissions`));
                    await loadAll();
                    onNotify(`Nilai ${s.student_name} berhasil disimpan.`);
                  }}
                  className="rounded-xl border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-bold text-slate-900">{s.student_name}</span>
                    {s.attachment_url && (
                      <a href={s.attachment_url} target="_blank" rel="noreferrer" className="text-sm font-semibold text-teal-700 underline">
                        Lampiran: {s.attachment_name}
                      </a>
                    )}
                  </div>
                  <p className="text-[15px] text-slate-800 bg-slate-50 p-3.5 rounded-xl">
                    {s.answer_text || '(Hanya lampiran file)'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <input
                      name="score"
                      type="number"
                      min={0}
                      max={100}
                      defaultValue={s.score ?? 85}
                      className="w-24 min-h-[42px] rounded-xl border border-slate-300 px-3 py-1.5 text-[15px] font-semibold"
                    />
                    <input
                      name="feedback"
                      defaultValue={s.feedback || ''}
                      placeholder="Catatan umpan balik untuk siswa..."
                      className="flex-1 min-h-[42px] rounded-xl border border-slate-300 px-3.5 py-1.5 text-[15px]"
                    />
                    <button className="min-h-[42px] rounded-xl bg-teal-700 px-4 py-1.5 text-sm font-semibold text-white hover:bg-teal-800 cursor-pointer">
                      Simpan Nilai
                    </button>
                  </div>
                </form>
              ))
            )}
          </div>
        </div>
      )}

      {/* ==================== MODAL SUNTING SOAL & KUNCI JAWABAN (GURU) ==================== */}
      {editingQuestions && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Kelola & Sunting Soal: {editingQuestions.title}
                </h3>
                <p className="text-sm text-slate-600">
                  Ubah pertanyaan, pilihan jawaban, atau kunci jawaban sesuai kebutuhan kelas Anda.
                </p>
              </div>
              <button onClick={() => setEditingQuestions(null)} className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {editingQuestions.items.map((q, idx) => (
                <div key={q.id || idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-teal-800">
                    Soal #{idx + 1} {q.kind === 'essay' ? '(Uraian)' : '(Pilihan Ganda)'}
                  </div>
                  <textarea
                    rows={2}
                    value={q.prompt || ''}
                    onChange={(e) => {
                      const next = [...editingQuestions.items];
                      next[idx] = { ...next[idx], prompt: e.target.value };
                      setEditingQuestions({ ...editingQuestions, items: next });
                    }}
                    className="w-full rounded-xl border border-slate-300 bg-white p-3 text-[15px]"
                  />

                  {Array.isArray(q.options) && q.options.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-600">
                        Pilihan Jawaban (pilih tombol radio untuk menentukan Kunci Jawaban):
                      </div>
                      {q.options.map((opt: string, oi: number) => (
                        <div key={oi} className="flex items-center gap-2.5">
                          <input
                            type="radio"
                            name={`correct_${idx}`}
                            checked={q.correct_index === oi}
                            onChange={() => {
                              const next = [...editingQuestions.items];
                              next[idx] = { ...next[idx], correct_index: oi };
                              setEditingQuestions({ ...editingQuestions, items: next });
                            }}
                            className="h-4 w-4 accent-teal-700 cursor-pointer"
                          />
                          <span className="text-sm font-bold text-slate-700 w-5">
                            {String.fromCharCode(65 + oi)}.
                          </span>
                          <input
                            value={opt}
                            onChange={(e) => {
                              const next = [...editingQuestions.items];
                              const opts = [...next[idx].options];
                              opts[oi] = e.target.value;
                              next[idx] = { ...next[idx], options: opts };
                              setEditingQuestions({ ...editingQuestions, items: next });
                            }}
                            className="flex-1 min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                          />
                        </div>
                      ))}
                    </div>
                  )}

                  {editingQuestions.kind === 'quiz' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">Pembahasan untuk Siswa</label>
                      <input
                        value={q.explanation || ''}
                        onChange={(e) => {
                          const next = [...editingQuestions.items];
                          next[idx] = { ...next[idx], explanation: e.target.value };
                          setEditingQuestions({ ...editingQuestions, items: next });
                        }}
                        className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2.5">
              <button
                onClick={() => setEditingQuestions(null)}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 cursor-pointer"
              >
                Batal
              </button>
              <button
                disabled={savingQuestions}
                onClick={async () => {
                  setSavingQuestions(true);
                  try {
                    const url =
                      editingQuestions.kind === 'quiz'
                        ? `/api/v1/quizzes/${editingQuestions.id}/questions`
                        : `/api/v1/exams/${editingQuestions.id}/questions`;
                    await api(url, {
                      method: 'PUT',
                      body: JSON.stringify({ questions_json: editingQuestions.items }),
                    });
                    setEditingQuestions(null);
                    await loadAll();
                    onNotify('Perubahan soal & kunci jawaban berhasil disimpan.');
                  } catch (err: any) {
                    onNotify(err.message || 'Gagal menyimpan soal.');
                  } finally {
                    setSavingQuestions(false);
                  }
                }}
                className="inline-flex items-center gap-2 min-h-[44px] rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {savingQuestions ? 'Menyimpan...' : 'Simpan Semua Soal'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

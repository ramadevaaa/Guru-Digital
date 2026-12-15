import { useEffect, useState } from 'react';
import {
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ExternalLink,
  FileText,
  HelpCircle,
  MessageSquare,
  Send,
  ShieldAlert,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { api } from '../lib/api';
import { TeacherClassroomView } from './teacher/TeacherClassroomView';

const BANNER_COLORS: Record<string, string> = {
  teal: 'bg-teal-700',
  emerald: 'bg-emerald-700',
  blue: 'bg-sky-700',
  amber: 'bg-amber-700',
  slate: 'bg-slate-800',
};

export function ClassroomView({
  classroom,
  user,
  onOpenBook,
  onOpenAiTutor,
  onNotify,
}: {
  classroom: any;
  user: any;
  onOpenBook: (bookId: number) => void;
  onOpenAiTutor: (classroomId: number) => void;
  onNotify: (msg: string) => void;
}) {
  // Pemisahan total: Guru selalu mendapat tampilan Admin Kelas tersendiri
  if (user.role === 'teacher') {
    return (
      <TeacherClassroomView
        classroom={classroom}
        onOpenBook={onOpenBook}
        onOpenAiAssistant={() => onOpenAiTutor(classroom.id)}
        onNotify={onNotify}
      />
    );
  }

  return (
    <StudentClassroomView
      classroom={classroom}
      user={user}
      onOpenBook={onOpenBook}
      onOpenAiTutor={onOpenAiTutor}
      onNotify={onNotify}
    />
  );
}

function StudentClassroomView({
  classroom,
  user,
  onOpenBook,
  onOpenAiTutor,
  onNotify,
}: {
  classroom: any;
  user: any;
  onOpenBook: (bookId: number) => void;
  onOpenAiTutor: (classroomId: number) => void;
  onNotify: (msg: string) => void;
}) {
  const [subTab, setSubTab] = useState<'forum' | 'classwork' | 'ebooks' | 'people'>('forum');

  // Data states
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [topics, setTopics] = useState<any[]>([]);
  const [plans, setPlans] = useState<any[]>([]);
  const [ebooks, setEbooks] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [quizzes, setQuizzes] = useState<any[]>([]);
  const [exams, setExams] = useState<any[]>([]);
  const [people, setPeople] = useState<any>(null);

  // UI states
  const [annText, setAnnText] = useState('');
  const [commentDrafts, setCommentDrafts] = useState<Record<number, string>>({});
  const [topicFilter, setTopicFilter] = useState<string>('all');
  const [expandedItem, setExpandedItem] = useState<string | null>(null);

  // Interactive Quiz Modal (Student only)
  const [activeQuiz, setActiveQuiz] = useState<any>(null);
  const [quizPicked, setQuizPicked] = useState<Record<string, number>>({});
  const [quizResult, setQuizResult] = useState<any>(null);

  const loadAll = async () => {
    const cid = classroom.id;
    const [anns, tps, pls, ebs, asg, qzs, exs, ppl] = await Promise.all([
      api(`/api/v1/classrooms/${cid}/announcements`),
      api(`/api/v1/classrooms/${cid}/topics`),
      api(`/api/v1/lesson-plans?classroom_id=${cid}`),
      api(`/api/v1/ebooks?classroom_id=${cid}`),
      api(`/api/v1/classrooms/${cid}/assignments`),
      api(`/api/v1/classrooms/${cid}/quizzes`),
      api(`/api/v1/exams?classroom_id=${cid}`),
      api(`/api/v1/classrooms/${cid}/people`),
    ]);
    setAnnouncements(anns);
    setTopics(tps);
    setPlans(pls);
    setEbooks(ebs);
    setAssignments(asg);
    setQuizzes(qzs);
    setExams(exs);
    setPeople(ppl);
  };

  useEffect(() => {
    loadAll().catch((e) => onNotify(e.message));
  }, [classroom.id]);

  const bannerCls = BANNER_COLORS[classroom.banner_color] || BANNER_COLORS.teal;

  const tabs: { id: typeof subTab; label: string }[] = [
    { id: 'forum', label: 'Forum' },
    { id: 'classwork', label: 'Tugas Kelas' },
    { id: 'ebooks', label: 'E-Book' },
    { id: 'people', label: 'Orang' },
  ];

  const pendingAssignments = assignments.filter((a) => !a.my_submission);

  return (
    <div className="space-y-5">
      {/* Tab Bar Google Classroom Siswa (Responsif Mobile PWA) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 border-b border-slate-200 bg-white -mx-4 px-4 sm:mx-0 sm:px-0 sm:bg-transparent">
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setSubTab(t.id)}
              className={`min-h-[44px] px-4 py-2.5 text-sm font-semibold border-b-2 transition whitespace-nowrap cursor-pointer ${
                subTab === t.id
                  ? 'border-teal-700 text-teal-800'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          onClick={() => onOpenAiTutor(classroom.id)}
          className="mb-2.5 sm:mb-0 inline-flex items-center justify-center gap-2 min-h-[40px] rounded-xl bg-teal-50 border border-teal-200 px-3.5 py-1.5 text-sm font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer shrink-0"
        >
          <Bot className="w-4 h-4" /> Tanya AI Tutor Kelas Ini
        </button>
      </div>

      {/* ==================== TAB 1: FORUM SISWA ==================== */}
      {subTab === 'forum' && (
        <div className="space-y-5 max-w-5xl mx-auto">
          <div className={`rounded-2xl p-5 sm:p-8 text-white ${bannerCls} flex flex-col justify-between min-h-[144px]`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-white/85">
                {classroom.subject} • {classroom.grade_phase}
              </span>
              <span className="rounded-lg bg-white/15 px-2.5 py-1 text-xs font-mono font-semibold">
                Kode: {classroom.class_code}
              </span>
            </div>
            <div className="mt-5">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{classroom.name}</h1>
              <p className="text-sm text-white/90 mt-1">Guru: {classroom.teacher_name}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Sidebar Mendatang */}
            <aside className="lg:col-span-4 space-y-4">
              <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3">
                <div className="text-base font-bold text-slate-900">Mendatang</div>
                {pendingAssignments.length === 0 && exams.length === 0 ? (
                  <p className="text-sm text-slate-600">Tidak ada tugas yang belum kamu kumpulkan.</p>
                ) : (
                  <div className="space-y-2.5">
                    {pendingAssignments.slice(0, 3).map((a) => (
                      <button
                        key={a.id}
                        onClick={() => {
                          setSubTab('classwork');
                          setExpandedItem(`asg_${a.id}`);
                        }}
                        className="w-full text-left rounded-xl border border-slate-200 p-3 hover:border-teal-600 transition cursor-pointer"
                      >
                        <div className="text-sm font-semibold text-slate-900 line-clamp-1">{a.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {a.due_at ? `Tenggat ${new Date(a.due_at).toLocaleDateString('id-ID')}` : 'Tanpa batas waktu'}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
                <button
                  onClick={() => setSubTab('classwork')}
                  className="text-sm font-semibold text-teal-700 hover:underline cursor-pointer"
                >
                  Lihat semua tugas kelas →
                </button>
              </div>
            </aside>

            {/* Alur Pengumuman & Diskusi */}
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
                  onNotify('Pesan dikirim ke forum kelas.');
                }}
                className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3"
              >
                <textarea
                  rows={2}
                  value={annText}
                  onChange={(e) => setAnnText(e.target.value)}
                  placeholder="Tanyakan sesuatu atau bagikan catatan ke forum kelas..."
                  className="w-full text-[15px] text-slate-800 placeholder:text-slate-400 focus:outline-none resize-none"
                />
                <div className="flex justify-end border-t border-slate-100 pt-2.5">
                  <button
                    disabled={!annText.trim()}
                    className="inline-flex items-center gap-1.5 min-h-[42px] rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-40 cursor-pointer"
                  >
                    <Send className="w-4 h-4" /> Kirim
                  </button>
                </div>
              </form>

              {announcements.map((a) => (
                <div key={a.id} className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
                  <div className="p-4 sm:p-5 space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="h-9 w-9 rounded-full bg-teal-700 text-white flex items-center justify-center text-sm font-bold shrink-0">
                        {a.author_name?.[0] || 'G'}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-slate-900 truncate">{a.author_name}</div>
                        <div className="text-xs text-slate-500">
                          {new Date(a.created_at).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                        </div>
                      </div>
                    </div>
                    <p className="text-[15px] text-slate-800 leading-relaxed whitespace-pre-line">{a.content}</p>
                  </div>

                  <div className="border-t border-slate-100 bg-slate-50/70 px-4 sm:px-5 py-3 space-y-3">
                    {a.comments?.length > 0 && (
                      <div className="space-y-2.5">
                        <div className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                          <MessageSquare className="w-3.5 h-3.5" /> {a.comments.length} komentar kelas
                        </div>
                        {a.comments.map((cm: any) => (
                          <div key={cm.id} className="flex items-start gap-2.5 text-sm">
                            <div className="h-7 w-7 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-xs font-bold shrink-0">
                              {cm.author_name?.[0]}
                            </div>
                            <div className="min-w-0">
                              <span className="font-semibold text-slate-900 mr-2 text-xs">{cm.author_name}</span>
                              <p className="text-sm text-slate-700 mt-0.5 break-words">{cm.content}</p>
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
                        placeholder="Tambahkan komentar kelas..."
                        className="flex-1 min-h-[42px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:outline-none focus:border-teal-700"
                      />
                      <button className="min-h-[42px] rounded-xl px-3.5 text-sm font-semibold text-teal-800 hover:bg-teal-50 cursor-pointer shrink-0">
                        Kirim
                      </button>
                    </form>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: TUGAS KELAS SISWA ==================== */}
      {subTab === 'classwork' && (
        <div className="max-w-4xl mx-auto space-y-6">
          {/* Filter Topik (geser horizontal di HP) */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {[
              ['all', 'Semua Topik'],
              ['panduan', 'Panduan & RPS'],
              ['materi', 'Materi & E-Book'],
              ['tugas', 'Tugas'],
              ['kuis', 'Kuis Latihan'],
              ['ujian', 'Penilaian / Ujian'],
              ...topics
                .filter((t) => !['Panduan & RPS', 'Materi & E-Book', 'Tugas', 'Kuis Latihan', 'Penilaian / Ujian'].includes(t.name))
                .map((t) => [`custom_${t.id}`, t.name]),
            ].map(([val, label]) => (
              <button
                key={val}
                onClick={() => setTopicFilter(val)}
                className={`shrink-0 min-h-[40px] rounded-xl px-3.5 py-1.5 text-sm font-semibold transition cursor-pointer ${
                  topicFilter === val
                    ? 'bg-teal-700 text-white'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* 1. Panduan & RPS (Hanya baca untuk siswa) */}
          {(topicFilter === 'all' || topicFilter === 'panduan') && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-slate-900 border-b border-slate-200 pb-2">Panduan & RPS</h2>
              {plans.length === 0 ? (
                <p className="text-sm text-slate-500">Belum ada panduan belajar di kelas ini.</p>
              ) : (
                plans.map((p) => {
                  const key = `plan_${p.id}`;
                  const open = expandedItem === key;
                  const c = p.content_json || {};
                  const meetings = c.komponen_inti?.pertemuan || c.pertemuan || [];
                  return (
                    <div key={p.id} className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
                      <button
                        onClick={() => setExpandedItem(open ? null : key)}
                        className="w-full min-h-[56px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-10 w-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                            <FileText className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm sm:text-[15px] font-bold text-slate-900 truncate">{p.title}</div>
                            <div className="text-xs text-slate-500">{meetings.length} Pertemuan</div>
                          </div>
                        </div>
                        {open ? <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" /> : <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />}
                      </button>

                      {open && (
                        <div className="border-t border-slate-100 p-4 sm:p-5 bg-slate-50/70 space-y-3 text-sm">
                          {c.komponen_inti?.tujuan_pembelajaran?.length > 0 && (
                            <div className="rounded-xl bg-white border border-slate-200 p-4">
                              <div className="text-xs font-bold uppercase text-slate-500 mb-1.5">Tujuan Pembelajaran</div>
                              <ul className="list-disc pl-5 space-y-1 text-slate-700">
                                {c.komponen_inti.tujuan_pembelajaran.map((tp: string, i: number) => (
                                  <li key={i}>{tp}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          <div className="space-y-2">
                            {meetings.map((m: any, idx: number) => (
                              <div key={idx} className="rounded-xl bg-white border border-slate-200 p-3.5">
                                <div className="font-bold text-slate-900">{m.judul_pertemuan || `Pertemuan ${m.pertemuan_ke}`}</div>
                                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{m.inti || m.bahan_kajian}</p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </section>
          )}

          {/* 2. Materi & E-Book */}
          {(topicFilter === 'all' || topicFilter === 'materi') && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-slate-900 border-b border-slate-200 pb-2">Materi & E-Book</h2>
              {ebooks.length === 0 ? (
                <p className="text-sm text-slate-500">Belum ada buku ajar di kelas ini.</p>
              ) : (
                ebooks.map((b) => (
                  <div
                    key={b.id}
                    className="rounded-2xl bg-white border border-slate-200 px-4 sm:px-5 py-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                        <BookOpen className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[15px] font-bold text-slate-900 truncate">{b.title}</div>
                        <div className="text-xs text-slate-500">{b.chapter_count} Bab • Buku Ajar Kelas</div>
                      </div>
                    </div>
                    <button
                      onClick={() => onOpenBook(b.id)}
                      className="min-h-[44px] rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 cursor-pointer shrink-0"
                    >
                      Baca Buku
                    </button>
                  </div>
                ))
              )}
            </section>
          )}

          {/* 3. Tugas */}
          {(topicFilter === 'all' || topicFilter === 'tugas') && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-slate-900 border-b border-slate-200 pb-2">Tugas</h2>
              {assignments.length === 0 ? (
                <p className="text-sm text-slate-500">Belum ada tugas.</p>
              ) : (
                assignments.map((a) => {
                  const key = `asg_${a.id}`;
                  const open = expandedItem === key;
                  return (
                    <div key={a.id} className="rounded-2xl bg-white border border-slate-200 overflow-hidden">
                      <button
                        onClick={() => setExpandedItem(open ? null : key)}
                        className="w-full min-h-[56px] px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 cursor-pointer text-left"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="h-10 w-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                            <ClipboardCheck className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-[15px] font-bold text-slate-900">{a.title}</div>
                            <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap gap-x-2">
                              <span>
                                {a.due_at ? `Tenggat: ${new Date(a.due_at).toLocaleDateString('id-ID')}` : 'Tanpa batas waktu'}
                              </span>
                              {a.my_submission && (
                                <span className="font-semibold text-emerald-700">
                                  • Diserahkan {a.my_submission.score !== null ? `(Nilai: ${a.my_submission.score})` : ''}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        {open ? <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" /> : <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />}
                      </button>

                      {open && (
                        <div className="border-t border-slate-100 p-4 sm:p-5 bg-slate-50/70 space-y-4">
                          <p className="text-[15px] text-slate-800 leading-relaxed whitespace-pre-line">{a.instructions}</p>

                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              const form = e.currentTarget;
                              const ans = (form.elements.namedItem('answer_text') as HTMLTextAreaElement).value;
                              const fileInput = form.elements.namedItem('file') as HTMLInputElement;
                              const fd = new FormData();
                              fd.append('answer_text', ans);
                              if (fileInput.files?.[0]) fd.append('file', fileInput.files[0]);
                              await api(`/api/v1/assignments/${a.id}/submit`, { method: 'POST', body: fd });
                              await loadAll();
                              onNotify('Tugas berhasil diserahkan!');
                            }}
                            className="rounded-xl bg-white border border-slate-200 p-4 space-y-3"
                          >
                            <div className="text-xs font-bold uppercase text-slate-500">Jawaban Kamu</div>
                            <textarea
                              name="answer_text"
                              rows={3}
                              defaultValue={a.my_submission?.answer_text || ''}
                              placeholder="Tulis jawaban tugasmu di sini..."
                              className="w-full rounded-xl border border-slate-300 p-3 text-[15px]"
                            />
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <label className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 cursor-pointer">
                                <Upload className="w-4 h-4 text-teal-700 shrink-0" />
                                <span>Lampirkan file (opsional)</span>
                                <input name="file" type="file" className="text-xs max-w-[180px]" />
                              </label>
                              <button className="min-h-[44px] rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 cursor-pointer">
                                {a.my_submission ? 'Perbarui Jawaban' : 'Serahkan Tugas'}
                              </button>
                            </div>
                            {a.my_submission?.feedback && (
                              <p className="text-sm text-teal-900 bg-teal-50 border border-teal-200 p-3 rounded-xl">
                                <strong>Catatan Guru:</strong> {a.my_submission.feedback}
                              </p>
                            )}
                          </form>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </section>
          )}

          {/* 4. Kuis Latihan (Formatif — khusus Siswa mengerjakan!) */}
          {(topicFilter === 'all' || topicFilter === 'kuis') && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-slate-900 border-b border-slate-200 pb-2">Kuis Latihan</h2>
              {quizzes.length === 0 ? (
                <p className="text-sm text-slate-500">Belum ada kuis latihan.</p>
              ) : (
                quizzes.map((q) => (
                  <div
                    key={q.id}
                    className="rounded-2xl bg-white border border-slate-200 px-4 sm:px-5 py-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                        <HelpCircle className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[15px] font-bold text-slate-900">{q.title}</div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          {q.questions?.length || 0} soal latihan • Pembahasan langsung tampil
                          {q.last_score !== null && (
                            <span className="ml-2 font-semibold text-emerald-700">• Skor terakhir: {q.last_score}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setActiveQuiz(q);
                        setQuizPicked({});
                        setQuizResult(null);
                      }}
                      className="min-h-[44px] rounded-xl border border-teal-700 bg-white px-4 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50 cursor-pointer shrink-0"
                    >
                      Mulai Latihan
                    </button>
                  </div>
                ))
              )}
            </section>
          )}

          {/* 5. Penilaian / Ujian */}
          {(topicFilter === 'all' || topicFilter === 'ujian') && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-slate-900 border-b border-slate-200 pb-2">Penilaian / Ujian</h2>
              {exams.length === 0 ? (
                <p className="text-sm text-slate-500">Belum ada ujian terjadwal.</p>
              ) : (
                exams.map((ex) => (
                  <div
                    key={ex.id}
                    className="rounded-2xl bg-white border border-slate-200 px-4 sm:px-5 py-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-10 w-10 rounded-xl bg-rose-50 text-rose-700 flex items-center justify-center shrink-0">
                        <ShieldAlert className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[15px] font-bold text-slate-900">{ex.title}</div>
                        <div className="text-xs text-slate-600 mt-0.5">
                          Kode: <strong className="font-mono">{ex.exam_code}</strong> • {ex.duration_minutes} menit • Pengawasan anti-curang aktif
                        </div>
                      </div>
                    </div>
                    <a
                      href={`${ex.exam_url}&email=${encodeURIComponent(user.email)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 shrink-0"
                    >
                      <ExternalLink className="w-4 h-4" /> Buka Ruang Ujian
                    </a>
                  </div>
                ))
              )}
            </section>
          )}
        </div>
      )}

      {/* ==================== TAB 3: E-BOOK SISWA ==================== */}
      {subTab === 'ebooks' && (
        <div className="max-w-4xl mx-auto space-y-4">
          <h2 className="text-lg font-bold text-slate-900">Buku Ajar Kelas {classroom.name}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 sm:gap-5">
            {ebooks.map((b) => (
              <button
                key={b.id}
                onClick={() => onOpenBook(b.id)}
                className="group rounded-2xl bg-white border border-slate-200 overflow-hidden text-left hover:border-teal-600 transition cursor-pointer"
              >
                <div className="relative aspect-[3/4] bg-teal-900">
                  {b.cover_image_url && <img src={b.cover_image_url} alt={b.title} className="w-full h-full object-cover" />}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-slate-950/35 p-3.5 sm:p-4 flex flex-col justify-between text-white">
                    <span className="text-xs font-bold">{b.chapter_count} Bab</span>
                    <div>
                      <div className="font-bold text-sm sm:text-base leading-snug line-clamp-3">{b.title}</div>
                      <div className="text-xs text-slate-200 mt-1 line-clamp-2 hidden sm:block">{b.subtitle}</div>
                    </div>
                  </div>
                </div>
                <div className="p-3 text-sm font-semibold text-teal-800 flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4" /> Baca Buku
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ==================== TAB 4: ORANG (PENGAJAR & TEMAN SEKELAS) ==================== */}
      {subTab === 'people' && people && (
        <div className="max-w-3xl mx-auto space-y-5">
          <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
            <h2 className="text-lg font-bold text-teal-800 border-b border-slate-200 pb-2">Pengajar</h2>
            {people.teacher && (
              <div className="flex items-center gap-3.5">
                <div className="h-10 w-10 rounded-full bg-teal-700 text-white flex items-center justify-center font-bold shrink-0">
                  {people.teacher.name[0]}
                </div>
                <div className="min-w-0">
                  <div className="text-[15px] font-semibold text-slate-900 truncate">{people.teacher.name}</div>
                  <div className="text-xs text-slate-500 truncate">{people.teacher.email}</div>
                </div>
              </div>
            )}
          </section>

          <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="text-lg font-bold text-teal-800">Teman Sekelas</h2>
              <span className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                <Users className="w-4 h-4" /> {people.students.length} siswa
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {people.students.map((st: any) => (
                <div key={st.id} className="py-3 flex items-center gap-3.5">
                  <div className="h-9 w-9 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center text-sm font-bold shrink-0">
                    {st.name[0]}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">{st.name}</div>
                    <div className="text-xs text-slate-500 truncate">{st.email}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ==================== MODAL KUIS LATIHAN SISWA ==================== */}
      {activeQuiz && (
        <div className="fixed inset-0 z-50 bg-slate-900/45 flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 truncate">{activeQuiz.title}</h3>
                <p className="text-xs text-slate-500">Latihan mandiri dengan pembahasan langsung</p>
              </div>
              <button onClick={() => setActiveQuiz(null)} className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {quizResult && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-900 font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                  <span>
                    Skor Latihanmu: {quizResult.score} ({quizResult.correct} dari {quizResult.total} benar). Pelajari pembahasannya di bawah!
                  </span>
                </div>
              )}

              {(activeQuiz.questions || []).map((q: any, idx: number) => (
                <div key={q.id || idx} className="space-y-2.5 border-b border-slate-100 pb-4">
                  <p className="text-[15px] font-semibold text-slate-900 leading-snug">
                    {idx + 1}. {q.prompt}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(q.options || []).map((opt: string, oi: number) => {
                      const chosen = quizPicked[String(q.id)] === oi;
                      let cls = chosen
                        ? 'border-teal-600 bg-teal-50 text-teal-900 font-semibold'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-800';
                      if (quizResult) {
                        if (oi === q.correct_index) cls = 'border-emerald-600 bg-emerald-50 text-emerald-900 font-semibold';
                        else if (chosen) cls = 'border-rose-400 bg-rose-50 text-rose-900';
                      }
                      return (
                        <button
                          key={oi}
                          disabled={!!quizResult}
                          onClick={() => setQuizPicked((p) => ({ ...p, [String(q.id)]: oi }))}
                          className={`text-left text-sm min-h-[44px] p-3 rounded-xl border cursor-pointer ${cls}`}
                        >
                          {String.fromCharCode(65 + oi)}. {opt}
                        </button>
                      );
                    })}
                  </div>
                  {quizResult && q.explanation && (
                    <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 p-3 rounded-xl">
                      <strong>Pembahasan:</strong> {q.explanation}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {!quizResult && (
              <div className="p-4 border-t border-slate-200 bg-white pb-[calc(1rem+env(safe-area-inset-bottom))]">
                <button
                  onClick={async () => {
                    const res = await api(`/api/v1/quizzes/${activeQuiz.id}/attempt`, {
                      method: 'POST',
                      body: JSON.stringify({ answers: quizPicked }),
                    });
                    setQuizResult(res);
                    await loadAll();
                  }}
                  className="w-full min-h-[46px] rounded-xl bg-teal-700 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 cursor-pointer"
                >
                  Periksa Jawaban & Lihat Pembahasan
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import {
  BookOpen,
  Bot,
  Calendar,
  ExternalLink,
  FileText,
  GraduationCap,
  HardDrive,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { api, getToken, setToken } from './lib/api';
import { EbookDetail, EbookReader } from './components/EbookReader';
import { EbookLibrary, LibraryBook } from './components/EbookLibrary';
import { AiTutorView } from './components/AiTutorView';
import { ClassroomView } from './components/ClassroomView';
import { TeacherDashboard } from './components/teacher/TeacherDashboard';
import { TeacherRpsStudio } from './components/teacher/TeacherRpsStudio';
import { TeacherEbookStudio } from './components/teacher/TeacherEbookStudio';
import { TeacherAgentView } from './components/teacher/TeacherAgentView';
import { TeacherSettingsView } from './components/teacher/TeacherSettingsView';

interface User {
  id: number;
  name: string;
  email: string;
  role: 'teacher' | 'student' | 'parent' | 'principal';
  school_name: string;
  drive_connected: boolean;
  drive_email?: string;
}

const DEMO_ACCOUNTS = [
  { label: 'Guru (SMA)', email: 'guru@sekolah.id', desc: 'Dashboard, RPS, E-Book, AI Asisten & Kelas' },
  { label: 'Siswa', email: 'siswa@sekolah.id', desc: 'Beranda, Forum, Tugas, Perpustakaan, AI Tutor' },
  { label: 'Orang Tua', email: 'ortu@sekolah.id', desc: 'Pantau progres baca & integritas ujian anak' },
  { label: 'Kepala Sekolah', email: 'kepsek@sekolah.id', desc: 'Audit perangkat ajar & analitik sekolah' },
];

const CARD_HEADERS: Record<string, string> = {
  teal: 'bg-teal-700',
  emerald: 'bg-emerald-700',
  blue: 'bg-sky-700',
  amber: 'bg-amber-700',
  slate: 'bg-slate-800',
};

type ViewRoute =
  | { kind: 'teacher_dashboard' }
  | { kind: 'rps_studio' }
  | { kind: 'ebook_studio' }
  | { kind: 'teacher_agent' }
  | { kind: 'teacher_drive' }
  | { kind: 'teacher_settings' }
  | { kind: 'home' }
  | { kind: 'class'; classId: number }
  | { kind: 'library' }
  | { kind: 'reader'; ebookId: number; returnTo: 'ebook_studio' | 'library' | 'class'; returnClassId?: number }
  | { kind: 'ai_tutor'; initialClassId: number | null; returnTo: 'home' | 'class'; returnClassId?: number }
  | { kind: 'rag_docs' }
  | { kind: 'parent' }
  | { kind: 'principal' };

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState('guru@sekolah.id');
  const [password, setPassword] = useState('demo1234');
  const [authError, setAuthError] = useState('');

  const [route, setRoute] = useState<ViewRoute>({ kind: 'teacher_dashboard' });
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const [teacherStats, setTeacherStats] = useState<any>(null);
  const [prefillPlanForEbook, setPrefillPlanForEbook] = useState<any>(null);

  const [classrooms, setClassrooms] = useState<any[]>([]);
  const [allBooks, setAllBooks] = useState<LibraryBook[]>([]);
  const [activeEbook, setActiveEbook] = useState<EbookDetail | null>(null);
  const [upcoming, setUpcoming] = useState<any[]>([]);
  const [aiStatus, setAiStatus] = useState<any>(null);
  const [docs, setDocs] = useState<any[]>([]);
  const [docClassId, setDocClassId] = useState<number>(0);
  const [parentData, setParentData] = useState<any>(null);
  const [principalData, setPrincipalData] = useState<any>(null);

  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState('');

  // Quick Join / Create Class Modal
  const [classModal, setClassModal] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [newClsName, setNewClsName] = useState('');
  const [newClsSubj, setNewClsSubj] = useState('');
  const [newClsColor, setNewClsColor] = useState('teal');

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const loadWorkspace = async (u: User) => {
    const [cls, books, upc, ai] = await Promise.all([
      api('/api/v1/classrooms'),
      api('/api/v1/ebooks'),
      api('/api/v1/student/upcoming'),
      api('/api/v1/ai/status'),
    ]);
    setClassrooms(cls);
    setAllBooks(books);
    setUpcoming(upc);
    setAiStatus(ai);
    if (cls.length > 0) {
      setDocClassId(cls[0].id);
      if (u.role === 'teacher') setDocs(await api(`/api/v1/documents?classroom_id=${cls[0].id}`));
    }

    if (u.role === 'teacher') {
      setTeacherStats(await api('/api/v1/teacher/dashboard'));
      setRoute({ kind: 'teacher_dashboard' });
    } else if (u.role === 'parent') {
      setParentData(await api('/api/v1/portal/parent'));
      setRoute({ kind: 'parent' });
    } else if (u.role === 'principal') {
      setPrincipalData(await api('/api/v1/portal/principal'));
      setRoute({ kind: 'principal' });
    } else {
      setRoute({ kind: 'home' });
    }
  };

  useEffect(() => {
    if (getToken()) {
      api<User>('/api/v1/auth/me')
        .then((u) => {
          setUser(u);
          loadWorkspace(u);
        })
        .catch(() => setToken(null));
    }
  }, []);

  const handleLogin = async (em = email, pw = password) => {
    setAuthError('');
    setBusy('login');
    try {
      const res = await api('/api/v1/auth/login', { method: 'POST', body: JSON.stringify({ email: em, password: pw }) });
      setToken(res.access_token);
      setUser(res.user);
      await loadWorkspace(res.user);
    } catch (e: any) {
      setAuthError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const openBookReader = async (bookId: number, returnTo: 'ebook_studio' | 'library' | 'class', returnClassId?: number) => {
    const detail = await api<EbookDetail>(`/api/v1/ebooks/${bookId}`);
    setActiveEbook(detail);
    setRoute({ kind: 'reader', ebookId: bookId, returnTo, returnClassId });
  };

  // ---------- Clean Login Screen ----------
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-7 space-y-6 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-teal-700 text-white flex items-center justify-center font-bold">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900">Guru Digital</h1>
              <p className="text-xs text-slate-500">Studio Perangkat Ajar, E-Book Interaktif & LMS</p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-500">Masuk cepat dengan akun demo (password: <code>demo1234</code>):</div>
            <div className="grid grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((d) => (
                <button
                  key={d.email}
                  onClick={() => handleLogin(d.email, 'demo1234')}
                  className="text-left rounded-xl border border-slate-200 p-3 hover:border-teal-600 hover:bg-teal-50/40 transition cursor-pointer"
                >
                  <div className="text-sm font-semibold text-slate-900">{d.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{d.desc}</div>
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleLogin();
            }}
            className="space-y-3 pt-4 border-t border-slate-100"
          >
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-teal-700"
            />
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Kata Sandi"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:outline-none focus:border-teal-700"
            />
            {authError && <p className="text-xs text-rose-600">{authError}</p>}
            <button
              disabled={busy === 'login'}
              className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
            >
              {busy === 'login' ? 'Memuat...' : 'Masuk'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Focused Paginated / Fullscreen 2-Page Spread E-Book Viewer
  if (route.kind === 'reader' && activeEbook) {
    return (
      <>
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 rounded-xl bg-slate-900 text-white px-4 py-2.5 text-xs font-semibold shadow-lg">
            {toast}
          </div>
        )}
        <EbookReader
          ebook={activeEbook}
          isTeacher={user.role === 'teacher'}
          imageGenConfigured={Boolean(aiStatus?.image_gen_configured)}
          busyAction={busy}
          onBack={() => {
            if (route.returnTo === 'ebook_studio') setRoute({ kind: 'ebook_studio' });
            else if (route.returnTo === 'class' && route.returnClassId) setRoute({ kind: 'class', classId: route.returnClassId });
            else setRoute({ kind: 'library' });
          }}
          onChangeStyle={async (st) => {
            await api(`/api/v1/ebooks/${activeEbook.id}/style`, { method: 'PATCH', body: JSON.stringify({ book_style: st }) });
            notify('Gaya buku diperbarui.');
          }}
          onGenerateChapter={async (chNum, title, focus) => {
            setBusy(`ch_${chNum}`);
            try {
              await api(`/api/v1/ebooks/${activeEbook.id}/chapters/generate`, {
                method: 'POST',
                body: JSON.stringify({
                  chapter_number: chNum,
                  title,
                  focus,
                  auto_generate_image: Boolean(aiStatus?.image_gen_configured),
                }),
              });
              setActiveEbook(await api(`/api/v1/ebooks/${activeEbook.id}`));
              notify(`Bab ${chNum} beserta ilustrasinya selesai disusun!`);
            } finally {
              setBusy(null);
            }
          }}
          onSaveChapter={async (chId, title, contentJson) => {
            await api(`/api/v1/ebooks/${activeEbook.id}/chapters/${chId}`, {
              method: 'PUT',
              body: JSON.stringify({ title, content_json: contentJson }),
            });
            setActiveEbook(await api(`/api/v1/ebooks/${activeEbook.id}`));
            notify('Perubahan isi bab berhasil disimpan ke buku.');
          }}
          onReviseChapter={async (chId, instruction, targetSectionIndex) => {
            return api(`/api/v1/ebooks/${activeEbook.id}/chapters/${chId}/revise`, {
              method: 'POST',
              body: JSON.stringify({ instruction, target_section_index: targetSectionIndex }),
            });
          }}
          onUploadCover={async (file) => {
            const fd = new FormData();
            fd.append('file', file);
            await api(`/api/v1/ebooks/${activeEbook.id}/upload-cover`, { method: 'POST', body: fd });
            setActiveEbook(await api(`/api/v1/ebooks/${activeEbook.id}`));
            setAllBooks(await api('/api/v1/ebooks'));
            notify('Sampul buku berhasil diganti.');
          }}
          onUploadChapterImage={async (chId, file, sectionIndex) => {
            const fd = new FormData();
            fd.append('file', file);
            if (sectionIndex !== undefined) fd.append('section_index', String(sectionIndex));
            await api(`/api/v1/ebooks/${activeEbook.id}/chapters/${chId}/upload-image`, { method: 'POST', body: fd });
            setActiveEbook(await api(`/api/v1/ebooks/${activeEbook.id}`));
            notify('Gambar ilustrasi berhasil diperbarui.');
          }}
          onGenerateImage={async (chId) => {
            setBusy(`img_${chId}`);
            try {
              await api(`/api/v1/ebooks/${activeEbook.id}/chapters/${chId}/generate-image`, { method: 'POST' });
              setActiveEbook(await api(`/api/v1/ebooks/${activeEbook.id}`));
              notify('Ilustrasi bab selesai diperbarui!');
            } finally {
              setBusy(null);
            }
          }}
          onGenerateSectionImage={async (chId, secIdx) => {
            setBusy(`secimg_${chId}_${secIdx}`);
            try {
              await api(`/api/v1/ebooks/${activeEbook.id}/chapters/${chId}/generate-section-image?section_index=${secIdx}`, {
                method: 'POST',
              });
              setActiveEbook(await api(`/api/v1/ebooks/${activeEbook.id}`));
              notify('Ilustrasi sub-bab selesai diperbarui!');
            } finally {
              setBusy(null);
            }
          }}
          onGenerateCover={async () => {
            setBusy('cover');
            try {
              await api(`/api/v1/ebooks/${activeEbook.id}/generate-cover`, { method: 'POST' });
              setActiveEbook(await api(`/api/v1/ebooks/${activeEbook.id}`));
              setAllBooks(await api('/api/v1/ebooks'));
              notify('Sampul buku berhasil dibuat!');
            } finally {
              setBusy(null);
            }
          }}
          onTogglePublish={async (publish) => {
            setBusy('publish');
            try {
              await api(`/api/v1/ebooks/${activeEbook.id}/publish`, {
                method: 'PATCH',
                body: JSON.stringify({ is_published: publish }),
              });
              setActiveEbook(await api(`/api/v1/ebooks/${activeEbook.id}`));
              setAllBooks(await api('/api/v1/ebooks'));
              notify(
                publish
                  ? 'Buku berhasil diterbitkan ke kelas & Perpustakaan Siswa!'
                  : 'Buku ditarik kembali ke Draf (disembunyikan dari siswa).',
              );
            } catch (e: any) {
              notify(e.message || 'Gagal mengubah status terbit buku.');
            } finally {
              setBusy(null);
            }
          }}
          onExportDrive={async () => {
            setBusy('drive');
            try {
              const res = await api(`/api/v1/ebooks/${activeEbook.id}/export-drive`, { method: 'POST' });
              setActiveEbook(await api(`/api/v1/ebooks/${activeEbook.id}`));
              notify(`Tersimpan ke Google Drive (${res.drive_file_id}).`);
            } finally {
              setBusy(null);
            }
          }}
          onMarkComplete={async (chId, score) => {
            await api(`/api/v1/ebooks/${activeEbook.id}/chapters/${chId}/progress`, {
              method: 'POST',
              body: JSON.stringify({ mini_quiz_score: score }),
            });
            setActiveEbook(await api(`/api/v1/ebooks/${activeEbook.id}`));
            notify(`Bab ditandai selesai (Skor Latihan: ${score ?? 100}).`);
          }}
        />
      </>
    );
  }

  const hideMobileBottomNav = route.kind === 'ai_tutor' || route.kind === 'teacher_agent';
  const currentClass = route.kind === 'class' ? classrooms.find((c) => c.id === route.classId) : null;

  const teacherBreadcrumb = (() => {
    if (route.kind === 'teacher_dashboard') return 'Dashboard';
    if (route.kind === 'rps_studio') return 'RPS & Modul Ajar';
    if (route.kind === 'ebook_studio') return 'E-Book Ajar';
    if (route.kind === 'teacher_agent') return 'AI Asisten Guru';
    if (route.kind === 'rag_docs') return 'Bank Referensi Buku / PDF';
    if (route.kind === 'teacher_drive') return 'Google Drive Guru';
    if (route.kind === 'teacher_settings') return 'Pengaturan';
    if (route.kind === 'class' && currentClass) return currentClass.name;
    return '';
  })();

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    setSidebarOpen(false);
  };

  // ==================== DISTINCT SIDEBARS: GURU VS SISWA ====================
  const sidebarNavContent = (
    <div className="flex flex-col h-full py-3">
      {/* TEACHER SIDEBAR — Exact Spec DESIGN.md */}
      {user.role === 'teacher' && (
        <>
          <div className="flex-1 overflow-y-auto px-3 space-y-5">
            {/* MENU UTAMA */}
            <div className="space-y-1">
              <div className="px-3 text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Menu Utama
              </div>
              {[
                { id: 'teacher_dashboard', label: 'Dashboard', icon: LayoutDashboard },
                { id: 'rps_studio', label: 'RPS / Modul Ajar', icon: FileText },
                { id: 'ebook_studio', label: 'E-Book Ajar', icon: BookOpen },
                { id: 'teacher_agent', label: 'AI Asisten Guru', icon: Bot },
              ].map((item) => {
                const Icon = item.icon;
                const active = route.kind === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={async () => {
                      if (item.id === 'teacher_dashboard') setTeacherStats(await api('/api/v1/teacher/dashboard'));
                      setRoute({ kind: item.id as any });
                      setSidebarOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 min-h-[44px] rounded-xl px-3.5 py-2.5 text-[15px] transition cursor-pointer ${
                      active ? 'bg-teal-50 text-teal-800 font-bold' : 'text-slate-700 hover:bg-slate-100 font-medium'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* KELAS DIAJAR */}
            <div className="pt-4 border-t border-slate-200 space-y-1">
              <div className="px-3 flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Kelas Diajar</span>
                <button
                  onClick={() => setClassModal(true)}
                  title="Buat Kelas Baru"
                  className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-teal-700 hover:bg-teal-50 cursor-pointer"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-1">
                {classrooms.map((c) => {
                  const active = route.kind === 'class' && route.classId === c.id;
                  return (
                    <button
                      key={c.id}
                      onClick={() => {
                        setRoute({ kind: 'class', classId: c.id });
                        setSidebarOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 min-h-[46px] rounded-xl px-3.5 py-2 text-left transition cursor-pointer ${
                        active ? 'bg-teal-50 text-teal-900 font-bold' : 'text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span
                        className={`h-8 w-8 rounded-full text-white text-sm font-bold flex items-center justify-center shrink-0 ${
                          CARD_HEADERS[c.banner_color] || CARD_HEADERS.teal
                        }`}
                      >
                        {c.name[0]}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[15px] truncate leading-snug">{c.name}</div>
                        <div className="text-xs text-slate-500 truncate">{c.student_count} siswa</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* SISTEM & SUMBER BELAJAR (tepat di bawah Kelas Diajar) */}
            <div className="pt-4 border-t border-slate-200 space-y-1">
              <div className="px-3 text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                Sistem & Sumber Belajar
              </div>
              <button
                onClick={() => {
                  setRoute({ kind: 'rag_docs' });
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 min-h-[44px] rounded-xl px-3.5 py-2.5 text-[15px] transition cursor-pointer ${
                  route.kind === 'rag_docs' ? 'bg-teal-50 text-teal-800 font-bold' : 'text-slate-700 hover:bg-slate-100 font-medium'
                }`}
              >
                <Upload className="w-5 h-5 shrink-0" />
                <span className="truncate">Bank Referensi Buku / PDF</span>
              </button>
              <button
                onClick={async () => {
                  setAllBooks(await api('/api/v1/ebooks'));
                  setRoute({ kind: 'teacher_drive' });
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center gap-3 min-h-[44px] rounded-xl px-3.5 py-2.5 text-[15px] transition cursor-pointer ${
                  route.kind === 'teacher_drive' ? 'bg-teal-50 text-teal-800 font-bold' : 'text-slate-700 hover:bg-slate-100 font-medium'
                }`}
              >
                <HardDrive className="w-5 h-5 shrink-0" />
                <span className="truncate">Google Drive Guru</span>
              </button>
            </div>
          </div>

          {/* PALING BAWAH (tersemat): PENGATURAN */}
          <div className="mt-auto pt-3 border-t border-slate-200 px-3">
            <button
              onClick={async () => {
                setAiStatus(await api('/api/v1/ai/status'));
                setRoute({ kind: 'teacher_settings' });
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 min-h-[52px] rounded-xl px-3.5 py-2.5 text-left transition cursor-pointer ${
                route.kind === 'teacher_settings'
                  ? 'bg-teal-50 text-teal-900'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Settings className="w-5 h-5 shrink-0 text-teal-700" />
              <div className="min-w-0">
                <div className="text-[15px] font-bold leading-snug">Pengaturan</div>
                <div className="text-xs text-slate-500 truncate">Profil, Kuota AI & Keluar</div>
              </div>
            </button>
          </div>
        </>
      )}

      {/* STUDENT SIDEBAR (Classroom + Library + AI Tutor) */}
      {user.role === 'student' && (
        <>
          <div className="px-3 space-y-0.5">
            <button
              onClick={() => {
                setRoute({ kind: 'home' });
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 rounded-r-full px-4 py-2.5 text-sm font-medium cursor-pointer ${
                route.kind === 'home' ? 'bg-teal-50 text-teal-800 font-semibold' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Home className="w-4 h-4" /> Beranda
            </button>
            <button
              onClick={() => {
                setRoute({ kind: 'library' });
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 rounded-r-full px-4 py-2.5 text-sm font-medium cursor-pointer ${
                route.kind === 'library' ? 'bg-teal-50 text-teal-800 font-semibold' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <BookOpen className="w-4 h-4" /> Perpustakaan E-Book
            </button>
            <button
              onClick={() => {
                setRoute({ kind: 'ai_tutor', initialClassId: null, returnTo: 'home' });
                setSidebarOpen(false);
              }}
              className={`w-full flex items-center gap-3 rounded-r-full px-4 py-2.5 text-sm font-medium cursor-pointer ${
                route.kind === 'ai_tutor' ? 'bg-teal-50 text-teal-800 font-semibold' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Bot className="w-4 h-4" /> AI Tutor Belajar
            </button>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-200 px-3 flex-1 overflow-y-auto">
            <div className="px-4 text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">Terdaftar</div>
            <div className="space-y-0.5">
              {classrooms.map((c) => {
                const active = route.kind === 'class' && route.classId === c.id;
                return (
                  <button
                    key={c.id}
                    onClick={() => {
                      setRoute({ kind: 'class', classId: c.id });
                      setSidebarOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 rounded-r-full px-4 py-2 text-left cursor-pointer ${
                      active ? 'bg-teal-50 text-teal-900 font-semibold' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className={`h-7 w-7 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0 ${CARD_HEADERS[c.banner_color] || CARD_HEADERS.teal}`}>
                      {c.name[0]}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm truncate">{c.name}</div>
                      <div className="text-[11px] text-slate-400 truncate">{c.subject}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}

      {user.role === 'parent' && (
        <div className="px-3">
          <button className="w-full flex items-center gap-3 rounded-r-full px-4 py-2.5 text-sm font-semibold bg-teal-50 text-teal-800">
            <Users className="w-4 h-4" /> Pantauan Anak
          </button>
        </div>
      )}

      {user.role === 'principal' && (
        <div className="px-3">
          <button className="w-full flex items-center gap-3 rounded-r-full px-4 py-2.5 text-sm font-semibold bg-teal-50 text-teal-800">
            <GraduationCap className="w-4 h-4" /> Dashboard Sekolah
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="md:hidden p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
            aria-label="Menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            onClick={() =>
              setRoute(
                user.role === 'teacher'
                  ? { kind: 'teacher_dashboard' }
                  : user.role === 'parent'
                    ? { kind: 'parent' }
                    : user.role === 'principal'
                      ? { kind: 'principal' }
                      : { kind: 'home' },
              )
            }
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <div className="h-8 w-8 rounded-lg bg-teal-700 text-white flex items-center justify-center font-bold text-sm">
              GD
            </div>
            <span className="font-bold text-slate-900 text-base hidden sm:inline">Guru Digital</span>
          </button>

          {user.role === 'teacher' && teacherBreadcrumb && (
            <div className="flex items-center gap-2 text-[15px] text-slate-500 truncate">
              <span>/</span>
              <span className="font-semibold text-slate-800 truncate">{teacherBreadcrumb}</span>
            </div>
          )}

          {user.role !== 'teacher' && currentClass && (
            <div className="flex items-center gap-2 text-sm text-slate-500 truncate">
              <span>/</span>
              <span className="font-semibold text-slate-800 truncate">{currentClass.name}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {(user.role === 'teacher' || user.role === 'student') && (
            <button
              onClick={() => setClassModal(true)}
              className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-teal-700" />
              <span className="hidden sm:inline">{user.role === 'teacher' ? 'Buat Kelas' : 'Gabung Kelas'}</span>
            </button>
          )}
          {user.role === 'teacher' ? (
            <button
              onClick={async () => {
                setAiStatus(await api('/api/v1/ai/status'));
                setRoute({ kind: 'teacher_settings' });
              }}
              className="hidden sm:flex items-center gap-2 min-h-[40px] rounded-xl px-3 py-1.5 text-left hover:bg-slate-100 transition cursor-pointer"
            >
              <div className="h-8 w-8 rounded-full bg-teal-700 text-white text-sm font-bold flex items-center justify-center shrink-0">
                {user.name[0]}
              </div>
              <div className="text-left">
                <div className="text-sm font-semibold text-slate-800 leading-tight">{user.name}</div>
                <div className="text-xs text-slate-500">Pengaturan Akun</div>
              </div>
            </button>
          ) : (
            <>
              <div className="hidden sm:block text-right">
                <div className="text-xs font-semibold text-slate-800 leading-none">{user.name}</div>
                <div className="text-[11px] text-slate-400 uppercase mt-0.5">{user.role}</div>
              </div>
              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> Keluar
              </button>
            </>
          )}
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Desktop Persistent Left Sidebar (264px / w-[264px]) */}
        <aside className="hidden md:block w-[264px] shrink-0 bg-white border-r border-slate-200 sticky top-14 h-[calc(100vh-3.5rem)]">
          {sidebarNavContent}
        </aside>

        {/* Mobile Drawer */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-40 md:hidden flex">
            <div className="w-72 bg-white h-full shadow-xl border-r border-slate-200">{sidebarNavContent}</div>
            <div className="flex-1 bg-slate-900/30" onClick={() => setSidebarOpen(false)} />
          </div>
        )}

        {/* Main Workspace Canvas */}
        <main
          className={`flex-1 min-w-0 overflow-x-hidden p-4 sm:p-6 ${
            hideMobileBottomNav ? 'pb-0 sm:pb-6' : 'pb-[calc(5.2rem+env(safe-area-inset-bottom))] md:pb-8'
          }`}
        >
          {/* ==================== TEACHER WORKSPACES ==================== */}
          {route.kind === 'teacher_dashboard' && user.role === 'teacher' && (
            <TeacherDashboard
              stats={teacherStats}
              onNavigate={(dest) => setRoute({ kind: dest })}
              onOpenClass={(cid) => setRoute({ kind: 'class', classId: cid })}
            />
          )}

          {route.kind === 'rps_studio' && user.role === 'teacher' && (
            <TeacherRpsStudio
              classrooms={classrooms}
              onProceedToEbook={(plan) => {
                setPrefillPlanForEbook(plan);
                setRoute({ kind: 'ebook_studio' });
              }}
              onNotify={notify}
            />
          )}

          {route.kind === 'ebook_studio' && user.role === 'teacher' && (
            <TeacherEbookStudio
              classrooms={classrooms}
              prefillLessonPlan={prefillPlanForEbook}
              imageGenConfigured={Boolean(aiStatus?.image_gen_configured)}
              onClearPrefill={() => setPrefillPlanForEbook(null)}
              onOpenBookSpread={(id) => openBookReader(id, 'ebook_studio')}
              onNotify={notify}
            />
          )}

          {route.kind === 'teacher_agent' && user.role === 'teacher' && (
            <TeacherAgentView
              onBack={() => setRoute({ kind: 'teacher_dashboard' })}
              onNotify={notify}
            />
          )}

          {route.kind === 'teacher_settings' && user.role === 'teacher' && (
            <TeacherSettingsView
              user={user}
              aiStatus={aiStatus}
              onUserUpdated={async (updated) => {
                setUser(updated);
                setTeacherStats(await api('/api/v1/teacher/dashboard'));
              }}
              onLogout={handleLogout}
              onNotify={notify}
            />
          )}

          {/* ==================== STUDENT BERANDA ==================== */}
          {route.kind === 'home' && user.role === 'student' && (
            <div className="max-w-5xl mx-auto space-y-6">
              {/* Sapaan Singkat Siswa */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Halo, {user.name}</h1>
                  <p className="text-sm text-slate-600 mt-0.5">
                    {user.school_name} • {classrooms.length} kelas aktif
                  </p>
                </div>
                <button
                  onClick={() => setClassModal(true)}
                  className="sm:hidden inline-flex items-center gap-1.5 min-h-[42px] rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Gabung Kelas
                </button>
              </div>

              {/* Tenggat 7 Hari */}
              <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-teal-700 shrink-0" /> Harus Diselesaikan Segera
                  </h2>
                  <span className="text-xs font-medium text-slate-500 shrink-0">7 hari ke depan</span>
                </div>
                {upcoming.length === 0 ? (
                  <p className="text-sm text-slate-600">Tidak ada tugas atau ujian mendesak dalam 7 hari ke depan.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {upcoming.slice(0, 4).map((u, i) => (
                      <button
                        key={i}
                        onClick={() => setRoute({ kind: 'class', classId: u.classroom_id })}
                        className="text-left min-h-[56px] rounded-xl border border-slate-200 p-3.5 hover:border-teal-600 hover:bg-teal-50/30 flex items-center justify-between gap-3 transition cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-teal-700 truncate">{u.classroom_name}</div>
                          <div className="text-sm font-semibold text-slate-900 truncate mt-0.5">{u.title}</div>
                        </div>
                        <span
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold shrink-0 ${
                            u.kind === 'exam'
                              ? 'bg-rose-50 text-rose-800 border border-rose-200'
                              : u.completed
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}
                        >
                          {u.kind === 'exam' ? 'Ujian' : u.completed ? 'Diserahkan' : 'Tugas'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* Kartu Kelas Terdaftar */}
              <section className="space-y-3">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">Kelas Terdaftar</h2>
                {classrooms.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center space-y-3">
                    <p className="text-sm text-slate-600">Kamu belum tergabung ke kelas mana pun.</p>
                    <button
                      onClick={() => setClassModal(true)}
                      className="min-h-[44px] rounded-xl bg-teal-700 px-5 py-2 text-sm font-semibold text-white cursor-pointer"
                    >
                      Gabung Kelas dengan Kode
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                    {classrooms.map((c) => (
                      <div
                        key={c.id}
                        onClick={() => setRoute({ kind: 'class', classId: c.id })}
                        className="group rounded-2xl bg-white border border-slate-200 overflow-hidden hover:border-teal-600 transition cursor-pointer flex flex-col"
                      >
                        <div className={`p-5 text-white relative ${CARD_HEADERS[c.banner_color] || CARD_HEADERS.teal}`}>
                          <h3 className="text-lg font-bold truncate group-hover:underline">{c.name}</h3>
                          <p className="text-xs text-white/90 mt-0.5 truncate">{c.subject} • {c.grade_phase}</p>
                          <p className="text-xs text-white/85 mt-2 truncate">{c.teacher_name}</p>
                          <div className="h-12 w-12 rounded-full bg-white text-teal-800 border-2 border-white shadow-xs flex items-center justify-center font-bold text-base absolute -bottom-6 right-4">
                            {c.teacher_name?.[0] || 'G'}
                          </div>
                        </div>
                        <div className="px-5 py-4 pt-8 text-sm font-semibold text-teal-800">Masuk ke Kelas →</div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* ==================== INSIDE A CLASS (OPERATIONAL) ==================== */}
          {route.kind === 'class' && currentClass && (
            <ClassroomView
              classroom={currentClass}
              user={user}
              onOpenBook={(bookId) => openBookReader(bookId, 'class', currentClass.id)}
              onOpenAiTutor={(cid) =>
                user.role === 'teacher'
                  ? setRoute({ kind: 'teacher_agent' })
                  : setRoute({ kind: 'ai_tutor', initialClassId: cid, returnTo: 'class', returnClassId: cid })
              }
              onNotify={notify}
            />
          )}

          {/* ==================== PERPUSTAKAAN E-BOOK (SISWA) ==================== */}
          {route.kind === 'library' && (
            <div className="max-w-5xl mx-auto">
              <EbookLibrary
                books={allBooks}
                classrooms={classrooms}
                isTeacher={false}
                onOpenBook={(id) => openBookReader(id, 'library')}
              />
            </div>
          )}

          {/* ==================== AI TUTOR (SISWA) ==================== */}
          {route.kind === 'ai_tutor' && (
            <div className="max-w-4xl mx-auto">
              <AiTutorView
                classrooms={classrooms}
                initialClassId={route.initialClassId}
                onBack={() => {
                  if (route.returnTo === 'class' && route.returnClassId) setRoute({ kind: 'class', classId: route.returnClassId });
                  else setRoute({ kind: 'home' });
                }}
                onNotify={notify}
              />
            </div>
          )}

          {/* ==================== TEACHER: BANK REFERENSI BUKU / PDF ==================== */}
          {route.kind === 'rag_docs' && user.role === 'teacher' && (
            <div className="max-w-4xl mx-auto space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">Bank Referensi Buku / PDF</h1>
                <p className="text-[15px] text-slate-600 mt-1">
                  Unggah buku pegangan guru, diktat, atau file PDF materi agar RPS dan E-Book yang dibuat selalu merujuk sumber resmi Anda.
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-slate-200 p-6">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const fInput = form.elements.namedItem('file') as HTMLInputElement;
                    const tInput = form.elements.namedItem('title') as HTMLInputElement;
                    if (!fInput.files?.[0] || !docClassId) return;
                    setBusy('upload_doc');
                    try {
                      const fd = new FormData();
                      fd.append('classroom_id', String(docClassId));
                      fd.append('title', tInput.value || fInput.files[0].name);
                      fd.append('file', fInput.files[0]);
                      await api('/api/v1/documents/upload', { method: 'POST', body: fd });
                      form.reset();
                      setDocs(await api(`/api/v1/documents?classroom_id=${docClassId}`));
                      notify('Buku referensi berhasil disimpan dan siap dipakai AI!');
                    } finally {
                      setBusy(null);
                    }
                  }}
                  className="grid sm:grid-cols-3 gap-4 items-end"
                >
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">Untuk Kelas</label>
                    <select
                      value={docClassId}
                      onChange={async (e) => {
                        const cid = Number(e.target.value);
                        setDocClassId(cid);
                        setDocs(await api(`/api/v1/documents?classroom_id=${cid}`));
                      }}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px] text-slate-900"
                    >
                      {classrooms.map((c) => (
                        <option key={c.id} value={c.id}>{c.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">Judul Buku / Modul</label>
                    <input
                      name="title"
                      placeholder="mis. Buku Paket Informatika Bab 1-4"
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                      required
                    />
                  </div>
                  <div className="flex flex-col gap-2">
                    <label className="block text-sm font-semibold text-slate-700">Pilih File (PDF / Word)</label>
                    <div className="flex gap-2 items-center">
                      <input name="file" type="file" accept=".pdf,.docx,.txt,.md" className="text-sm w-full" required />
                      <button
                        disabled={busy === 'upload_doc'}
                        className="shrink-0 min-h-[44px] rounded-xl bg-teal-700 px-5 py-2 text-[15px] font-semibold text-white hover:bg-teal-800 cursor-pointer"
                      >
                        {busy === 'upload_doc' ? 'Mengunggah...' : 'Unggah'}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
              <div className="space-y-3">
                {docs.length === 0 ? (
                  <div className="rounded-2xl bg-white border border-slate-200 p-6 text-[15px] text-slate-600">
                    Belum ada buku referensi di kelas ini. Unggah file PDF atau dokumen Word di atas untuk memulai.
                  </div>
                ) : (
                  docs.map((d) => (
                    <div key={d.id} className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-[15px] font-bold text-slate-900">{d.title}</div>
                        <div className="text-sm text-slate-600 mt-0.5">
                          {d.filename} • {d.page_count} halaman
                        </div>
                      </div>
                      <span className="text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                        Siap Dipakai AI • {d.page_count} Halaman
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ==================== TEACHER: GOOGLE DRIVE GURU ==================== */}
          {route.kind === 'teacher_drive' && user.role === 'teacher' && (
            <div className="max-w-4xl mx-auto space-y-6">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">Google Drive Guru</h1>
                <p className="text-[15px] text-slate-600 mt-1">
                  Semua RPS, Modul Ajar, dan E-Book yang Anda simpan akan tersimpan langsung ke Google Drive pribadi Anda.
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-6 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="h-12 w-12 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
                    <HardDrive className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-base font-bold text-slate-900">
                      {user.drive_connected ? 'Google Drive Terhubung' : 'Google Drive Belum Terhubung'}
                    </div>
                    <div className="text-[15px] text-slate-600">
                      {user.drive_connected
                        ? `Akun aktif: ${user.drive_email || user.email}`
                        : 'Hubungkan akun Google Drive Anda agar perangkat ajar aman tersimpan.'}
                    </div>
                  </div>
                </div>
                <button
                  onClick={async () => {
                    if (user.drive_connected) {
                      setAiStatus(await api('/api/v1/ai/status'));
                      setRoute({ kind: 'teacher_settings' });
                    } else {
                      const res = await api('/api/v1/drive/connect', { method: 'POST' });
                      setUser({ ...user, drive_connected: true, drive_email: res.drive_email });
                      notify(`Google Drive terhubung ke ${res.drive_email}.`);
                    }
                  }}
                  className="min-h-[44px] rounded-xl bg-teal-700 px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 cursor-pointer"
                >
                  {user.drive_connected ? 'Kelola Akun Drive' : 'Hubungkan Google Drive'}
                </button>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
                <h2 className="text-lg font-bold text-slate-900">E-Book Tersimpan di Drive</h2>
                {allBooks.filter((b) => b.drive_web_link).length === 0 ? (
                  <p className="text-[15px] text-slate-600">
                    Belum ada E-Book yang diekspor ke Google Drive. Buka menu <strong>E-Book Ajar</strong> lalu klik tombol <strong>Simpan ke Drive</strong> pada buku yang diinginkan.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {allBooks
                      .filter((b) => b.drive_web_link)
                      .map((b) => (
                        <div key={b.id} className="rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <div className="text-[15px] font-bold text-slate-900">{b.title}</div>
                            <div className="text-sm text-slate-600">{b.classroom_name}</div>
                          </div>
                          <a
                            href={b.drive_web_link || undefined}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 min-h-[44px] rounded-xl border border-teal-700 px-4 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50"
                          >
                            Buka Berkas <ExternalLink className="w-4 h-4" />
                          </a>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== PARENT & PRINCIPAL ==================== */}
          {route.kind === 'parent' && parentData && (
            <div className="max-w-4xl mx-auto space-y-5">
              <h1 className="text-2xl font-bold text-slate-900">Pantauan Belajar Anak</h1>
              {parentData.children.map((ch: any) => (
                <div key={ch.student_id} className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4">
                  <div>
                    <div className="text-lg font-bold text-slate-900">{ch.student_name}</div>
                    <div className="text-sm text-slate-500">Bab E-Book diselesaikan: <strong>{ch.chapters_completed}</strong></div>
                  </div>
                  <div className="space-y-2">
                    {ch.exams.map((ex: any, i: number) => (
                      <div key={i} className="rounded-xl bg-slate-50 p-3.5 flex items-center justify-between text-sm">
                        <div>
                          <div className="font-semibold text-slate-900">{ex.exam_title}</div>
                          <div className="text-xs text-slate-500">Pelanggaran: {ex.violation_count}x (Penalti -{ex.penalty_points})</div>
                        </div>
                        <div className="text-xl font-bold text-teal-700">{ex.final_score ?? '—'}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {route.kind === 'principal' && principalData && (
            <div className="max-w-5xl mx-auto space-y-5">
              <h1 className="text-2xl font-bold text-slate-900">Dashboard Sekolah — {principalData.school_name}</h1>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  ['Guru', principalData.summary.total_teachers],
                  ['Siswa', principalData.summary.total_students],
                  ['Modul Ajar/RPS', principalData.summary.total_lesson_plans],
                  ['E-Book', principalData.summary.total_ebooks],
                  ['Rata-Rata Ujian', principalData.summary.avg_exam_score ?? '—'],
                ].map(([k, v]) => (
                  <div key={String(k)} className="rounded-2xl bg-white border border-slate-200 p-4">
                    <div className="text-xs text-slate-500">{k}</div>
                    <div className="text-2xl font-bold text-slate-900 mt-1">{v}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Mobile PWA Bottom Nav — Distinct for Teacher vs Student (with iOS/Android Safe Area) */}
      {!hideMobileBottomNav && user.role === 'teacher' && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-4 min-h-[60px] pb-[env(safe-area-inset-bottom)]">
          {[
            { id: 'teacher_dashboard', label: 'Dashboard', icon: LayoutDashboard },
            { id: 'rps_studio', label: 'RPS', icon: FileText },
            { id: 'ebook_studio', label: 'E-Book', icon: BookOpen },
            { id: 'teacher_agent', label: 'Asisten', icon: Bot },
          ].map((n) => {
            const Icon = n.icon;
            return (
              <button
                key={n.id}
                onClick={() => setRoute({ kind: n.id as any })}
                className={`flex flex-col items-center justify-center gap-0.5 py-2 text-xs font-semibold ${
                  route.kind === n.id ? 'text-teal-700' : 'text-slate-600'
                }`}
              >
                <Icon className="w-5 h-5" /> {n.label}
              </button>
            );
          })}
        </nav>
      )}

      {!hideMobileBottomNav && user.role === 'student' && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-3 min-h-[60px] pb-[env(safe-area-inset-bottom)]">
          <button
            onClick={() => setRoute({ kind: 'home' })}
            className={`flex flex-col items-center justify-center gap-0.5 py-2 text-xs font-semibold ${
              route.kind === 'home' || route.kind === 'class' ? 'text-teal-700' : 'text-slate-600'
            }`}
          >
            <Home className="w-5 h-5" /> Beranda
          </button>
          <button
            onClick={() => setRoute({ kind: 'library' })}
            className={`flex flex-col items-center justify-center gap-0.5 py-2 text-xs font-semibold ${
              route.kind === 'library' ? 'text-teal-700' : 'text-slate-600'
            }`}
          >
            <BookOpen className="w-5 h-5" /> Perpustakaan
          </button>
          <button
            onClick={() => setRoute({ kind: 'ai_tutor', initialClassId: null, returnTo: 'home' })}
            className="flex flex-col items-center justify-center gap-0.5 py-2 text-xs font-semibold text-slate-600"
          >
            <Bot className="w-5 h-5" /> AI Tutor
          </button>
        </nav>
      )}

      {/* Modal: Create / Join Class */}
      {classModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">{user.role === 'teacher' ? 'Buat Kelas Baru' : 'Gabung ke Kelas'}</h3>
              <button onClick={() => setClassModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {user.role === 'student' ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await api('/api/v1/classrooms/join', { method: 'POST', body: JSON.stringify({ class_code: joinCode }) });
                  setJoinCode('');
                  setClassModal(false);
                  await loadWorkspace(user);
                  notify('Berhasil bergabung ke kelas!');
                }}
                className="space-y-3"
              >
                <input value={joinCode} onChange={(e) => setJoinCode(e.target.value)} placeholder="Kode kelas (mis. INF10A)" className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono uppercase" required />
                <button className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white cursor-pointer">Gabung Kelas</button>
              </form>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  await api('/api/v1/classrooms', { method: 'POST', body: JSON.stringify({ name: newClsName, subject: newClsSubj, banner_color: newClsColor }) });
                  setNewClsName('');
                  setNewClsSubj('');
                  setClassModal(false);
                  await loadWorkspace(user);
                  notify('Kelas baru berhasil dibuat!');
                }}
                className="space-y-3"
              >
                <input value={newClsName} onChange={(e) => setNewClsName(e.target.value)} placeholder="Nama Kelas (mis. Fisika XII-IPA 2)" className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" required />
                <input value={newClsSubj} onChange={(e) => setNewClsSubj(e.target.value)} placeholder="Mata Pelajaran" className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm" required />
                <select value={newClsColor} onChange={(e) => setNewClsColor(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm">
                  <option value="teal">Banner: Hijau Teal</option>
                  <option value="emerald">Banner: Emerald</option>
                  <option value="blue">Banner: Biru Akademik</option>
                  <option value="amber">Banner: Amber</option>
                </select>
                <button className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white cursor-pointer">Buat Kelas</button>
              </form>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-20 md:bottom-5 right-5 z-50 rounded-xl bg-slate-900 text-white px-4 py-2.5 text-xs font-semibold shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

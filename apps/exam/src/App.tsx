import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Lock, Maximize, ShieldCheck } from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

interface Question {
  id: string;
  kind: 'mcq' | 'essay';
  prompt: string;
  options?: string[];
  points: number;
}

interface SessionData {
  session_token: string;
  status: 'IN_PROGRESS' | 'LOCKED' | 'SUBMITTED' | 'GRADED';
  exam_title: string;
  student_name: string;
  remaining_seconds: number;
  penalty_per_violation: number;
  max_violations_before_lock: number;
  violation_count: number;
  penalty_points: number;
  answers: Record<string, any>;
  raw_score?: number | null;
  final_score?: number | null;
  questions: Question[];
}

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const [examCode, setExamCode] = useState(params.get('code') || 'EXM-DEMO01');
  const [studentEmail, setStudentEmail] = useState(params.get('email') || 'siswa@sekolah.id');
  const [session, setSession] = useState<SessionData | null>(null);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [warning, setWarning] = useState('');
  const [unlockInput, setUnlockInput] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const lastViolationAt = useRef<number>(0);

  const reportViolation = useCallback(
    async (eventType: string, detail: string) => {
      if (!session || session.status !== 'IN_PROGRESS') return;
      // Debounce rapid duplicate events (e.g., blur + visibilitychange firing together)
      const now = Date.now();
      if (now - lastViolationAt.current < 2500) return;
      lastViolationAt.current = now;

      setWarning(`PELANGGARAN TERDETEKSI (${eventType}): ${detail}`);
      try {
        const res = await fetch(`${API_BASE}/api/v1/exam-runner/${session.session_token}/violation`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ event_type: eventType, detail }),
        });
        if (res.ok) {
          const data = await res.json();
          setSession((prev) =>
            prev
              ? {
                  ...prev,
                  status: data.status,
                  violation_count: data.violation_count,
                  penalty_points: data.penalty_points,
                }
              : prev,
          );
        }
      } catch {
        /* keep local warning even if offline */
      }
    },
    [session],
  );

  // Anti-cheat event listeners (Tab switch, Blur, Fullscreen exit, Split-screen ratio, Copy/Paste/Context)
  useEffect(() => {
    if (!session || session.status !== 'IN_PROGRESS') return;

    const onVisibility = () => {
      if (document.hidden) reportViolation('TAB_SWITCH', 'Siswa meninggalkan tab atau minimize browser');
    };
    const onBlur = () => {
      reportViolation('WINDOW_BLUR', 'Fokus jendela berpindah ke aplikasi lain');
    };
    const onFullscreen = () => {
      if (!document.fullscreenElement) {
        reportViolation('FULLSCREEN_EXIT', 'Keluar dari mode layar penuh ujian');
      }
    };
    const onResize = () => {
      const widthRatio = window.innerWidth / Math.max(window.screen.width, 1);
      const heightRatio = window.innerHeight / Math.max(window.screen.height, 1);
      if (widthRatio < 0.72 || heightRatio < 0.6) {
        reportViolation('SPLIT_SCREEN', `Terdeteksi rasio layar mencurigakan (${Math.round(widthRatio * 100)}% x ${Math.round(heightRatio * 100)}%)`);
      }
    };
    const blockCopy = (e: Event) => {
      e.preventDefault();
      reportViolation('COPY_ATTEMPT', 'Mencoba menyalin / klik kanan pada soal ujian');
    };
    const blockKeys = (e: KeyboardEvent) => {
      if (e.key === 'F12' || ((e.ctrlKey || e.metaKey) && ['c', 'v', 'u', 'i', 'j'].includes(e.key.toLowerCase()))) {
        e.preventDefault();
        reportViolation('SHORTCUT_BLOCKED', `Shortcut terlarang (${e.key})`);
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFullscreen);
    window.addEventListener('resize', onResize);
    document.addEventListener('contextmenu', blockCopy);
    document.addEventListener('copy', blockCopy);
    document.addEventListener('keydown', blockKeys);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFullscreen);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('contextmenu', blockCopy);
      document.removeEventListener('copy', blockCopy);
      document.removeEventListener('keydown', blockKeys);
    };
  }, [session, reportViolation]);

  // Countdown timer
  useEffect(() => {
    if (!session || session.status !== 'IN_PROGRESS') return;
    const t = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [session]);

  // Offline-resilient localStorage + periodic server autosave
  useEffect(() => {
    if (!session || session.status !== 'IN_PROGRESS') return;
    localStorage.setItem(`exam_ans_${session.session_token}`, JSON.stringify(answers));
    const timer = setTimeout(() => {
      fetch(`${API_BASE}/api/v1/exam-runner/${session.session_token}/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers }),
      }).catch(() => {});
    }, 1200);
    return () => clearTimeout(timer);
  }, [answers, session]);

  const enterFullscreen = async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      /* browser may restrict fullscreen without gesture */
    }
  };

  const handleStart = async () => {
    setError('');
    setBusy(true);
    try {
      await enterFullscreen();
      const res = await fetch(`${API_BASE}/api/v1/exam-runner/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ exam_code: examCode, student_email: studentEmail }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.detail || 'Gagal memulai ujian');
      }
      const data: SessionData = await res.json();
      setSession(data);
      const localSaved = localStorage.getItem(`exam_ans_${data.session_token}`);
      setAnswers(localSaved ? { ...data.answers, ...JSON.parse(localSaved) } : data.answers || {});
      setSecondsLeft(data.remaining_seconds);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async () => {
    if (!session) return;
    setBusy(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/exam-runner/${session.session_token}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers }),
      });
      const data = await res.json();
      setSession((prev) =>
        prev
          ? {
              ...prev,
              status: data.status,
              raw_score: data.raw_score,
              final_score: data.final_score,
              penalty_points: data.penalty_points,
              violation_count: data.violation_count,
            }
          : prev,
      );
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  const handleUnlock = async () => {
    if (!session) return;
    setError('');
    const res = await fetch(`${API_BASE}/api/v1/exam-runner/${session.session_token}/unlock`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unlock_code: unlockInput }),
    });
    if (!res.ok) {
      setError('Kode buka kunci salah.');
      return;
    }
    await enterFullscreen();
    setUnlockInput('');
    setSession((prev) => (prev ? { ...prev, status: 'IN_PROGRESS' } : prev));
  };

  // Pre-flight lobby
  if (!session) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-950">
        <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-800 p-7 space-y-5 shadow-2xl">
          <div className="inline-flex items-center gap-2 rounded-full bg-teal-500/15 text-teal-300 px-3 py-1 text-xs font-bold">
            <ShieldCheck className="w-4 h-4" /> SAFE EXAM PWA • SUBDOMAIN MODE
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-white">Pre-Flight Check Ujian</h1>
            <p className="text-xs text-slate-400 mt-1">
              Saat ujian dimulai, layar akan masuk mode Fullscreen. Pindah tab, split-screen, atau copy-paste akan dicatat otomatis dan memotong nilai.
            </p>
          </div>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Kode Ujian</label>
              <input
                value={examCode}
                onChange={(e) => setExamCode(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Email Siswa</label>
              <input
                value={studentEmail}
                onChange={(e) => setStudentEmail(e.target.value)}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            {error && <p className="text-xs text-rose-400">{error}</p>}
            <button
              onClick={handleStart}
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-teal-600 py-3 text-sm font-bold text-white hover:bg-teal-500 cursor-pointer"
            >
              <Maximize className="w-4 h-4" /> {busy ? 'Menyiapkan...' : 'Masuk Fullscreen & Mulai Ujian'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Locked Screen
  if (session.status === 'LOCKED') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-rose-950">
        <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-rose-500/50 p-7 space-y-4 text-center">
          <Lock className="w-12 h-12 text-rose-400 mx-auto" />
          <h2 className="text-xl font-extrabold text-white">Sesi Ujian Terkunci!</h2>
          <p className="text-xs text-slate-300">
            Terdeteksi <strong>{session.violation_count}x pelanggaran</strong> (Penalti sementara: <strong>-{session.penalty_points} poin</strong>). Minta kode buka kunci dari pengawas/guru untuk melanjutkan.
          </p>
          <input
            value={unlockInput}
            onChange={(e) => setUnlockInput(e.target.value)}
            placeholder="Kode buka kunci (demo: BUKA123)"
            className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm text-center text-white font-mono"
          />
          {error && <p className="text-xs text-rose-400">{error}</p>}
          <button onClick={handleUnlock} className="w-full rounded-xl bg-rose-600 py-2.5 text-sm font-bold text-white hover:bg-rose-500 cursor-pointer">
            Buka Kunci & Lanjutkan
          </button>
        </div>
      </div>
    );
  }

  // Completed Screen
  if (session.status === 'SUBMITTED' || session.status === 'GRADED') {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-slate-950">
        <div className="w-full max-w-md rounded-3xl bg-slate-900 border border-slate-800 p-7 text-center space-y-4">
          <CheckCircle2 className="w-12 h-12 text-emerald-400 mx-auto" />
          <h2 className="text-2xl font-extrabold text-white">Ujian Selesai!</h2>
          <p className="text-xs text-slate-400">{session.exam_title} • {session.student_name}</p>
          <div className="grid grid-cols-3 gap-2 pt-2">
            <div className="rounded-xl bg-slate-950 p-3">
              <div className="text-[11px] text-slate-400">Nilai Murni</div>
              <div className="text-xl font-bold text-white">{session.raw_score ?? '-'}</div>
            </div>
            <div className="rounded-xl bg-slate-950 p-3">
              <div className="text-[11px] text-slate-400">Penalti ({session.violation_count}x)</div>
              <div className="text-xl font-bold text-rose-400">-{session.penalty_points}</div>
            </div>
            <div className="rounded-xl bg-teal-950 border border-teal-700 p-3">
              <div className="text-[11px] text-teal-300">Nilai Akhir</div>
              <div className="text-xl font-extrabold text-teal-300">{session.final_score ?? '-'}</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-16">
      <header className="sticky top-0 z-20 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-4 py-3">
        <div className="max-w-3xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-white">{session.exam_title}</div>
            <div className="text-[11px] text-slate-400">{session.student_name} • Autosave lokal & server aktif</div>
          </div>
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 text-rose-300 px-2.5 py-1 text-xs font-bold">
              <AlertTriangle className="w-3.5 h-3.5" /> {session.violation_count}/{session.max_violations_before_lock} (-{session.penalty_points})
            </span>
            <span className="inline-flex items-center gap-1 rounded-lg bg-teal-500/15 text-teal-300 px-3 py-1 text-xs font-mono font-bold">
              <Clock className="w-3.5 h-3.5" /> {mm}:{ss}
            </span>
          </div>
        </div>
      </header>

      {warning && (
        <div className="max-w-3xl mx-auto px-4 mt-4">
          <div className="rounded-xl bg-rose-950 border border-rose-500/60 p-3 text-xs text-rose-200 flex items-center justify-between gap-2">
            <span>{warning}</span>
            <button onClick={() => setWarning('')} className="text-rose-300 underline cursor-pointer">Tutup</button>
          </div>
        </div>
      )}

      <main className="max-w-3xl mx-auto px-4 mt-6 space-y-5">
        {session.questions.map((q, idx) => (
          <div key={q.id} className="rounded-2xl bg-slate-900 border border-slate-800 p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold text-white">
                {idx + 1}. {q.prompt}
              </p>
              <span className="text-[11px] text-slate-400 shrink-0">{q.points} poin</span>
            </div>
            {q.kind === 'mcq' ? (
              <div className="space-y-2">
                {(q.options || []).map((opt, oIdx) => {
                  const selected = answers[q.id] === oIdx;
                  return (
                    <button
                      key={oIdx}
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: oIdx }))}
                      className={`w-full text-left rounded-xl border px-3.5 py-2.5 text-xs transition cursor-pointer ${
                        selected
                          ? 'border-teal-400 bg-teal-500/20 text-white font-semibold'
                          : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {String.fromCharCode(65 + oIdx)}. {opt}
                    </button>
                  );
                })}
              </div>
            ) : (
              <textarea
                rows={4}
                value={answers[q.id] || ''}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                placeholder="Tulis jawaban uraianmu di sini..."
                className="w-full rounded-xl bg-slate-950 border border-slate-700 p-3 text-xs text-white select-text"
              />
            )}
          </div>
        ))}

        <button
          onClick={handleSubmit}
          disabled={busy}
          className="w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-extrabold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer"
        >
          {busy ? 'Mengirim Jawaban...' : 'Kumpulkan Jawaban Ujian'}
        </button>
      </main>
    </div>
  );
}

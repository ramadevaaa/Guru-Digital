import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bot, Compass, Send, Sparkles, Zap } from 'lucide-react';
import { api } from '../lib/api';

const STUDENT_PROMPTS_CLASS = [
  'Jelaskan ringkasan materi utama di kelas ini dengan bahasa yang mudah dipahami.',
  'Apa perbedaan konsep penting di bab awal beserta contohnya sehari-hari?',
  'Buatkan 3 soal latihan singkat untuk menguji pemahamanku.',
];

const STUDENT_PROMPTS_GENERAL = [
  'Bantu aku membuat ringkasan belajar yang efektif sebelum ulangan.',
  'Jelaskan perbedaan sel prokariotik dan sel eukariotik secara sederhana.',
  'Bagaimana cara mudah mengingat rumus atau istilah baru di sekolah?',
];

export function AiTutorView({
  classrooms,
  initialClassId,
  onBack,
  onNotify,
}: {
  classrooms: any[];
  initialClassId: number | null;
  onBack: () => void;
  onNotify: (msg: string) => void;
}) {
  // null = Mode Umum, number = Fokus Materi Kelas Spesifik
  const [focusClassId, setFocusClassId] = useState<number | null>(initialClassId);
  const [msgs, setMsgs] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const activeClass = classrooms.find((c) => c.id === focusClassId) || null;

  useEffect(() => {
    const qs = focusClassId !== null ? `?classroom_id=${focusClassId}` : '';
    api(`/api/v1/chat/history${qs}`)
      .then(setMsgs)
      .catch(() => setMsgs([]));
  }, [focusClassId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs.length, sending]);

  const askQuestion = async (text: string) => {
    const q = text.trim();
    if (!q || sending) return;
    setInput('');
    setMsgs((prev) => [...prev, { role: 'user', content: q }]);
    setSending(true);
    try {
      const res = await api('/api/v1/chat/ask', {
        method: 'POST',
        body: JSON.stringify({ classroom_id: focusClassId, question: q }),
      });
      setMsgs((prev) => [
        ...prev,
        { role: 'assistant', content: res.answer, citations: res.citations, cache_hit: res.cache_hit },
      ]);
    } catch (err: any) {
      onNotify(err.message || 'Gagal menghubungi AI Tutor.');
    } finally {
      setSending(false);
    }
  };

  const quickPrompts = activeClass ? STUDENT_PROMPTS_CLASS : STUDENT_PROMPTS_GENERAL;

  return (
    <div className="flex flex-col h-[calc(100dvh-3.5rem)] md:h-[calc(100dvh-5.5rem)] -mx-4 -mt-4 sm:mx-0 sm:mt-0 bg-white sm:rounded-2xl sm:border sm:border-slate-200 overflow-hidden">
      {/* Header + Tombol Kembali (karena bottom nav mobile disembunyikan) + Pemilih Fokus Kelas */}
      <div className="border-b border-slate-200 px-3.5 sm:px-5 py-3 bg-white space-y-2.5 shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 min-h-[42px] rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>
          <div className="h-9 w-9 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">AI Tutor Belajar</h1>
            <p className="text-xs text-slate-600 truncate">
              {activeClass
                ? `Fokus Materi: ${activeClass.name} (merujuk buku & modul gurumu)`
                : 'Mode Belajar Umum — pilih kelas agar jawaban merujuk modul gurumu'}
            </p>
          </div>
        </div>

        {/* Pemilih Fokus: Umum vs Kelas Spesifik */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 shrink-0 mr-1">
            <Compass className="w-3.5 h-3.5" /> Fokus:
          </span>
          <button
            type="button"
            onClick={() => setFocusClassId(null)}
            className={`shrink-0 min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
              focusClassId === null
                ? 'bg-teal-700 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            Umum (Semua Pelajaran)
          </button>
          {classrooms.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFocusClassId(c.id)}
              className={`shrink-0 min-h-[38px] rounded-xl px-3.5 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                focusClassId === c.id
                  ? 'bg-teal-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>
      </div>

      {/* Daftar Pesan */}
      <div className="flex-1 overflow-y-auto px-3.5 sm:px-5 py-4 space-y-4 bg-slate-50/70">
        {msgs.length === 0 && (
          <div className="max-w-lg mx-auto py-6 space-y-4">
            <div className="text-center space-y-1.5">
              <div className="text-base font-bold text-slate-900 flex items-center justify-center gap-1.5">
                <Sparkles className="w-4 h-4 text-teal-700" />
                {activeClass ? `Siap belajar materi ${activeClass.name}` : 'Halo! Mau belajar apa hari ini?'}
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">
                {activeClass
                  ? 'Pertanyaanmu akan dijawab berdasarkan buku ajar dan materi resmi gurumu lengkap dengan nomor halamannya.'
                  : 'Tanyakan materi pelajaran apa saja, atau pilih kelasmu di atas agar jawaban sesuai dengan buku dari gurumu.'}
              </p>
            </div>
            <div className="space-y-2">
              {quickPrompts.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => askQuestion(qp)}
                  className="w-full text-left min-h-[48px] rounded-xl bg-white border border-slate-200 px-4 py-3 text-sm text-slate-800 hover:border-teal-600 hover:bg-teal-50/40 transition cursor-pointer"
                >
                  {qp}
                </button>
              ))}
            </div>
          </div>
        )}

        {msgs.map((m, idx) => (
          <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[88%] sm:max-w-[78%] rounded-2xl px-4 py-3 text-[15px] leading-relaxed ${
                m.role === 'user'
                  ? 'bg-teal-700 text-white rounded-br-sm'
                  : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
              }`}
            >
              <p className="whitespace-pre-line break-words">{m.content}</p>
              {m.role === 'assistant' && (m.cache_hit || m.citations?.length > 0) && (
                <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap gap-1.5">
                  {m.cache_hit && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 text-emerald-800 px-2 py-0.5 text-xs font-semibold">
                      <Zap className="w-3 h-3" /> Dijawab Instan
                    </span>
                  )}
                  {(m.citations || []).map((c: any, i: number) => (
                    <span key={i} className="rounded-md bg-slate-100 text-slate-700 px-2 py-0.5 text-xs">
                      [{c.ref_id}] {c.source} (Hal. {c.page})
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        {sending && (
          <div className="flex justify-start">
            <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3 text-sm text-slate-500">
              AI Tutor sedang menyiapkan penjelasan...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Kotak Input dengan Safe-Area PWA Mobile */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          askQuestion(input);
        }}
        className="border-t border-slate-200 px-3 sm:px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-white flex items-center gap-2 shrink-0"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            activeClass
              ? `Tanya materi ${activeClass.subject}...`
              : 'Tulis pertanyaan pelajaranmu di sini...'
          }
          className="flex-1 min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px] focus:outline-none focus:border-teal-700"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] min-w-[44px] rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">{sending ? 'Mengirim...' : 'Kirim'}</span>
        </button>
      </form>
    </div>
  );
}

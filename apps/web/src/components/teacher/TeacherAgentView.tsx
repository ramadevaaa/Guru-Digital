import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bot, Megaphone, Send, Sparkles } from 'lucide-react';
import { api } from '../../lib/api';

const QUICK_PROMPTS = [
  'Bagaimana kondisi nilai dan kesiapan perangkat di semua kelas saya saat ini?',
  'Kelas mana yang memiliki tugas siswa belum saya periksa?',
  'Buatkan draf pengumuman persiapan ujian untuk kelas Informatika X-A.',
  'Buatkan 5 soal latihan pilihan ganda beserta kunci jawaban tentang SQL dasar.',
];

export function TeacherAgentView({
  onBack,
  onNotify,
}: {
  onBack?: () => void;
  onNotify: (msg: string) => void;
}) {
  const [msgs, setMsgs] = useState<any[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    api('/api/v1/teacher/agent/history')
      .then(setMsgs)
      .catch(() => setMsgs([]));
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs.length, sending]);

  const sendMessage = async (text: string) => {
    const clean = text.trim();
    if (!clean || sending) return;
    setInput('');
    setMsgs((p) => [...p, { role: 'user', content: clean }]);
    setSending(true);
    try {
      const res = await api('/api/v1/teacher/agent/ask', {
        method: 'POST',
        body: JSON.stringify({ message: clean }),
      });
      setMsgs((p) => [
        ...p,
        {
          role: 'assistant',
          content: res.answer,
          suggested_action: res.suggested_action,
        },
      ]);
    } catch (e: any) {
      onNotify(e.message || 'Gagal menghubungi AI Asisten.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto flex flex-col h-[calc(100vh-5.5rem)] bg-white rounded-2xl border border-slate-200 overflow-hidden">
      {/* Header Tenang tanpa Pemilih Kelas */}
      <div className="border-b border-slate-200 px-5 py-4 flex items-center gap-3">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="md:hidden inline-flex items-center gap-1.5 min-h-[44px] rounded-xl border border-slate-200 px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" /> Kembali
          </button>
        )}
        <div className="h-11 w-11 rounded-xl bg-teal-700 text-white flex items-center justify-center shrink-0">
          <Bot className="w-6 h-6" />
        </div>
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-slate-900">AI Asisten Guru</h1>
          <p className="text-sm text-slate-600">
            Langsung tanyakan apa saja — asisten otomatis memahami seluruh kelas yang Anda ajar, nilai siswa, dan tugas yang perlu diperiksa.
          </p>
        </div>
      </div>

      {/* Area Percakapan */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-slate-50/70">
        {msgs.length === 0 && (
          <div className="space-y-5 py-6">
            <div className="text-center space-y-1.5">
              <div className="text-base font-bold text-slate-900 flex items-center justify-center gap-2">
                <Sparkles className="w-5 h-5 text-teal-700" />
                Apa yang bisa saya bantu hari ini?
              </div>
              <p className="text-[15px] text-slate-600">
                Klik salah satu contoh di bawah ini atau langsung ketik permintaan Anda.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 max-w-2xl mx-auto">
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => sendMessage(qp)}
                  className="text-left min-h-[56px] rounded-xl bg-white border border-slate-200 p-4 text-[15px] text-slate-800 leading-relaxed hover:border-teal-600 hover:bg-teal-50/40 transition cursor-pointer"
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
              className={`max-w-[88%] rounded-2xl px-4 py-3.5 text-[15px] leading-relaxed space-y-3 ${
                m.role === 'user'
                  ? 'bg-teal-700 text-white rounded-br-sm'
                  : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
              }`}
            >
              <p className="whitespace-pre-line">{m.content}</p>
              {m.role === 'assistant' && m.suggested_action?.type === 'post_announcement' && (
                <div className="pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={async () => {
                      await api(`/api/v1/classrooms/${m.suggested_action.classroom_id}/announcements`, {
                        method: 'POST',
                        body: JSON.stringify({ content: m.suggested_action.content }),
                      });
                      onNotify('Draf pengumuman berhasil diposting ke Forum Kelas.');
                    }}
                    className="inline-flex items-center gap-2 min-h-[44px] rounded-xl bg-teal-50 border border-teal-200 px-4 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-100 cursor-pointer"
                  >
                    <Megaphone className="w-4 h-4 shrink-0" />
                    {m.suggested_action.label}
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}

        {sending && (
          <div className="flex justify-start">
            <div className="rounded-2xl bg-white border border-slate-200 px-4 py-3 text-[15px] text-slate-500">
              Sedang menyusun jawaban...
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Kotak Tulis Pesan */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="border-t border-slate-200 p-4 bg-white flex items-center gap-2.5"
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Tulis pertanyaan atau tugas yang ingin dibantu..."
          className="flex-1 min-h-[46px] rounded-xl border border-slate-300 px-4 py-2.5 text-[15px] text-slate-900 focus:outline-none focus:border-teal-700"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-teal-700 px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Send className="w-4 h-4" />
          {sending ? 'Mengirim...' : 'Kirim'}
        </button>
      </form>
    </div>
  );
}

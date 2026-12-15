import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Bot,
  ClipboardCheck,
  FileText,
  Users,
} from 'lucide-react';

export function TeacherDashboard({
  stats,
  onNavigate,
  onOpenClass,
}: {
  stats: any;
  onNavigate: (dest: 'rps_studio' | 'ebook_studio' | 'teacher_agent' | 'rag_docs') => void;
  onOpenClass: (classId: number) => void;
}) {
  if (!stats) {
    return (
      <div className="max-w-5xl mx-auto p-8 text-[15px] text-slate-600">
        Memuat ringkasan mengajar Anda...
      </div>
    );
  }

  const ungradedQueue: any[] = stats.ungraded_queue || [];
  const attentionList: Array<{ className: string; student_name: string; exam_title: string; score: number; violations: number }> =
    (stats.classes || []).flatMap((c: any) =>
      (c.attention_needed || []).map((st: any) => ({ ...st, className: c.name })),
    );

  return (
    <div className="max-w-5xl mx-auto space-y-7">
      {/* Blok 1: Sapaan + Aksi Utama */}
      <section className="rounded-2xl bg-white border border-slate-200 p-6 space-y-5">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Selamat datang, {stats.teacher_name}
          </h1>
          <p className="text-[15px] text-slate-600 mt-1">
            {stats.school_name} • {stats.summary?.total_classes || 0} kelas diajar ({stats.summary?.total_students || 0} siswa)
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            onClick={() => onNavigate('rps_studio')}
            className="inline-flex items-center justify-center gap-2.5 min-h-[48px] rounded-xl bg-teal-700 px-5 py-3 text-[15px] font-semibold text-white hover:bg-teal-800 transition cursor-pointer"
          >
            <FileText className="w-5 h-5" />
            Buat RPS / Modul Ajar Baru
          </button>
          <button
            onClick={() => onNavigate('ebook_studio')}
            className="inline-flex items-center justify-center gap-2.5 min-h-[48px] rounded-xl border border-teal-700 bg-teal-50 px-5 py-3 text-[15px] font-semibold text-teal-900 hover:bg-teal-100 transition cursor-pointer"
          >
            <BookOpen className="w-5 h-5" />
            Buat E-Book Baru
          </button>
          <button
            onClick={() => onNavigate('teacher_agent')}
            className="inline-flex items-center justify-center gap-2.5 min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-3 text-[15px] font-semibold text-slate-800 hover:bg-slate-50 transition cursor-pointer"
          >
            <Bot className="w-5 h-5 text-teal-700" />
            Tanya AI Asisten
          </button>
        </div>
      </section>

      {/* Blok 2: Daftar Kelas yang Diajar dengan Informasi Nyata */}
      <section className="space-y-3.5">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Kelas yang Anda Ajar</h2>
          <p className="text-[15px] text-slate-600">
            Pilih salah satu kelas untuk membuka forum, tugas, kuis latihan, dan buku nilai siswa.
          </p>
        </div>

        {(!stats.classes || stats.classes.length === 0) ? (
          <div className="rounded-2xl bg-white border border-slate-200 p-6 text-[15px] text-slate-600">
            Belum ada kelas terdaftar. Klik tombol <strong>+</strong> di samping menu <strong>Kelas Diajar</strong> pada bilah kiri untuk membuat kelas pertama Anda.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {stats.classes.map((c: any) => {
              const readyItems: string[] = [];
              if (c.rps_count > 0) readyItems.push(`${c.rps_count} RPS`);
              if (c.ebook_count > 0) readyItems.push(`${c.ebook_count} Buku Ajar`);
              if (c.assignment_count > 0) readyItems.push(`${c.assignment_count} Tugas`);
              if (c.exam_count > 0) readyItems.push(`${c.exam_count} Ujian`);

              const scoreItems: string[] = [];
              if (c.avg_assignment_score !== null && c.avg_assignment_score !== undefined) {
                scoreItems.push(`Rata-rata Tugas: ${c.avg_assignment_score}`);
              }
              if (c.avg_exam_score !== null && c.avg_exam_score !== undefined) {
                scoreItems.push(`Rata-rata Ujian: ${c.avg_exam_score}`);
              }

              return (
                <div
                  key={c.id}
                  className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-col justify-between gap-4 hover:border-teal-600 transition"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="text-lg font-bold text-slate-900">{c.name}</h3>
                        <p className="text-sm text-slate-600 mt-0.5">
                          {c.subject} • {c.grade_phase}
                        </p>
                      </div>
                      <span className="rounded-lg bg-slate-100 border border-slate-200 px-2.5 py-1 text-sm font-mono font-semibold text-slate-700 shrink-0">
                        {c.class_code}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[15px] text-slate-700">
                      <Users className="w-4 h-4 text-teal-700 shrink-0" />
                      <span>{c.student_count} siswa terdaftar</span>
                    </div>

                    <div className="text-sm font-medium text-teal-900 bg-teal-50/70 border border-teal-100 rounded-xl px-3.5 py-2">
                      {readyItems.length > 0
                        ? readyItems.join(' · ')
                        : 'Belum ada perangkat ajar di kelas ini'}
                    </div>

                    {scoreItems.length > 0 && (
                      <div className="text-sm text-slate-600">
                        {scoreItems.join(' • ')}
                      </div>
                    )}

                    {c.ungraded_count > 0 && (
                      <div className="text-sm font-semibold text-amber-800 flex items-center gap-1.5">
                        <ClipboardCheck className="w-4 h-4 shrink-0" />
                        {c.ungraded_count} tugas siswa menunggu dinilai
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => onOpenClass(c.id)}
                    className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-teal-700 bg-white px-4 py-2.5 text-[15px] font-semibold text-teal-800 hover:bg-teal-50 transition cursor-pointer"
                  >
                    Buka Kelas <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Blok 3: Tugas Menunggu Dinilai (hanya tampil jika ada) */}
      {ungradedQueue.length > 0 && (
        <section className="rounded-2xl bg-white border border-amber-300 p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Tugas Menunggu Dinilai ({ungradedQueue.length})
              </h2>
              <p className="text-[15px] text-slate-600">
                Klik nama siswa untuk langsung membuka halaman penilaian di kelas terkait.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {ungradedQueue.map((u: any) => (
              <div
                key={u.submission_id}
                className="rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="text-[15px] font-bold text-slate-900">{u.student_name}</div>
                  <div className="text-sm text-slate-600">
                    {u.assignment_title} • {u.classroom_name}
                  </div>
                </div>
                <button
                  onClick={() => onOpenClass(u.classroom_id)}
                  className="inline-flex items-center gap-2 min-h-[44px] rounded-xl bg-teal-700 px-4 py-2 text-[15px] font-semibold text-white hover:bg-teal-800 cursor-pointer"
                >
                  Beri Nilai <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Catatan Remedial / Pelanggaran Ujian (hanya tampil jika benar-benar ada) */}
      {attentionList.length > 0 && (
        <section className="rounded-2xl bg-white border border-rose-200 p-6 space-y-3">
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rose-700" />
            Siswa Perlu Perhatian / Remedial
          </h2>
          <div className="space-y-2.5">
            {attentionList.map((st, idx) => (
              <div
                key={idx}
                className="rounded-xl bg-rose-50/60 border border-rose-200 px-4 py-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <div className="text-[15px] font-bold text-slate-900">
                    {st.student_name} ({st.className})
                  </div>
                  <div className="text-sm text-slate-700">
                    {st.exam_title}
                    {st.violations > 0 ? ` • Catatan pelanggaran: ${st.violations} kali` : ''}
                  </div>
                </div>
                <span className="text-[15px] font-bold text-rose-800">Nilai {st.score}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

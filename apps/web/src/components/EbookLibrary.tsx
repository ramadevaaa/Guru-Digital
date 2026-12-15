import { useState } from 'react';
import { BookOpen, Image as ImageIcon, Plus, X } from 'lucide-react';

export interface LibraryBook {
  id: number;
  classroom_id: number;
  classroom_name?: string;
  subject?: string;
  title: string;
  subtitle: string;
  book_style: string;
  cover_image_url?: string | null;
  drive_web_link?: string | null;
  chapter_count: number;
}

export function EbookLibrary({
  books,
  classrooms,
  isTeacher,
  onOpenBook,
  onCreateBook,
  onGenerateCover,
  busyAction,
}: {
  books: LibraryBook[];
  classrooms: any[];
  isTeacher: boolean;
  onOpenBook: (bookId: number) => void;
  onCreateBook?: (payload: { classroom_id: number; title: string; book_style: string }) => Promise<void>;
  onGenerateCover?: (bookId: number) => Promise<void>;
  busyAction?: string | null;
}) {
  const [filterClassId, setFilterClassId] = useState<number | 'all'>('all');
  const [showModal, setShowModal] = useState(false);
  const [title, setTitle] = useState('');
  const [classId, setClassId] = useState<number>(classrooms[0]?.id || 0);
  const [style, setStyle] = useState('kurikulum_merdeka');

  const visibleBooks = filterClassId === 'all' ? books : books.filter((b) => b.classroom_id === filterClassId);

  // Group books by classroom so it feels like a real school library shelf per class
  const grouped = visibleBooks.reduce<Record<string, LibraryBook[]>>((acc, b) => {
    const key = b.classroom_name || `Kelas #${b.classroom_id}`;
    (acc[key] ||= []).push(b);
    return acc;
  }, {});

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Perpustakaan E-Book</h1>
          <p className="text-[15px] text-slate-600 mt-0.5">
            Koleksi buku ajar resmi dari gurumu, dikelompokkan rapi berdasarkan kelas.
          </p>
        </div>
        {isTeacher && onCreateBook && (
          <button
            onClick={() => {
              setClassId(classrooms[0]?.id || 0);
              setShowModal(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Buat E-Book Baru
          </button>
        )}
      </div>

      {/* Class Filter Chips (geser horizontal mulus di HP) */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          onClick={() => setFilterClassId('all')}
          className={`shrink-0 min-h-[42px] rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer ${
            filterClassId === 'all' ? 'bg-teal-700 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          Semua Kelas ({books.length})
        </button>
        {classrooms.map((c) => (
          <button
            key={c.id}
            onClick={() => setFilterClassId(c.id)}
            className={`shrink-0 min-h-[42px] rounded-xl px-4 py-2 text-sm font-semibold transition cursor-pointer ${
              filterClassId === c.id ? 'bg-teal-700 text-white' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {c.name}
          </button>
        ))}
      </div>

      {/* Bookshelves Grouped by Classroom */}
      {Object.keys(grouped).length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-12 text-center text-sm text-slate-500">
          Belum ada E-Book pada filter kelas ini.
        </div>
      ) : (
        Object.entries(grouped).map(([className, items]) => (
          <section key={className} className="space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h2 className="text-base font-bold text-slate-900">{className}</h2>
              <span className="text-xs font-medium text-slate-500">{items.length} buku</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
              {items.map((book) => (
                <div
                  key={book.id}
                  className="group rounded-2xl bg-white border border-slate-200 overflow-hidden flex flex-col hover:border-teal-500 transition"
                >
                  {/* 3:4 Book Cover */}
                  <button
                    onClick={() => onOpenBook(book.id)}
                    className="relative aspect-[3/4] w-full bg-teal-900 text-left overflow-hidden cursor-pointer"
                  >
                    {book.cover_image_url ? (
                      <img
                        src={book.cover_image_url}
                        alt={book.title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition duration-300"
                      />
                    ) : (
                      <div className="w-full h-full bg-teal-800" />
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/20 to-slate-950/45 p-4 flex flex-col justify-between">
                      <div className="flex items-center justify-between">
                        <span className="rounded bg-white/20 backdrop-blur-xs px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                          {book.subject || 'Buku Ajar'}
                        </span>
                        <span className="text-[11px] font-semibold text-teal-100">{book.chapter_count} Bab</span>
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-white leading-snug line-clamp-3">{book.title}</h3>
                        <p className="text-[11px] text-slate-200/90 mt-1 line-clamp-2">{book.subtitle}</p>
                      </div>
                    </div>
                  </button>

                  <div className="p-2.5 sm:p-3 flex items-center justify-between gap-2 bg-white border-t border-slate-100">
                    <button
                      onClick={() => onOpenBook(book.id)}
                      className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-teal-50 text-sm font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4" /> Baca Buku
                    </button>
                    {isTeacher && onGenerateCover && (
                      <button
                        onClick={() => onGenerateCover(book.id)}
                        disabled={busyAction === `cover_${book.id}`}
                        title="Generate Sampul AI Baru"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                      >
                        <ImageIcon className="w-3 h-3" />
                        {busyAction === `cover_${book.id}` ? '...' : 'Sampul AI'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))
      )}

      {/* Create E-Book Modal */}
      {showModal && onCreateBook && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Buat E-Book Baru</h3>
              <button onClick={() => setShowModal(false)} className="text-slate-400 hover:text-slate-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Kelas</label>
                <select
                  value={classId}
                  onChange={(e) => setClassId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {classrooms.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.subject})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Judul Buku</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="mis. Jaringan Komputer & Keamanan Siber"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Gaya Desain Buku</label>
                <select
                  value={style}
                  onChange={(e) => setStyle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="kurikulum_merdeka">Kurikulum Merdeka (Kemendikbud)</option>
                  <option value="akademik_klasik">Akademik Editorial (Klasik)</option>
                  <option value="modul_smk_tech">Modul Praktikum SMK (Tech)</option>
                </select>
              </div>
              <button
                disabled={!title.trim() || !classId || busyAction === 'new_ebook'}
                onClick={async () => {
                  await onCreateBook({ classroom_id: classId, title, book_style: style });
                  setTitle('');
                  setShowModal(false);
                }}
                className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
              >
                {busyAction === 'new_ebook' ? 'Membuat...' : 'Buat Kerangka & Buka Editor'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

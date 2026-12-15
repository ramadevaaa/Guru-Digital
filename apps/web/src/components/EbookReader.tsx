import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  Edit3,
  EyeOff,
  Globe,
  Image as ImageIcon,
  List,
  Maximize2,
  Minimize2,
  Printer,
  Save,
  Sparkles,
  Upload,
  Wand2,
  X,
} from 'lucide-react';
import { MermaidDiagram } from './MermaidDiagram';

export interface EbookDetail {
  id: number;
  classroom_id: number;
  title: string;
  subtitle: string;
  book_style: 'kurikulum_merdeka' | 'akademik_klasik' | 'modul_smk_tech' | string;
  cover_accent: string;
  cover_image_url?: string | null;
  outline_json: { chapter_number: number; title: string; focus: string }[];
  bibliography_json: { source: string; pages: number[] }[];
  is_published?: boolean;
  drive_web_link?: string | null;
  chapters: {
    id: number;
    chapter_number: number;
    title: string;
    content_json: any;
    hero_image_url?: string | null;
    image_ocr_status?: string;
    completed?: boolean;
  }[];
}

interface BookPage {
  id: string;
  kind: 'cover' | 'toc' | 'chapter_open' | 'section' | 'activity' | 'summary';
  chapterId?: number;
  chapterNumber?: number;
  chapterTitle?: string;
  sectionIndex?: number;
  data?: any;
}

const BOOK_STYLE_CONFIG: Record<
  string,
  {
    label: string;
    paperBg: string;
    boxBg: string;
    borderCol: string;
    accentText: string;
    ruleCol: string;
  }
> = {
  kurikulum_merdeka: {
    label: 'Buku Teks Kurikulum',
    paperBg: 'bg-[#FFFDF8]',
    boxBg: 'bg-[#FAF6EC]',
    borderCol: 'border-[#DDD6C6]',
    accentText: 'text-[#0F766E]',
    ruleCol: 'border-[#0F766E]',
  },
  akademik_klasik: {
    label: 'Buku Ajar Akademik',
    paperBg: 'bg-[#FCF9F2]',
    boxBg: 'bg-[#F5F0E4]',
    borderCol: 'border-[#D6CEBE]',
    accentText: 'text-stone-800',
    ruleCol: 'border-stone-700',
  },
  modul_smk_tech: {
    label: 'Modul Praktikum Vokasi',
    paperBg: 'bg-white',
    boxBg: 'bg-[#F8FAFC]',
    borderCol: 'border-slate-300',
    accentText: 'text-slate-800',
    ruleCol: 'border-slate-700',
  },
};

function cleanCitationTags(text: string): string {
  return (text || '').replace(/\[REF:(\d+)\]/g, '[$1]').replace(/\[REF:([^\]]+)\]/g, '[$1]');
}

export function EbookReader({
  ebook,
  isTeacher,
  imageGenConfigured = false,
  onBack,
  onChangeStyle,
  onGenerateChapter,
  onSaveChapter,
  onReviseChapter,
  onUploadCover,
  onUploadChapterImage,
  onGenerateImage,
  onGenerateSectionImage,
  onGenerateCover,
  onTogglePublish,
  onExportDrive,
  onMarkComplete,
  busyAction,
}: {
  ebook: EbookDetail;
  isTeacher: boolean;
  imageGenConfigured?: boolean;
  onBack?: () => void;
  onChangeStyle?: (style: string) => void;
  onGenerateChapter?: (chNum: number, title: string, focus: string) => void;
  onSaveChapter?: (chapterId: number, title: string, contentJson: any) => Promise<void>;
  onReviseChapter?: (
    chapterId: number,
    instruction: string,
    targetSectionIndex: number | null,
  ) => Promise<{ draft_title: string; draft_content_json: any; revision_note: string; fallback?: boolean }>;
  onUploadCover?: (file: File) => Promise<void>;
  onUploadChapterImage?: (chapterId: number, file: File, sectionIndex?: number) => Promise<void>;
  onGenerateImage?: (chapterId: number) => void;
  onGenerateSectionImage?: (chapterId: number, sectionIndex: number) => void;
  onGenerateCover?: () => void;
  onTogglePublish?: (publish: boolean) => Promise<void>;
  onExportDrive?: () => void;
  onMarkComplete?: (chapterId: number, score?: number) => void;
  busyAction?: string | null;
}) {
  const [localStyle, setLocalStyle] = useState(ebook.book_style || 'kurikulum_merdeka');
  const [pageIdx, setPageIdx] = useState(0);
  const [twoPageMode, setTwoPageMode] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true,
  );
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  // Slide-over drawer: "Perbaiki Bab Ini" (3 tabs)
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'text' | 'ai' | 'image'>('text');
  const [selectedChapterId, setSelectedChapterId] = useState<number>(ebook.chapters[0]?.id || 0);

  // Tab 1: Direct text edit form
  const [editTitle, setEditTitle] = useState('');
  const [editApersepsi, setEditApersepsi] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editSections, setEditSections] = useState<{ heading: string; body: string }[]>([]);
  const [savingText, setSavingText] = useState(false);

  // Tab 2: Targeted AI revision
  const [aiTargetSection, setAiTargetSection] = useState<string>('all');
  const [aiInstruction, setAiInstruction] = useState('');
  const [revisingAi, setRevisingAi] = useState(false);
  const [aiDraft, setAiDraft] = useState<{
    draft_title: string;
    draft_content_json: any;
    revision_note: string;
    fallback?: boolean;
  } | null>(null);

  // Tab 3: Image upload
  const [imageSectionIdx, setImageSectionIdx] = useState<string>('hero');
  const [uploadingImg, setUploadingImg] = useState(false);

  const bookViewportRef = useRef<HTMLDivElement | null>(null);
  const swipeStartX = useRef<number | null>(null);

  const styleCfg = BOOK_STYLE_CONFIG[localStyle] || BOOK_STYLE_CONFIG.kurikulum_merdeka;

  // Compile textbook pages
  const pages = useMemo<BookPage[]>(() => {
    const out: BookPage[] = [
      { id: 'cover', kind: 'cover' },
      { id: 'toc', kind: 'toc' },
    ];
    for (const ch of ebook.chapters) {
      const c = ch.content_json || {};
      out.push({
        id: `ch_${ch.id}_open`,
        kind: 'chapter_open',
        chapterId: ch.id,
        chapterNumber: ch.chapter_number,
        chapterTitle: ch.title,
        data: ch,
      });
      const sections = c.sections || [];
      sections.forEach((sec: any, sIdx: number) => {
        out.push({
          id: `ch_${ch.id}_sec_${sIdx}`,
          kind: 'section',
          chapterId: ch.id,
          chapterNumber: ch.chapter_number,
          chapterTitle: ch.title,
          sectionIndex: sIdx,
          data: { sec, mermaid: sIdx === 0 ? c.concept_map_mermaid : null, chapter: ch },
        });
      });
      if (c.did_you_know || c.case_study || c.activity_lkpd || c.reflection_prompts?.length) {
        out.push({
          id: `ch_${ch.id}_act`,
          kind: 'activity',
          chapterId: ch.id,
          chapterNumber: ch.chapter_number,
          chapterTitle: ch.title,
          data: c,
        });
      }
      out.push({
        id: `ch_${ch.id}_sum`,
        kind: 'summary',
        chapterId: ch.id,
        chapterNumber: ch.chapter_number,
        chapterTitle: ch.title,
        data: ch,
      });
    }
    return out;
  }, [ebook]);

  const step = twoPageMode ? 2 : 1;
  const maxPageIdx = Math.max(0, pages.length - 1);

  useEffect(() => {
    if (pageIdx > maxPageIdx) setPageIdx(maxPageIdx);
  }, [maxPageIdx, pageIdx]);

  const goNext = useCallback(() => {
    setPageIdx((p) => {
      const next = p + step;
      if (next > maxPageIdx) return p;
      return twoPageMode ? next - (next % 2) : next;
    });
  }, [maxPageIdx, step, twoPageMode]);

  const goPrev = useCallback(() => {
    setPageIdx((p) => {
      const prev = Math.max(0, p - step);
      return twoPageMode ? prev - (prev % 2) : prev;
    });
  }, [step, twoPageMode]);

  // Keyboard arrow navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (drawerOpen) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'ArrowRight') goNext();
      if (e.key === 'ArrowLeft') goPrev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goNext, goPrev, drawerOpen]);

  // Fullscreen sync
  useEffect(() => {
    const onFsChange = () => {
      const active = !!document.fullscreenElement;
      setIsFullscreen(active);
      if (active && window.innerWidth >= 900) {
        setTwoPageMode(true);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreenSpread = async () => {
    try {
      if (!document.fullscreenElement && bookViewportRef.current?.requestFullscreen) {
        await bookViewportRef.current.requestFullscreen();
        if (window.innerWidth >= 900) setTwoPageMode(true);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      setTwoPageMode((v) => !v);
    }
  };

  // Detect active chapter on current open spread
  const leftIdx = twoPageMode ? pageIdx - (pageIdx % 2) : pageIdx;
  const rightIdx = leftIdx + 1;
  const visibleChapterId =
    pages[leftIdx]?.chapterId ||
    (twoPageMode ? pages[rightIdx]?.chapterId : undefined) ||
    ebook.chapters[0]?.id ||
    0;

  const hydrateDrawerForChapter = useCallback(
    (chId: number) => {
      const ch = ebook.chapters.find((c) => c.id === chId) || ebook.chapters[0];
      if (!ch) return;
      setSelectedChapterId(ch.id);
      setEditTitle(ch.title || '');
      const cj = ch.content_json || {};
      setEditApersepsi(cj.apersepsi || '');
      setEditSummary(cj.summary || '');
      setEditSections(
        (cj.sections || []).map((s: any) => ({
          heading: s.heading || '',
          body: (s.paragraphs || []).join('\n\n'),
        })),
      );
      setAiTargetSection('all');
      setAiDraft(null);
      setImageSectionIdx('hero');
    },
    [ebook.chapters],
  );

  const openRepairDrawer = (initialTab: 'text' | 'ai' | 'image' = 'text') => {
    const targetId = visibleChapterId || ebook.chapters[0]?.id || 0;
    hydrateDrawerForChapter(targetId);
    setDrawerTab(initialTab);
    setDrawerOpen(true);
  };

  const activeRepairChapter = ebook.chapters.find((c) => c.id === selectedChapterId) || ebook.chapters[0];

  const handleStylePick = (st: string) => {
    setLocalStyle(st);
    if (isTeacher && onChangeStyle) onChangeStyle(st);
  };

  const handleTouchStart = (x: number) => {
    swipeStartX.current = x;
  };
  const handleTouchEnd = (x: number) => {
    if (swipeStartX.current === null) return;
    const dx = x - swipeStartX.current;
    swipeStartX.current = null;
    if (dx < -45) goNext();
    else if (dx > 45) goPrev();
  };

  const renderSinglePage = (
    page: BookPage | undefined,
    pageNumber1Based: number,
    side: 'single' | 'left' | 'right',
  ) => {
    const spineStyle =
      side === 'left'
        ? 'rounded-l-md rounded-r-none border-r-[#D4CEC0] shadow-[inset_-22px_0_32px_-20px_rgba(30,27,20,0.22)]'
        : side === 'right'
          ? 'rounded-r-md rounded-l-none border-l-0 shadow-[inset_22px_0_32px_-20px_rgba(30,27,20,0.22)]'
          : 'rounded-md shadow-sm';

    if (!page) {
      return (
        <div
          className={`h-full flex flex-col justify-between border ${styleCfg.paperBg} ${styleCfg.borderCol} ${spineStyle} px-8 py-10 font-editorial`}
        >
          <div />
          <div className="text-center space-y-2 text-stone-400">
            <div className="text-xs uppercase tracking-[0.2em]">Akhir Buku</div>
            <div className="text-base italic text-stone-500">{ebook.title}</div>
          </div>
          <div className="text-center text-xs text-stone-400">hal. {pageNumber1Based}</div>
        </div>
      );
    }

    const showRunningHeader = page.kind !== 'cover';
    const leftRunning = page.chapterNumber
      ? `${page.chapterNumber}  |  ${ebook.title.toUpperCase()}`
      : ebook.title.toUpperCase();
    const rightRunning = page.chapterTitle
      ? `${page.chapterTitle.toUpperCase()}  |  BAB ${page.chapterNumber}`
      : 'DAFTAR ISI';

    return (
      <div
        className={`h-full flex flex-col border overflow-hidden ${styleCfg.paperBg} ${styleCfg.borderCol} ${spineStyle} font-editorial text-[#1F2937]`}
      >
        {/* Running Header Buku Cetak */}
        {showRunningHeader && (
          <div className="px-7 sm:px-9 pt-5 pb-2.5 flex items-center justify-between text-[11px] tracking-[0.12em] text-stone-500 border-b border-[#EAE4D7] select-none">
            <span className="truncate font-sans">
              {side === 'right' ? rightRunning : leftRunning}
            </span>
          </div>
        )}

        {/* Area Isi Halaman Buku */}
        <div className="flex-1 overflow-y-auto px-7 sm:px-9 py-6 space-y-5">
          {/* HALAMAN SAMPUL */}
          {page.kind === 'cover' && (
            <div className="h-full min-h-[480px] flex flex-col justify-between relative rounded-sm overflow-hidden bg-[#113C39] border border-stone-300">
              {ebook.cover_image_url && (
                <img
                  src={ebook.cover_image_url}
                  alt={ebook.title}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <div className="relative z-10 flex-1 bg-gradient-to-t from-stone-950/90 via-stone-950/30 to-stone-950/55 p-8 sm:p-10 flex flex-col justify-between text-white">
                <div className="font-sans text-xs uppercase tracking-[0.2em] text-stone-200 border-b border-white/25 pb-3">
                  {styleCfg.label}
                </div>

                <div className="space-y-3 py-6">
                  <h1 className="text-3xl sm:text-4xl font-bold leading-snug tracking-tight">
                    {ebook.title}
                  </h1>
                  <p className="font-sans text-[15px] text-stone-200 leading-relaxed max-w-md">
                    {ebook.subtitle}
                  </p>
                </div>

                <div className="font-sans pt-4 border-t border-white/25 flex items-center justify-between text-xs text-stone-200">
                  <span>{ebook.chapters.length} Bab Tersedia</span>
                  <span>Geser halaman untuk membaca →</span>
                </div>
              </div>
            </div>
          )}

          {/* HALAMAN DAFTAR ISI */}
          {page.kind === 'toc' && (
            <div className="space-y-6">
              <div className={`border-b-2 ${styleCfg.ruleCol} pb-3`}>
                <div className="font-sans text-xs uppercase tracking-[0.18em] text-stone-500">
                  Halaman Pengantar
                </div>
                <h2 className="text-2xl font-bold text-stone-900 mt-1">Daftar Isi</h2>
              </div>

              <div className="divide-y divide-[#E6E0D2]">
                {ebook.outline_json.map((item) => {
                  const targetPageIdx = pages.findIndex(
                    (pg) => pg.kind === 'chapter_open' && pg.chapterNumber === item.chapter_number,
                  );
                  const generated = targetPageIdx !== -1;
                  return (
                    <div
                      key={item.chapter_number}
                      className="py-3.5 flex items-baseline justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <div className={`font-sans text-xs font-bold uppercase tracking-wider ${styleCfg.accentText}`}>
                          Bab {item.chapter_number}
                        </div>
                        <div className="text-[16px] font-bold text-stone-900 mt-0.5">
                          {item.title}
                        </div>
                        <div className="font-sans text-xs text-stone-600 mt-0.5 leading-relaxed">
                          {item.focus}
                        </div>
                      </div>
                      {generated ? (
                        <button
                          onClick={() =>
                            setPageIdx(twoPageMode ? targetPageIdx - (targetPageIdx % 2) : targetPageIdx)
                          }
                          className="shrink-0 font-sans text-sm font-semibold text-teal-800 hover:underline cursor-pointer"
                        >
                          hal. {targetPageIdx + 1} →
                        </button>
                      ) : isTeacher && onGenerateChapter ? (
                        <button
                          onClick={() => onGenerateChapter(item.chapter_number, item.title, item.focus)}
                          disabled={busyAction === `ch_${item.chapter_number}`}
                          className="no-print shrink-0 font-sans inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          {busyAction === `ch_${item.chapter_number}` ? 'Menyusun...' : 'Susun Bab'}
                        </button>
                      ) : (
                        <span className="font-sans text-xs italic text-stone-400 shrink-0">Segera hadir</span>
                      )}
                    </div>
                  );
                })}
              </div>

              {ebook.bibliography_json?.length > 0 && (
                <div className="pt-4 border-t border-[#E6E0D2] space-y-2">
                  <div className="font-sans text-xs font-bold uppercase tracking-wider text-stone-600">
                    Daftar Sumber Buku Referensi
                  </div>
                  <ul className="space-y-1 text-sm text-stone-700 leading-relaxed">
                    {ebook.bibliography_json.map((b, i) => (
                      <li key={i}>
                        {i + 1}. {b.source}{' '}
                        {b.pages?.length ? <span className="text-stone-500">(hlm. {b.pages.join(', ')})</span> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* HALAMAN PEMBUKA BAB (Tipografi Buku Cetak + Ilustrasi Pembuka + Drop Cap) */}
          {page.kind === 'chapter_open' && (() => {
            const ch = page.data;
            const c = ch.content_json || {};
            const apersepsiText = cleanCitationTags(c.apersepsi || '');
            const firstLetter = apersepsiText ? apersepsiText[0] : '';
            const restApersepsi = apersepsiText ? apersepsiText.slice(1) : '';

            return (
              <div className="space-y-5">
                <div className={`border-b-2 ${styleCfg.ruleCol} pb-4 space-y-1.5`}>
                  <div className={`font-sans text-xs font-bold uppercase tracking-[0.22em] ${styleCfg.accentText}`}>
                    BAB {ch.chapter_number}
                  </div>
                  <h2 className="text-2xl sm:text-[26px] font-bold leading-snug text-stone-900">
                    {ch.title}
                  </h2>
                </div>

                {/* Ilustrasi Pembuka Bab (wajib tampil bersih bergaya buku cetak untuk memudahkan siswa) */}
                {ch.hero_image_url && (
                  <figure className={`border ${styleCfg.borderCol} ${styleCfg.boxBg} p-2.5 space-y-2`}>
                    <img
                      src={ch.hero_image_url}
                      alt={ch.title}
                      className="w-full h-48 sm:h-52 object-cover bg-white"
                    />
                    <figcaption className="font-sans text-xs text-stone-600 text-center italic">
                      Gambar {ch.chapter_number}.1 Ilustrasi konsep {ch.title}
                    </figcaption>
                  </figure>
                )}

                {/* Paragraf Pembuka dengan Drop Cap Buku Cetak */}
                {apersepsiText && (
                  <p className="text-[16px] leading-[1.8] text-justify text-[#1F2937]">
                    <span className="float-left text-[46px] leading-[0.82] font-bold pr-2.5 pt-1 text-stone-900">
                      {firstLetter}
                    </span>
                    {restApersepsi}
                  </p>
                )}

                {/* Tujuan Pembelajaran — Bingkai Tipis Editorial */}
                {c.learning_objectives?.length > 0 && (
                  <div className={`border ${styleCfg.borderCol} ${styleCfg.boxBg} px-5 py-4 space-y-2 clear-both`}>
                    <div className="font-sans text-xs font-bold uppercase tracking-[0.14em] text-stone-700 border-b border-[#E2DCCE] pb-1.5">
                      Tujuan Pembelajaran
                    </div>
                    <ol className="list-decimal pl-5 space-y-1.5 text-[15px] leading-[1.7] text-stone-800">
                      {c.learning_objectives.map((o: string, i: number) => (
                        <li key={i}>{o}</li>
                      ))}
                    </ol>
                  </div>
                )}

                {/* Kata Kunci dalam baris editorial tenang (bukan chip warna-warni) */}
                {c.keywords?.length > 0 && (
                  <p className="font-sans text-xs text-stone-600 pt-1">
                    <strong className="uppercase tracking-wider text-stone-700">Kata Kunci:</strong>{' '}
                    {c.keywords.join(', ')}.
                  </p>
                )}
              </div>
            );
          })()}

          {/* HALAMAN SUB-BAB */}
          {page.kind === 'section' && (() => {
            const { sec, mermaid, chapter } = page.data;
            const figOffset = mermaid ? 3 : 2;
            return (
              <div className="space-y-4">
                <h3 className="text-xl font-bold text-stone-900 leading-snug pt-1">
                  {sec.heading}
                </h3>

                {/* Peta Konsep Visual (Diagram) untuk memudahkan siswa memahami alur bab */}
                {mermaid && (
                  <figure className={`border ${styleCfg.borderCol} ${styleCfg.boxBg} p-3 space-y-2`}>
                    <MermaidDiagram code={mermaid} />
                    <figcaption className="font-sans text-xs text-stone-600 text-center italic">
                      Gambar {page.chapterNumber}.2 Peta konsep {page.chapterTitle}
                    </figcaption>
                  </figure>
                )}

                {/* Ilustrasi Khusus Sub-Bab bila ada */}
                {sec.image_url && (
                  <figure className={`border ${styleCfg.borderCol} ${styleCfg.boxBg} p-2.5 space-y-2`}>
                    <img
                      src={sec.image_url}
                      alt={sec.heading}
                      className="w-full max-h-52 object-cover bg-white"
                    />
                    <figcaption className="font-sans text-xs text-stone-600 text-center italic">
                      Gambar {page.chapterNumber}.{(page.sectionIndex || 0) + figOffset} Ilustrasi {sec.heading}
                    </figcaption>
                  </figure>
                )}

                {/* Paragraf Rata Kiri-Kanan Ber-indentasi */}
                <div className="space-y-3">
                  {(sec.paragraphs || []).map((p: string, idx: number) => (
                    <p
                      key={idx}
                      className="text-[16px] leading-[1.8] text-justify indent-6 text-[#1F2937]"
                    >
                      {cleanCitationTags(p)}
                    </p>
                  ))}
                </div>

                {/* Poin Inti — Bingkai Garis Tipis */}
                {sec.key_points?.length > 0 && (
                  <div className={`border ${styleCfg.borderCol} ${styleCfg.boxBg} px-5 py-3.5 space-y-1.5`}>
                    <div className="font-sans text-xs font-bold uppercase tracking-[0.14em] text-stone-700">
                      Intisari Bagian Ini
                    </div>
                    <ul className="list-disc pl-5 space-y-1 text-[15px] leading-[1.7] text-stone-800">
                      {sec.key_points.map((kp: string, ki: number) => (
                        <li key={ki}>{kp}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Tabel Perbandingan Gaya Buku Cetak (Garis Tipis Bersih) */}
                {sec.comparison_table?.headers?.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="font-sans text-xs font-semibold text-stone-600 italic">
                      Tabel {page.chapterNumber}.{(page.sectionIndex || 0) + 1} Perbandingan Konsep
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-[14px] font-sans text-left border-collapse border border-stone-400">
                        <thead>
                          <tr className="bg-[#F3EFE4] border-b border-stone-400">
                            {sec.comparison_table.headers.map((h: string, hi: number) => (
                              <th key={hi} className="px-3 py-2 font-bold text-stone-900 border-r border-stone-300 last:border-r-0">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {(sec.comparison_table.rows || []).map((row: string[], ri: number) => (
                            <tr key={ri} className="border-b border-stone-300 last:border-b-0 bg-white">
                              {row.map((cell: string, ci: number) => (
                                <td
                                  key={ci}
                                  className={`px-3 py-2 border-r border-stone-300 last:border-r-0 align-top ${
                                    ci === 0 ? 'font-semibold text-stone-900' : 'text-stone-800'
                                  }`}
                                >
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Contoh Penerapan & Pembahasan — Bingkai Editorial */}
                {sec.worked_example?.problem && (
                  <div className={`border ${styleCfg.borderCol} ${styleCfg.boxBg} px-5 py-4 space-y-2`}>
                    <div className="font-sans text-xs font-bold uppercase tracking-[0.14em] text-stone-700 border-b border-[#E2DCCE] pb-1">
                      Contoh Penerapan & Pembahasan
                    </div>
                    <p className="text-[15px] leading-[1.7] font-bold text-stone-900">
                      {sec.worked_example.problem}
                    </p>
                    <ol className="list-decimal pl-5 space-y-1 text-[15px] leading-[1.7] text-stone-800">
                      {(sec.worked_example.steps || []).map((st: string, si: number) => (
                        <li key={si}>{st}</li>
                      ))}
                    </ol>
                    {sec.worked_example.conclusion && (
                      <p className="text-[15px] leading-[1.7] italic text-stone-800 pt-1">
                        <strong>Kesimpulan:</strong> {sec.worked_example.conclusion}
                      </p>
                    )}
                  </div>
                )}

                {/* Catatan Kaki Rujukan Halaman */}
                {chapter?.content_json?.citations?.length > 0 && page.sectionIndex === 0 && (
                  <div className="pt-3 border-t border-[#E6E0D2] font-sans text-xs text-stone-500 space-y-0.5">
                    {chapter.content_json.citations.map((ct: any) => (
                      <div key={ct.ref_id}>
                        [{ct.ref_id}] {ct.source}, hlm. {ct.page}.
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* HALAMAN PENDALAMAN, STUDI KASUS & AKTIVITAS */}
          {page.kind === 'activity' && (() => {
            const c = page.data || {};
            return (
              <div className="space-y-5">
                <h3 className="text-xl font-bold text-stone-900 border-b border-[#DDD6C6] pb-2">
                  Pendalaman & Aktivitas Siswa
                </h3>

                {c.did_you_know && (
                  <div className={`border ${styleCfg.borderCol} ${styleCfg.boxBg} px-5 py-4 space-y-1.5`}>
                    <div className="font-sans text-xs font-bold uppercase tracking-[0.14em] text-stone-700">
                      Tahukah Kamu?
                    </div>
                    <p className="text-[15px] leading-[1.8] text-justify text-stone-800">
                      {c.did_you_know}
                    </p>
                  </div>
                )}

                {c.case_study?.scenario && (
                  <div className={`border ${styleCfg.borderCol} bg-white px-5 py-4 space-y-2`}>
                    <div className="font-sans text-xs font-bold uppercase tracking-[0.14em] text-stone-700">
                      {c.case_study.title || 'Studi Kasus Nyata'}
                    </div>
                    <p className="text-[15px] leading-[1.8] text-justify text-stone-800">
                      {c.case_study.scenario}
                    </p>
                    {c.case_study.discussion_prompt && (
                      <p className="text-[15px] leading-[1.7] italic text-stone-900 pt-1">
                        <strong>Bahan Diskusi:</strong> {c.case_study.discussion_prompt}
                      </p>
                    )}
                  </div>
                )}

                {c.activity_lkpd?.steps?.length > 0 && (
                  <div className={`border ${styleCfg.borderCol} ${styleCfg.boxBg} px-5 py-4 space-y-2`}>
                    <div className="font-sans text-xs font-bold uppercase tracking-[0.14em] text-stone-700">
                      {c.activity_lkpd.title || 'Aktivitas Latihan Mandiri'}
                    </div>
                    <ol className="list-decimal pl-5 space-y-1.5 text-[15px] leading-[1.7] text-stone-800">
                      {c.activity_lkpd.steps.map((s: string, i: number) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ol>
                  </div>
                )}

                {c.reflection_prompts?.length > 0 && (
                  <div className="pt-2 space-y-1.5">
                    <div className="font-sans text-xs font-bold uppercase tracking-[0.14em] text-stone-700">
                      Refleksi Diri
                    </div>
                    <ul className="list-disc pl-5 space-y-1 text-[15px] leading-[1.7] text-stone-800">
                      {c.reflection_prompts.map((rp: string, i: number) => (
                        <li key={i}>{rp}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })()}

          {/* HALAMAN RANGKUMAN, GLOSARIUM & UJI PEMAHAMAN */}
          {page.kind === 'summary' && (() => {
            const ch = page.data;
            const c = ch.content_json || {};
            return (
              <div className="space-y-5">
                <h3 className="text-xl font-bold text-stone-900 border-b border-[#DDD6C6] pb-2">
                  Rangkuman & Uji Pemahaman
                </h3>

                {c.summary && (
                  <div className={`border ${styleCfg.borderCol} ${styleCfg.boxBg} px-5 py-4 space-y-1.5`}>
                    <div className="font-sans text-xs font-bold uppercase tracking-[0.14em] text-stone-700">
                      Rangkuman Bab {ch.chapter_number}
                    </div>
                    <p className="text-[16px] leading-[1.8] text-justify text-stone-800">
                      {c.summary}
                    </p>
                  </div>
                )}

                {c.glossary?.length > 0 && (
                  <div className="space-y-2">
                    <div className="font-sans text-xs font-bold uppercase tracking-[0.14em] text-stone-700">
                      Glosarium
                    </div>
                    <dl className="space-y-1.5 text-[15px] leading-[1.7] text-stone-800">
                      {c.glossary.map((g: any, i: number) => (
                        <div key={i}>
                          <dt className="inline font-bold text-stone-900">{g.term}: </dt>
                          <dd className="inline">{g.definition}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}

                {c.mini_quiz?.length > 0 && (
                  <div className={`no-print border ${styleCfg.borderCol} bg-white px-5 py-4 space-y-3 font-sans`}>
                    <div className="flex items-center justify-between gap-2 border-b border-[#E6E0D2] pb-2">
                      <span className="font-bold text-sm text-stone-900">Latihan Singkat Bab {ch.chapter_number}</span>
                      {!isTeacher && onMarkComplete && (
                        <button
                          onClick={() => {
                            const total = c.mini_quiz.length;
                            const correct = c.mini_quiz.filter(
                              (q: any, idx: number) => quizAnswers[`${ch.id}_${idx}`] === q.correct_index,
                            ).length;
                            onMarkComplete(ch.id, Math.round((correct / total) * 100));
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Tandai Selesai
                        </button>
                      )}
                    </div>

                    {c.mini_quiz.map((q: any, qIdx: number) => {
                      const key = `${ch.id}_${qIdx}`;
                      const picked = quizAnswers[key];
                      const answered = picked !== undefined;
                      return (
                        <div key={qIdx} className="space-y-2">
                          <p className="text-sm font-semibold text-stone-900">
                            {qIdx + 1}. {q.question}
                          </p>
                          <div className="grid grid-cols-1 gap-1.5">
                            {(q.options || []).map((opt: string, oIdx: number) => {
                              let cls = 'border-stone-300 bg-white hover:bg-stone-50 text-stone-800';
                              if (answered) {
                                if (oIdx === q.correct_index) cls = 'border-emerald-600 bg-emerald-50 text-emerald-900 font-semibold';
                                else if (oIdx === picked) cls = 'border-rose-500 bg-rose-50 text-rose-900';
                              }
                              return (
                                <button
                                  key={oIdx}
                                  onClick={() => setQuizAnswers((prev) => ({ ...prev, [key]: oIdx }))}
                                  className={`text-left text-sm px-3 py-2 rounded-lg border cursor-pointer ${cls}`}
                                >
                                  {String.fromCharCode(65 + oIdx)}. {opt}
                                </button>
                              );
                            })}
                          </div>
                          {answered && q.explanation && (
                            <p className="text-xs text-stone-700 bg-stone-50 border border-stone-200 p-2.5 rounded-lg">
                              <strong>Pembahasan:</strong> {q.explanation}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {c.citations?.length > 0 && (
                  <div className="border-t border-[#E6E0D2] pt-3 font-sans space-y-1">
                    <div className="text-xs font-bold uppercase tracking-wider text-stone-600">
                      Daftar Rujukan Bab {ch.chapter_number}
                    </div>
                    {c.citations.map((ct: any, i: number) => (
                      <div key={i} className="text-xs text-stone-600">
                        [{ct.ref_id}] {ct.source} (hlm. {ct.page})
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* Footer Nomor Halaman di Tengah Bawah (Buku Cetak) */}
        <div className="px-7 py-3 text-center text-xs text-stone-500 select-none border-t border-[#EFEAE0]">
          hal. {pageNumber1Based}
        </div>
      </div>
    );
  };

  return (
    <div
      ref={bookViewportRef}
      className={`min-h-screen flex flex-col ${isFullscreen ? 'bg-[#1E1C19]' : 'bg-[#EAE6DF]'}`}
    >
      {/* Toolbar Atas (di luar kertas buku) */}
      <header
        className={`no-print min-h-[56px] px-4 py-2 flex flex-wrap items-center justify-between gap-2.5 border-b ${
          isFullscreen
            ? 'bg-stone-950 border-stone-800 text-white'
            : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {onBack && !isFullscreen && (
            <button
              onClick={onBack}
              className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" /> Kembali
            </button>
          )}
          <BookOpen className="w-5 h-5 text-teal-700 shrink-0 hidden sm:block" />
          <span className="text-[15px] font-bold truncate max-w-[260px] sm:max-w-md">{ebook.title}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Tombol Utama Guru: Perbaiki Bab Ini & Terbitkan Buku */}
          {isTeacher && ebook.chapters.length > 0 && (
            <button
              onClick={() => openRepairDrawer('text')}
              className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl bg-teal-700 px-4 py-1.5 text-sm font-semibold text-white hover:bg-teal-800 cursor-pointer"
            >
              <Edit3 className="w-4 h-4" /> Perbaiki Bab Ini
            </button>
          )}

          {isTeacher && onTogglePublish && (
            <button
              onClick={() => onTogglePublish(!ebook.is_published)}
              disabled={busyAction === 'publish'}
              className={`inline-flex items-center gap-1.5 min-h-[40px] rounded-xl px-3.5 py-1.5 text-sm font-semibold cursor-pointer disabled:opacity-50 ${
                ebook.is_published
                  ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                  : 'bg-emerald-700 text-white hover:bg-emerald-800'
              }`}
            >
              {ebook.is_published ? <EyeOff className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
              <span className="hidden sm:inline">
                {busyAction === 'publish'
                  ? 'Memproses...'
                  : ebook.is_published
                    ? 'Tarik ke Draf'
                    : 'Terbitkan Buku'}
              </span>
            </button>
          )}

          <select
            value={localStyle}
            onChange={(e) => handleStylePick(e.target.value)}
            aria-label="Gaya Buku"
            className={`min-h-[40px] rounded-xl border px-3 py-1.5 text-sm font-medium ${
              isFullscreen
                ? 'bg-stone-900 border-stone-700 text-stone-100'
                : 'bg-white border-slate-300 text-slate-800'
            }`}
          >
            {Object.entries(BOOK_STYLE_CONFIG).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>

          <button
            onClick={() => {
              setTwoPageMode((v) => {
                const next = !v;
                if (next) setPageIdx((p) => p - (p % 2));
                return next;
              });
            }}
            className={`hidden md:inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border px-3 py-1.5 text-sm font-semibold cursor-pointer ${
              twoPageMode
                ? 'bg-teal-50 border-teal-600 text-teal-900'
                : isFullscreen
                  ? 'border-stone-700 text-stone-200 hover:bg-stone-800'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Columns2 className="w-4 h-4" /> {twoPageMode ? '2 Halaman' : '1 Halaman'}
          </button>

          <button
            onClick={toggleFullscreenSpread}
            className={`inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border px-3 py-1.5 text-sm font-semibold cursor-pointer ${
              isFullscreen
                ? 'border-stone-700 text-stone-200 hover:bg-stone-800'
                : 'border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}</span>
          </button>

          <button
            onClick={() => window.print()}
            className={`inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border px-3 py-1.5 text-sm font-semibold cursor-pointer ${
              isFullscreen
                ? 'border-stone-700 text-stone-200 hover:bg-stone-800'
                : 'border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Printer className="w-4 h-4" />
            <span className="hidden lg:inline">Cetak</span>
          </button>

          {isTeacher && onExportDrive && (
            <button
              onClick={onExportDrive}
              disabled={busyAction === 'drive'}
              className="inline-flex items-center gap-1.5 min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-4 h-4 text-teal-700" />
              <span className="hidden lg:inline">{busyAction === 'drive' ? 'Menyimpan...' : 'Simpan Drive'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Meja Buku Cetak (Spread 2 Halaman / 1 Halaman) */}
      <div
        className="flex-1 flex items-center justify-center p-2 sm:p-6 overflow-hidden select-none sm:select-text"
        onTouchStart={(e) => handleTouchStart(e.touches[0].clientX)}
        onTouchEnd={(e) => handleTouchEnd(e.changedTouches[0].clientX)}
      >
        <div
          className={`w-full h-[calc(100dvh-8.4rem)] sm:h-[calc(100dvh-9.2rem)] ${
            twoPageMode
              ? 'max-w-[1220px] grid grid-cols-1 md:grid-cols-2 shadow-[0_18px_45px_-22px_rgba(15,23,42,0.35)]'
              : 'max-w-[740px]'
          }`}
        >
          {twoPageMode ? (
            <>
              <div className="h-full min-h-0">
                {renderSinglePage(pages[leftIdx], leftIdx + 1, 'left')}
              </div>
              <div className="hidden md:block h-full min-h-0">
                {renderSinglePage(pages[rightIdx], rightIdx + 1, 'right')}
              </div>
            </>
          ) : (
            <div className="h-full min-h-0">
              {renderSinglePage(pages[pageIdx], pageIdx + 1, 'single')}
            </div>
          )}
        </div>
      </div>

      {/* Bar Navigasi Halaman Bawah */}
      <footer
        className={`no-print min-h-[56px] px-3 sm:px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] border-t flex items-center justify-between gap-2 sm:gap-3 ${
          isFullscreen
            ? 'bg-stone-950 border-stone-800 text-stone-200'
            : 'bg-white border-slate-200 text-slate-800'
        }`}
      >
        <button
          onClick={goPrev}
          disabled={leftIdx === 0}
          className="inline-flex items-center gap-1 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 sm:px-4 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40 cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-4 h-4" /> <span className="hidden xs:inline sm:inline">Sebelumnya</span>
        </button>

        <div className="flex-1 max-w-md flex items-center gap-3">
          <button
            onClick={() => setPageIdx(twoPageMode ? 0 : 1)}
            className="hidden sm:inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:underline cursor-pointer shrink-0"
          >
            <List className="w-4 h-4" /> Daftar Isi
          </button>
          <input
            type="range"
            min={0}
            max={maxPageIdx}
            step={step}
            value={leftIdx}
            onChange={(e) => setPageIdx(Number(e.target.value))}
            className="flex-1 accent-teal-700 cursor-pointer"
            aria-label="Pilih Halaman"
          />
          <span className="text-sm font-semibold shrink-0">
            {twoPageMode && rightIdx <= maxPageIdx
              ? `Hal. ${leftIdx + 1}–${rightIdx + 1} / ${pages.length}`
              : `Hal. ${leftIdx + 1} / ${pages.length}`}
          </span>
        </div>

        <button
          onClick={goNext}
          disabled={twoPageMode ? rightIdx >= maxPageIdx : leftIdx >= maxPageIdx}
          className="inline-flex items-center gap-1 min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 sm:px-4 py-1.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-40 cursor-pointer shrink-0"
        >
          <span className="hidden xs:inline sm:inline">Berikutnya</span> <ChevronRight className="w-4 h-4" />
        </button>
      </footer>

      {/* ==================== PANEL SAMPING: PERBAIKI BAB INI (3 TAB) ==================== */}
      {isTeacher && drawerOpen && activeRepairChapter && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/45 flex justify-end">
          <div className="w-full max-w-xl bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col text-slate-900">
            {/* Header Drawer */}
            <div className="px-6 py-4 border-b border-slate-200 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Perbaiki Bab E-Book</h2>
                  <p className="text-sm text-slate-600">
                    Perubahan yang Anda simpan langsung tampil di buku cetak ini.
                  </p>
                </div>
                <button
                  onClick={() => setDrawerOpen(false)}
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Pilih Bab yang Diperbaiki */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Bab yang sedang diperbaiki</label>
                <select
                  value={activeRepairChapter.id}
                  onChange={(e) => hydrateDrawerForChapter(Number(e.target.value))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-900"
                >
                  {ebook.chapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      Bab {ch.chapter_number}: {ch.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* 3 Tab Perbaikan */}
              <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-xl">
                {[
                  { id: 'text', label: 'Edit Teks', icon: Edit3 },
                  { id: 'ai', label: 'Minta AI Perbaiki', icon: Wand2 },
                  { id: 'image', label: 'Ganti Gambar', icon: ImageIcon },
                ].map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setDrawerTab(t.id as any)}
                      className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-lg px-2 py-1.5 text-sm font-semibold transition cursor-pointer ${
                        drawerTab === t.id
                          ? 'bg-white text-teal-800 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{t.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Isi Tab Drawer */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* TAB 1: EDIT TEKS LANGSUNG */}
              {drawerTab === 'text' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">Judul Bab</label>
                    <input
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Paragraf Pembuka (Apersepsi)
                    </label>
                    <textarea
                      rows={3}
                      value={editApersepsi}
                      onChange={(e) => setEditApersepsi(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px] leading-relaxed"
                    />
                  </div>

                  {editSections.map((sec, idx) => (
                    <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                      <div className="text-xs font-bold uppercase tracking-wider text-teal-800">
                        Sub-Bab {idx + 1}
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-1">Judul Sub-Bab</label>
                        <input
                          value={sec.heading}
                          onChange={(e) =>
                            setEditSections((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, heading: e.target.value } : item)),
                            )
                          }
                          className="w-full min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-[15px]"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-semibold text-slate-700 mb-1">
                          Isi Paragraf (pisahkan paragraf dengan baris kosong)
                        </label>
                        <textarea
                          rows={5}
                          value={sec.body}
                          onChange={(e) =>
                            setEditSections((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, body: e.target.value } : item)),
                            )
                          }
                          className="w-full rounded-xl border border-slate-300 bg-white p-3 text-[15px] leading-relaxed"
                        />
                      </div>
                    </div>
                  ))}

                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">Rangkuman Bab</label>
                    <textarea
                      rows={3}
                      value={editSummary}
                      onChange={(e) => setEditSummary(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px] leading-relaxed"
                    />
                  </div>

                  {onSaveChapter && (
                    <button
                      disabled={savingText}
                      onClick={async () => {
                        setSavingText(true);
                        try {
                          const base = JSON.parse(JSON.stringify(activeRepairChapter.content_json || {}));
                          base.apersepsi = editApersepsi;
                          base.summary = editSummary;
                          base.sections = (base.sections || []).map((orig: any, idx: number) => {
                            const edited = editSections[idx];
                            if (!edited) return orig;
                            const paras = edited.body
                              .split(/\n\s*\n/)
                              .map((p) => p.trim())
                              .filter(Boolean);
                            return {
                              ...orig,
                              heading: edited.heading.trim() || orig.heading,
                              paragraphs: paras.length ? paras : orig.paragraphs,
                            };
                          });
                          await onSaveChapter(activeRepairChapter.id, editTitle, base);
                          setDrawerOpen(false);
                        } finally {
                          setSavingText(false);
                        }
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-teal-700 px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      {savingText ? 'Menyimpan...' : 'Simpan Perubahan Teks'}
                    </button>
                  )}
                </div>
              )}

              {/* TAB 2: MINTA AI PERBAIKI (REVISI TERARAH HEMAT TOKEN) */}
              {drawerTab === 'ai' && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-teal-200 bg-teal-50/60 p-4 text-sm text-teal-950 leading-relaxed">
                    Cukup tulis catatan perbaikan dengan bahasa biasa. AI hanya memperbaiki bagian yang Anda pilih tanpa mengulang seluruh buku.
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Bagian yang Ingin Diperbaiki
                    </label>
                    <select
                      value={aiTargetSection}
                      onChange={(e) => setAiTargetSection(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                    >
                      <option value="all">Seluruh Bab {activeRepairChapter.chapter_number}</option>
                      {(activeRepairChapter.content_json?.sections || []).map((s: any, idx: number) => (
                        <option key={idx} value={String(idx)}>
                          Hanya {s.heading || `Sub-Bab ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Catatan Perbaikan Anda
                    </label>
                    <textarea
                      rows={4}
                      value={aiInstruction}
                      onChange={(e) => setAiInstruction(e.target.value)}
                      placeholder="Contoh: Penjelasan sub-bab ini terlalu sulit untuk siswa kelas X, tolong sederhanakan dan tambahkan contoh kegiatan di kantin sekolah."
                      className="w-full rounded-xl border border-slate-300 p-3.5 text-[15px] leading-relaxed"
                    />
                  </div>

                  {onReviseChapter && (
                    <button
                      disabled={revisingAi || !aiInstruction.trim()}
                      onClick={async () => {
                        setRevisingAi(true);
                        setAiDraft(null);
                        try {
                          const idx = aiTargetSection === 'all' ? null : Number(aiTargetSection);
                          const res = await onReviseChapter(activeRepairChapter.id, aiInstruction, idx);
                          setAiDraft(res);
                        } finally {
                          setRevisingAi(false);
                        }
                      }}
                      className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-teal-700 px-5 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                    >
                      <Wand2 className="w-4 h-4" />
                      {revisingAi ? 'AI Sedang Menyusun Perbaikan...' : 'Susun Draf Perbaikan'}
                    </button>
                  )}

                  {aiDraft && (
                    <div className="rounded-2xl border border-slate-300 bg-slate-50 p-5 space-y-4">
                      <div className="space-y-1">
                        <div className="text-xs font-bold uppercase tracking-wider text-teal-800">
                          Pratinjau Hasil Perbaikan
                        </div>
                        <p className="text-sm font-semibold text-slate-800">{aiDraft.revision_note}</p>
                      </div>

                      <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2 max-h-64 overflow-y-auto font-editorial text-sm leading-relaxed text-slate-800">
                        <div className="font-bold text-slate-900">{aiDraft.draft_title}</div>
                        {aiTargetSection !== 'all' ? (
                          (() => {
                            const sec = aiDraft.draft_content_json?.sections?.[Number(aiTargetSection)];
                            return sec ? (
                              <>
                                <div className="font-bold">{sec.heading}</div>
                                {(sec.paragraphs || []).map((p: string, i: number) => (
                                  <p key={i}>{cleanCitationTags(p)}</p>
                                ))}
                              </>
                            ) : null;
                          })()
                        ) : (
                          <>
                            {aiDraft.draft_content_json?.apersepsi && (
                              <p>{cleanCitationTags(aiDraft.draft_content_json.apersepsi)}</p>
                            )}
                            {(aiDraft.draft_content_json?.sections || []).slice(0, 2).map((s: any, i: number) => (
                              <div key={i} className="pt-2">
                                <div className="font-bold">{s.heading}</div>
                                <p>{cleanCitationTags((s.paragraphs || [])[0] || '')}</p>
                              </div>
                            ))}
                          </>
                        )}
                      </div>

                      <div className="flex gap-2.5">
                        <button
                          onClick={() => setAiDraft(null)}
                          className="flex-1 min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                        >
                          Batal
                        </button>
                        {onSaveChapter && (
                          <button
                            disabled={savingText}
                            onClick={async () => {
                              setSavingText(true);
                              try {
                                await onSaveChapter(
                                  activeRepairChapter.id,
                                  aiDraft.draft_title,
                                  aiDraft.draft_content_json,
                                );
                                setAiDraft(null);
                                setAiInstruction('');
                                setDrawerOpen(false);
                              } finally {
                                setSavingText(false);
                              }
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            {savingText ? 'Menerapkan...' : 'Terapkan ke Buku'}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: GANTI / UNGGAH GAMBAR ILUSTRASI & SAMPUL */}
              {drawerTab === 'image' && (
                <div className="space-y-6">
                  {/* Ilustrasi Bab / Sub-bab */}
                  <div className="rounded-2xl border border-slate-200 p-5 space-y-4">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Ilustrasi Bab {activeRepairChapter.chapter_number}
                      </h3>
                      <p className="text-sm text-slate-600 mt-0.5">
                        Ilustrasi membantu siswa memahami materi lebih cepat. Unggah gambar dari komputer Anda (PNG/JPG/WEBP).
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                        Lokasi Gambar yang Ingin Diganti
                      </label>
                      <select
                        value={imageSectionIdx}
                        onChange={(e) => setImageSectionIdx(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3.5 py-2 text-[15px]"
                      >
                        <option value="hero">Ilustrasi Utama Pembuka Bab</option>
                        {(activeRepairChapter.content_json?.sections || []).map((s: any, idx: number) => (
                          <option key={idx} value={String(idx)}>
                            Ilustrasi {s.heading || `Sub-Bab ${idx + 1}`}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Preview Gambar Saat Ini */}
                    {(() => {
                      const currentUrl =
                        imageSectionIdx === 'hero'
                          ? activeRepairChapter.hero_image_url
                          : activeRepairChapter.content_json?.sections?.[Number(imageSectionIdx)]?.image_url;
                      return currentUrl ? (
                        <img
                          src={currentUrl}
                          alt="Pratinjau ilustrasi"
                          className="w-full h-44 object-cover rounded-xl border border-slate-200 bg-slate-50"
                        />
                      ) : (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-500 text-center">
                          Belum ada gambar pada sub-bab ini. Unggah gambar di bawah untuk menambahkannya.
                        </div>
                      );
                    })()}

                    {onUploadChapterImage && (
                      <label className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-teal-700 px-4 py-2.5 text-[15px] font-semibold text-white hover:bg-teal-800 cursor-pointer">
                        <Upload className="w-4 h-4" />
                        {uploadingImg ? 'Mengunggah Gambar...' : 'Unggah Gambar dari Komputer'}
                        <input
                          type="file"
                          accept=".png,.jpg,.jpeg,.webp,.svg"
                          className="hidden"
                          disabled={uploadingImg}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            setUploadingImg(true);
                            try {
                              const secIdx = imageSectionIdx === 'hero' ? undefined : Number(imageSectionIdx);
                              await onUploadChapterImage(activeRepairChapter.id, file, secIdx);
                            } finally {
                              setUploadingImg(false);
                              e.target.value = '';
                            }
                          }}
                        />
                      </label>
                    )}

                    {/* Opsional: Buat dengan AI jika kunci khusus gambar aktif */}
                    {imageGenConfigured && (onGenerateImage || onGenerateSectionImage) && (
                      <button
                        disabled={!!busyAction}
                        onClick={() => {
                          if (imageSectionIdx === 'hero' && onGenerateImage) {
                            onGenerateImage(activeRepairChapter.id);
                          } else if (imageSectionIdx !== 'hero' && onGenerateSectionImage) {
                            onGenerateSectionImage(activeRepairChapter.id, Number(imageSectionIdx));
                          }
                        }}
                        className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-teal-700 bg-teal-50 px-4 py-2 text-sm font-semibold text-teal-900 hover:bg-teal-100 disabled:opacity-50 cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" />
                        {busyAction ? 'Sedang Membuat Gambar AI...' : 'Buat Ilustrasi Baru dengan AI'}
                      </button>
                    )}

                    {!imageGenConfigured && (
                      <p className="text-xs text-slate-500">
                        Tips: Setiap bab sudah dilengkapi ilustrasi bawaan dan peta konsep. Anda dapat menggantinya kapan saja dengan gambar atau foto dari komputer Anda.
                      </p>
                    )}
                  </div>

                  {/* Sampul Buku */}
                  <div className="rounded-2xl border border-slate-200 p-5 space-y-3">
                    <h3 className="text-base font-bold text-slate-900">Sampul Depan Buku</h3>
                    <div className="flex items-center gap-4">
                      <div className="w-20 aspect-[3/4] rounded-lg overflow-hidden border border-slate-200 bg-teal-900 shrink-0">
                        {ebook.cover_image_url && (
                          <img src={ebook.cover_image_url} alt={ebook.title} className="w-full h-full object-cover" />
                        )}
                      </div>
                      <div className="flex-1 space-y-2">
                        {onUploadCover && (
                          <label className="w-full inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer">
                            <Upload className="w-4 h-4 text-teal-700" />
                            Unggah Sampul Baru
                            <input
                              type="file"
                              accept=".png,.jpg,.jpeg,.webp,.svg"
                              className="hidden"
                              disabled={uploadingImg}
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                setUploadingImg(true);
                                try {
                                  await onUploadCover(file);
                                } finally {
                                  setUploadingImg(false);
                                  e.target.value = '';
                                }
                              }}
                            />
                          </label>
                        )}
                        {imageGenConfigured && onGenerateCover && (
                          <button
                            disabled={busyAction === 'cover'}
                            onClick={onGenerateCover}
                            className="w-full inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100 cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            {busyAction === 'cover' ? 'Membuat Sampul AI...' : 'Buat Sampul dengan AI'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

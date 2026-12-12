import { useEffect, useMemo, useState } from 'react';
import {
  BookOpenCheck,
  BookOpenText,
  CheckCircle2,
  Download,
  FileText,
  GraduationCap,
  Loader2,
  Plus,
  Printer,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  BILINGUAL_LANGUAGE_LABELS,
  isLowerElementaryGrade,
} from '../../services/gemini/worksheetGenerator';
import {
  buildStudentWorksheetHwpx,
  buildTeacherGuideHwpx,
  triggerBinaryDownload,
} from '../../services/hwpx/readingWorksheetHwpxBuilder';
import type {
  BilingualLanguage,
  BookInputRow,
  BookReviewResult,
  CommitteeDecision,
  CreativeBoxType,
  OneBookPackage,
  ReadingWorksheet,
  TargetGradeGroup,
  WorksheetStyle,
} from '../../types/bookBridge';
import { OneBookProjectStudio } from './OneBookProjectStudio';

interface ReadingWorksheetTabProps {
  books: BookInputRow[];
  reviews: Record<string, BookReviewResult>;
  decisions: Record<string, CommitteeDecision>;
  worksheets: Record<string, ReadingWorksheet>;
  oneBookPackages: Record<string, OneBookPackage>;
  generatingIds: string[];
  generatingOneBookIds: string[];
  hasApiKey: boolean;
  defaultGrade: TargetGradeGroup;
  onGenerateOne: (
    bookId: string,
    targetGrade: TargetGradeGroup,
    style: WorksheetStyle,
    forceOfflineTemplate?: boolean,
    bilingualLanguage?: BilingualLanguage,
  ) => Promise<ReadingWorksheet | null>;
  onGenerateBatchSelected: (
    targetGrade: TargetGradeGroup,
    style: WorksheetStyle,
    bilingualLanguage?: BilingualLanguage,
  ) => Promise<void>;
  onUpdateWorksheet: (
    bookId: string,
    updater: (prev: ReadingWorksheet) => ReadingWorksheet,
  ) => void;
  onGenerateOneBook: (
    bookId: string,
    targetGrade: TargetGradeGroup,
    sessionCount: 4 | 6,
    bingoSize: 3 | 4,
    forceOffline?: boolean,
  ) => Promise<OneBookPackage | null>;
  onUpdateOneBook: (
    bookId: string,
    updater: (prev: OneBookPackage) => OneBookPackage,
  ) => void;
  onNotify: (msg: string, kind?: 'success' | 'info' | 'warning' | 'error') => void;
}

const TARGET_GRADES: TargetGradeGroup[] = [
  '초등 저(1~2)',
  '초등 중(3~4)',
  '초등 고(5~6)',
  '중등(1~3)',
  '고등(1~3)',
];

const STYLE_OPTIONS: Array<{ id: WorksheetStyle; label: string; desc: string }> = [
  { id: 'QUESTION', label: '질문형', desc: '핵심 이해 · 공감 · 비판적 발문' },
  { id: 'CREATIVE', label: '창의형', desc: '편지 · 대안 결말 · 표현 확장' },
  { id: 'CURRICULUM', label: '교과연계형', desc: '2022 개정 교육과정 단원 연결' },
];

const BOX_TYPE_OPTIONS: Array<{ id: CreativeBoxType; label: string }> = [
  { id: 'DRAW_AND_WRITE', label: '그림 그리기 + 짧은 글' },
  { id: 'LETTER', label: '인물에게 보내는 편지' },
  { id: 'ALT_ENDING', label: '또 다른 결말 쓰기' },
  { id: 'MINDMAP', label: '핵심 개념 마인드맵' },
  { id: 'ESSAY', label: '비판적 서평 · 논술' },
];

export function ReadingWorksheetTab({
  books,
  reviews,
  decisions,
  worksheets,
  oneBookPackages,
  generatingIds,
  generatingOneBookIds,
  hasApiKey,
  defaultGrade,
  onGenerateOne,
  onGenerateBatchSelected,
  onUpdateWorksheet,
  onGenerateOneBook,
  onUpdateOneBook,
  onNotify,
}: ReadingWorksheetTabProps) {
  const uniqueBooks = useMemo(
    () => books.filter((b) => b.duplicateStatus === 'UNIQUE'),
    [books],
  );
  const selectedBooks = useMemo(
    () => uniqueBooks.filter((b) => decisions[b.id]?.selected),
    [decisions, uniqueBooks],
  );
  const bookPool = selectedBooks.length > 0 ? selectedBooks : uniqueBooks;

  const [studioMode, setStudioMode] = useState<'WORKSHEET' | 'ONE_BOOK'>('WORKSHEET');
  const [activeBookId, setActiveBookId] = useState<string>('');
  const [targetGrade, setTargetGrade] = useState<TargetGradeGroup>(defaultGrade);
  const [activityStyle, setActivityStyle] = useState<WorksheetStyle>('CURRICULUM');
  const [bilingualLanguage, setBilingualLanguage] = useState<BilingualLanguage>('NONE');
  const [sheetView, setSheetView] = useState<'STUDENT' | 'TEACHER'>('STUDENT');
  const [exportingKind, setExportingKind] = useState<'STUDENT' | 'TEACHER' | null>(null);

  useEffect(() => {
    if (bookPool.length === 0) {
      setActiveBookId('');
      return;
    }
    if (!bookPool.some((b) => b.id === activeBookId)) {
      setActiveBookId(bookPool[0].id);
    }
  }, [activeBookId, bookPool]);

  const activeBook = bookPool.find((b) => b.id === activeBookId);
  const activeReview = activeBook ? reviews[activeBook.id] : undefined;
  const activeWorksheet = activeBook ? worksheets[activeBook.id] : undefined;
  const isGeneratingActive = activeBook ? generatingIds.includes(activeBook.id) : false;
  const isLowerGrade = activeWorksheet
    ? isLowerElementaryGrade(activeWorksheet.targetGrade)
    : isLowerElementaryGrade(targetGrade);

  const handleDownloadStudentHwpx = async () => {
    if (!activeBook || !activeWorksheet) return;
    setExportingKind('STUDENT');
    try {
      const output = await buildStudentWorksheetHwpx(activeBook, activeReview, activeWorksheet);
      triggerBinaryDownload(output);
      onNotify(`학생용 독후활동지(${output.filename})를 다운로드했습니다.`, 'success');
    } catch (err) {
      onNotify(
        `학생용 .hwpx 생성 오류: ${err instanceof Error ? err.message : String(err)}`,
        'error',
      );
    } finally {
      setExportingKind(null);
    }
  };

  const handleDownloadTeacherHwpx = async () => {
    if (!activeBook || !activeWorksheet) return;
    setExportingKind('TEACHER');
    try {
      const output = await buildTeacherGuideHwpx(activeBook, activeReview, activeWorksheet);
      triggerBinaryDownload(output);
      onNotify(`교사용 독서 지도안(${output.filename})을 다운로드했습니다.`, 'success');
    } catch (err) {
      onNotify(
        `교사 지도안 .hwpx 생성 오류: ${err instanceof Error ? err.message : String(err)}`,
        'error',
      );
    } finally {
      setExportingKind(null);
    }
  };

  if (bookPool.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-6 py-16 text-center">
        <BookOpenText className="h-10 w-10 text-[var(--color-emerald)]/60" aria-hidden="true" />
        <h3 className="mt-3 text-base font-bold text-[var(--color-ink)]">
          독후활동지를 만들 도서를 먼저 불러와 주세요
        </h3>
        <p className="mt-1 max-w-md text-sm text-[var(--color-ink-muted)]">
          신간 도서 목록을 올리고 선정 검토 탭에서 도서를 체크하면 책별 맞춤 독후활동지(.hwpx / A4 인쇄)를 바로 제작할 수 있습니다.
        </p>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* 좌측 도서 리스트 레일 */}
      <aside className="no-print space-y-3 lg:col-span-3">
        <div className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-ivory)] p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold text-[var(--color-ink)]">
              {selectedBooks.length > 0
                ? `선정 도서 (${selectedBooks.length}권)`
                : `신규 도서 (${uniqueBooks.length}권)`}
            </h3>
            <span className="font-mono text-[11px] text-[var(--color-emerald)] tabular-nums">
              생성됨 {Object.keys(worksheets).length}
            </span>
          </div>

          <button
            type="button"
            disabled={generatingIds.length > 0 || selectedBooks.length === 0}
            onClick={() => void onGenerateBatchSelected(targetGrade, activityStyle, bilingualLanguage)}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[var(--color-emerald-soft)] px-3 py-2 text-xs font-semibold text-[var(--color-emerald)] transition hover:bg-[#D7EBE2] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {generatingIds.length > 0 ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            선정 도서 일괄 생성 (최대 10권)
          </button>

          <ul className="mt-3 max-h-[540px] space-y-1.5 overflow-y-auto pr-1">
            {bookPool.map((book) => {
              const isActive = book.id === activeBookId;
              const hasWs = Boolean(worksheets[book.id]);
              const isBusy = generatingIds.includes(book.id);
              return (
                <li key={book.id}>
                  <button
                    type="button"
                    onClick={() => setActiveBookId(book.id)}
                    className={`w-full rounded-xl border px-3 py-2.5 text-left transition ${
                      isActive
                        ? 'border-[var(--color-emerald)] bg-[var(--color-emerald-soft)]/60'
                        : 'border-transparent bg-[var(--color-paper)] hover:border-[var(--color-line-strong)]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="line-clamp-2 font-serif text-xs font-bold text-[var(--color-ink)]">
                        {book.title}
                      </span>
                      {isBusy ? (
                        <Loader2
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 animate-spin text-[var(--color-emerald)]"
                          aria-hidden="true"
                        />
                      ) : hasWs ? (
                        <CheckCircle2
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-emerald)]"
                          aria-hidden="true"
                        />
                      ) : null}
                    </div>
                    <p className="mt-1 truncate text-[11px] text-[var(--color-ink-muted)]">
                      {book.author || '저자 미상'}
                      {reviews[book.id]?.recommendedGrades
                        ? ` · ${reviews[book.id].recommendedGrades}`
                        : ''}
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </aside>

      {/* 우측 활동지 스튜디오 본문 */}
      <div className="space-y-4 lg:col-span-9">
        {/* 스튜디오 2-모드 전환 바 (맞춤 독후활동지 | 온책읽기 차시 · 퀴즈 · 빙고) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-line)] bg-[var(--color-linen)]/60 px-4 py-2.5">
          <div className="inline-flex rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] p-0.5">
            <button
              type="button"
              onClick={() => setStudioMode('WORKSHEET')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                studioMode === 'WORKSHEET'
                  ? 'bg-[var(--color-emerald)] text-white'
                  : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
              }`}
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              맞춤 독후활동지
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('ONE_BOOK')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                studioMode === 'ONE_BOOK'
                  ? 'bg-[var(--color-emerald)] text-white'
                  : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
              }`}
            >
              <BookOpenCheck className="h-3.5 w-3.5" aria-hidden="true" />
              온책읽기 차시 · 퀴즈 · 빙고
              {Object.keys(oneBookPackages).length > 0 && (
                <span
                  className={`rounded-full px-1.5 font-mono text-[10px] tabular-nums ${
                    studioMode === 'ONE_BOOK'
                      ? 'bg-white/20 text-white'
                      : 'bg-[var(--color-emerald-soft)] text-[var(--color-emerald)]'
                  }`}
                >
                  {Object.keys(oneBookPackages).length}
                </span>
              )}
            </button>
          </div>
          {activeBook && (
            <span className="font-serif text-xs font-bold text-[var(--color-ink)]">
              선택 도서: 『{activeBook.title}』
            </span>
          )}
        </div>

        {studioMode === 'ONE_BOOK' && activeBook ? (
          <OneBookProjectStudio
            book={activeBook}
            review={activeReview}
            pkg={oneBookPackages[activeBook.id]}
            targetGrade={targetGrade}
            isGenerating={generatingOneBookIds.includes(activeBook.id)}
            hasApiKey={hasApiKey}
            onGenerate={onGenerateOneBook}
            onUpdatePackage={onUpdateOneBook}
            onNotify={onNotify}
          />
        ) : (
          <>
        {/* 상단 생성 옵션 & 출력 툴바 */}
        <div className="no-print rounded-2xl border border-[var(--color-line)] bg-[var(--color-ivory)] p-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label
                  htmlFor="ws-grade-select"
                  className="block text-[11px] font-semibold text-[var(--color-ink-muted)]"
                >
                  대상 학년군 (템플릿 자동 전환)
                </label>
                <select
                  id="ws-grade-select"
                  value={targetGrade}
                  onChange={(e) => setTargetGrade(e.target.value as TargetGradeGroup)}
                  className="mt-1 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-paper)] px-3 py-2 text-xs font-semibold text-[var(--color-ink)]"
                >
                  {TARGET_GRADES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-[11px] font-semibold text-[var(--color-ink-muted)]">
                  활동지 스타일
                </span>
                <div className="mt-1 inline-flex rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-paper)] p-0.5">
                  {STYLE_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.desc}
                      onClick={() => setActivityStyle(opt.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        activityStyle === opt.id
                          ? 'bg-[var(--color-emerald)] text-white'
                          : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label
                  htmlFor="ws-bilingual-select"
                  className="block text-[11px] font-semibold text-[var(--color-ink-muted)]"
                >
                  다문화 이중언어 병기
                </label>
                <select
                  id="ws-bilingual-select"
                  value={bilingualLanguage}
                  onChange={(e) => setBilingualLanguage(e.target.value as BilingualLanguage)}
                  className="mt-1 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-paper)] px-3 py-2 text-xs font-semibold text-[var(--color-ink)]"
                >
                  {(Object.keys(BILINGUAL_LANGUAGE_LABELS) as BilingualLanguage[]).map((lang) => (
                    <option key={lang} value={lang}>
                      {BILINGUAL_LANGUAGE_LABELS[lang]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeBook && (
                <button
                  type="button"
                  disabled={isGeneratingActive}
                  onClick={() =>
                    void onGenerateOne(
                      activeBook.id,
                      targetGrade,
                      activityStyle,
                      false,
                      bilingualLanguage,
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-emerald)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--color-emerald-dark)] disabled:opacity-50"
                >
                  {isGeneratingActive ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {hasApiKey
                    ? activeWorksheet
                      ? 'Gemini로 다시 생성'
                      : '맞춤 독후활동지 생성'
                    : '체험용 활동지 즉시 생성'}
                </button>
              )}
            </div>
          </div>

          {activeWorksheet && (
            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-line)] pt-3.5">
              <div className="inline-flex rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-0.5">
                <button
                  type="button"
                  onClick={() => setSheetView('STUDENT')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    sheetView === 'STUDENT'
                      ? 'bg-[var(--color-ivory)] text-[var(--color-emerald)] shadow-xs'
                      : 'text-[var(--color-ink-muted)]'
                  }`}
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  학생용 활동지 편집 · A4 미리보기
                </button>
                <button
                  type="button"
                  onClick={() => setSheetView('TEACHER')}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    sheetView === 'TEACHER'
                      ? 'bg-[var(--color-ivory)] text-[var(--color-emerald)] shadow-xs'
                      : 'text-[var(--color-ink-muted)]'
                  }`}
                >
                  <GraduationCap className="h-3.5 w-3.5" aria-hidden="true" />
                  교사용 독서 지도안
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={exportingKind !== null}
                  onClick={() => void handleDownloadStudentHwpx()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-emerald)] bg-[var(--color-emerald-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--color-emerald)] transition hover:bg-[#D7EBE2]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  학생용 .hwpx
                </button>
                <button
                  type="button"
                  disabled={exportingKind !== null}
                  onClick={() => void handleDownloadTeacherHwpx()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] transition hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  교사 지도안 .hwpx
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-linen)]"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  A4 인쇄 / PDF
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 활동지 미생성 안내 */}
        {activeBook && !activeWorksheet && (
          <div className="no-print flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-6 py-16 text-center">
            <BookOpenText className="h-10 w-10 text-[var(--color-emerald)]" aria-hidden="true" />
            <h3 className="mt-3 font-serif text-lg font-bold text-[var(--color-ink)]">
              『{activeBook.title}』 맞춤 독후활동지 준비됨
            </h3>
            <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-[var(--color-ink-muted)]">
              {activeReview?.summary ||
                '대상 학년군과 활동 스타일을 선택한 뒤 생성 버튼을 누르면 읽기 전·중·후 발문과 창의 활동, 교사 지도안이 A4 활동지로 완성됩니다.'}
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                disabled={isGeneratingActive}
                onClick={() =>
                  void onGenerateOne(
                    activeBook.id,
                    targetGrade,
                    activityStyle,
                    false,
                    bilingualLanguage,
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-emerald)] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[var(--color-emerald-dark)]"
              >
                {isGeneratingActive ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Wand2 className="h-4 w-4" aria-hidden="true" />
                )}
                {hasApiKey
                  ? 'Gemini 3.5 Flash-Lite로 맞춤 활동지 생성'
                  : '체험용 맞춤 활동지 즉시 생성'}
              </button>
              {hasApiKey && (
                <button
                  type="button"
                  disabled={isGeneratingActive}
                  onClick={() =>
                    void onGenerateOne(
                      activeBook.id,
                      targetGrade,
                      activityStyle,
                      true,
                      bilingualLanguage,
                    )
                  }
                  className="rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-paper)] px-4 py-2.5 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-linen)]"
                >
                  로컬 기본 템플릿으로 바로 시작
                </button>
              )}
            </div>
          </div>
        )}

        {/* A4 활동지 편집 & 인쇄 캔버스 */}
        {activeBook && activeWorksheet && (
          <div className="print-only-container flex justify-center">
            <div className="a4-worksheet-sheet rounded-2xl p-7 sm:p-10">
              {sheetView === 'STUDENT' ? (
                <div className="space-y-6">
                  {/* 제목 영역 */}
                  <div className="border-b-2 border-[var(--color-emerald)] pb-4 text-center">
                    <input
                      type="text"
                      value={activeWorksheet.worksheetTitle}
                      onChange={(e) =>
                        onUpdateWorksheet(activeBook.id, (prev) => ({
                          ...prev,
                          worksheetTitle: e.target.value,
                        }))
                      }
                      aria-label="활동지 제목"
                      className={`w-full bg-transparent text-center font-serif font-bold text-[var(--color-emerald)] focus:bg-[var(--color-paper)] ${
                        isLowerGrade ? 'text-2xl' : 'text-xl'
                      }`}
                    />
                    <p className="mt-1.5 text-xs text-[var(--color-ink-muted)]">
                      대상: {activeWorksheet.targetGrade}
                      {activeReview?.curriculumLinks?.[0]
                        ? `  |  연계 교과: [${activeReview.curriculumLinks[0].subject}] ${activeReview.curriculumLinks[0].gradeUnit}`
                        : ''}
                    </p>
                  </div>

                  {/* 상단 메타 표 */}
                  <table className="w-full border-collapse border border-[#CBD5E1] text-xs">
                    <tbody>
                      <tr>
                        <th className="w-24 border border-[#CBD5E1] bg-[#EEF4F1] px-3 py-2 text-center font-bold text-[var(--color-emerald)]">
                          도서명
                        </th>
                        <td className="border border-[#CBD5E1] px-3 py-2 font-serif font-bold text-[var(--color-ink)]">
                          {activeBook.title}
                        </td>
                        <th className="w-24 border border-[#CBD5E1] bg-[#EEF4F1] px-3 py-2 text-center font-bold text-[var(--color-emerald)]">
                          저자·출판사
                        </th>
                        <td className="border border-[#CBD5E1] px-3 py-2 text-[var(--color-ink)]">
                          {activeBook.author || '-'} / {activeBook.publisher || '-'}
                        </td>
                      </tr>
                      <tr>
                        <th className="border border-[#CBD5E1] bg-[#EEF4F1] px-3 py-2 text-center font-bold text-[var(--color-emerald)]">
                          학년·반·이름
                        </th>
                        <td className="border border-[#CBD5E1] px-3 py-2 text-[var(--color-ink-muted)]">
                          ____학년 ____반 ____번 &nbsp; 이름: ____________
                        </td>
                        <th className="border border-[#CBD5E1] bg-[#EEF4F1] px-3 py-2 text-center font-bold text-[var(--color-emerald)]">
                          읽은 날짜
                        </th>
                        <td className="border border-[#CBD5E1] px-3 py-2 text-[var(--color-ink-muted)]">
                          202__년 ___월 ___일
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* 1. 읽기 전 생각 열기 */}
                  <div className="space-y-2">
                    <h4 className="text-sm font-bold text-[var(--color-emerald)]">
                      1. 읽기 전 생각 열기
                    </h4>
                    <textarea
                      rows={2}
                      value={activeWorksheet.beforeReadingPrompt}
                      onChange={(e) =>
                        onUpdateWorksheet(activeBook.id, (prev) => ({
                          ...prev,
                          beforeReadingPrompt: e.target.value,
                        }))
                      }
                      aria-label="읽기 전 발문"
                      className={`w-full rounded-lg border border-transparent bg-[var(--color-paper)]/70 p-2 font-semibold text-[var(--color-ink)] focus:border-[var(--color-emerald)] focus:bg-white ${
                        isLowerGrade ? 'text-base' : 'text-sm'
                      }`}
                    />
                    {activeWorksheet.beforeReadingTranslation && (
                      <input
                        type="text"
                        value={activeWorksheet.beforeReadingTranslation}
                        onChange={(e) =>
                          onUpdateWorksheet(activeBook.id, (prev) => ({
                            ...prev,
                            beforeReadingTranslation: e.target.value,
                          }))
                        }
                        aria-label="읽기 전 발문 외국어 병기"
                        className="w-full rounded bg-transparent px-2 py-0.5 text-xs italic text-[var(--color-ink-muted)] focus:bg-[var(--color-paper)]"
                      />
                    )}
                    <div className="h-20 rounded-lg border border-[#64748B] bg-white" />
                  </div>

                  {/* 2. 읽으며 표시할 포인트 */}
                  <div className="space-y-2">
                    <h4 className="text-sm font-bold text-[var(--color-emerald)]">
                      2. 읽으며 표시해 둘 포인트
                    </h4>
                    <div className="space-y-1.5 rounded-xl border border-[#D6D0C4] bg-[#FAF8F3] p-3.5">
                      {activeWorksheet.duringReadingPrompts.map((prompt, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <span className="font-mono text-xs font-bold text-[var(--color-emerald)]">
                            □
                          </span>
                          <input
                            type="text"
                            value={prompt}
                            onChange={(e) =>
                              onUpdateWorksheet(activeBook.id, (prev) => {
                                const next = [...prev.duringReadingPrompts];
                                next[idx] = e.target.value;
                                return { ...prev, duringReadingPrompts: next };
                              })
                            }
                            aria-label={`읽기 중 포인트 ${idx + 1}`}
                            className={`w-full rounded bg-transparent px-1.5 py-0.5 text-[var(--color-ink)] focus:bg-white ${
                              isLowerGrade ? 'text-sm' : 'text-xs'
                            }`}
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 3. 읽기 후 핵심 질문 */}
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h4 className="text-sm font-bold text-[var(--color-emerald)]">
                        3. 읽은 뒤 깊이 생각하는 질문
                      </h4>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateWorksheet(activeBook.id, (prev) => ({
                            ...prev,
                            afterReadingQuestions: [
                              ...prev.afterReadingQuestions,
                              {
                                question: '새 질문을 입력해 주세요.',
                                guidanceHint: '근거가 되는 책 속 장면을 떠올려 써 보세요.',
                                boxHeightLines: isLowerGrade ? 3 : 4,
                              },
                            ],
                          }))
                        }
                        className="no-print inline-flex items-center gap-1 rounded-lg border border-[var(--color-line-strong)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-ink-muted)] hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)]"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        문항 추가
                      </button>
                    </div>

                    {activeWorksheet.afterReadingQuestions.map((q, idx) => (
                      <div key={idx} className="space-y-1.5">
                        <div className="flex items-start gap-2">
                          <span className="mt-1.5 font-mono text-xs font-bold text-[var(--color-emerald)]">
                            Q{idx + 1}.
                          </span>
                          <div className="flex-1 space-y-1">
                            <textarea
                              rows={2}
                              value={q.question}
                              onChange={(e) =>
                                onUpdateWorksheet(activeBook.id, (prev) => {
                                  const next = [...prev.afterReadingQuestions];
                                  next[idx] = { ...next[idx], question: e.target.value };
                                  return { ...prev, afterReadingQuestions: next };
                                })
                              }
                              aria-label={`핵심 질문 ${idx + 1}`}
                              className={`w-full rounded-lg border border-transparent bg-[var(--color-paper)]/60 px-2 py-1 leading-snug font-bold text-[var(--color-ink)] focus:border-[var(--color-emerald)] focus:bg-white ${
                                isLowerGrade ? 'text-base' : 'text-sm'
                              }`}
                            />
                            {q.translatedQuestion && (
                              <input
                                type="text"
                                value={q.translatedQuestion}
                                onChange={(e) =>
                                  onUpdateWorksheet(activeBook.id, (prev) => {
                                    const next = [...prev.afterReadingQuestions];
                                    next[idx] = { ...next[idx], translatedQuestion: e.target.value };
                                    return { ...prev, afterReadingQuestions: next };
                                  })
                                }
                                aria-label={`핵심 질문 ${idx + 1} 외국어 병기`}
                                className="w-full rounded px-2 py-0.5 text-xs italic text-[var(--color-ink-muted)] focus:bg-[var(--color-paper)]"
                              />
                            )}
                            <input
                              type="text"
                              value={q.guidanceHint}
                              onChange={(e) =>
                                onUpdateWorksheet(activeBook.id, (prev) => {
                                  const next = [...prev.afterReadingQuestions];
                                  next[idx] = { ...next[idx], guidanceHint: e.target.value };
                                  return { ...prev, afterReadingQuestions: next };
                                })
                              }
                              placeholder="학생 도움말(힌트)"
                              aria-label={`핵심 질문 ${idx + 1} 도움말`}
                              className="w-full rounded px-2 py-0.5 text-xs text-[var(--color-ink-muted)] focus:bg-[var(--color-paper)]"
                            />
                          </div>
                          {activeWorksheet.afterReadingQuestions.length > 1 && (
                            <button
                              type="button"
                              aria-label={`문항 ${idx + 1} 삭제`}
                              onClick={() =>
                                onUpdateWorksheet(activeBook.id, (prev) => ({
                                  ...prev,
                                  afterReadingQuestions: prev.afterReadingQuestions.filter(
                                    (_, i) => i !== idx,
                                  ),
                                }))
                              }
                              className="no-print mt-1 rounded p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-rose-soft)] hover:text-[var(--color-rose)]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                        <div
                          className="rounded-lg border border-[#64748B] bg-white"
                          style={{ height: `${Math.max(3, q.boxHeightLines) * 26}px` }}
                        />
                      </div>
                    ))}
                  </div>

                  {/* 4. 창의 표현 활동 */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-1 items-center gap-2">
                        <span className="shrink-0 text-sm font-bold text-[var(--color-emerald)]">
                          4. 창의 표현 활동 —
                        </span>
                        <input
                          type="text"
                          value={activeWorksheet.creativeActivity.title}
                          onChange={(e) =>
                            onUpdateWorksheet(activeBook.id, (prev) => ({
                              ...prev,
                              creativeActivity: {
                                ...prev.creativeActivity,
                                title: e.target.value,
                              },
                            }))
                          }
                          aria-label="창의 활동 제목"
                          className="flex-1 rounded px-2 py-0.5 text-sm font-bold text-[var(--color-ink)] focus:bg-[var(--color-paper)]"
                        />
                      </div>
                      <select
                        value={activeWorksheet.creativeActivity.boxType}
                        onChange={(e) =>
                          onUpdateWorksheet(activeBook.id, (prev) => ({
                            ...prev,
                            creativeActivity: {
                              ...prev.creativeActivity,
                              boxType: e.target.value as CreativeBoxType,
                            },
                          }))
                        }
                        aria-label="창의 활동 박스 유형"
                        className="no-print rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-paper)] px-2 py-1 text-[11px] font-medium text-[var(--color-ink)]"
                      >
                        {BOX_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <textarea
                      rows={2}
                      value={activeWorksheet.creativeActivity.instruction}
                      onChange={(e) =>
                        onUpdateWorksheet(activeBook.id, (prev) => ({
                          ...prev,
                          creativeActivity: {
                            ...prev.creativeActivity,
                            instruction: e.target.value,
                          },
                        }))
                      }
                      aria-label="창의 활동 안내"
                      className={`w-full rounded-lg border border-transparent bg-[var(--color-paper)]/60 p-2 text-[var(--color-ink)] focus:border-[var(--color-emerald)] focus:bg-white ${
                        isLowerGrade ? 'text-sm' : 'text-xs'
                      }`}
                    />
                    {activeWorksheet.creativeActivity.translatedInstruction && (
                      <input
                        type="text"
                        value={activeWorksheet.creativeActivity.translatedInstruction}
                        onChange={(e) =>
                          onUpdateWorksheet(activeBook.id, (prev) => ({
                            ...prev,
                            creativeActivity: {
                              ...prev.creativeActivity,
                              translatedInstruction: e.target.value,
                            },
                          }))
                        }
                        aria-label="창의 활동 외국어 병기"
                        className="w-full rounded px-2 py-0.5 text-xs italic text-[var(--color-ink-muted)] focus:bg-[var(--color-paper)]"
                      />
                    )}
                    <div
                      className={`flex items-start justify-center rounded-xl border-2 border-dashed border-[var(--color-emerald)]/70 bg-white pt-4 ${
                        isLowerGrade ? 'h-56' : 'h-48'
                      }`}
                    >
                      <span className="text-[11px] text-[#8E9690]">
                        [
                        {BOX_TYPE_OPTIONS.find(
                          (o) => o.id === activeWorksheet.creativeActivity.boxType,
                        )?.label ?? '창의 표현 활동 공간'}
                        ]
                      </span>
                    </div>
                  </div>
                </div>
              ) : (
                /* 교사용 독서 지도안 뷰 */
                <div className="space-y-6">
                  <div className="border-b-2 border-[var(--color-emerald)] pb-4">
                    <p className="text-xs font-semibold text-[var(--color-emerald)]">
                      교사용 독서 수업 지도안 · {activeWorksheet.targetGrade}
                    </p>
                    <h3 className="mt-1 font-serif text-xl font-bold text-[var(--color-ink)]">
                      『{activeBook.title}』 독서 수업 가이드
                    </h3>
                    <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                      {activeBook.author || '저자 미상'} · {activeBook.publisher || '출판사'}
                      {activeBook.isbn ? ` · ISBN ${activeBook.isbn}` : ''}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-sm font-bold text-[var(--color-emerald)]">
                      2022 개정 교육과정 연계 수업 목표
                    </h4>
                    <textarea
                      rows={3}
                      value={activeWorksheet.teacherGuide.curriculumGoal}
                      onChange={(e) =>
                        onUpdateWorksheet(activeBook.id, (prev) => ({
                          ...prev,
                          teacherGuide: {
                            ...prev.teacherGuide,
                            curriculumGoal: e.target.value,
                          },
                        }))
                      }
                      aria-label="수업 목표"
                      className="w-full rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-3 text-sm leading-relaxed text-[var(--color-ink)] focus:border-[var(--color-emerald)] focus:bg-white"
                    />
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-sm font-bold text-[var(--color-emerald)]">
                      학급 토론 · 모둠 토의 발문 가이드
                    </h4>
                    <div className="space-y-2 rounded-xl border border-[#D6D0C4] bg-[#FAF8F3] p-4">
                      {activeWorksheet.teacherGuide.discussionPoints.map((pt, idx) => (
                        <div key={idx} className="flex items-start gap-2">
                          <span className="mt-1 font-mono text-xs font-bold text-[var(--color-emerald)]">
                            {idx + 1}.
                          </span>
                          <textarea
                            rows={2}
                            value={pt}
                            onChange={(e) =>
                              onUpdateWorksheet(activeBook.id, (prev) => {
                                const next = [...prev.teacherGuide.discussionPoints];
                                next[idx] = e.target.value;
                                return {
                                  ...prev,
                                  teacherGuide: {
                                    ...prev.teacherGuide,
                                    discussionPoints: next,
                                  },
                                };
                              })
                            }
                            aria-label={`토론 발문 ${idx + 1}`}
                            className="w-full rounded-lg border border-transparent bg-transparent p-1 text-sm text-[var(--color-ink)] focus:border-[var(--color-emerald)] focus:bg-white"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <h4 className="text-sm font-bold text-[var(--color-emerald)]">
                      수업 운영 및 수준별 지도 팁
                    </h4>
                    <textarea
                      rows={4}
                      value={activeWorksheet.teacherGuide.teachingTips ?? ''}
                      onChange={(e) =>
                        onUpdateWorksheet(activeBook.id, (prev) => ({
                          ...prev,
                          teacherGuide: {
                            ...prev.teacherGuide,
                            teachingTips: e.target.value,
                          },
                        }))
                      }
                      aria-label="수업 운영 팁"
                      className="w-full rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-3 text-sm leading-relaxed text-[var(--color-ink)] focus:border-[var(--color-emerald)] focus:bg-white"
                    />
                  </div>

                  {activeReview?.reviewReason && (
                    <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-linen)]/60 p-4 text-xs text-[var(--color-ink)]">
                      <strong className="text-[var(--color-emerald)]">도서선정위원회 검토 참고:</strong>{' '}
                      {activeReview.reviewReason}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
          </>
        )}
      </div>
    </div>
  );
}

import { useRef, useState } from 'react';
import {
  AlertTriangle,
  BookCopy,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Library,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { SourceFileFormat } from '../services/csv/bookCsvParser';
import {
  downloadSampleExcelTemplate,
  type ExcelSheetData,
} from '../services/csv/bookExcelParser';
import type { DeduplicationStats } from '../services/csv/bookDeduplicator';
import type {
  BookInputRow,
  OwnedBookRow,
  ReviewConfig,
  SchoolLevel,
  TargetGradeGroup,
} from '../types/bookBridge';

interface BookImportPanelProps {
  config: ReviewConfig;
  onChangeConfig: (next: ReviewConfig) => void;
  books: BookInputRow[];
  ownedBooks: OwnedBookRow[];
  dedupStats: DeduplicationStats;
  detectedEncoding: SourceFileFormat | null;
  excelSheets: ExcelSheetData[];
  activeExcelSheet: string | null;
  importWarnings: string[];
  onImportBooksFile: (file: File) => Promise<void>;
  onSelectExcelSheet: (sheetName: string) => void;
  onImportBooksText: (text: string) => void;
  onImportOwnedFile: (file: File) => Promise<void>;
  onClearOwnedBooks: () => void;
  onLoadSample: (includeDemoReviews: boolean) => void;
  onResetWorkspace: () => Promise<void>;
}

const SCHOOL_LEVELS: SchoolLevel[] = ['초등', '중등', '고등'];

const GRADE_OPTIONS_BY_LEVEL: Record<SchoolLevel, TargetGradeGroup[]> = {
  초등: ['초등 저(1~2)', '초등 중(3~4)', '초등 고(5~6)'],
  중등: ['중등(1~3)'],
  고등: ['고등(1~3)'],
};

export function BookImportPanel({
  config,
  onChangeConfig,
  books,
  ownedBooks,
  dedupStats,
  detectedEncoding,
  excelSheets,
  activeExcelSheet,
  importWarnings,
  onImportBooksFile,
  onSelectExcelSheet,
  onImportBooksText,
  onImportOwnedFile,
  onClearOwnedBooks,
  onLoadSample,
  onResetWorkspace,
}: BookImportPanelProps) {
  const [inputMode, setInputMode] = useState<'FILE' | 'PASTE'>('FILE');
  const [pasteText, setPasteText] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [showDuplicates, setShowDuplicates] = useState(false);

  const wishlistInputRef = useRef<HTMLInputElement | null>(null);
  const ownedInputRef = useRef<HTMLInputElement | null>(null);

  const duplicateBooks = books.filter((b) => b.duplicateStatus !== 'UNIQUE');

  const handleSchoolLevelChange = (level: SchoolLevel) => {
    onChangeConfig({
      ...config,
      schoolLevel: level,
      targetGrades: [...GRADE_OPTIONS_BY_LEVEL[level]],
    });
  };

  const toggleGradeGroup = (grade: TargetGradeGroup) => {
    const exists = config.targetGrades.includes(grade);
    const next = exists
      ? config.targetGrades.filter((g) => g !== grade)
      : [...config.targetGrades, grade];
    if (next.length === 0) return;
    onChangeConfig({ ...config, targetGrades: next });
  };

  const handleDropWishlist = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void onImportBooksFile(file);
    }
  };

  return (
    <section
      aria-label="도서 목록 업로드 및 중복 필터"
      className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-ivory)] shadow-[0_2px_12px_-6px_rgba(31,36,33,0.08)]"
    >
      {/* 상단 바 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-line)] bg-[var(--color-linen)]/65 px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <FileSpreadsheet className="h-5 w-5 text-[var(--color-emerald)]" aria-hidden="true" />
          <h2 className="text-sm font-bold text-[var(--color-ink)]">
            신간 희망 도서 입력 · 로컬 ISBN/장서 중복 필터
          </h2>
          {detectedEncoding && (
            <span className="rounded-md border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--color-ink-muted)]">
              {detectedEncoding} 감지
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onLoadSample(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] transition hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)]"
          >
            <BookCopy className="h-3.5 w-3.5" aria-hidden="true" />
            샘플 신간 14권 불러오기
          </button>
          <button
            type="button"
            onClick={() => onLoadSample(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-emerald-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--color-emerald)] transition hover:bg-[#D7EBE2]"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            체험용 검토 결과까지 즉시 로드
          </button>
          {books.length > 0 && (
            <button
              type="button"
              onClick={() => void onResetWorkspace()}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--color-ink-muted)] transition hover:bg-[var(--color-rose-soft)] hover:text-[var(--color-rose)]"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              초기화
            </button>
          )}
        </div>
      </div>

      {/* 본문 2열 그리드 */}
      <div className="grid gap-6 p-5 lg:grid-cols-12">
        {/* 좌측: CSV 업로드 / 엑셀 붙여넣기 */}
        <div className="space-y-3 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div className="inline-flex rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] p-0.5">
              <button
                type="button"
                onClick={() => setInputMode('FILE')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  inputMode === 'FILE'
                    ? 'bg-[var(--color-ivory)] text-[var(--color-emerald)] shadow-xs'
                    : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                엑셀(.xlsx) · CSV 업로드
              </button>
              <button
                type="button"
                onClick={() => setInputMode('PASTE')}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  inputMode === 'PASTE'
                    ? 'bg-[var(--color-ivory)] text-[var(--color-emerald)] shadow-xs'
                    : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                <ClipboardPaste className="h-3.5 w-3.5" aria-hidden="true" />
                엑셀 표 복사 · 붙여넣기
              </button>
            </div>
            <span className="text-xs text-[var(--color-ink-muted)]">
              열 인식: 도서명 · 저자 · 출판사 · ISBN · 정가
            </span>
          </div>

          {inputMode === 'FILE' ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDropWishlist}
              className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-5 py-7 text-center transition ${
                dragActive
                  ? 'border-[var(--color-emerald)] bg-[var(--color-emerald-soft)]/50'
                  : 'border-[var(--color-line-strong)] bg-[var(--color-paper)]/70 hover:border-[var(--color-emerald)]/60'
              }`}
            >
              <Upload className="h-7 w-7 text-[var(--color-emerald)]" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-semibold text-[var(--color-ink)]">
                신간 구입 신청 엑셀(.xlsx/.xls) 또는 CSV 파일을 끌어다 놓거나 선택하세요
              </p>
              <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                엑셀 다중 시트 · 독서로(DLS) 엑셀 · UTF-8/EUC-KR CSV 자동 인식 · 50~200권 지원
              </p>
              <input
                ref={wishlistInputRef}
                type="file"
                accept=".xlsx,.xls,.csv,.tsv,.txt"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void onImportBooksFile(file);
                  e.target.value = '';
                }}
              />
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => wishlistInputRef.current?.click()}
                  className="rounded-xl bg-[var(--color-emerald)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--color-emerald-dark)]"
                >
                  엑셀 · CSV 파일 선택
                </button>
                <button
                  type="button"
                  onClick={() => void downloadSampleExcelTemplate()}
                  className="inline-flex items-center gap-1 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-3 py-2 text-xs font-semibold text-[var(--color-ink)] transition hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)]"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  엑셀 양식(.xlsx)
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={6}
                placeholder={`엑셀이나 구글 시트에서 복사한 표를 그대로 붙여넣으세요.\n예)\n도서명\t저자\t출판사\tISBN\n긴긴밤\t루리\t문학동네\t978-89-546-7715-8`}
                className="w-full rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-paper)] p-3 font-mono text-xs leading-relaxed text-[var(--color-ink)] placeholder:text-[#8E9690] focus:border-[var(--color-emerald)] focus:bg-[var(--color-ivory)]"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => onImportBooksText(pasteText)}
                  disabled={!pasteText.trim()}
                  className="rounded-xl bg-[var(--color-emerald)] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[var(--color-emerald-dark)] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  붙여넣기 목록 분석 & 중복 검사
                </button>
              </div>
            </div>
          )}

          {excelSheets.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] px-3.5 py-2 text-xs">
              <span className="font-semibold text-[var(--color-ink-muted)]">엑셀 시트 선택:</span>
              {excelSheets.map((sheet) => {
                const active = sheet.name === activeExcelSheet;
                return (
                  <button
                    key={sheet.name}
                    type="button"
                    onClick={() => onSelectExcelSheet(sheet.name)}
                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                      active
                        ? 'border-[var(--color-emerald)] bg-[var(--color-emerald)] text-white'
                        : 'border-[var(--color-line-strong)] bg-[var(--color-ivory)] text-[var(--color-ink)] hover:border-[var(--color-emerald)]'
                    }`}
                  >
                    {sheet.name}
                  </button>
                );
              })}
            </div>
          )}

          {importWarnings.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-900">
              {importWarnings.map((w, idx) => (
                <p key={idx}>{w}</p>
              ))}
            </div>
          )}
        </div>

        {/* 우측: 대상 학교급/학년군 설정 + 기존 소장 목록 대조 */}
        <div className="flex flex-col justify-between gap-4 rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-4 lg:col-span-5">
          <div className="space-y-3.5">
            <div>
              <span className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                대상 학교급
              </span>
              <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                {SCHOOL_LEVELS.map((level) => {
                  const active = config.schoolLevel === level;
                  return (
                    <button
                      key={level}
                      type="button"
                      onClick={() => handleSchoolLevelChange(level)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'border-[var(--color-emerald)] bg-[var(--color-emerald)] text-white'
                          : 'border-[var(--color-line-strong)] bg-[var(--color-ivory)] text-[var(--color-ink)] hover:border-[var(--color-emerald)]'
                      }`}
                    >
                      {level}학교
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-[var(--color-ink-muted)]">
                중점 검토 학년군
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {GRADE_OPTIONS_BY_LEVEL[config.schoolLevel].map((grade) => {
                  const selected = config.targetGrades.includes(grade);
                  return (
                    <button
                      key={grade}
                      type="button"
                      onClick={() => toggleGradeGroup(grade)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                        selected
                          ? 'border-[var(--color-emerald)] bg-[var(--color-emerald-soft)] text-[var(--color-emerald)]'
                          : 'border-[var(--color-line-strong)] bg-[var(--color-ivory)] text-[var(--color-ink-muted)]'
                      }`}
                    >
                      {grade}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <label
                htmlFor="batch-size-select"
                className="text-xs font-semibold text-[var(--color-ink-muted)]"
              >
                배치 단위 (검색 쿼리 절약)
              </label>
              <select
                id="batch-size-select"
                value={config.batchSize}
                onChange={(e) =>
                  onChangeConfig({ ...config, batchSize: Number(e.target.value) || 10 })
                }
                className="rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-2.5 py-1 text-xs font-semibold text-[var(--color-ink)]"
              >
                <option value={10}>10권씩 묶기 (권장)</option>
                <option value={12}>12권씩 묶기</option>
                <option value={15}>15권씩 묶기 (최대 절약)</option>
              </select>
            </div>
          </div>

          {/* 기존 소장 도서 CSV 대조 */}
          <div className="border-t border-[var(--color-line)] pt-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-ink)]">
                <Library className="h-4 w-4 text-[var(--color-emerald)]" aria-hidden="true" />
                기존 학교 도서관 소장 도서 대조 (선택)
              </div>
              {ownedBooks.length > 0 && (
                <button
                  type="button"
                  onClick={onClearOwnedBooks}
                  className="text-[11px] font-medium text-[var(--color-ink-muted)] underline underline-offset-2 hover:text-[var(--color-rose)]"
                >
                  해제
                </button>
              )}
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-ink-muted)]">
              독서로(DLS) 소장 목록 엑셀(.xlsx/.xls)이나 CSV를 올리면 이미 보유한 책을 API 호출 전에 무료로 자동 제외합니다.
            </p>
            <input
              ref={ownedInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,.tsv,.txt"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void onImportOwnedFile(file);
                e.target.value = '';
              }}
            />
            <div className="mt-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => ownedInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] transition hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)]"
              >
                <Library className="h-3.5 w-3.5" aria-hidden="true" />
                소장 도서 엑셀 · CSV 대조
              </button>
              <span className="font-mono text-xs text-[var(--color-ink-muted)] tabular-nums">
                {ownedBooks.length > 0 ? `소장 ${ownedBooks.length}권 대조 중` : '미등록'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 로컬 중복 검사 결과 요약 스트립 */}
      {dedupStats.total > 0 && (
        <div className="border-t border-[var(--color-line)] bg-[var(--color-paper)]/90 px-5 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
              <span className="font-semibold text-[var(--color-ink)] tabular-nums">
                전체 입력 <strong className="font-mono text-sm">{dedupStats.total}</strong>권
              </span>
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-emerald)] tabular-nums">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  신규 검토 대상 <strong className="font-mono text-sm">{dedupStats.unique}</strong>권
                </span>
              </span>
              <span className="text-[var(--color-ink-muted)] tabular-nums">
                목록 내 중복 <strong className="font-mono">{dedupStats.inListDuplicates}</strong>권 제외
              </span>
              <span className="text-[var(--color-ink-muted)] tabular-nums">
                기존 소장 중복 <strong className="font-mono">{dedupStats.ownedDuplicates}</strong>권 제외
              </span>
            </div>

            {duplicateBooks.length > 0 && (
              <button
                type="button"
                onClick={() => setShowDuplicates((prev) => !prev)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-amber)] hover:underline"
              >
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                자동 제외된 중복 {duplicateBooks.length}권 확인
                {showDuplicates ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            )}
          </div>

          {showDuplicates && duplicateBooks.length > 0 && (
            <ul className="mt-3 grid gap-1.5 border-t border-[var(--color-line)] pt-3 text-xs sm:grid-cols-2">
              {duplicateBooks.map((dup) => (
                <li
                  key={dup.id}
                  className="flex items-start justify-between gap-2 rounded-lg border border-[var(--color-line)] bg-[var(--color-ivory)] px-3 py-2"
                >
                  <div>
                    <span className="font-semibold text-[var(--color-ink)]">{dup.title}</span>
                    <span className="ml-1.5 text-[var(--color-ink-muted)]">{dup.author}</span>
                    <p className="mt-0.5 text-[11px] text-[var(--color-ink-muted)]">
                      {dup.duplicateReason}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md bg-[var(--color-linen)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-ink-muted)]">
                    {dup.duplicateStatus === 'OWNED_DUP' ? '기존 소장' : '목록 중복'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

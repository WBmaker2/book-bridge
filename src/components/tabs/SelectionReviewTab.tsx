import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  HelpCircle,
  Loader2,
  Pencil,
  RefreshCw,
  Search,
  Square,
  X,
  XCircle,
} from 'lucide-react';
import type {
  BookInputRow,
  BookReviewResult,
  BudgetSettings,
  CommitteeDecision,
  KdcMajorCode,
  ReviewFlag,
  SemesterArchiveRecord,
} from '../../types/bookBridge';
import { clampCopyQuantity } from '../../services/committee/budgetCalculator';
import { KDC_CATEGORIES, resolveBookKdc } from '../../services/kdc/kdcClassifier';
import { CommitteeBudgetPanel } from '../CommitteeBudgetPanel';

interface SelectionReviewTabProps {
  books: BookInputRow[];
  reviews: Record<string, BookReviewResult>;
  decisions: Record<string, CommitteeDecision>;
  budgetSettings: BudgetSettings;
  semesterArchives: SemesterArchiveRecord[];
  reverifyingBookIds: string[];
  onChangeBudgetSettings: (next: BudgetSettings) => void;
  onSaveSemesterArchive: (semesterLabel: string) => Promise<void>;
  onDeleteSemesterArchive: (id: string) => Promise<void>;
  onToggleSelect: (bookId: string) => void;
  onChangeQuantity: (bookId: string, quantity: number) => void;
  onChangeMemo: (bookId: string, memo: string) => void;
  onUpdateBookAndReview: (
    bookId: string,
    bookPatch: Partial<Pick<BookInputRow, 'title' | 'author' | 'publisher' | 'isbn' | 'price'>>,
    reviewPatch?: Partial<
      Pick<
        BookReviewResult,
        'summary' | 'recommendedGrades' | 'kdcCode' | 'reviewFlag' | 'reviewReason'
      >
    >,
  ) => void;
  onReverifySingleBook: (bookId: string) => Promise<void>;
  onSelectAllOk: () => void;
  onClearAllSelections: () => void;
  onGoToWorksheetTab: () => void;
  onNotify: (msg: string, kind?: 'success' | 'info' | 'warning' | 'error') => void;
}

type ReviewFilter = 'ALL' | 'OK' | 'NEEDS_REVIEW' | 'NOT_FOUND' | 'DUPLICATES';

export function SelectionReviewTab({
  books,
  reviews,
  decisions,
  budgetSettings,
  semesterArchives,
  reverifyingBookIds,
  onChangeBudgetSettings,
  onSaveSemesterArchive,
  onDeleteSemesterArchive,
  onToggleSelect,
  onChangeQuantity,
  onChangeMemo,
  onUpdateBookAndReview,
  onReverifySingleBook,
  onSelectAllOk,
  onClearAllSelections,
  onGoToWorksheetTab,
  onNotify,
}: SelectionReviewTabProps) {
  const [filter, setFilter] = useState<ReviewFilter>('ALL');
  const [query, setQuery] = useState('');
  const [pageSize, setPageSize] = useState<number>(25);
  const [pageIndex, setPageIndex] = useState<number>(0);

  // 인라인 편집 중인 행 상태
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    title: string;
    author: string;
    publisher: string;
    isbn: string;
    price: string;
    summary: string;
    recommendedGrades: string;
    kdcCode: KdcMajorCode;
    reviewFlag: ReviewFlag;
    reviewReason: string;
  } | null>(null);

  const openInlineEditor = (book: BookInputRow, rev?: BookReviewResult) => {
    const kdc = resolveBookKdc(book, rev);
    setEditingBookId(book.id);
    setEditDraft({
      title: book.title,
      author: book.author,
      publisher: book.publisher,
      isbn: book.isbn,
      price: book.price ? String(book.price) : '',
      summary: rev?.summary ?? '',
      recommendedGrades: rev?.recommendedGrades ?? '초등 4~6학년',
      kdcCode: rev?.kdcCode ?? kdc.code,
      reviewFlag: rev?.reviewFlag ?? 'OK',
      reviewReason: rev?.reviewReason ?? '',
    });
  };

  const commitInlineEditor = () => {
    if (!editingBookId || !editDraft) return;
    const parsedPrice = Number(editDraft.price.replace(/[^0-9]/g, ''));
    onUpdateBookAndReview(
      editingBookId,
      {
        title: editDraft.title.trim() || '제목 없음',
        author: editDraft.author.trim(),
        publisher: editDraft.publisher.trim(),
        isbn: editDraft.isbn.trim(),
        price: parsedPrice > 0 ? parsedPrice : undefined,
      },
      {
        summary: editDraft.summary.trim(),
        recommendedGrades: editDraft.recommendedGrades.trim() || '확인 불가',
        kdcCode: editDraft.kdcCode,
        reviewFlag: editDraft.reviewFlag,
        reviewReason: editDraft.reviewReason.trim(),
      },
    );
    setEditingBookId(null);
    setEditDraft(null);
  };

  const counts = useMemo(() => {
    let ok = 0;
    let needsReview = 0;
    let notFound = 0;
    let duplicates = 0;
    let selected = 0;

    for (const book of books) {
      if (book.duplicateStatus !== 'UNIQUE') {
        duplicates += 1;
        continue;
      }
      if (decisions[book.id]?.selected) selected += 1;
      const rev = reviews[book.id];
      if (!rev) continue;
      if (rev.reviewFlag === 'OK') ok += 1;
      else if (rev.reviewFlag === 'NOT_FOUND' || rev.verificationStatus === 'NOT_FOUND') {
        notFound += 1;
      } else {
        needsReview += 1;
      }
    }

    return {
      all: books.filter((b) => b.duplicateStatus === 'UNIQUE').length,
      ok,
      needsReview,
      notFound,
      duplicates,
      selected,
    };
  }, [books, decisions, reviews]);

  const filteredBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return books.filter((book) => {
      if (filter === 'DUPLICATES') {
        if (book.duplicateStatus === 'UNIQUE') return false;
      } else {
        if (book.duplicateStatus !== 'UNIQUE') return false;
        const rev = reviews[book.id];
        if (filter === 'OK' && rev?.reviewFlag !== 'OK') return false;
        if (
          filter === 'NEEDS_REVIEW' &&
          (!rev || (rev.reviewFlag !== 'CHECK_AGE_FIT' && rev.reviewFlag !== 'CHECK_SENSITIVE_CONTENT'))
        ) {
          return false;
        }
        if (
          filter === 'NOT_FOUND' &&
          (!rev || (rev.reviewFlag !== 'NOT_FOUND' && rev.verificationStatus !== 'NOT_FOUND'))
        ) {
          return false;
        }
      }

      if (!q) return true;
      const rev = reviews[book.id];
      const hay = [
        book.title,
        book.author,
        book.publisher,
        book.isbn,
        rev?.summary ?? '',
        rev?.recommendedGrades ?? '',
        ...(rev?.curriculumLinks?.map((c) => `${c.subject} ${c.gradeUnit}`) ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [books, filter, query, reviews]);

  useEffect(() => {
    setPageIndex(0);
  }, [filter, query, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredBooks.length / pageSize));
  const safePageIndex = Math.min(pageIndex, totalPages - 1);
  const paginatedBooks = useMemo(
    () => filteredBooks.slice(safePageIndex * pageSize, (safePageIndex + 1) * pageSize),
    [filteredBooks, pageSize, safePageIndex],
  );

  const renderStatusBadge = (book: BookInputRow, rev?: BookReviewResult) => {
    if (book.duplicateStatus !== 'UNIQUE') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-700">
          {book.duplicateStatus === 'OWNED_DUP' ? '기존 소장 중복' : '목록 내 중복'}
        </span>
      );
    }

    if (!rev) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--color-line-strong)] bg-[var(--color-paper)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-ink-muted)]">
          검토 대기
        </span>
      );
    }

    if (rev.reviewFlag === 'OK') {
      return (
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            선정 적합
          </span>
          {rev.fromCache && (
            <span className="block font-mono text-[10px] text-[var(--color-emerald)]">
              캐시 재사용
            </span>
          )}
        </div>
      );
    }

    if (rev.reviewFlag === 'CHECK_AGE_FIT') {
      return (
        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          학년 적합 검토
        </span>
      );
    }

    if (rev.reviewFlag === 'CHECK_SENSITIVE_CONTENT') {
      return (
        <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-orange-200 bg-orange-50 px-2.5 py-0.5 text-xs font-semibold text-orange-900">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          유의사항 확인
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-red-200 bg-[var(--color-rose-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-rose)]">
        <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        정보 미확인
      </span>
    );
  };

  if (books.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-6 py-16 text-center">
        <BookOpen className="h-10 w-10 text-[var(--color-emerald)]/60" aria-hidden="true" />
        <h3 className="mt-3 text-base font-bold text-[var(--color-ink)]">
          검토할 신간 도서 목록을 먼저 올려 주세요
        </h3>
        <p className="mt-1 max-w-md text-sm text-[var(--color-ink-muted)]">
          상단 입력 영역에 CSV 파일을 올리거나, [체험용 검토 결과까지 즉시 로드] 버튼을 누르면 선정위원회 검토표를 바로 확인할 수 있습니다.
        </p>
      </div>
    );
  }

  const filterButtons: Array<{ id: ReviewFilter; label: string; count: number }> = [
    { id: 'ALL', label: '신규 전체', count: counts.all },
    { id: 'OK', label: '적합 (OK)', count: counts.ok },
    { id: 'NEEDS_REVIEW', label: '검토 필요', count: counts.needsReview },
    { id: 'NOT_FOUND', label: '미확인', count: counts.notFound },
    { id: 'DUPLICATES', label: '중복 제외', count: counts.duplicates },
  ];

  return (
    <div className="space-y-4">
      {/* 예산 집계 · KDC 장서 균형 · 심의서 .hwpx 바 */}
      <CommitteeBudgetPanel
        books={books}
        reviews={reviews}
        decisions={decisions}
        settings={budgetSettings}
        semesterArchives={semesterArchives}
        onChangeSettings={onChangeBudgetSettings}
        onSaveSemesterArchive={onSaveSemesterArchive}
        onDeleteSemesterArchive={onDeleteSemesterArchive}
        onNotify={onNotify}
      />

      {/* 필터 & 일괄 선정 툴바 */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterButtons.map((btn) => {
            const active = filter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => setFilter(btn.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'border-[var(--color-emerald)] bg-[var(--color-emerald)] text-white'
                    : 'border-[var(--color-line-strong)] bg-[var(--color-ivory)] text-[var(--color-ink-muted)] hover:border-[var(--color-emerald)] hover:text-[var(--color-ink)]'
                }`}
              >
                <span>{btn.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 font-mono text-[11px] tabular-nums ${
                    active ? 'bg-white/20 text-white' : 'bg-[var(--color-linen)] text-[var(--color-ink)]'
                  }`}
                >
                  {btn.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-ink-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="도서명 · 저자 · 교과 검색"
              aria-label="도서 목록 검색"
              className="w-52 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] py-1.5 pl-8 pr-3 text-xs text-[var(--color-ink)] placeholder:text-[#8E9690] focus:border-[var(--color-emerald)]"
            />
          </div>

          <button
            type="button"
            onClick={onSelectAllOk}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] transition hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)]"
          >
            <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
            적합 일괄 선정
          </button>

          {counts.selected > 0 && (
            <>
              <button
                type="button"
                onClick={onClearAllSelections}
                className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-linen)]"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                선정 해제
              </button>
              <button
                type="button"
                onClick={onGoToWorksheetTab}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-emerald)] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[var(--color-emerald-dark)]"
              >
                선정 {counts.selected}권 독후활동지 만들기
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* 반응형 시맨틱 검토 테이블 */}
      <div
        tabIndex={0}
        role="region"
        aria-labelledby="selection-table-caption"
        className="book-table-wrapper"
      >
        <table className="book-review-table">
          <caption id="selection-table-caption" className="sr-only">
            도서선정위원회 신간 도서 검토 결과 표
          </caption>
          <thead>
            <tr>
              <th scope="col" className="w-24 text-center">
                선정 · 부수
              </th>
              <th scope="col" className="min-w-[200px]">
                도서 정보
              </th>
              <th scope="col" className="min-w-[136px]">
                검토 상태
              </th>
              <th scope="col" className="min-w-[260px]">
                핵심 줄거리 · 선정 유의사항
              </th>
              <th scope="col" className="min-w-[190px]">
                권장 학년 · 2022 교과 연계
              </th>
              <th scope="col" className="min-w-[140px]">
                원문 출처
              </th>
              <th scope="col" className="min-w-[170px]">
                위원회 의견 메모
              </th>
            </tr>
          </thead>
          <tbody>
            {paginatedBooks.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-12 text-center text-sm text-[var(--color-ink-muted)]">
                  선택한 조건에 해당하는 도서가 없습니다.
                </td>
              </tr>
            ) : (
              paginatedBooks.map((book) => {
                const rev = reviews[book.id];
                const dec = decisions[book.id] ?? { selected: false, memo: '', quantity: 1 };
                const qty = clampCopyQuantity(dec.quantity);
                const kdc = rev && rev.verificationStatus !== 'NOT_FOUND' ? resolveBookKdc(book, rev) : null;
                const isDup = book.duplicateStatus !== 'UNIQUE';
                const isEditing = editingBookId === book.id && editDraft !== null;
                const isReverifying = reverifyingBookIds.includes(book.id);

                if (isEditing && editDraft) {
                  return (
                    <tr key={book.id} className="bg-[var(--color-paper)]">
                      <td colSpan={7} className="p-4">
                        <div className="space-y-3 rounded-xl border border-[var(--color-emerald)]/40 bg-white p-4">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-[var(--color-emerald)]">
                              도서 서지 · 검토 정보 인라인 편집
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={commitInlineEditor}
                                className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-emerald)] px-3 py-1 text-xs font-semibold text-white hover:bg-[var(--color-emerald-dark)]"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                저장
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingBookId(null);
                                  setEditDraft(null);
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-line-strong)] px-2.5 py-1 text-xs font-semibold text-[var(--color-ink-muted)] hover:bg-[var(--color-linen)]"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                                취소
                              </button>
                            </div>
                          </div>

                          <div className="grid gap-2.5 sm:grid-cols-5">
                            <input
                              type="text"
                              value={editDraft.title}
                              onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                              placeholder="도서명"
                              aria-label="도서명 편집"
                              className="rounded-lg border border-[var(--color-line-strong)] px-2.5 py-1.5 text-xs font-semibold sm:col-span-2"
                            />
                            <input
                              type="text"
                              value={editDraft.author}
                              onChange={(e) => setEditDraft({ ...editDraft, author: e.target.value })}
                              placeholder="저자"
                              aria-label="저자 편집"
                              className="rounded-lg border border-[var(--color-line-strong)] px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              value={editDraft.publisher}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, publisher: e.target.value })
                              }
                              placeholder="출판사"
                              aria-label="출판사 편집"
                              className="rounded-lg border border-[var(--color-line-strong)] px-2.5 py-1.5 text-xs"
                            />
                            <input
                              type="text"
                              value={editDraft.isbn}
                              onChange={(e) => setEditDraft({ ...editDraft, isbn: e.target.value })}
                              placeholder="ISBN"
                              aria-label="ISBN 편집"
                              className="rounded-lg border border-[var(--color-line-strong)] px-2.5 py-1.5 font-mono text-xs"
                            />
                          </div>

                          <div className="grid gap-2.5 sm:grid-cols-4">
                            <input
                              type="number"
                              value={editDraft.price}
                              onChange={(e) => setEditDraft({ ...editDraft, price: e.target.value })}
                              placeholder="정가(원)"
                              aria-label="정가 편집"
                              className="rounded-lg border border-[var(--color-line-strong)] px-2.5 py-1.5 font-mono text-xs"
                            />
                            <input
                              type="text"
                              value={editDraft.recommendedGrades}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, recommendedGrades: e.target.value })
                              }
                              placeholder="권장 학년 (예: 초등 5~6학년)"
                              aria-label="권장 학년 편집"
                              className="rounded-lg border border-[var(--color-line-strong)] px-2.5 py-1.5 text-xs"
                            />
                            <select
                              value={editDraft.kdcCode}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  kdcCode: e.target.value as KdcMajorCode,
                                })
                              }
                              aria-label="KDC 분류 편집"
                              className="rounded-lg border border-[var(--color-line-strong)] px-2.5 py-1.5 text-xs"
                            >
                              {KDC_CATEGORIES.map((c) => (
                                <option key={c.code} value={c.code}>
                                  {c.shortLabel} ({c.name})
                                </option>
                              ))}
                            </select>
                            <select
                              value={editDraft.reviewFlag}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  reviewFlag: e.target.value as ReviewFlag,
                                })
                              }
                              aria-label="검토 상태 편집"
                              className="rounded-lg border border-[var(--color-line-strong)] px-2.5 py-1.5 text-xs"
                            >
                              <option value="OK">선정 적합 (OK)</option>
                              <option value="CHECK_AGE_FIT">학년 적합 검토</option>
                              <option value="CHECK_SENSITIVE_CONTENT">유의사항 확인</option>
                              <option value="NOT_FOUND">정보 미확인</option>
                            </select>
                          </div>

                          <div className="grid gap-2.5 sm:grid-cols-2">
                            <textarea
                              rows={2}
                              value={editDraft.summary}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, summary: e.target.value })
                              }
                              placeholder="핵심 줄거리"
                              aria-label="줄거리 편집"
                              className="rounded-lg border border-[var(--color-line-strong)] px-2.5 py-1.5 text-xs"
                            />
                            <textarea
                              rows={2}
                              value={editDraft.reviewReason}
                              onChange={(e) =>
                                setEditDraft({ ...editDraft, reviewReason: e.target.value })
                              }
                              placeholder="선정 적합 근거 / 유의사항"
                              aria-label="검토 사유 편집"
                              className="rounded-lg border border-[var(--color-line-strong)] px-2.5 py-1.5 text-xs"
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr
                    key={book.id}
                    className={dec.selected && !isDup ? 'row-selected' : undefined}
                  >
                    <td data-label="선정 · 부수" className="text-center">
                      <div className="flex flex-col items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={dec.selected}
                          disabled={isDup}
                          onChange={() => onToggleSelect(book.id)}
                          aria-label={`${book.title} 도서 선정`}
                          className="mt-0.5 h-4 w-4 rounded border-[var(--color-line-strong)] accent-[var(--color-emerald)] disabled:opacity-40"
                        />
                        {!isDup && dec.selected && (
                          <div className="inline-flex items-center rounded-md border border-[var(--color-line-strong)] bg-white">
                            <input
                              type="number"
                              min={1}
                              max={200}
                              value={qty}
                              onChange={(e) =>
                                onChangeQuantity(book.id, clampCopyQuantity(Number(e.target.value)))
                              }
                              aria-label={`${book.title} 구입 부수`}
                              className="w-11 px-1 py-0.5 text-center font-mono text-[11px] font-semibold text-[var(--color-ink)] tabular-nums"
                            />
                            <span className="pr-1.5 text-[10px] text-[var(--color-ink-muted)]">권</span>
                          </div>
                        )}
                      </div>
                    </td>

                    <th scope="row" className="sticky-book-col">
                      <div className="space-y-1">
                        <p className="font-serif text-[14px] font-bold leading-snug text-[var(--color-ink)]">
                          {book.title}
                        </p>
                        <p className="text-xs font-normal text-[var(--color-ink-muted)]">
                          {book.author || '저자 미상'}
                          {book.publisher ? ` · ${book.publisher}` : ''}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] font-normal text-[#6C746E] tabular-nums">
                          {kdc && (
                            <span
                              style={{ backgroundColor: kdc.bgTint, color: kdc.color }}
                              className="rounded px-1.5 py-0.2 font-semibold"
                            >
                              {kdc.shortLabel}
                            </span>
                          )}
                          {book.isbn && <span>ISBN {book.isbn}</span>}
                          {book.price && <span>{book.price.toLocaleString()}원</span>}
                        </div>
                      </div>
                    </th>

                    <td data-label="검토 상태">{renderStatusBadge(book, rev)}</td>

                    <td data-label="핵심 줄거리 및 유의사항">
                      {isDup ? (
                        <p className="text-xs text-[var(--color-ink-muted)]">{book.duplicateReason}</p>
                      ) : !rev ? (
                        <p className="text-xs text-[var(--color-ink-muted)]">
                          상단 [Google Search 배치 검증 시작]을 실행하면 출판 정보와 줄거리가 채워집니다.
                        </p>
                      ) : (
                        <div className="space-y-1.5 text-xs leading-relaxed">
                          <p className="text-[var(--color-ink)]">{rev.summary}</p>
                          {rev.reviewReason && (
                            <p
                              className={`rounded-lg px-2.5 py-1.5 text-[11px] ${
                                rev.reviewFlag === 'OK'
                                  ? 'bg-[var(--color-paper)] text-[var(--color-ink-muted)]'
                                  : rev.reviewFlag === 'NOT_FOUND'
                                    ? 'bg-[var(--color-rose-soft)] text-[var(--color-rose)]'
                                    : 'bg-amber-50 text-amber-900'
                              }`}
                            >
                              {rev.reviewReason}
                            </p>
                          )}
                        </div>
                      )}
                    </td>

                    <td data-label="권장 학년 · 교과 연계">
                      {rev ? (
                        <div className="space-y-2">
                          <span className="inline-block rounded-md bg-[var(--color-linen)] px-2 py-0.5 text-xs font-semibold text-[var(--color-ink)]">
                            {rev.recommendedGrades}
                          </span>
                          {rev.curriculumLinks.length > 0 ? (
                            <ul className="space-y-1.5">
                              {rev.curriculumLinks.map((link, idx) => (
                                <li
                                  key={idx}
                                  className="rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-2.5 py-1.5 text-[11px]"
                                >
                                  <span className="font-bold text-[var(--color-emerald)]">
                                    [{link.subject}]
                                  </span>{' '}
                                  <span className="font-medium text-[var(--color-ink)]">
                                    {link.gradeUnit}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-[11px] text-[var(--color-ink-muted)]">
                              연계 단원 정보 없음
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-[var(--color-ink-muted)]">—</span>
                      )}
                    </td>

                    <td data-label="원문 출처">
                      {rev && rev.sourceCitations.length > 0 ? (
                        <ul className="space-y-1">
                          {rev.sourceCitations.map((cite, idx) => (
                            <li key={idx}>
                              <a
                                href={cite.url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex max-w-[165px] items-center gap-1 truncate text-xs font-medium text-[var(--color-emerald)] underline decoration-[var(--color-emerald)]/35 underline-offset-3 hover:decoration-[var(--color-emerald)]"
                                title={`${cite.title} (${cite.url})`}
                              >
                                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span className="truncate">{cite.title}</span>
                              </a>
                            </li>
                          ))}
                        </ul>
                      ) : rev?.verificationStatus === 'NOT_FOUND' ? (
                        <span className="inline-flex items-center gap-1 text-[11px] text-[var(--color-rose)]">
                          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          출처 미확인
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--color-ink-muted)]">—</span>
                      )}
                    </td>

                    <td data-label="위원회 의견 메모">
                      <div className="space-y-1.5">
                        <input
                          type="text"
                          value={dec.memo}
                          disabled={isDup}
                          onChange={(e) => onChangeMemo(book.id, e.target.value)}
                          placeholder={isDup ? '중복 제외됨' : '비고·배치 서가 메모'}
                          aria-label={`${book.title} 위원회 메모`}
                          className="w-full rounded-lg border border-[var(--color-line)] bg-[var(--color-paper)] px-2.5 py-1.5 text-xs text-[var(--color-ink)] placeholder:text-[#8E9690] focus:border-[var(--color-emerald)] focus:bg-[var(--color-ivory)] disabled:opacity-45"
                        />
                        {!isDup && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openInlineEditor(book, rev)}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--color-line)] bg-white px-2 py-0.5 text-[11px] font-medium text-[var(--color-ink-muted)] hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)]"
                            >
                              <Pencil className="h-3 w-3" aria-hidden="true" />
                              편집
                            </button>
                            <button
                              type="button"
                              disabled={isReverifying}
                              onClick={() => void onReverifySingleBook(book.id)}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--color-line)] bg-white px-2 py-0.5 text-[11px] font-medium text-[var(--color-ink-muted)] hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)] disabled:opacity-45"
                            >
                              {isReverifying ? (
                                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                              ) : (
                                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                              )}
                              단건 재검증
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 대량 목록 페이지네이션 바 */}
      {filteredBooks.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-line)] bg-[var(--color-ivory)] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-2 text-[var(--color-ink-muted)] tabular-nums">
            <span>
              총 <strong className="font-mono text-[var(--color-ink)]">{filteredBooks.length}</strong>권 중{' '}
              {safePageIndex * pageSize + 1}~
              {Math.min((safePageIndex + 1) * pageSize, filteredBooks.length)} 표시
            </span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
              aria-label="페이지당 표시 권수"
              className="rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-paper)] px-2 py-1 text-xs font-semibold text-[var(--color-ink)]"
            >
              <option value={25}>25권씩 보기</option>
              <option value={50}>50권씩 보기</option>
              <option value={100}>100권씩 보기</option>
            </select>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safePageIndex === 0}
                onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
                aria-label="이전 페이지"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-line-strong)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-linen)] disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                이전
              </button>
              <span className="px-2 font-mono text-xs font-semibold text-[var(--color-ink)] tabular-nums">
                {safePageIndex + 1} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePageIndex >= totalPages - 1}
                onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
                aria-label="다음 페이지"
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-line-strong)] bg-white px-2.5 py-1 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-linen)] disabled:opacity-40"
              >
                다음
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  BookMarked,
  Check,
  Copy,
  ExternalLink,
  GraduationCap,
  Layers,
  LayoutGrid,
  Printer,
} from 'lucide-react';
import type {
  BookInputRow,
  BookReviewResult,
  CommitteeDecision,
} from '../../types/bookBridge';
import { LibraryCardPrintStudio } from './LibraryCardPrintStudio';

interface CurriculumCurationTabProps {
  books: BookInputRow[];
  reviews: Record<string, BookReviewResult>;
  decisions: Record<string, CommitteeDecision>;
  cardQuotes: Record<string, string>;
  cardCovers: Record<string, string>;
  onChangeCardQuote: (bookId: string, quote: string) => void;
  onChangeCardCover: (bookId: string, coverUrl: string) => void;
  onToggleSelect: (bookId: string) => void;
  onNotify: (msg: string, kind?: 'success' | 'info' | 'warning') => void;
}

const CORE_SUBJECTS = ['전체', '국어', '수학', '사회', '과학', '도덕', '실과', '예체능', '창체'];

export function CurriculumCurationTab({
  books,
  reviews,
  decisions,
  cardQuotes,
  cardCovers,
  onChangeCardQuote,
  onChangeCardCover,
  onToggleSelect,
  onNotify,
}: CurriculumCurationTabProps) {
  const [selectedSubject, setSelectedSubject] = useState<string>('전체');
  const [selectedGradeFilter, setSelectedGradeFilter] = useState<string>('전체');
  const [onlySelectedBooks, setOnlySelectedBooks] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'LIST' | 'PRINT_CARDS'>('LIST');
  const [copiedNotice, setCopiedNotice] = useState(false);

  const curatedEntries = useMemo(() => {
    const entries: Array<{
      book: BookInputRow;
      review: BookReviewResult;
      subjects: string[];
    }> = [];

    for (const book of books) {
      if (book.duplicateStatus !== 'UNIQUE') continue;
      const review = reviews[book.id];
      if (!review || review.verificationStatus === 'NOT_FOUND') continue;
      if (onlySelectedBooks && !decisions[book.id]?.selected) continue;

      const subjects =
        review.curriculumLinks.length > 0
          ? review.curriculumLinks.map((c) => c.subject.trim())
          : ['창체'];

      entries.push({ book, review, subjects });
    }
    return entries;
  }, [books, decisions, onlySelectedBooks, reviews]);

  const gradeOptions = useMemo(() => {
    const set = new Set<string>(['전체']);
    for (const item of curatedEntries) {
      if (item.review.recommendedGrades && item.review.recommendedGrades !== '확인 불가') {
        set.add(item.review.recommendedGrades);
      }
    }
    return Array.from(set);
  }, [curatedEntries]);

  const subjectCounts = useMemo(() => {
    const map: Record<string, number> = { 전체: curatedEntries.length };
    for (const subj of CORE_SUBJECTS.slice(1)) {
      map[subj] = curatedEntries.filter((e) =>
        e.subjects.some((s) => s.includes(subj) || (subj === '실과' && s.includes('기술'))),
      ).length;
    }
    return map;
  }, [curatedEntries]);

  const visibleEntries = useMemo(() => {
    return curatedEntries.filter((item) => {
      if (selectedSubject !== '전체') {
        const matchSubj = item.subjects.some(
          (s) =>
            s.includes(selectedSubject) ||
            (selectedSubject === '실과' && s.includes('기술')),
        );
        if (!matchSubj) return false;
      }
      if (selectedGradeFilter !== '전체') {
        if (item.review.recommendedGrades !== selectedGradeFilter) return false;
      }
      return true;
    });
  }, [curatedEntries, selectedGradeFilter, selectedSubject]);

  const buildNoticeBoardText = () => {
    const headerTitle =
      selectedSubject === '전체'
        ? '📚 새 학기 교과 연계 신간 추천 도서 안내'
        : `📚 [${selectedSubject} 교과 연계] 신간 추천 도서 안내`;
    const gradeSubtitle =
      selectedGradeFilter !== '전체' ? `대상 학년: ${selectedGradeFilter}\n` : '';

    const lines = visibleEntries.map((item, idx) => {
      const links = item.review.curriculumLinks
        .map((c) => `[${c.subject}] ${c.gradeUnit}`)
        .join(' / ');
      return `${idx + 1}. 『${item.book.title}』 (${item.book.author || '저자 미상'} · ${item.book.publisher || '출판사'})
   - 권장 학년: ${item.review.recommendedGrades}
   - 연계 단원: ${links || '범교과 독서'}
   - 한눈에 보기: ${item.review.summary}`;
    });

    return `${headerTitle}\n${gradeSubtitle}학교 도서관에 새로 비치될 교과 연계 추천 도서를 소개합니다.\n\n${lines.join('\n\n')}\n\n※ 도서관 서가에서 바로 대출해 읽어 보세요!`;
  };

  const handleCopyNotice = async () => {
    if (visibleEntries.length === 0) {
      onNotify('복사할 추천 도서가 없습니다.', 'warning');
      return;
    }
    const text = buildNoticeBoardText();
    try {
      await navigator.clipboard.writeText(text);
      setCopiedNotice(true);
      onNotify(
        `추천 도서 ${visibleEntries.length}권의 홈페이지·게시판 안내문을 클립보드에 복사했습니다.`,
        'success',
      );
      window.setTimeout(() => setCopiedNotice(false), 2400);
    } catch {
      onNotify('클립보드 복사에 실패했습니다. 브라우저 권한을 확인해 주세요.', 'warning');
    }
  };

  if (curatedEntries.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-6 py-16 text-center">
        <Layers className="h-10 w-10 text-[var(--color-emerald)]/60" aria-hidden="true" />
        <h3 className="mt-3 text-base font-bold text-[var(--color-ink)]">
          교과 단원 연계 큐레이션 데이터가 아직 없습니다
        </h3>
        <p className="mt-1 max-w-md text-sm text-[var(--color-ink-muted)]">
          Stage 1 배치 검증을 실행하거나 샘플 검토 결과를 불러오면 2022 개정 교육과정 교과·단원별로 신간 도서가 자동 분류됩니다.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 교과 탭 & 학년 필터 + 보기 모드 전환 + 안내문 복사 */}
      <div className="no-print rounded-2xl border border-[var(--color-line)] bg-[var(--color-ivory)] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {CORE_SUBJECTS.map((subj) => {
              const count = subjectCounts[subj] ?? 0;
              const active = selectedSubject === subj;
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setSelectedSubject(subj)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-[var(--color-emerald)] bg-[var(--color-emerald)] text-white'
                      : 'border-[var(--color-line-strong)] bg-[var(--color-paper)] text-[var(--color-ink-muted)] hover:border-[var(--color-emerald)] hover:text-[var(--color-ink)]'
                  }`}
                >
                  <span>{subj}</span>
                  <span
                    className={`rounded-full px-1.5 font-mono text-[11px] tabular-nums ${
                      active ? 'bg-white/20 text-white' : 'bg-[var(--color-ivory)] text-[var(--color-ink)]'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-paper)] p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('LIST')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'LIST'
                    ? 'bg-[var(--color-ivory)] text-[var(--color-emerald)] shadow-xs'
                    : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                큐레이션 목록
              </button>
              <button
                type="button"
                onClick={() => setViewMode('PRINT_CARDS')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  viewMode === 'PRINT_CARDS'
                    ? 'bg-[var(--color-emerald)] text-white shadow-xs'
                    : 'text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                }`}
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                게시판 카드 인쇄
              </button>
            </div>

            <button
              type="button"
              onClick={() => void handleCopyNotice()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)] transition hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)]"
            >
              {copiedNotice ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[var(--color-emerald)]" aria-hidden="true" />
                  안내문 복사 완료
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  홈페이지 안내문 복사
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-line)] pt-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <GraduationCap className="h-4 w-4 text-[var(--color-emerald)]" aria-hidden="true" />
            <label htmlFor="curation-grade-filter" className="font-semibold text-[var(--color-ink-muted)]">
              권장 학년군:
            </label>
            <select
              id="curation-grade-filter"
              value={selectedGradeFilter}
              onChange={(e) => setSelectedGradeFilter(e.target.value)}
              className="rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-paper)] px-2.5 py-1 text-xs font-medium text-[var(--color-ink)]"
            >
              {gradeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--color-ink-muted)]">
            <input
              type="checkbox"
              checked={onlySelectedBooks}
              onChange={(e) => setOnlySelectedBooks(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[var(--color-emerald)]"
            />
            선정 체크된 도서만 보기
          </label>
        </div>
      </div>

      {/* 큐레이션 도서 목록 또는 도서관 게시판용 소개 카드 인쇄 스튜디오 */}
      {viewMode === 'PRINT_CARDS' ? (
        <LibraryCardPrintStudio
          entries={visibleEntries.map(({ book, review }) => ({ book, review }))}
          cardQuotes={cardQuotes}
          cardCovers={cardCovers}
          onChangeQuote={onChangeCardQuote}
          onChangeCover={onChangeCardCover}
          subjectLabel={
            selectedSubject === '전체' ? '전 교과 추천' : `${selectedSubject} 교과 연계`
          }
        />
      ) : visibleEntries.length === 0 ? (
        <div className="rounded-2xl border border-[var(--color-line)] bg-[var(--color-ivory)] px-6 py-12 text-center text-sm text-[var(--color-ink-muted)]">
          선택한 교과·학년 조건에 맞는 추천 도서가 없습니다. 필터를 [전체]로 변경해 보세요.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {visibleEntries.map(({ book, review }) => {
            const isSelected = Boolean(decisions[book.id]?.selected);
            return (
              <article
                key={book.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--color-line)] bg-[var(--color-ivory)] p-5 transition hover:border-[var(--color-line-strong)]"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-base font-bold text-[var(--color-ink)]">
                        『{book.title}』
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                        {book.author || '저자 미상'}
                        {book.publisher ? ` · ${book.publisher}` : ''} ·{' '}
                        <span className="font-semibold text-[var(--color-ink)]">
                          {review.recommendedGrades}
                        </span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleSelect(book.id)}
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition ${
                        isSelected
                          ? 'border-[var(--color-emerald)] bg-[var(--color-emerald-soft)] text-[var(--color-emerald)]'
                          : 'border-[var(--color-line-strong)] bg-[var(--color-paper)] text-[var(--color-ink-muted)] hover:border-[var(--color-emerald)]'
                      }`}
                    >
                      <BookMarked className="h-3 w-3" aria-hidden="true" />
                      {isSelected ? '선정됨' : '선정 추가'}
                    </button>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-[var(--color-ink)]">
                    {review.summary}
                  </p>

                  {review.curriculumLinks.length > 0 && (
                    <div className="mt-3.5 space-y-2">
                      {review.curriculumLinks.map((link, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] px-3 py-2 text-xs"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-[var(--color-emerald-soft)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--color-emerald)]">
                              {link.subject}
                            </span>
                            <span className="font-semibold text-[var(--color-ink)]">
                              {link.gradeUnit}
                            </span>
                          </div>
                          {link.connectionNote && (
                            <p className="mt-1 text-[11px] leading-relaxed text-[var(--color-ink-muted)]">
                              {link.connectionNote}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {review.sourceCitations.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-[var(--color-line)] pt-3">
                    {review.sourceCitations.map((cite, idx) => (
                      <a
                        key={idx}
                        href={cite.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-emerald)] hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        {cite.title}
                      </a>
                    ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

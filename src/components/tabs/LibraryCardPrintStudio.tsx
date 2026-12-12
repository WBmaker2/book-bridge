import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Grid2x2,
  ImagePlus,
  LayoutGrid,
  Palette,
  Printer,
  QrCode,
  Rows2,
  Scissors,
  Sparkles,
  X,
} from 'lucide-react';
import { resolveBookKdc } from '../../services/kdc/kdcClassifier';
import {
  generateQrSvgString,
  resolveCardQrUrl,
  type CardQrMode,
} from '../../services/qr/qrCodeGenerator';
import type { BookInputRow, BookReviewResult } from '../../types/bookBridge';

export type CardLayoutPreset = 'GRID_2X2' | 'GRID_1X2' | 'GRID_2X3';
export type CardThemePreset = 'FOREST' | 'TERRACOTTA' | 'NAVY' | 'MONO';

export interface CuratedCardEntry {
  book: BookInputRow;
  review: BookReviewResult;
}

interface LibraryCardPrintStudioProps {
  entries: CuratedCardEntry[];
  cardQuotes: Record<string, string>;
  cardCovers: Record<string, string>;
  onChangeQuote: (bookId: string, quote: string) => void;
  onChangeCover: (bookId: string, coverUrl: string) => void;
  subjectLabel: string;
}

const LAYOUT_META: Record<
  CardLayoutPreset,
  { label: string; perPage: number; desc: string; gridClass: string }
> = {
  GRID_2X2: {
    label: 'A4 4분할 POP (2×2)',
    perPage: 4,
    desc: '도서관 서가 앞 · 학급 게시판 표준',
    gridClass: 'card-grid-2x2',
  },
  GRID_1X2: {
    label: 'A4 2분할 포스터 (1×2)',
    perPage: 2,
    desc: '이달의 신간 코너 · 복도 대형 게시',
    gridClass: 'card-grid-1x2',
  },
  GRID_2X3: {
    label: 'A4 6분할 미니표 (2×3)',
    perPage: 6,
    desc: '책 표지 띠지 · 서가 꽂이 추천 태그',
    gridClass: 'card-grid-2x3',
  },
};

const THEME_STYLES: Record<
  CardThemePreset,
  {
    label: string;
    swatch: string;
    cardBorder: string;
    headerBg: string;
    headerText: string;
    accentText: string;
    pillBg: string;
    pillText: string;
    quoteBg: string;
    quoteBorder: string;
    qrColor: string;
  }
> = {
  FOREST: {
    label: '도서관 포레스트',
    swatch: '#1B5E4B',
    cardBorder: 'border-[#1B5E4B]/35',
    headerBg: 'bg-[#1B5E4B]',
    headerText: 'text-white',
    accentText: 'text-[#1B5E4B]',
    pillBg: 'bg-[#E8F3EE]',
    pillText: 'text-[#1B5E4B]',
    quoteBg: 'bg-[#F5FAF7]',
    quoteBorder: 'border-[#B8D8CA]',
    qrColor: '#1B5E4B',
  },
  TERRACOTTA: {
    label: '따뜻한 서재',
    swatch: '#9A3412',
    cardBorder: 'border-[#B45309]/35',
    headerBg: 'bg-[#9A3412]',
    headerText: 'text-white',
    accentText: 'text-[#9A3412]',
    pillBg: 'bg-[#FEF3C7]',
    pillText: 'text-[#92400E]',
    quoteBg: 'bg-[#FFFBF2]',
    quoteBorder: 'border-[#F3D5A5]',
    qrColor: '#7C2D12',
  },
  NAVY: {
    label: '맑은 탐구 블루',
    swatch: '#1E40AF',
    cardBorder: 'border-[#1E40AF]/35',
    headerBg: 'bg-[#1E40AF]',
    headerText: 'text-white',
    accentText: 'text-[#1E40AF]',
    pillBg: 'bg-[#EFF6FF]',
    pillText: 'text-[#1E40AF]',
    quoteBg: 'bg-[#F5F8FF]',
    quoteBorder: 'border-[#BFDBFE]',
    qrColor: '#1E3A8A',
  },
  MONO: {
    label: '잉크 절약 흑백',
    swatch: '#1F2937',
    cardBorder: 'border-[#1F2937]',
    headerBg: 'bg-white border-b-2 border-[#1F2937]',
    headerText: 'text-[#111827]',
    accentText: 'text-[#111827]',
    pillBg: 'bg-white border border-[#374151]',
    pillText: 'text-[#111827]',
    quoteBg: 'bg-white',
    quoteBorder: 'border-[#4B5563]',
    qrColor: '#111827',
  },
};

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export function LibraryCardPrintStudio({
  entries,
  cardQuotes,
  cardCovers,
  onChangeQuote,
  onChangeCover,
  subjectLabel,
}: LibraryCardPrintStudioProps) {
  const [layout, setLayout] = useState<CardLayoutPreset>('GRID_2X2');
  const [theme, setTheme] = useState<CardThemePreset>('FOREST');
  const [bannerLabel, setBannerLabel] = useState<string>('우리 학교 도서관 · 신간 교과 연계 추천 도서');
  const [showGradeBadge, setShowGradeBadge] = useState(true);
  const [showKdcBadge, setShowKdcBadge] = useState(true);
  const [showCoverImage, setShowCoverImage] = useState(true);
  const [showCurriculum, setShowCurriculum] = useState(true);
  const [showQuote, setShowQuote] = useState(true);
  const [showCutLines, setShowCutLines] = useState(true);
  const [showQrCode, setShowQrCode] = useState(true);
  const [qrMode, setQrMode] = useState<CardQrMode>('BOOK_SOURCE');
  const [customQrUrl, setCustomQrUrl] = useState('');
  const [qrSvgMap, setQrSvgMap] = useState<Record<string, { svg: string; caption: string; url: string }>>({});

  const handleUploadCoverFile = (bookId: string, file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChangeCover(bookId, reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const meta = LAYOUT_META[layout];
  const palette = THEME_STYLES[theme];

  const pages = useMemo(() => chunkArray(entries, meta.perPage), [entries, meta.perPage]);

  // 도서별 인라인 SVG QR 코드 생성 (외부 네트워크 호출 없음)
  useEffect(() => {
    if (!showQrCode) return;
    let cancelled = false;

    (async () => {
      const next: Record<string, { svg: string; caption: string; url: string }> = {};
      for (const { book, review } of entries) {
        const resolved = resolveCardQrUrl(book, review, qrMode, customQrUrl);
        try {
          const svg = await generateQrSvgString(resolved.url, palette.qrColor);
          next[book.id] = { svg, caption: resolved.caption, url: resolved.url };
        } catch {
          // ignore QR generation failure
        }
      }
      if (!cancelled) {
        setQrSvgMap(next);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [entries, showQrCode, qrMode, customQrUrl, palette.qrColor]);

  const getDefaultQuote = (review: BookReviewResult): string => {
    if (review.reviewReason && review.reviewReason.trim().length > 0) {
      return review.reviewReason.trim();
    }
    if (review.curriculumLinks[0]?.connectionNote) {
      return review.curriculumLinks[0].connectionNote;
    }
    return '새 학기 수업과 함께 읽으면 생각이 한 뼘 자라는 추천 신간입니다.';
  };

  if (entries.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[var(--color-line-strong)] bg-[var(--color-ivory)] px-6 py-14 text-center">
        <BookOpen className="mx-auto h-9 w-9 text-[var(--color-emerald)]/60" aria-hidden="true" />
        <p className="mt-3 text-sm font-bold text-[var(--color-ink)]">
          인쇄할 추천 도서가 없습니다
        </p>
        <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
          상단 교과·학년 필터를 조정하거나 [선정 체크된 도서만 보기]를 해제해 주세요.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 카드 인쇄 설정 툴바 (인쇄 시 숨김) */}
      <div className="no-print space-y-4 rounded-2xl border border-[var(--color-line)] bg-[var(--color-ivory)] p-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-3">
            {/* 레이아웃 선택 */}
            <div>
              <span className="block text-[11px] font-semibold text-[var(--color-ink-muted)]">
                A4 카드 분할 레이아웃
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(Object.keys(LAYOUT_META) as CardLayoutPreset[]).map((preset) => {
                  const active = layout === preset;
                  const Icon =
                    preset === 'GRID_2X2' ? Grid2x2 : preset === 'GRID_1X2' ? Rows2 : LayoutGrid;
                  return (
                    <button
                      key={preset}
                      type="button"
                      title={LAYOUT_META[preset].desc}
                      onClick={() => setLayout(preset)}
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'border-[var(--color-emerald)] bg-[var(--color-emerald)] text-white'
                          : 'border-[var(--color-line-strong)] bg-[var(--color-paper)] text-[var(--color-ink)] hover:border-[var(--color-emerald)]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      {LAYOUT_META[preset].label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 색상 테마 선택 */}
            <div>
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--color-ink-muted)]">
                <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                게시판 카드 컬러 테마
              </span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(Object.keys(THEME_STYLES) as CardThemePreset[]).map((key) => {
                  const active = theme === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTheme(key)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                        active
                          ? 'border-[var(--color-emerald)] bg-[var(--color-emerald-soft)] text-[var(--color-emerald)]'
                          : 'border-[var(--color-line-strong)] bg-[var(--color-paper)] text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]'
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full border border-black/15"
                        style={{ backgroundColor: THEME_STYLES[key].swatch }}
                        aria-hidden="true"
                      />
                      {THEME_STYLES[key].label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 우측 인쇄 실행 영역 */}
          <div className="flex flex-col items-end gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-emerald)] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[var(--color-emerald-dark)]"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              도서 소개 카드 A4 인쇄 / PDF 저장
            </button>
            <p className="font-mono text-[11px] text-[var(--color-ink-muted)] tabular-nums">
              {subjectLabel} · 총 {entries.length}권 (A4 {pages.length}쪽 출력)
            </p>
          </div>
        </div>

        {/* 상단 문구 & 표시 옵션 */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-line)] pt-3">
          <div className="flex min-w-[260px] flex-1 items-center gap-2">
            <label
              htmlFor="card-banner-input"
              className="shrink-0 text-xs font-semibold text-[var(--color-ink-muted)]"
            >
              카드 상단 문구:
            </label>
            <input
              id="card-banner-input"
              type="text"
              value={bannerLabel}
              onChange={(e) => setBannerLabel(e.target.value)}
              className="w-full max-w-md rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-paper)] px-2.5 py-1 text-xs text-[var(--color-ink)] focus:border-[var(--color-emerald)] focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--color-ink-muted)]">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showGradeBadge}
                onChange={(e) => setShowGradeBadge(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[var(--color-emerald)]"
              />
              권장 학년
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showKdcBadge}
                onChange={(e) => setShowKdcBadge(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[var(--color-emerald)]"
              />
              KDC 분류
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showCoverImage}
                onChange={(e) => setShowCoverImage(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[var(--color-emerald)]"
              />
              책 표지
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showCurriculum}
                onChange={(e) => setShowCurriculum(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[var(--color-emerald)]"
              />
              교과 단원
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showQuote}
                onChange={(e) => setShowQuote(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[var(--color-emerald)]"
              />
              추천사
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showQrCode}
                onChange={(e) => setShowQrCode(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[var(--color-emerald)]"
              />
              <QrCode className="h-3 w-3" aria-hidden="true" />
              QR 코드
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showCutLines}
                onChange={(e) => setShowCutLines(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[var(--color-emerald)]"
              />
              <Scissors className="h-3 w-3" aria-hidden="true" />
              절취선
            </label>
          </div>
        </div>

        {/* QR 연결 방식 설정 */}
        {showQrCode && (
          <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] px-3.5 py-2.5 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-ink)]">
              <QrCode className="h-3.5 w-3.5 text-[var(--color-emerald)]" aria-hidden="true" />
              QR 연결 대상:
            </span>
            <div className="inline-flex rounded-lg border border-[var(--color-line-strong)] bg-[var(--color-ivory)] p-0.5">
              <button
                type="button"
                onClick={() => setQrMode('BOOK_SOURCE')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  qrMode === 'BOOK_SOURCE'
                    ? 'bg-[var(--color-emerald)] text-white'
                    : 'text-[var(--color-ink-muted)]'
                }`}
              >
                도서 출처·국립중앙도서관 검색
              </button>
              <button
                type="button"
                onClick={() => setQrMode('CUSTOM_URL')}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  qrMode === 'CUSTOM_URL'
                    ? 'bg-[var(--color-emerald)] text-white'
                    : 'text-[var(--color-ink-muted)]'
                }`}
              >
                학급 독서록 공통 URL
              </button>
            </div>
            {qrMode === 'CUSTOM_URL' && (
              <input
                type="url"
                value={customQrUrl}
                onChange={(e) => setCustomQrUrl(e.target.value)}
                placeholder="https://padlet.com/... 또는 구글 폼 독서록 주소"
                aria-label="학급 독서록 공통 QR URL"
                className="min-w-[240px] flex-1 rounded-lg border border-[var(--color-line-strong)] bg-white px-2.5 py-1 text-xs text-[var(--color-ink)] placeholder:text-[#8E9690] focus:border-[var(--color-emerald)]"
              />
            )}
          </div>
        )}
      </div>

      {/* A4 도서 소개 카드 미리보기 & 인쇄 영역 */}
      <div className="print-only-container space-y-6">
        {pages.map((pageItems, pageIdx) => (
          <div key={pageIdx} className="a4-card-page mx-auto">
            <div className="no-print mb-2 flex items-center justify-between text-[11px] font-medium text-[var(--color-ink-muted)]">
              <span>
                A4 미리보기 — {pageIdx + 1} / {pages.length}쪽 ({meta.label})
              </span>
              <span>카드 안의 한 줄 추천사를 클릭해 바로 수정할 수 있습니다.</span>
            </div>

            <div className={`a4-card-sheet ${meta.gridClass} ${showCutLines ? 'with-cut-lines' : ''}`}>
              {pageItems.map(({ book, review }) => {
                const quoteValue =
                  cardQuotes[book.id] !== undefined
                    ? cardQuotes[book.id]
                    : getDefaultQuote(review);
                const kdc = resolveBookKdc(book, review);
                const qrData = qrSvgMap[book.id];
                const isCompact = layout === 'GRID_2X3';
                const isPoster = layout === 'GRID_1X2';

                return (
                  <article
                    key={book.id}
                    className={`library-showcase-card flex flex-col justify-between overflow-hidden rounded-xl border-2 bg-white ${palette.cardBorder}`}
                  >
                    {/* 상단 리본 헤더 */}
                    <div>
                      <div
                        className={`flex items-center justify-between gap-2 px-3.5 py-2 ${palette.headerBg} ${palette.headerText}`}
                      >
                        <span className="truncate text-[11px] font-bold tracking-tight">
                          {bannerLabel || '추천 신간 도서'}
                        </span>
                        <div className="flex shrink-0 items-center gap-1">
                          {showKdcBadge && (
                            <span
                              className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                                theme === 'MONO'
                                  ? 'border border-[#1F2937] bg-white text-[#111827]'
                                  : 'bg-black/15 text-white'
                              }`}
                            >
                              {kdc.shortLabel}
                            </span>
                          )}
                          {showGradeBadge && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                theme === 'MONO'
                                  ? 'border border-[#1F2937] bg-white text-[#111827]'
                                  : 'bg-white/20 text-white'
                              }`}
                            >
                              {review.recommendedGrades}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* 도서명 & 서지 정보 (+ 선택적 책 표지 이미지) */}
                      <div
                        className={
                          isCompact
                            ? 'space-y-1.5 p-3'
                            : isPoster
                              ? 'space-y-3 p-5'
                              : 'space-y-2.5 p-4'
                        }
                      >
                        <div className="flex items-start gap-3">
                          {showCoverImage && (
                            <div className="shrink-0">
                              {cardCovers[book.id] || review.coverImageUrl ? (
                                <div className="relative">
                                  <img
                                    src={cardCovers[book.id] || review.coverImageUrl}
                                    alt={`${book.title} 표지`}
                                    className={`rounded-md border border-[#D6D0C4] object-cover shadow-xs ${
                                      isPoster ? 'h-24 w-17' : isCompact ? 'h-16 w-11' : 'h-20 w-14'
                                    }`}
                                  />
                                  {cardCovers[book.id] && (
                                    <button
                                      type="button"
                                      onClick={() => onChangeCover(book.id, '')}
                                      aria-label={`${book.title} 표지 삭제`}
                                      className="no-print absolute -right-1.5 -top-1.5 rounded-full bg-[#1F2421] p-0.5 text-white shadow hover:bg-[var(--color-rose)]"
                                    >
                                      <X className="h-2.5 w-2.5" aria-hidden="true" />
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <label
                                  title="책 표지 이미지 첨부 (인쇄 시 미첨부 슬롯은 자동 숨김)"
                                  className={`no-print flex cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-[#C9C1B2] bg-[var(--color-paper)] text-[9px] font-semibold text-[var(--color-ink-muted)] transition hover:border-[var(--color-emerald)] hover:text-[var(--color-emerald)] ${
                                    isPoster ? 'h-24 w-17' : isCompact ? 'h-14 w-11' : 'h-18 w-14'
                                  }`}
                                >
                                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span className="mt-0.5">표지</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="sr-only"
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      if (f) handleUploadCoverFile(book.id, f);
                                      e.target.value = '';
                                    }}
                                  />
                                </label>
                              )}
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <h3
                              className={`font-serif font-bold leading-snug text-[#1F2421] ${
                                isPoster ? 'text-xl' : isCompact ? 'text-sm' : 'text-base'
                              }`}
                            >
                              『{book.title}』
                            </h3>
                            <p
                              className={`mt-0.5 text-[#545B56] ${
                                isPoster ? 'text-xs' : 'text-[11px]'
                              }`}
                            >
                              {book.author || '저자 미상'} 지음
                              {book.publisher ? ` · ${book.publisher}` : ''}
                              {book.isbn && !isCompact ? ` · ISBN ${book.isbn}` : ''}
                            </p>
                          </div>
                        </div>

                        {/* 핵심 줄거리 */}
                        <p
                          className={`leading-relaxed text-[#2A302C] ${
                            isPoster
                              ? 'text-sm'
                              : isCompact
                                ? 'line-clamp-3 text-[11px]'
                                : 'line-clamp-3 text-xs'
                          }`}
                        >
                          {review.summary}
                        </p>

                        {/* 2022 개정 교육과정 교과 단원 태그 */}
                        {showCurriculum && review.curriculumLinks.length > 0 && (
                          <div className="space-y-1">
                            {review.curriculumLinks
                              .slice(0, isCompact ? 1 : 2)
                              .map((link, idx) => (
                                <div
                                  key={idx}
                                  className={`rounded-lg px-2.5 py-1.5 ${palette.pillBg}`}
                                >
                                  <span className={`text-[11px] font-bold ${palette.pillText}`}>
                                    [{link.subject}]
                                  </span>{' '}
                                  <span className="text-[11px] font-semibold text-[#1F2421]">
                                    {link.gradeUnit}
                                  </span>
                                  {isPoster && link.connectionNote && (
                                    <p className="mt-0.5 text-[11px] text-[#545B56]">
                                      {link.connectionNote}
                                    </p>
                                  )}
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* 하단 추천사 + QR 코드 바 */}
                    {(showQuote || (showQrCode && qrData)) && (
                      <div
                        className={`flex items-end gap-2.5 ${
                          isPoster ? 'px-5 pb-4' : 'px-3 pb-3'
                        }`}
                      >
                        {showQuote && (
                          <div
                            className={`min-w-0 flex-1 rounded-lg border px-2.5 py-2 ${palette.quoteBg} ${palette.quoteBorder}`}
                          >
                            <div className="flex items-center gap-1 text-[10px] font-bold tracking-wide">
                              <Sparkles
                                className={`h-3 w-3 shrink-0 ${palette.accentText}`}
                                aria-hidden="true"
                              />
                              <span className={palette.accentText}>사서·담임 추천 포인트</span>
                            </div>
                            <textarea
                              rows={2}
                              value={quoteValue}
                              onChange={(e) => onChangeQuote(book.id, e.target.value)}
                              aria-label={`${book.title} 추천사`}
                              className={`mt-1 w-full resize-none bg-transparent leading-snug text-[#1F2421] focus:bg-white focus:outline-none ${
                                isPoster ? 'text-xs' : 'text-[11px]'
                              }`}
                            />
                          </div>
                        )}

                        {showQrCode && qrData && (
                          <div
                            title={qrData.url}
                            className="flex shrink-0 flex-col items-center rounded-lg border border-[#D6D0C4] bg-white p-1.5 text-center"
                          >
                            <div
                              className={isCompact ? 'h-12 w-12' : isPoster ? 'h-16 w-16' : 'h-14 w-14'}
                              aria-label={`${book.title} QR 코드 (${qrData.caption})`}
                              dangerouslySetInnerHTML={{ __html: qrData.svg }}
                            />
                            <span className="mt-0.5 max-w-[68px] truncate text-[9px] font-semibold text-[#545B56]">
                              {qrData.caption}
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

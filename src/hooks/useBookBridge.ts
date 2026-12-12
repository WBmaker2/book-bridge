import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  SAMPLE_DEMO_REVIEWS,
  SAMPLE_OWNED_CSV,
  SAMPLE_WISHLIST_CSV,
} from '../data/sampleBooks';
import {
  parseBookCsvFile,
  parseBookMatrix,
  parseBookTableText,
  parseOwnedBooksFile,
  parseOwnedBooksText,
  type ParsedBookCandidate,
  type SourceFileFormat,
} from '../services/csv/bookCsvParser';
import type { ExcelSheetData } from '../services/csv/bookExcelParser';
import {
  DEFAULT_BUDGET_SETTINGS,
  calculateCommitteeBudget,
  clampCopyQuantity,
} from '../services/committee/budgetCalculator';
import {
  buildBookCacheKey,
  deduplicateBooks,
  normalizeIsbn,
  type DeduplicationStats,
} from '../services/csv/bookDeduplicator';
import { downloadReviewCommitteeCsv } from '../services/csv/reviewCsvExporter';
import { enrichBatchWithPublicCatalog } from '../services/catalog/publicCatalogClient';
import { runBookReviewBatchQueue } from '../services/gemini/bookBatchQueue';
import { formatGeminiError, runStage1BatchReview } from '../services/gemini/geminiClient';
import {
  buildOfflineFallbackOneBookPackage,
  generateOneBookPackage,
} from '../services/gemini/oneBookGenerator';
import {
  buildOfflineFallbackWorksheet,
  generateReadingWorksheet,
} from '../services/gemini/worksheetGenerator';
import {
  buildBatchWorksheetsZip,
  triggerBinaryDownload,
} from '../services/hwpx/readingWorksheetHwpxBuilder';
import { getKdcMeta } from '../services/kdc/kdcClassifier';
import { bookCacheDb } from '../services/storage/bookCacheDb';
import {
  downloadSessionBundleJson,
  parseSessionBundle,
} from '../services/storage/sessionJsonCodec';
import type {
  BatchProgressState,
  BilingualLanguage,
  BookInputRow,
  BookReviewResult,
  BudgetSettings,
  CommitteeDecision,
  OneBookPackage,
  OwnedBookRow,
  ReadingWorksheet,
  ReviewConfig,
  SemesterArchiveRecord,
  TargetGradeGroup,
  WorksheetStyle,
} from '../types/bookBridge';

const API_KEY_STORAGE = 'book_bridge_gemini_api_key';
const D4L_KEY_STORAGE = 'book_bridge_d4l_auth_key';

const DEFAULT_CONFIG: ReviewConfig = {
  schoolLevel: '초등',
  targetGrades: ['초등 중(3~4)', '초등 고(5~6)'],
  batchSize: 10,
};

const INITIAL_PROGRESS: BatchProgressState = {
  status: 'IDLE',
  totalBooks: 0,
  completedBooks: 0,
  cachedHits: 0,
  totalBatches: 0,
  completedBatches: 0,
  currentBatchLabel: '검토 대기 중',
  estimatedSearchCalls: 0,
  rateLimitFallbackActive: false,
};

export interface ToastNotice {
  id: number;
  kind: 'info' | 'success' | 'warning' | 'error';
  message: string;
}

export function useBookBridge() {
  const [apiKey, setApiKeyState] = useState<string>(() => {
    try {
      return localStorage.getItem(API_KEY_STORAGE) ?? '';
    } catch {
      return '';
    }
  });
  const [data4LibraryKey, setData4LibraryKeyState] = useState<string>(() => {
    try {
      return localStorage.getItem(D4L_KEY_STORAGE) ?? '';
    } catch {
      return '';
    }
  });

  const [config, setConfig] = useState<ReviewConfig>(DEFAULT_CONFIG);
  const [rawCandidates, setRawCandidates] = useState<ParsedBookCandidate[]>([]);
  const [ownedBooks, setOwnedBooks] = useState<OwnedBookRow[]>([]);
  const [books, setBooks] = useState<BookInputRow[]>([]);
  const [dedupStats, setDedupStats] = useState<DeduplicationStats>({
    total: 0,
    unique: 0,
    inListDuplicates: 0,
    ownedDuplicates: 0,
  });
  const [importWarnings, setImportWarnings] = useState<string[]>([]);
  const [detectedEncoding, setDetectedEncoding] = useState<SourceFileFormat | null>(null);
  const [excelSheets, setExcelSheets] = useState<ExcelSheetData[]>([]);
  const [activeExcelSheet, setActiveExcelSheet] = useState<string | null>(null);

  const [reviews, setReviews] = useState<Record<string, BookReviewResult>>({});
  const [decisions, setDecisions] = useState<Record<string, CommitteeDecision>>({});
  const [worksheets, setWorksheets] = useState<Record<string, ReadingWorksheet>>({});
  const [oneBookPackages, setOneBookPackages] = useState<Record<string, OneBookPackage>>({});
  const [cardQuotes, setCardQuotes] = useState<Record<string, string>>({});
  const [cardCovers, setCardCovers] = useState<Record<string, string>>({});
  const [budgetSettings, setBudgetSettings] = useState<BudgetSettings>(DEFAULT_BUDGET_SETTINGS);
  const [semesterArchives, setSemesterArchives] = useState<SemesterArchiveRecord[]>([]);
  const [batchProgress, setBatchProgress] = useState<BatchProgressState>(INITIAL_PROGRESS);
  const [sessionSearchCalls, setSessionSearchCalls] = useState<number>(0);
  const [cacheCount, setCacheCount] = useState<number>(0);
  const [generatingWorksheetIds, setGeneratingWorksheetIds] = useState<string[]>([]);
  const [generatingOneBookIds, setGeneratingOneBookIds] = useState<string[]>([]);
  const [reverifyingBookIds, setReverifyingBookIds] = useState<string[]>([]);
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, kind: ToastNotice['kind'] = 'info') => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), kind, message });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 4200);
  }, []);

  const refreshCacheCount = useCallback(async () => {
    const count = await bookCacheDb.getCacheCount();
    setCacheCount(count);
  }, []);

  // 앱 시작 시 IndexedDB 세션 체크포인트 복원
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [session, count, archives] = await Promise.all([
          bookCacheDb.loadSession(),
          bookCacheDb.getCacheCount(),
          bookCacheDb.listSemesterArchives ? bookCacheDb.listSemesterArchives() : Promise.resolve([]),
        ]);
        if (cancelled) return;
        setCacheCount(count);
        setSemesterArchives(archives);
        if (session && session.books.length > 0) {
          setConfig(session.config);
          setOwnedBooks(session.ownedBooks);
          setBooks(session.books);
          setRawCandidates(
            session.books.map((b) => ({
              id: b.id,
              title: b.title,
              author: b.author,
              publisher: b.publisher,
              isbn: b.isbn,
              price: b.price,
            })),
          );
          const unique = session.books.filter((b) => b.duplicateStatus === 'UNIQUE').length;
          const inListDuplicates = session.books.filter(
            (b) => b.duplicateStatus === 'IN_LIST_DUP',
          ).length;
          const ownedDuplicates = session.books.filter(
            (b) => b.duplicateStatus === 'OWNED_DUP',
          ).length;
          setDedupStats({
            total: session.books.length,
            unique,
            inListDuplicates,
            ownedDuplicates,
          });
          setReviews(session.reviews ?? {});
          setDecisions(session.decisions ?? {});
          setWorksheets(session.worksheets ?? {});
          setOneBookPackages(session.oneBookPackages ?? {});
          setCardQuotes(session.cardQuotes ?? {});
          setCardCovers(session.cardCovers ?? {});
          if (session.budgetSettings) {
            setBudgetSettings({ ...DEFAULT_BUDGET_SETTINGS, ...session.budgetSettings });
          }
          setSessionSearchCalls(session.sessionSearchCalls ?? 0);
        }
      } finally {
        if (!cancelled) setHydrated(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // 워크스페이스 변경 시 IndexedDB 체크포인트 자동 저장
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      void bookCacheDb.saveSession({
        config,
        books,
        ownedBooks,
        reviews,
        decisions,
        worksheets,
        oneBookPackages,
        cardQuotes,
        cardCovers,
        budgetSettings,
        sessionSearchCalls,
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [
    hydrated,
    config,
    books,
    ownedBooks,
    reviews,
    decisions,
    worksheets,
    oneBookPackages,
    cardQuotes,
    cardCovers,
    budgetSettings,
    sessionSearchCalls,
  ]);

  const setData4LibraryKey = useCallback(
    (nextKey: string) => {
      const cleaned = nextKey.trim();
      setData4LibraryKeyState(cleaned);
      try {
        if (cleaned) {
          localStorage.setItem(D4L_KEY_STORAGE, cleaned);
        } else {
          localStorage.removeItem(D4L_KEY_STORAGE);
        }
      } catch {
        // ignore
      }
      showToast(
        cleaned
          ? '도서관 정보나루 API 인증키가 저장되었습니다 (ISBN 실제 KDC·표지 자동 연동).'
          : '도서관 정보나루 인증키를 해제했습니다.',
        'info',
      );
    },
    [showToast],
  );

  const setApiKey = useCallback(
    (nextKey: string) => {
      const cleaned = nextKey.trim();
      setApiKeyState(cleaned);
      try {
        if (cleaned) {
          localStorage.setItem(API_KEY_STORAGE, cleaned);
        } else {
          localStorage.removeItem(API_KEY_STORAGE);
        }
      } catch {
        // ignore storage quota errors
      }
      showToast(
        cleaned ? 'Google AI Studio API 키가 저장되었습니다.' : '저장된 API 키를 삭제했습니다.',
        cleaned ? 'success' : 'info',
      );
    },
    [showToast],
  );

  const applyDeduplication = useCallback(
    (candidates: ParsedBookCandidate[], nextOwned: OwnedBookRow[]) => {
      const result = deduplicateBooks(candidates, nextOwned);
      setBooks(result.books);
      setDedupStats(result.stats);
      return result;
    },
    [],
  );

  const importBooksFromFile = useCallback(
    async (file: File) => {
      try {
        const parsed = await parseBookCsvFile(file);
        setDetectedEncoding(parsed.detectedEncoding);
        setImportWarnings(parsed.warnings);
        setExcelSheets(parsed.excelSheets ?? []);
        setActiveExcelSheet(parsed.activeSheetName ?? null);
        setRawCandidates(parsed.rows);
        const result = applyDeduplication(parsed.rows, ownedBooks);
        setReviews({});
        setDecisions({});
        setWorksheets({});
        setCardQuotes({});
        setBatchProgress(INITIAL_PROGRESS);
        const sheetNote =
          parsed.excelSheets && parsed.excelSheets.length > 1
            ? ` · 시트 '${parsed.activeSheetName}' (${parsed.excelSheets.length}개 중 1번째)`
            : '';
        showToast(
          `${file.name} (${parsed.detectedEncoding}${sheetNote})에서 ${result.stats.total}권을 불러왔습니다. (신규 검토 ${result.stats.unique}권)`,
          'success',
        );
      } catch (err) {
        showToast(`파일 읽기 실패: ${err instanceof Error ? err.message : String(err)}`, 'error');
      }
    },
    [applyDeduplication, ownedBooks, showToast],
  );

  const selectExcelSheet = useCallback(
    (sheetName: string) => {
      const target = excelSheets.find((s) => s.name === sheetName);
      if (!target) return;
      const parsed = parseBookMatrix(target.matrix);
      setActiveExcelSheet(sheetName);
      setImportWarnings(parsed.warnings);
      setRawCandidates(parsed.rows);
      const result = applyDeduplication(parsed.rows, ownedBooks);
      setReviews({});
      setDecisions({});
      setWorksheets({});
      setCardQuotes({});
      setBatchProgress(INITIAL_PROGRESS);
      showToast(
        `시트 '${sheetName}'에서 ${result.stats.total}권을 불러왔습니다. (신규 검토 ${result.stats.unique}권)`,
        'success',
      );
    },
    [applyDeduplication, excelSheets, ownedBooks, showToast],
  );

  const importBooksFromText = useCallback(
    (rawText: string) => {
      const parsed = parseBookTableText(rawText);
      setDetectedEncoding('UTF-8');
      setImportWarnings(parsed.warnings);
      setExcelSheets([]);
      setActiveExcelSheet(null);
      setRawCandidates(parsed.rows);
      const result = applyDeduplication(parsed.rows, ownedBooks);
      setReviews({});
      setDecisions({});
      setWorksheets({});
      setCardQuotes({});
      setBatchProgress(INITIAL_PROGRESS);
      if (result.stats.total > 0) {
        showToast(
          `붙여넣기 데이터에서 ${result.stats.total}권을 분석했습니다. (중복 제외 후 ${result.stats.unique}권)`,
          'success',
        );
      } else {
        showToast('도서 목록을 인식하지 못했습니다. 형식을 확인해 주세요.', 'warning');
      }
    },
    [applyDeduplication, ownedBooks, showToast],
  );

  const importOwnedBooksFromFile = useCallback(
    async (file: File) => {
      try {
        const parsed = await parseOwnedBooksFile(file);
        setOwnedBooks(parsed.ownedBooks);
        if (rawCandidates.length > 0) {
          const result = applyDeduplication(rawCandidates, parsed.ownedBooks);
          showToast(
            `기존 소장 도서 ${parsed.ownedBooks.length}권과 대조 완료 — 소장 중복 ${result.stats.ownedDuplicates}건을 자동 제외했습니다.`,
            'success',
          );
        } else {
          showToast(`기존 소장 도서 ${parsed.ownedBooks.length}권을 등록했습니다.`, 'success');
        }
      } catch (err) {
        showToast(
          `소장 도서 CSV 읽기 실패: ${err instanceof Error ? err.message : String(err)}`,
          'error',
        );
      }
    },
    [applyDeduplication, rawCandidates, showToast],
  );

  const importOwnedBooksFromText = useCallback(
    (rawText: string) => {
      const parsed = parseOwnedBooksText(rawText);
      setOwnedBooks(parsed);
      if (rawCandidates.length > 0) {
        const result = applyDeduplication(rawCandidates, parsed);
        showToast(
          `기존 소장 도서 ${parsed.length}권 대조 완료 (소장 중복 ${result.stats.ownedDuplicates}권 제외)`,
          'success',
        );
      }
    },
    [applyDeduplication, rawCandidates, showToast],
  );

  const clearOwnedBooks = useCallback(() => {
    setOwnedBooks([]);
    if (rawCandidates.length > 0) {
      applyDeduplication(rawCandidates, []);
    }
    showToast('기존 소장 도서 대조 목록을 초기화했습니다.', 'info');
  }, [applyDeduplication, rawCandidates, showToast]);

  const loadSampleDataset = useCallback(
    (includeDemoReviews = false) => {
      const parsedWish = parseBookTableText(SAMPLE_WISHLIST_CSV);
      const parsedOwned = parseOwnedBooksText(SAMPLE_OWNED_CSV);
      setDetectedEncoding('UTF-8');
      setImportWarnings([]);
      setRawCandidates(parsedWish.rows);
      setOwnedBooks(parsedOwned);
      const deduped = applyDeduplication(parsedWish.rows, parsedOwned);

      if (includeDemoReviews) {
        setReviews(SAMPLE_DEMO_REVIEWS);
        const initialDecisions: Record<string, CommitteeDecision> = {};
        for (const book of deduped.books) {
          const rev = SAMPLE_DEMO_REVIEWS[book.id];
          if (rev && rev.reviewFlag === 'OK') {
            initialDecisions[book.id] = { selected: true, memo: '' };
          }
        }
        setDecisions(initialDecisions);
        setWorksheets({});
        setBatchProgress({
          status: 'COMPLETED',
          totalBooks: deduped.stats.unique,
          completedBooks: deduped.stats.unique,
          cachedHits: 0,
          totalBatches: 1,
          completedBatches: 1,
          currentBatchLabel: '샘플 데모 검토 결과가 로드되었습니다 (API 호출 0회)',
          estimatedSearchCalls: 0,
          rateLimitFallbackActive: false,
        });
        showToast(
          '샘플 14권 + 소장 중복 2권 + 사전 검토 결과를 불러왔습니다. 바로 3개 탭과 .hwpx 생성을 체험해 보세요.',
          'success',
        );
      } else {
        setReviews({});
        setDecisions({});
        setWorksheets({});
        setBatchProgress(INITIAL_PROGRESS);
        showToast(
          `샘플 신간 ${deduped.stats.total}권 + 기존 소장 2권을 불러왔습니다. (중복 제외 후 검토 대상 ${deduped.stats.unique}권)`,
          'success',
        );
      }
    },
    [applyDeduplication, showToast],
  );

  const startBatchVerification = useCallback(async () => {
    const uniqueBooks = books.filter((b) => b.duplicateStatus === 'UNIQUE');
    if (uniqueBooks.length === 0) {
      showToast('먼저 신간 도서 목록을 업로드하거나 붙여넣어 주세요.', 'warning');
      return;
    }

    if (!apiKey.trim()) {
      showToast(
        '실시간 Google Search 검증을 위해 상단에서 Google AI Studio API 키를 입력해 주세요.',
        'warning',
      );
      return;
    }

    // 이미 검토된 도서는 건너뛰고 미검토 UNIQUE 도서만 이어서 처리
    const remainingBooks = uniqueBooks.filter((b) => !reviews[b.id]);
    const targetList = remainingBooks.length > 0 ? remainingBooks : uniqueBooks;

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const summary = await runBookReviewBatchQueue({
        books: targetList,
        config,
        apiKey,
        data4LibraryKey,
        signal: controller.signal,
        onProgress: (prog) => setBatchProgress(prog),
        onBookReviewsReady: (batchReviews, searchInc) => {
          setReviews((prev) => {
            const next = { ...prev };
            for (const r of batchReviews) {
              next[r.bookId] = r;
            }
            return next;
          });
          if (searchInc > 0) {
            setSessionSearchCalls((prev) => prev + searchInc);
          }
          // OK 도서 자동 예비 선택(아직 사용자가 결정하지 않은 경우만)
          setDecisions((prev) => {
            const next = { ...prev };
            for (const r of batchReviews) {
              if (!next[r.bookId] && r.reviewFlag === 'OK') {
                next[r.bookId] = { selected: true, memo: '' };
              }
            }
            return next;
          });
        },
      });

      await refreshCacheCount();
      if (!summary.aborted) {
        showToast(
          `도서 배치 검증 완료! (캐시 적중 ${summary.cachedHits}권 · Search ${summary.totalSearchCalls}회)`,
          'success',
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : formatGeminiError(err), 'error');
    } finally {
      abortControllerRef.current = null;
    }
  }, [apiKey, books, config, data4LibraryKey, refreshCacheCount, reviews, showToast]);

  const pauseBatchVerification = useCallback(() => {
    abortControllerRef.current?.abort();
    showToast('배치 검증을 일시 중지했습니다. 완료된 도서는 안전하게 저장되었습니다.', 'info');
  }, [showToast]);

  const toggleBookSelected = useCallback((bookId: string) => {
    setDecisions((prev) => {
      const current = prev[bookId] ?? { selected: false, memo: '' };
      return {
        ...prev,
        [bookId]: { ...current, selected: !current.selected },
      };
    });
  }, []);

  const setBookMemo = useCallback((bookId: string, memo: string) => {
    setDecisions((prev) => {
      const current = prev[bookId] ?? { selected: false, memo: '', quantity: 1 };
      return {
        ...prev,
        [bookId]: { ...current, memo },
      };
    });
  }, []);

  const setBookQuantity = useCallback((bookId: string, quantity: number) => {
    const safeQty = clampCopyQuantity(quantity);
    setDecisions((prev) => {
      const current = prev[bookId] ?? { selected: true, memo: '', quantity: 1 };
      return {
        ...prev,
        [bookId]: { ...current, quantity: safeQty },
      };
    });
  }, []);

  /**
   * 개별 도서 서지 정보 및 AI 검토 결과 인라인 수정
   */
  const updateBookAndReview = useCallback(
    (
      bookId: string,
      bookPatch: Partial<Pick<BookInputRow, 'title' | 'author' | 'publisher' | 'isbn' | 'price'>>,
      reviewPatch?: Partial<
        Pick<
          BookReviewResult,
          'summary' | 'recommendedGrades' | 'kdcCode' | 'reviewFlag' | 'reviewReason'
        >
      >,
    ) => {
      setBooks((prev) =>
        prev.map((b) => {
          if (b.id !== bookId) return b;
          const nextIsbn = bookPatch.isbn !== undefined ? bookPatch.isbn : b.isbn;
          return {
            ...b,
            ...bookPatch,
            isbn: nextIsbn,
            normalizedIsbn: normalizeIsbn(nextIsbn),
          };
        }),
      );

      if (reviewPatch) {
        setReviews((prev) => {
          const existing = prev[bookId];
          const nextKdcMeta = reviewPatch.kdcCode ? getKdcMeta(reviewPatch.kdcCode) : undefined;
          const base: BookReviewResult = existing ?? {
            bookId,
            verificationStatus: 'VERIFIED',
            summary: '',
            recommendedGrades: '초등 4~6학년',
            curriculumLinks: [],
            reviewFlag: 'OK',
            reviewReason: '',
            sourceCitations: [],
          };
          const updated: BookReviewResult = {
            ...base,
            ...reviewPatch,
            ...(nextKdcMeta ? { kdcCode: nextKdcMeta.code, kdcLabel: nextKdcMeta.shortLabel } : {}),
          };
          return { ...prev, [bookId]: updated };
        });
      }
      showToast('도서 및 검토 정보를 수정했습니다.', 'success');
    },
    [showToast],
  );

  /**
   * 개별 도서 1건만 캐시를 우회해 공공 서지 + Gemini Google Search로 단건 재검증
   */
  const reverifySingleBook = useCallback(
    async (bookId: string) => {
      const target = books.find((b) => b.id === bookId);
      if (!target) return;

      if (!apiKey.trim()) {
        showToast('단건 재검증을 위해 상단에서 Google AI Studio API 키를 연결해 주세요.', 'warning');
        return;
      }

      setReverifyingBookIds((prev) => (prev.includes(bookId) ? prev : [...prev, bookId]));
      try {
        const cacheKey = buildBookCacheKey(target);
        await bookCacheDb.deleteCachedReview?.(cacheKey);
        const catalogMap = await enrichBatchWithPublicCatalog([target], { data4LibraryKey });
        const result = await runStage1BatchReview(apiKey.trim(), [target], config, catalogMap);
        const fresh = result.reviews[0];
        if (fresh) {
          setReviews((prev) => ({ ...prev, [bookId]: fresh }));
          if (fresh.verificationStatus !== 'NOT_FOUND') {
            await bookCacheDb.setCachedReview(cacheKey, fresh);
          }
          setSessionSearchCalls((prev) => prev + result.searchQueryCount);
          await refreshCacheCount();
          showToast(`『${target.title}』 단건 재검증을 완료했습니다.`, 'success');
        }
      } catch (err) {
        showToast(formatGeminiError(err), 'error');
      } finally {
        setReverifyingBookIds((prev) => prev.filter((id) => id !== bookId));
      }
    },
    [apiKey, books, config, data4LibraryKey, refreshCacheCount, showToast],
  );

  const selectAllOkBooks = useCallback(() => {
    setDecisions((prev) => {
      const next = { ...prev };
      for (const b of books) {
        const rev = reviews[b.id];
        if (b.duplicateStatus === 'UNIQUE' && rev?.reviewFlag === 'OK') {
          next[b.id] = { selected: true, memo: next[b.id]?.memo ?? '' };
        }
      }
      return next;
    });
    showToast('선정 적합(OK) 도서를 모두 선택했습니다.', 'success');
  }, [books, reviews, showToast]);

  const clearAllSelections = useCallback(() => {
    setDecisions((prev) => {
      const next: Record<string, CommitteeDecision> = {};
      for (const [id, dec] of Object.entries(prev)) {
        next[id] = { ...dec, selected: false };
      }
      return next;
    });
  }, []);

  const generateWorksheetForBook = useCallback(
    async (
      bookId: string,
      targetGrade: TargetGradeGroup,
      activityStyle: WorksheetStyle,
      forceOfflineTemplate = false,
      bilingualLanguage: BilingualLanguage = 'NONE',
    ): Promise<ReadingWorksheet | null> => {
      const book = books.find((b) => b.id === bookId);
      if (!book) return null;

      setGeneratingWorksheetIds((prev) => (prev.includes(bookId) ? prev : [...prev, bookId]));
      try {
        const review = reviews[bookId];
        let created: ReadingWorksheet;

        if (!apiKey.trim() || forceOfflineTemplate) {
          created = buildOfflineFallbackWorksheet(
            book,
            review,
            targetGrade,
            activityStyle,
            bilingualLanguage,
          );
          showToast(
            apiKey.trim()
              ? `『${book.title}』 기본 템플릿 활동지를 생성했습니다.`
              : `API 키가 없어 『${book.title}』 체험용 맞춤 템플릿 활동지를 생성했습니다.`,
            'info',
          );
        } else {
          created = await generateReadingWorksheet(
            apiKey,
            book,
            review,
            targetGrade,
            activityStyle,
            bilingualLanguage,
          );
          showToast(`『${book.title}』 Gemini 맞춤 독후활동지가 생성되었습니다.`, 'success');
        }

        setWorksheets((prev) => ({ ...prev, [bookId]: created }));
        return created;
      } catch (err) {
        showToast(formatGeminiError(err), 'error');
        return null;
      } finally {
        setGeneratingWorksheetIds((prev) => prev.filter((id) => id !== bookId));
      }
    },
    [apiKey, books, reviews, showToast],
  );

  const generateWorksheetsForSelected = useCallback(
    async (
      targetGrade: TargetGradeGroup,
      activityStyle: WorksheetStyle,
      bilingualLanguage: BilingualLanguage = 'NONE',
    ) => {
      const selectedIds = books
        .filter((b) => decisions[b.id]?.selected && b.duplicateStatus === 'UNIQUE')
        .map((b) => b.id)
        .slice(0, 10);

      if (selectedIds.length === 0) {
        showToast('먼저 선정 검토 탭에서 활동지를 만들 도서를 체크해 주세요.', 'warning');
        return;
      }

      let createdCount = 0;
      for (const id of selectedIds) {
        const ws = await generateWorksheetForBook(
          id,
          targetGrade,
          activityStyle,
          false,
          bilingualLanguage,
        );
        if (ws) createdCount += 1;
      }

      if (createdCount > 0) {
        showToast(`선정 도서 ${createdCount}권의 독후활동지 생성을 완료했습니다.`, 'success');
      }
    },
    [books, decisions, generateWorksheetForBook, showToast],
  );

  const updateWorksheet = useCallback(
    (bookId: string, updater: (prev: ReadingWorksheet) => ReadingWorksheet) => {
      setWorksheets((prev) => {
        const existing = prev[bookId];
        if (!existing) return prev;
        return {
          ...prev,
          [bookId]: updater(existing),
        };
      });
    },
    [],
  );

  const generateOneBookForBook = useCallback(
    async (
      bookId: string,
      targetGrade: TargetGradeGroup,
      sessionCount: 4 | 6,
      bingoSize: 3 | 4,
      forceOffline = false,
    ): Promise<OneBookPackage | null> => {
      const book = books.find((b) => b.id === bookId);
      if (!book) return null;

      setGeneratingOneBookIds((prev) => (prev.includes(bookId) ? prev : [...prev, bookId]));
      try {
        const review = reviews[bookId];
        let created: OneBookPackage;

        if (!apiKey.trim() || forceOffline) {
          created = buildOfflineFallbackOneBookPackage(
            book,
            review,
            targetGrade,
            sessionCount,
            bingoSize,
          );
          showToast(
            `『${book.title}』 체험용 온책읽기 ${sessionCount}차시 · 퀴즈 · ${bingoSize}×${bingoSize} 빙고를 생성했습니다.`,
            'info',
          );
        } else {
          created = await generateOneBookPackage(
            apiKey,
            book,
            review,
            targetGrade,
            sessionCount,
            bingoSize,
          );
          showToast(
            `『${book.title}』 Gemini 온책읽기 ${sessionCount}차시 · 퀴즈 · 빙고 패키지를 생성했습니다.`,
            'success',
          );
        }

        setOneBookPackages((prev) => ({ ...prev, [bookId]: created }));
        return created;
      } catch (err) {
        showToast(formatGeminiError(err), 'error');
        return null;
      } finally {
        setGeneratingOneBookIds((prev) => prev.filter((id) => id !== bookId));
      }
    },
    [apiKey, books, reviews, showToast],
  );

  const updateOneBookPackage = useCallback(
    (bookId: string, updater: (prev: OneBookPackage) => OneBookPackage) => {
      setOneBookPackages((prev) => {
        const existing = prev[bookId];
        if (!existing) return prev;
        return {
          ...prev,
          [bookId]: updater(existing),
        };
      });
    },
    [],
  );

  const exportCommitteeCsv = useCallback(() => {
    if (books.length === 0) {
      showToast('내보낼 도서 목록이 없습니다.', 'warning');
      return;
    }
    downloadReviewCommitteeCsv(books, reviews, decisions, budgetSettings.discountRatePercent);
    showToast('도서선정위원회 검토표 CSV(UTF-8 BOM)를 다운로드했습니다.', 'success');
  }, [books, budgetSettings.discountRatePercent, decisions, reviews, showToast]);

  const exportBatchZip = useCallback(async () => {
    const readyItems = books
      .filter((b) => Boolean(worksheets[b.id]))
      .map((book) => ({
        book,
        review: reviews[book.id],
        worksheet: worksheets[book.id],
      }));

    const readyOneBooks = books
      .filter((b) => Boolean(oneBookPackages[b.id]))
      .map((book) => ({
        book,
        review: reviews[book.id],
        oneBook: oneBookPackages[book.id],
      }));

    if (readyItems.length === 0 && readyOneBooks.length === 0) {
      showToast(
        '일괄 ZIP으로 묶을 독후활동지나 온책읽기 패키지가 아직 없습니다. [맞춤 독후활동지 스튜디오]에서 1권 이상 생성해 주세요.',
        'warning',
      );
      return;
    }

    try {
      const zipOut = await buildBatchWorksheetsZip(
        readyItems,
        {
          books,
          reviews,
          decisions,
          budgetSettings,
        },
        readyOneBooks,
      );
      triggerBinaryDownload(zipOut);
      showToast(
        `활동지 ${readyItems.length}종 · 온책읽기 ${readyOneBooks.length}종 · 심의서 .hwpx 및 검토표 CSV가 포함된 일괄 ZIP을 다운로드했습니다.`,
        'success',
      );
    } catch (err) {
      showToast(`ZIP 패키지 생성 오류: ${err instanceof Error ? err.message : String(err)}`, 'error');
    }
  }, [books, budgetSettings, decisions, oneBookPackages, reviews, showToast, worksheets]);

  const clearReviewCache = useCallback(async () => {
    await bookCacheDb.clearReviewCache();
    await refreshCacheCount();
    showToast('IndexedDB 도서 검증 캐시를 비웠습니다.', 'info');
  }, [refreshCacheCount, showToast]);

  const setCardQuote = useCallback((bookId: string, quote: string) => {
    setCardQuotes((prev) => ({
      ...prev,
      [bookId]: quote,
    }));
  }, []);

  const setCardCover = useCallback((bookId: string, coverDataUrl: string) => {
    setCardCovers((prev) => {
      if (!coverDataUrl) {
        const next = { ...prev };
        delete next[bookId];
        return next;
      }
      return { ...prev, [bookId]: coverDataUrl };
    });
  }, []);

  const saveCurrentSemesterArchive = useCallback(
    async (semesterLabel: string) => {
      const cleanLabel = semesterLabel.trim();
      if (!cleanLabel) {
        showToast('저장할 학기 이름을 입력해 주세요 (예: 2026-1학기).', 'warning');
        return;
      }
      const summary = calculateCommitteeBudget(books, reviews, decisions, budgetSettings);
      if (summary.selectedTitleCount === 0) {
        showToast('아카이브할 선정 도서가 1권 이상 필요합니다.', 'warning');
        return;
      }

      const kdcCounts: SemesterArchiveRecord['kdcCounts'] = {};
      for (const item of summary.kdcBalance.items) {
        kdcCounts[item.meta.code] = item.bookCount;
      }
      const gradeCounts: Record<string, number> = {};
      for (const row of summary.selectedRows) {
        const g = row.review?.recommendedGrades || '미분류';
        gradeCounts[g] = (gradeCounts[g] ?? 0) + 1;
      }

      const record: SemesterArchiveRecord = {
        id: `sem-${cleanLabel}`,
        semesterLabel: cleanLabel,
        savedAt: new Date().toISOString(),
        schoolName: budgetSettings.schoolName || '학교 도서관',
        selectedTitleCount: summary.selectedTitleCount,
        totalCopyCount: summary.totalCopyCount,
        listPriceTotal: summary.listPriceTotal,
        discountedTotal: summary.discountedTotal,
        discountRatePercent: summary.discountRatePercent,
        targetBudget: summary.targetBudget,
        kdcCounts,
        gradeCounts,
        sampleTitles: summary.selectedRows.slice(0, 5).map((r) => r.book.title),
      };

      await bookCacheDb.saveSemesterArchive?.(record);
      const updated = (await bookCacheDb.listSemesterArchives?.()) ?? [];
      setSemesterArchives(updated);
      showToast(
        `'${cleanLabel}' 장서 개발 이력(${record.selectedTitleCount}종 · ${record.totalCopyCount}권)을 아카이브했습니다.`,
        'success',
      );
    },
    [books, budgetSettings, decisions, reviews, showToast],
  );

  const deleteSemesterArchive = useCallback(
    async (id: string) => {
      await bookCacheDb.deleteSemesterArchive?.(id);
      const updated = (await bookCacheDb.listSemesterArchives?.()) ?? [];
      setSemesterArchives(updated);
      showToast('선택한 학기 아카이브 기록을 삭제했습니다.', 'info');
    },
    [showToast],
  );

  const exportSessionJson = useCallback(() => {
    const filename = downloadSessionBundleJson({
      config,
      budgetSettings,
      books,
      ownedBooks,
      reviews,
      decisions,
      worksheets,
      oneBookPackages,
      cardQuotes,
      cardCovers,
      semesterArchives,
    });
    showToast(`학교 프로필 · 검토 세션(${filename})을 저장했습니다.`, 'success');
  }, [
    books,
    budgetSettings,
    cardCovers,
    cardQuotes,
    config,
    decisions,
    oneBookPackages,
    ownedBooks,
    reviews,
    semesterArchives,
    showToast,
    worksheets,
  ]);

  const importSessionJsonFile = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const bundle = parseSessionBundle(text);
        setConfig(bundle.config);
        setBudgetSettings({ ...DEFAULT_BUDGET_SETTINGS, ...bundle.budgetSettings });
        setOwnedBooks(bundle.ownedBooks);
        setBooks(bundle.books);
        setRawCandidates(
          bundle.books.map((b) => ({
            id: b.id,
            title: b.title,
            author: b.author,
            publisher: b.publisher,
            isbn: b.isbn,
            price: b.price,
          })),
        );
        const unique = bundle.books.filter((b) => b.duplicateStatus === 'UNIQUE').length;
        const inListDuplicates = bundle.books.filter((b) => b.duplicateStatus === 'IN_LIST_DUP').length;
        const ownedDuplicates = bundle.books.filter((b) => b.duplicateStatus === 'OWNED_DUP').length;
        setDedupStats({
          total: bundle.books.length,
          unique,
          inListDuplicates,
          ownedDuplicates,
        });
        setReviews(bundle.reviews);
        setDecisions(bundle.decisions);
        setWorksheets(bundle.worksheets);
        setOneBookPackages(bundle.oneBookPackages ?? {});
        setCardQuotes(bundle.cardQuotes ?? {});
        setCardCovers(bundle.cardCovers ?? {});
        if (bundle.semesterArchives && bundle.semesterArchives.length > 0) {
          for (const rec of bundle.semesterArchives) {
            await bookCacheDb.saveSemesterArchive?.(rec);
          }
          setSemesterArchives((await bookCacheDb.listSemesterArchives?.()) ?? []);
        }
        showToast(
          `${file.name}에서 학교 프로필 및 ${bundle.books.length}권 검토 세션을 복원했습니다.`,
          'success',
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : '세션 JSON 불러오기 실패', 'error');
      }
    },
    [showToast],
  );

  const resetWorkspace = useCallback(async () => {
    abortControllerRef.current?.abort();
    await bookCacheDb.clearSession();
    setRawCandidates([]);
    setOwnedBooks([]);
    setBooks([]);
    setDedupStats({ total: 0, unique: 0, inListDuplicates: 0, ownedDuplicates: 0 });
    setReviews({});
    setDecisions({});
    setWorksheets({});
    setOneBookPackages({});
    setCardQuotes({});
    setExcelSheets([]);
    setActiveExcelSheet(null);
    setBatchProgress(INITIAL_PROGRESS);
    setImportWarnings([]);
    setDetectedEncoding(null);
    showToast('현재 작업 목록을 초기화했습니다.', 'info');
  }, [showToast]);

  const selectedBooks = useMemo(
    () => books.filter((b) => decisions[b.id]?.selected && b.duplicateStatus === 'UNIQUE'),
    [books, decisions],
  );

  const reviewedCount = useMemo(
    () => books.filter((b) => b.duplicateStatus === 'UNIQUE' && Boolean(reviews[b.id])).length,
    [books, reviews],
  );

  const worksheetCount = useMemo(
    () => Object.keys(worksheets).length + Object.keys(oneBookPackages).length,
    [oneBookPackages, worksheets],
  );

  return {
    apiKey,
    setApiKey,
    data4LibraryKey,
    setData4LibraryKey,
    config,
    setConfig,
    books,
    ownedBooks,
    dedupStats,
    importWarnings,
    detectedEncoding,
    excelSheets,
    activeExcelSheet,
    reviews,
    decisions,
    worksheets,
    oneBookPackages,
    cardQuotes,
    cardCovers,
    budgetSettings,
    setBudgetSettings,
    semesterArchives,
    batchProgress,
    sessionSearchCalls,
    cacheCount,
    generatingWorksheetIds,
    generatingOneBookIds,
    reverifyingBookIds,
    toast,
    dismissToast: () => setToast(null),
    selectedBooks,
    reviewedCount,
    worksheetCount,
    importBooksFromFile,
    selectExcelSheet,
    importBooksFromText,
    importOwnedBooksFromFile,
    importOwnedBooksFromText,
    clearOwnedBooks,
    loadSampleDataset,
    startBatchVerification,
    pauseBatchVerification,
    toggleBookSelected,
    setBookQuantity,
    setBookMemo,
    updateBookAndReview,
    reverifySingleBook,
    selectAllOkBooks,
    clearAllSelections,
    generateWorksheetForBook,
    generateWorksheetsForSelected,
    updateWorksheet,
    generateOneBookForBook,
    updateOneBookPackage,
    setCardQuote,
    setCardCover,
    saveCurrentSemesterArchive,
    deleteSemesterArchive,
    exportSessionJson,
    importSessionJsonFile,
    exportCommitteeCsv,
    exportBatchZip,
    clearReviewCache,
    resetWorkspace,
    showToast,
  };
}

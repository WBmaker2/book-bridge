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
  deduplicateBooks,
  type DeduplicationStats,
} from '../services/csv/bookDeduplicator';
import { downloadReviewCommitteeCsv } from '../services/csv/reviewCsvExporter';
import { runBookReviewBatchQueue } from '../services/gemini/bookBatchQueue';
import { formatGeminiError } from '../services/gemini/geminiClient';
import {
  DEFAULT_BUDGET_SETTINGS,
  clampCopyQuantity,
} from '../services/committee/budgetCalculator';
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
import { bookCacheDb } from '../services/storage/bookCacheDb';
import type {
  BatchProgressState,
  BookInputRow,
  BookReviewResult,
  BudgetSettings,
  CommitteeDecision,
  OneBookPackage,
  OwnedBookRow,
  ReadingWorksheet,
  ReviewConfig,
  TargetGradeGroup,
  WorksheetStyle,
} from '../types/bookBridge';

const API_KEY_STORAGE = 'book_bridge_gemini_api_key';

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
  const [budgetSettings, setBudgetSettings] = useState<BudgetSettings>(DEFAULT_BUDGET_SETTINGS);
  const [batchProgress, setBatchProgress] = useState<BatchProgressState>(INITIAL_PROGRESS);
  const [sessionSearchCalls, setSessionSearchCalls] = useState<number>(0);
  const [cacheCount, setCacheCount] = useState<number>(0);
  const [generatingWorksheetIds, setGeneratingWorksheetIds] = useState<string[]>([]);
  const [generatingOneBookIds, setGeneratingOneBookIds] = useState<string[]>([]);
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
        const [session, count] = await Promise.all([
          bookCacheDb.loadSession(),
          bookCacheDb.getCacheCount(),
        ]);
        if (cancelled) return;
        setCacheCount(count);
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
    budgetSettings,
    sessionSearchCalls,
  ]);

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
  }, [apiKey, books, config, refreshCacheCount, reviews, showToast]);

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
    ): Promise<ReadingWorksheet | null> => {
      const book = books.find((b) => b.id === bookId);
      if (!book) return null;

      setGeneratingWorksheetIds((prev) => (prev.includes(bookId) ? prev : [...prev, bookId]));
      try {
        const review = reviews[bookId];
        let created: ReadingWorksheet;

        if (!apiKey.trim() || forceOfflineTemplate) {
          created = buildOfflineFallbackWorksheet(book, review, targetGrade, activityStyle);
          showToast(
            apiKey.trim()
              ? `『${book.title}』 기본 템플릿 활동지를 생성했습니다.`
              : `API 키가 없어 『${book.title}』 체험용 맞춤 템플릿 활동지를 생성했습니다.`,
            'info',
          );
        } else {
          created = await generateReadingWorksheet(apiKey, book, review, targetGrade, activityStyle);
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
    async (targetGrade: TargetGradeGroup, activityStyle: WorksheetStyle) => {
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
        const ws = await generateWorksheetForBook(id, targetGrade, activityStyle);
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
    budgetSettings,
    setBudgetSettings,
    batchProgress,
    sessionSearchCalls,
    cacheCount,
    generatingWorksheetIds,
    generatingOneBookIds,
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
    selectAllOkBooks,
    clearAllSelections,
    generateWorksheetForBook,
    generateWorksheetsForSelected,
    updateWorksheet,
    generateOneBookForBook,
    updateOneBookPackage,
    setCardQuote,
    exportCommitteeCsv,
    exportBatchZip,
    clearReviewCache,
    resetWorkspace,
    showToast,
  };
}

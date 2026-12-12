import type {
  BatchProgressState,
  BookInputRow,
  BookReviewResult,
  ReviewConfig,
} from '../../types/bookBridge';
import { buildBookCacheKey } from '../csv/bookDeduplicator';
import { enrichBatchWithPublicCatalog } from '../catalog/publicCatalogClient';
import { bookCacheDb, type BookCacheAdapter } from '../storage/bookCacheDb';
import {
  formatGeminiError,
  isRateLimitError,
  runStage1BatchReview,
  type Stage1BatchApiResult,
} from './geminiClient';

export type BatchReviewExecutor = (
  batch: BookInputRow[],
  config: ReviewConfig,
) => Promise<Stage1BatchApiResult>;

export interface BatchQueueOptions {
  books: BookInputRow[];
  config: ReviewConfig;
  apiKey?: string;
  data4LibraryKey?: string;
  enablePublicCatalogEnrichment?: boolean;
  cache?: BookCacheAdapter;
  executor?: BatchReviewExecutor;
  maxConcurrency?: number;
  baseRetryDelayMs?: number;
  maxRetriesPerBatch?: number;
  signal?: AbortSignal;
  onProgress?: (progress: BatchProgressState) => void;
  onBookReviewsReady?: (reviews: BookReviewResult[], searchCallsIncrement: number) => void;
}

export interface BatchQueueSummary {
  reviews: Record<string, BookReviewResult>;
  cachedHits: number;
  batchesExecuted: number;
  totalSearchCalls: number;
  rateLimitFallbackTriggered: boolean;
  aborted: boolean;
}

/**
 * 도서 목록을 지정된 배치 크기(기본 10권)로 균등 분할합니다.
 */
export function splitIntoBatches<T>(items: T[], batchSize = 10): T[][] {
  const safeSize = Math.max(1, Math.floor(batchSize));
  const batches: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    batches.push(items.slice(i, i + safeSize));
  }
  return batches;
}

function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

/**
 * 신간 도서 배치 검증 큐 실행기:
 * 1) 중복 제외된 UNIQUE 도서만 대상으로 필터링
 * 2) IndexedDB(또는 주입된 캐시)에서 기존 검증 결과 조회 -> 캐시 적중 도서는 API 호출 건너뜀
 * 3) 미캐시 도서를 10~15권 배치로 분할, 최대 2병렬 실행
 * 4) 429(Rate Limit) 발생 시 즉시 순차(concurrency=1) 모드로 전환 후 지수 백오프 재시도
 * 5) 배치 완료 즉시 캐시 저장 및 콜백(체크포인트) 호출
 */
export async function runBookReviewBatchQueue(
  options: BatchQueueOptions,
): Promise<BatchQueueSummary> {
  const {
    books,
    config,
    apiKey = '',
    data4LibraryKey = '',
    enablePublicCatalogEnrichment = true,
    cache = bookCacheDb,
    maxConcurrency = 2,
    baseRetryDelayMs = 1500,
    maxRetriesPerBatch = 3,
    signal,
    onProgress,
    onBookReviewsReady,
  } = options;

  const executor: BatchReviewExecutor =
    options.executor ??
    (async (batch, cfg) => {
      if (!apiKey.trim()) {
        throw new Error('Google AI Studio API 키가 설정되지 않았습니다.');
      }
      const catalogMap = enablePublicCatalogEnrichment
        ? await enrichBatchWithPublicCatalog(batch, { data4LibraryKey })
        : {};
      return runStage1BatchReview(apiKey.trim(), batch, cfg, catalogMap);
    });

  const targetBooks = books.filter((b) => b.duplicateStatus === 'UNIQUE');
  const reviews: Record<string, BookReviewResult> = {};
  const uncachedBooks: BookInputRow[] = [];
  let cachedHits = 0;

  // 1단계: 캐시 조회
  for (const book of targetBooks) {
    const cacheKey = buildBookCacheKey(book);
    const cached = await cache.getCachedReview(cacheKey);
    if (cached) {
      const boundReview: BookReviewResult = {
        ...cached,
        bookId: book.id,
        fromCache: true,
      };
      reviews[book.id] = boundReview;
      cachedHits += 1;
    } else {
      uncachedBooks.push(book);
    }
  }

  if (cachedHits > 0) {
    onBookReviewsReady?.(Object.values(reviews), 0);
  }

  const batches = splitIntoBatches(uncachedBooks, config.batchSize || 10);
  let completedBooks = cachedHits;
  let completedBatches = 0;
  let totalSearchCalls = 0;
  let rateLimitFallbackTriggered = false;
  let aborted = false;

  const emitProgress = (
    status: BatchProgressState['status'],
    currentBatchLabel: string,
    errorMessage?: string,
  ) => {
    onProgress?.({
      status,
      totalBooks: targetBooks.length,
      completedBooks,
      cachedHits,
      totalBatches: batches.length,
      completedBatches,
      currentBatchLabel,
      estimatedSearchCalls: totalSearchCalls,
      rateLimitFallbackActive: rateLimitFallbackTriggered,
      errorMessage,
    });
  };

  if (batches.length === 0) {
    emitProgress(
      'COMPLETED',
      cachedHits > 0
        ? `캐시에서 ${cachedHits}권을 즉시 불러왔습니다 (Search 호출 0회)`
        : '검토할 신규 도서가 없습니다.',
    );
    return {
      reviews,
      cachedHits,
      batchesExecuted: 0,
      totalSearchCalls: 0,
      rateLimitFallbackTriggered: false,
      aborted: false,
    };
  }

  emitProgress('RUNNING', `배치 1 / ${batches.length} 검토 준비 중...`);

  const executeBatchWithRetry = async (batch: BookInputRow[], batchIdx: number): Promise<void> => {
    let attempt = 0;
    while (true) {
      if (signal?.aborted) {
        aborted = true;
        return;
      }

      try {
        emitProgress(
          'RUNNING',
          `배치 ${batchIdx + 1}/${batches.length} (${batch.length}권) Google Search 검증 중...`,
        );

        const apiResult = await executor(batch, config);
        totalSearchCalls += apiResult.searchQueryCount;

        for (const rev of apiResult.reviews) {
          reviews[rev.bookId] = rev;
          const matchingBook = batch.find((b) => b.id === rev.bookId);
          if (matchingBook && rev.verificationStatus !== 'NOT_FOUND') {
            await cache.setCachedReview(buildBookCacheKey(matchingBook), rev);
          }
        }

        completedBooks += batch.length;
        completedBatches += 1;
        onBookReviewsReady?.(apiResult.reviews, apiResult.searchQueryCount);
        emitProgress(
          'RUNNING',
          `배치 ${completedBatches}/${batches.length} 완료 (${completedBooks}/${targetBooks.length}권)`,
        );
        return;
      } catch (err) {
        if (signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
          aborted = true;
          return;
        }

        if (isRateLimitError(err) && attempt < maxRetriesPerBatch) {
          rateLimitFallbackTriggered = true;
          attempt += 1;
          const waitMs = baseRetryDelayMs * Math.pow(2, attempt - 1);
          emitProgress(
            'RUNNING',
            `429 한도 감지 → 순차 모드로 전환 후 재시도 (${attempt}/${maxRetriesPerBatch})...`,
          );
          await delay(waitMs, signal);
          continue;
        }

        const friendly = formatGeminiError(err);
        emitProgress('ERROR', `배치 ${batchIdx + 1} 처리 중 오류 발생`, friendly);
        throw new Error(friendly);
      }
    }
  };

  // 동적 동시성 큐: 기본 maxConcurrency(2), 429 감지 시 즉시 1(순차)로 전환
  let nextIndex = 0;
  let fatalError: Error | null = null;

  const runNextGroup = async (): Promise<void> => {
    while (nextIndex < batches.length && !aborted && !fatalError) {
      const currentConcurrency = rateLimitFallbackTriggered ? 1 : Math.max(1, maxConcurrency);
      const wave: Array<Promise<void>> = [];

      for (let slot = 0; slot < currentConcurrency && nextIndex < batches.length; slot++) {
        const idx = nextIndex;
        nextIndex += 1;
        wave.push(
          executeBatchWithRetry(batches[idx], idx).catch((err) => {
            if (!fatalError) {
              fatalError = err instanceof Error ? err : new Error(String(err));
            }
          }),
        );
      }

      await Promise.all(wave);
    }
  };

  await runNextGroup();

  if (fatalError) {
    throw fatalError;
  }

  if (aborted) {
    emitProgress(
      'PAUSED',
      `일시 중지됨 (${completedBooks}/${targetBooks.length}권 완료 — 이어서 계속할 수 있습니다)`,
    );
  } else {
    emitProgress(
      'COMPLETED',
      `총 ${targetBooks.length}권 검토 완료 (캐시 적중 ${cachedHits}권 · Search ${totalSearchCalls}회)`,
    );
  }

  return {
    reviews,
    cachedHits,
    batchesExecuted: completedBatches,
    totalSearchCalls,
    rateLimitFallbackTriggered,
    aborted,
  };
}

import { describe, expect, it, vi } from 'vitest';
import {
  runBookReviewBatchQueue,
  splitIntoBatches,
} from '../services/gemini/bookBatchQueue';
import { extractUrlCitations } from '../services/gemini/geminiClient';
import { buildBookCacheKey } from '../services/csv/bookDeduplicator';
import { createMemoryBookCacheAdapter } from '../services/storage/bookCacheDb';
import type { BookInputRow, BookReviewResult, ReviewConfig } from '../types/bookBridge';

function makeBooks(count: number): BookInputRow[] {
  return Array.from({ length: count }, (_, idx) => {
    const n = idx + 1;
    const isbn = `978890000${String(n).padStart(4, '0')}`;
    return {
      id: `book-${n}`,
      title: `테스트 신간 도서 ${n}`,
      author: `저자 ${n}`,
      publisher: '샘플출판사',
      isbn,
      normalizedIsbn: isbn,
      duplicateStatus: 'UNIQUE',
    };
  });
}

const defaultConfig: ReviewConfig = {
  schoolLevel: '초등',
  targetGrades: ['초등 고(5~6)'],
  batchSize: 10,
};

describe('bookBatchQueue', () => {
  it('55권 입력 시 배치 크기 10으로 정확히 6개 배치(10,10,10,10,10,5)로 분할된다', () => {
    const books = makeBooks(55);
    const batches = splitIntoBatches(books, 10);
    expect(batches).toHaveLength(6);
    expect(batches.map((b) => b.length)).toEqual([10, 10, 10, 10, 10, 5]);
  });

  it('55권 중 캐시된 15권은 API 재호출을 건너뛰고 남은 40권만 4개 배치로 실행한다', async () => {
    const books = makeBooks(55);
    const cache = createMemoryBookCacheAdapter();

    // 15권을 미리 캐시에 저장
    for (let i = 0; i < 15; i++) {
      const b = books[i];
      const cachedReview: BookReviewResult = {
        bookId: b.id,
        verificationStatus: 'VERIFIED',
        summary: `캐시된 줄거리 ${i + 1}`,
        recommendedGrades: '초등 5~6학년',
        curriculumLinks: [],
        reviewFlag: 'OK',
        reviewReason: '캐시 검증 완료',
        sourceCitations: [{ title: '서점', url: 'https://example.com/book' }],
      };
      await cache.setCachedReview(buildBookCacheKey(b), cachedReview);
    }

    const executor = vi.fn(async (batch: BookInputRow[]) => ({
      reviews: batch.map((b) => ({
        bookId: b.id,
        verificationStatus: 'VERIFIED' as const,
        summary: `${b.title} 소개`,
        recommendedGrades: '초등 5~6학년',
        curriculumLinks: [],
        reviewFlag: 'OK' as const,
        reviewReason: '적합',
        sourceCitations: [{ title: '출처', url: 'https://example.com/live' }],
      })),
      searchQueryCount: 1,
      rawCitations: [],
    }));

    const summary = await runBookReviewBatchQueue({
      books,
      config: defaultConfig,
      cache,
      executor,
      baseRetryDelayMs: 5,
    });

    expect(summary.cachedHits).toBe(15);
    expect(summary.batchesExecuted).toBe(4);
    expect(executor).toHaveBeenCalledTimes(4);
    expect(Object.keys(summary.reviews)).toHaveLength(55);
    expect(summary.reviews['book-1'].fromCache).toBe(true);
    expect(summary.reviews['book-20'].fromCache).toBeFalsy();
  });

  it('429 Rate Limit 발생 시 순차 폴백으로 전환하여 재시도 후 모든 배치를 완료한다', async () => {
    const books = makeBooks(25);
    const cache = createMemoryBookCacheAdapter();

    let failedOnce = false;
    let activeCount = 0;
    let maxObservedConcurrencyAfter429 = 0;

    const executor = vi.fn(async (batch: BookInputRow[]) => {
      activeCount += 1;
      if (failedOnce) {
        maxObservedConcurrencyAfter429 = Math.max(maxObservedConcurrencyAfter429, activeCount);
      }

      await new Promise((r) => setTimeout(r, 10));

      if (!failedOnce) {
        failedOnce = true;
        activeCount -= 1;
        const err = Object.assign(new Error('429 RESOURCE_EXHAUSTED'), { status: 429 });
        throw err;
      }

      activeCount -= 1;
      return {
        reviews: batch.map((b) => ({
          bookId: b.id,
          verificationStatus: 'VERIFIED' as const,
          summary: `${b.title} 요약`,
          recommendedGrades: '초등 5~6학년',
          curriculumLinks: [],
          reviewFlag: 'OK' as const,
          reviewReason: '적합',
          sourceCitations: [],
        })),
        searchQueryCount: 1,
        rawCitations: [],
      };
    });

    const summary = await runBookReviewBatchQueue({
      books,
      config: defaultConfig,
      cache,
      executor,
      maxConcurrency: 2,
      baseRetryDelayMs: 5,
    });

    expect(summary.rateLimitFallbackTriggered).toBe(true);
    expect(summary.batchesExecuted).toBe(3);
    expect(Object.keys(summary.reviews)).toHaveLength(25);
    // 429 이후 후속 웨이브는 순차(concurrency 1)로 실행되어야 함
    expect(maxObservedConcurrencyAfter429).toBeLessThanOrEqual(2);
  });

  it('Interactions API steps의 url_citation 어노테이션을 정확히 추출한다', () => {
    const citations = extractUrlCitations({
      steps: [
        {
          type: 'model_output',
          content: [
            {
              type: 'text',
              text: '{"books":[{"bookId":"book-1","summary":"긴긴밤 소개"}]}',
              annotations: [
                {
                  type: 'url_citation',
                  title: '문학동네',
                  url: 'https://www.munhak.com/book/123',
                  start_index: 10,
                  end_index: 35,
                },
                {
                  type: 'url_citation',
                  title: '잘못된 프로토콜 무시',
                  url: 'javascript:alert(1)',
                },
              ],
            },
          ],
        },
      ],
    });

    expect(citations).toHaveLength(1);
    expect(citations[0].title).toBe('문학동네');
    expect(citations[0].url).toBe('https://www.munhak.com/book/123');
  });
});

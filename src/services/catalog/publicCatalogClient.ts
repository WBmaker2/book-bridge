import type { BookInputRow, KdcMajorCode } from '../../types/bookBridge';
import { normalizeIsbn } from '../csv/bookDeduplicator';

export interface PublicCatalogMetadata {
  isbn: string;
  source: 'DATA4LIBRARY' | 'GOOGLE_BOOKS' | 'OPEN_LIBRARY';
  title?: string;
  author?: string;
  publisher?: string;
  publicationYear?: string;
  kdcCode?: KdcMajorCode;
  classNoRaw?: string;
  coverImageUrl?: string;
  description?: string;
}

/**
 * KDC 세부 분류번호("813.8", "408" 등)에서 KDC 10대 분류 대코드("000"~"900")를 추출합니다.
 */
export function parseKdcMajorFromClassNo(classNo: string | undefined | null): KdcMajorCode | undefined {
  if (!classNo) return undefined;
  const match = /\b([0-9])\d{2}/.exec(classNo.trim());
  if (!match) return undefined;
  return `${match[1]}00` as KdcMajorCode;
}

/**
 * 1순위: 도서관 정보나루(data4library.kr) 공개 API (사용자가 무료 인증키 입력 시)
 */
async function lookupData4Library(
  isbn13: string,
  authKey: string,
  fetchFn: typeof fetch,
): Promise<PublicCatalogMetadata | null> {
  const url = `https://data4library.kr/api/srchDtlList?authKey=${encodeURIComponent(
    authKey.trim(),
  )}&isbn13=${encodeURIComponent(isbn13)}&format=json`;
  const res = await fetchFn(url);
  if (!res.ok) return null;

  const json = (await res.json()) as {
    response?: {
      detail?: Array<{
        book?: {
          bookname?: string;
          authors?: string;
          publisher?: string;
          publication_year?: string;
          class_no?: string;
          bookImageURL?: string;
          description?: string;
        };
      }>;
    };
  };

  const book = json?.response?.detail?.[0]?.book;
  if (!book) return null;

  return {
    isbn: isbn13,
    source: 'DATA4LIBRARY',
    title: book.bookname,
    author: book.authors,
    publisher: book.publisher,
    publicationYear: book.publication_year,
    classNoRaw: book.class_no,
    kdcCode: parseKdcMajorFromClassNo(book.class_no),
    coverImageUrl: book.bookImageURL?.replace(/^http:\/\//i, 'https://'),
    description: book.description,
  };
}

/**
 * 2순위(무키 공개 API): Google Books ISBN 조회 (표지·출판사·소개 확보)
 */
async function lookupGoogleBooks(
  isbn13: string,
  fetchFn: typeof fetch,
): Promise<PublicCatalogMetadata | null> {
  const url = `https://www.googleapis.com/books/v1/volumes?q=isbn:${encodeURIComponent(isbn13)}&maxResults=1`;
  const res = await fetchFn(url);
  if (!res.ok) return null;

  const json = (await res.json()) as {
    items?: Array<{
      volumeInfo?: {
        title?: string;
        authors?: string[];
        publisher?: string;
        publishedDate?: string;
        description?: string;
        imageLinks?: { thumbnail?: string; smallThumbnail?: string };
      };
    }>;
  };

  const info = json?.items?.[0]?.volumeInfo;
  if (!info) return null;

  const rawThumb = info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail;
  return {
    isbn: isbn13,
    source: 'GOOGLE_BOOKS',
    title: info.title,
    author: info.authors?.join(', '),
    publisher: info.publisher,
    publicationYear: info.publishedDate?.slice(0, 4),
    coverImageUrl: rawThumb?.replace(/^http:\/\//i, 'https://'),
    description: info.description,
  };
}

/**
 * ISBN이 있는 도서에 대해 공공 서지(도서관 정보나루 → Google Books)를 조회해
 * 실제 KDC 분류번호·표지 이미지·출판 정보를 사전 보강합니다.
 */
export async function lookupPublicBookCatalog(
  book: Pick<BookInputRow, 'isbn' | 'normalizedIsbn'>,
  options?: {
    data4LibraryKey?: string;
    fetchFn?: typeof fetch;
    timeoutMs?: number;
  },
): Promise<PublicCatalogMetadata | null> {
  const isbn13 = book.normalizedIsbn || normalizeIsbn(book.isbn);
  if (isbn13.length !== 13) return null;

  const baseFetch = options?.fetchFn ?? (typeof fetch !== 'undefined' ? fetch : undefined);
  if (!baseFetch) return null;

  const timeoutMs = options?.timeoutMs ?? 4500;
  const timedFetch: typeof fetch = async (input, init) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await baseFetch(input, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  };

  if (options?.data4LibraryKey?.trim()) {
    try {
      const d4l = await lookupData4Library(isbn13, options.data4LibraryKey, timedFetch);
      if (d4l) return d4l;
    } catch {
      // 폴백으로 진행
    }
  }

  try {
    return await lookupGoogleBooks(isbn13, timedFetch);
  } catch {
    return null;
  }
}

/**
 * 배치 내 ISBN 보유 도서들을 병렬(최대 4건)로 공공 서지 사전 조회합니다.
 */
export async function enrichBatchWithPublicCatalog(
  batch: BookInputRow[],
  options?: { data4LibraryKey?: string; fetchFn?: typeof fetch },
): Promise<Record<string, PublicCatalogMetadata>> {
  const map: Record<string, PublicCatalogMetadata> = {};
  const isbnBooks = batch.filter((b) => (b.normalizedIsbn || normalizeIsbn(b.isbn)).length === 13);
  if (isbnBooks.length === 0) return map;

  const concurrency = 4;
  let cursor = 0;

  const worker = async () => {
    while (cursor < isbnBooks.length) {
      const idx = cursor;
      cursor += 1;
      const book = isbnBooks[idx];
      const meta = await lookupPublicBookCatalog(book, options);
      if (meta) {
        map[book.id] = meta;
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, isbnBooks.length) }, () => worker()));
  return map;
}

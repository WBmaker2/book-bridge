import Papa from 'papaparse';
import type { OwnedBookRow } from '../../types/bookBridge';
import { normalizeIsbn } from './bookDeduplicator';

export interface ParsedBookCandidate {
  id: string;
  title: string;
  author: string;
  publisher: string;
  isbn: string;
  price?: number;
}

export interface CsvParseResult {
  rows: ParsedBookCandidate[];
  detectedEncoding: 'UTF-8' | 'EUC-KR';
  warnings: string[];
}

const TITLE_HEADERS = ['도서명', '서명', '제목', '책제목', '책이름', '도서제목', 'title', 'booktitle', 'name'];
const AUTHOR_HEADERS = ['저자', '지은이', '저자명', '글', '작가', 'author', 'writer'];
const PUBLISHER_HEADERS = ['출판사', '발행처', '출판', '출판사명', 'publisher'];
const ISBN_HEADERS = ['isbn', 'isbn13', 'isbn10', 'isbn-13', 'isbn-10', '국제표준도서번호', '표준번호'];
const PRICE_HEADERS = ['정가', '가격', '단가', '도서가격', 'price', 'cost'];

function normalizeHeader(header: string): string {
  return header.replace(/^\uFEFF/, '').trim().toLowerCase().replace(/[\s_-]/g, '');
}

function matchHeader(headers: string[], candidates: string[]): number {
  const normalizedCandidates = candidates.map((c) => c.toLowerCase().replace(/[\s_-]/g, ''));
  for (let i = 0; i < headers.length; i++) {
    const h = normalizeHeader(headers[i]);
    if (normalizedCandidates.includes(h)) {
      return i;
    }
  }
  // 부분 일치 보조
  for (let i = 0; i < headers.length; i++) {
    const h = normalizeHeader(headers[i]);
    if (normalizedCandidates.some((c) => h.includes(c))) {
      return i;
    }
  }
  return -1;
}

function parsePrice(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return undefined;
  const val = Number(digits);
  return Number.isFinite(val) && val > 0 ? val : undefined;
}

/**
 * 바이너리 파일 버퍼에서 UTF-8 우선 디코딩 후 실패 시 EUC-KR로 자동 폴백합니다.
 */
export function decodeKoreanBuffer(buffer: ArrayBuffer): {
  text: string;
  encoding: 'UTF-8' | 'EUC-KR';
} {
  const bytes = new Uint8Array(buffer);
  // UTF-8 BOM 감지
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return {
      text: new TextDecoder('utf-8').decode(bytes.subarray(3)),
      encoding: 'UTF-8',
    };
  }

  try {
    const utf8Text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text: utf8Text, encoding: 'UTF-8' };
  } catch {
    const eucKrText = new TextDecoder('euc-kr').decode(bytes);
    return { text: eucKrText, encoding: 'EUC-KR' };
  }
}

/**
 * CSV 또는 엑셀 붙여넣기(TSV) 텍스트를 파싱해 도서 행 목록으로 변환합니다.
 */
export function parseBookTableText(
  rawText: string,
  idPrefix = 'book',
): Omit<CsvParseResult, 'detectedEncoding'> {
  const warnings: string[] = [];
  const trimmed = rawText.replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    return { rows: [], warnings: ['입력된 도서 데이터가 비어 있습니다.'] };
  }

  const parsed = Papa.parse<string[]>(trimmed, {
    skipEmptyLines: 'greedy',
    delimitersToGuess: [',', '\t', ';', '|'],
  });

  if (parsed.errors.length > 0) {
    warnings.push(`CSV 구문 경고 ${parsed.errors.length}건이 자동 보정되었습니다.`);
  }

  const matrix = parsed.data
    .map((row) => row.map((cell) => (cell ?? '').trim()))
    .filter((row) => row.some((cell) => cell.length > 0));

  if (matrix.length === 0) {
    return { rows: [], warnings: ['파싱 가능한 행이 없습니다.'] };
  }

  const firstRow = matrix[0];
  let titleIdx = matchHeader(firstRow, TITLE_HEADERS);
  let authorIdx = matchHeader(firstRow, AUTHOR_HEADERS);
  let publisherIdx = matchHeader(firstRow, PUBLISHER_HEADERS);
  let isbnIdx = matchHeader(firstRow, ISBN_HEADERS);
  let priceIdx = matchHeader(firstRow, PRICE_HEADERS);

  const hasHeaderRow =
    titleIdx !== -1 || authorIdx !== -1 || publisherIdx !== -1 || isbnIdx !== -1;

  let startRow = hasHeaderRow ? 1 : 0;

  if (!hasHeaderRow) {
    // 헤더가 없는 엑셀 복사 붙여넣기 지원: [도서명, 저자, 출판사, ISBN, 정가] 순서로 가정
    titleIdx = 0;
    authorIdx = firstRow.length > 1 ? 1 : -1;
    publisherIdx = firstRow.length > 2 ? 2 : -1;
    isbnIdx = firstRow.length > 3 ? 3 : -1;
    priceIdx = firstRow.length > 4 ? 4 : -1;
    warnings.push('헤더 행이 감지되지 않아 [도서명 · 저자 · 출판사 · ISBN · 정가] 순서로 해석했습니다.');
  } else if (titleIdx === -1) {
    titleIdx = 0;
    warnings.push('도서명 열을 찾지 못해 첫 번째 열을 도서명으로 사용했습니다.');
  }

  const rows: ParsedBookCandidate[] = [];
  let seq = 1;

  for (let r = startRow; r < matrix.length; r++) {
    const cols = matrix[r];
    const title = (cols[titleIdx] ?? '').trim();
    if (!title) continue;

    const author = authorIdx >= 0 ? (cols[authorIdx] ?? '').trim() : '';
    const publisher = publisherIdx >= 0 ? (cols[publisherIdx] ?? '').trim() : '';
    let isbn = isbnIdx >= 0 ? (cols[isbnIdx] ?? '').trim() : '';
    const price = priceIdx >= 0 ? parsePrice(cols[priceIdx]) : undefined;

    // 만약 ISBN 열이 비어있지만 다른 셀에 978/979 ISBN 패턴이 있으면 자동 감지
    if (!isbn) {
      const foundIsbn = cols.find((c) => /^97[89][-\s]?\d/.test(c.replace(/^ISBN[:\s]*/i, '')));
      if (foundIsbn) {
        isbn = foundIsbn.trim();
      }
    }

    rows.push({
      id: `${idPrefix}-${seq}`,
      title,
      author,
      publisher,
      isbn,
      price,
    });
    seq += 1;
  }

  return { rows, warnings };
}

export async function parseBookCsvFile(file: File, idPrefix = 'book'): Promise<CsvParseResult> {
  const buffer = await file.arrayBuffer();
  const { text, encoding } = decodeKoreanBuffer(buffer);
  const { rows, warnings } = parseBookTableText(text, idPrefix);
  return {
    rows,
    detectedEncoding: encoding,
    warnings,
  };
}

export async function parseOwnedBooksFile(file: File): Promise<{
  ownedBooks: OwnedBookRow[];
  detectedEncoding: 'UTF-8' | 'EUC-KR';
  warnings: string[];
}> {
  const { rows, detectedEncoding, warnings } = await parseBookCsvFile(file, 'owned');
  return {
    ownedBooks: rows.map((row) => ({
      title: row.title,
      author: row.author,
      publisher: row.publisher,
      isbn: row.isbn,
      normalizedIsbn: normalizeIsbn(row.isbn),
    })),
    detectedEncoding,
    warnings,
  };
}

export function parseOwnedBooksText(rawText: string): OwnedBookRow[] {
  const { rows } = parseBookTableText(rawText, 'owned');
  return rows.map((row) => ({
    title: row.title,
    author: row.author,
    publisher: row.publisher,
    isbn: row.isbn,
    normalizedIsbn: normalizeIsbn(row.isbn),
  }));
}

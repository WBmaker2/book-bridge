import Papa from 'papaparse';
import type { OwnedBookRow } from '../../types/bookBridge';
import { normalizeIsbn } from './bookDeduplicator';
import { parseExcelArrayBuffer, type ExcelSheetData } from './bookExcelParser';

export interface ParsedBookCandidate {
  id: string;
  title: string;
  author: string;
  publisher: string;
  isbn: string;
  price?: number;
}

export type SourceFileFormat = 'UTF-8' | 'EUC-KR' | 'XLSX' | 'XLS_HTML' | 'XLS_XML';

export interface CsvParseResult {
  rows: ParsedBookCandidate[];
  detectedEncoding: SourceFileFormat;
  warnings: string[];
  excelSheets?: ExcelSheetData[];
  activeSheetName?: string;
}

const TITLE_HEADERS = [
  '도서명',
  '서명',
  '자료명',
  '제목',
  '책제목',
  '책이름',
  '도서제목',
  '표제',
  'title',
  'booktitle',
  'name',
];
const AUTHOR_HEADERS = [
  '저자',
  '저자사항',
  '저자명',
  '지은이',
  '글',
  '작가',
  '저작자',
  'author',
  'writer',
];
const PUBLISHER_HEADERS = [
  '출판사',
  '발행처',
  '발행자',
  '출판사명',
  '출판',
  '발행기관',
  'publisher',
];
const ISBN_HEADERS = [
  'isbn',
  'isbn13',
  'isbn10',
  'isbn-13',
  'isbn-10',
  '표준부호',
  '국제표준도서번호',
  '표준번호',
];
const PRICE_HEADERS = ['정가', '가격', '단가', '도서가격', '구입가격', '금액', 'price', 'cost'];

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
 * 2차원 문자열 테이블(CSV 또는 엑셀 시트)을 도서 행 목록으로 변환합니다.
 * 상단에 제목 줄("2026학년도 신간 구입 목록" 등)이 끼어 있는 엑셀 양식도 상위 5행 내에서 헤더를 자동 탐지합니다.
 */
export function parseBookMatrix(
  rawMatrix: string[][],
  idPrefix = 'book',
): { rows: ParsedBookCandidate[]; warnings: string[] } {
  const warnings: string[] = [];
  const matrix = rawMatrix
    .map((row) => row.map((cell) => (cell ?? '').trim()))
    .filter((row) => row.some((cell) => cell.length > 0));

  if (matrix.length === 0) {
    return { rows: [], warnings: ['파싱 가능한 행이 없습니다.'] };
  }

  // 상위 최대 5행 중 실제 헤더 행 탐색 (엑셀 표 상단 제목/안내 행 자동 건너뛰기)
  let headerRowIdx = -1;
  let titleIdx = -1;
  let authorIdx = -1;
  let publisherIdx = -1;
  let isbnIdx = -1;
  let priceIdx = -1;

  const scanLimit = Math.min(5, matrix.length);
  for (let r = 0; r < scanLimit; r++) {
    const row = matrix[r];
    const t = matchHeader(row, TITLE_HEADERS);
    const a = matchHeader(row, AUTHOR_HEADERS);
    const p = matchHeader(row, PUBLISHER_HEADERS);
    const i = matchHeader(row, ISBN_HEADERS);
    const pr = matchHeader(row, PRICE_HEADERS);
    const matchedCount = [t, a, p, i].filter((idx) => idx !== -1).length;

    if (matchedCount >= 2 || t !== -1) {
      headerRowIdx = r;
      titleIdx = t;
      authorIdx = a;
      publisherIdx = p;
      isbnIdx = i;
      priceIdx = pr;
      break;
    }
  }

  let startRow = headerRowIdx >= 0 ? headerRowIdx + 1 : 0;

  if (headerRowIdx === -1) {
    const firstRow = matrix[0];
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

    // 합계/소계 행 건너뛰기
    if (/^(합계|소계|총계|계)$/.test(title)) continue;

    const author = authorIdx >= 0 ? (cols[authorIdx] ?? '').trim() : '';
    const publisher = publisherIdx >= 0 ? (cols[publisherIdx] ?? '').trim() : '';
    let isbn = isbnIdx >= 0 ? (cols[isbnIdx] ?? '').trim() : '';
    const price = priceIdx >= 0 ? parsePrice(cols[priceIdx]) : undefined;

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

  const result = parseBookMatrix(parsed.data, idPrefix);
  return {
    rows: result.rows,
    warnings: [...warnings, ...result.warnings],
  };
}

export function isExcelFileName(filename: string): boolean {
  return /\.(xlsx|xls|xlsm)$/i.test(filename.trim());
}

/**
 * CSV / TSV / 엑셀(.xlsx, .xls) 파일을 자동 판별해 도서 목록으로 파싱합니다.
 */
export async function parseBookCsvFile(file: File, idPrefix = 'book'): Promise<CsvParseResult> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const looksLikeZip =
    bytes.length >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04;

  if (isExcelFileName(file.name) || looksLikeZip) {
    const excel = await parseExcelArrayBuffer(buffer);
    const firstSheet = excel.sheets[0];
    if (!firstSheet) {
      return {
        rows: [],
        detectedEncoding: excel.format,
        warnings: [...excel.warnings, '엑셀 시트에 유효한 도서 데이터가 없습니다.'],
        excelSheets: excel.sheets,
      };
    }
    const parsed = parseBookMatrix(firstSheet.matrix, idPrefix);
    return {
      rows: parsed.rows,
      detectedEncoding: excel.format,
      warnings: [...excel.warnings, ...parsed.warnings],
      excelSheets: excel.sheets,
      activeSheetName: firstSheet.name,
    };
  }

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
  detectedEncoding: SourceFileFormat;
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

import type { BookInputRow, OwnedBookRow } from '../../types/bookBridge';

/**
 * ISBN 문자열에서 하이픈·공백·접두사를 제거하고 정규화된 숫자(또는 X 포함 10자리)로 변환합니다.
 * ISBN-10은 가능하면 ISBN-13(978 접두사)로 변환해 통일된 비교가 가능하도록 처리합니다.
 */
export function normalizeIsbn(raw: string | undefined | null): string {
  if (!raw) return '';
  const cleaned = raw
    .toUpperCase()
    .replace(/^ISBN(?:-?1[03])?[:\s]*/i, '')
    .replace(/[^0-9X]/g, '');

  if (cleaned.length === 13 && /^\d{13}$/.test(cleaned)) {
    return cleaned;
  }

  if (cleaned.length === 10 && /^\d{9}[0-9X]$/.test(cleaned)) {
    const core = `978${cleaned.slice(0, 9)}`;
    let sum = 0;
    for (let i = 0; i < 12; i++) {
      const digit = Number(core[i]);
      sum += i % 2 === 0 ? digit : digit * 3;
    }
    const check = (10 - (sum % 10)) % 10;
    return `${core}${check}`;
  }

  return cleaned;
}

/**
 * 도서명을 비교용 정규화 키로 변환합니다.
 * - 공백·구두점 차이 제거
 * - 괄호 안 판본 표기(개정판/양장본/특별판/초판/신판/리커버 등) 제거
 * - 콜론(:) 또는 대시( - ) 뒤의 부제는 옵션으로 제거해 동일 도서 중복 검출력을 높임
 */
export function normalizeBookTitle(raw: string | undefined | null): string {
  if (!raw) return '';
  let text = raw.normalize('NFC').trim().toLowerCase();

  // 판본/형태 관련 괄호 표기 제거 (권수 숫자 괄호는 유지되도록 키워드 제한)
  text = text.replace(
    /[(\[【]\s*(?:개정판|개정증보판|신개정판|양장본|양장|반양장|특별판|리커버|리커버판|초판|신판|완역본|완역|문고판|보급판|합본|큰글자도서|큰글자책|그림책|동화|소설)\s*[)\]】]/gi,
    '',
  );

  // 부제 분리 (예: "도서명 : 부제", "도서명 - 부제")
  const colonIdx = text.indexOf(':');
  if (colonIdx > 1) {
    text = text.slice(0, colonIdx);
  }
  const dashSubtitle = text.indexOf(' - ');
  if (dashSubtitle > 1) {
    text = text.slice(0, dashSubtitle);
  }

  // 모든 공백 및 일반 문장부호 제거 (한글·영문·숫자만 유지)
  return text.replace(/[\s\-_.,·•!?'"`~()[\]{}<>《》「」『』/\\|]/g, '');
}

/**
 * 저자명 비교용 정규화 (지음/글/그림/옮김 등 역할어 및 공백 제거)
 */
export function normalizeAuthor(raw: string | undefined | null): string {
  if (!raw) return '';
  return raw
    .normalize('NFC')
    .toLowerCase()
    .replace(/(?:지음|글|그림|저|엮음|옮김|원작|감수|공저|외)/g, '')
    .replace(/[\s.,·•/()[\]]/g, '');
}

/**
 * 도서 캐시 조회용 표준 키 생성 (ISBN 우선, 없으면 정규화 도서명+저자)
 */
export function buildBookCacheKey(book: {
  isbn?: string;
  normalizedIsbn?: string;
  title: string;
  author?: string;
}): string {
  const isbn = book.normalizedIsbn || normalizeIsbn(book.isbn);
  if (isbn.length >= 10) {
    return `isbn:${isbn}`;
  }
  const normTitle = normalizeBookTitle(book.title);
  const normAuthor = normalizeAuthor(book.author);
  return `title:${normTitle}::${normAuthor}`;
}

export interface DeduplicationStats {
  total: number;
  unique: number;
  inListDuplicates: number;
  ownedDuplicates: number;
}

export interface DeduplicationResult {
  books: BookInputRow[];
  stats: DeduplicationStats;
}

/**
 * 신간 신청 도서 목록을 대상으로:
 * 1) 기존 학교 도서관 소장 목록(`ownedBooks`)과 대조해 OWNED_DUP 표시
 * 2) 신청 목록 내부의 중복 도서(ISBN 동일 또는 정규화 제목 동일)를 IN_LIST_DUP 표시
 * 3) 나머지 도서를 UNIQUE로 유지
 */
export function deduplicateBooks(
  rawBooks: Omit<BookInputRow, 'normalizedIsbn' | 'duplicateStatus' | 'duplicateReason' | 'duplicateOfId'>[],
  ownedBooks: OwnedBookRow[] = [],
): DeduplicationResult {
  const ownedIsbnMap = new Map<string, OwnedBookRow>();
  const ownedTitleMap = new Map<string, OwnedBookRow>();

  for (const owned of ownedBooks) {
    const normIsbn = owned.normalizedIsbn || normalizeIsbn(owned.isbn);
    if (normIsbn.length >= 10) {
      ownedIsbnMap.set(normIsbn, owned);
    }
    const normTitle = normalizeBookTitle(owned.title);
    if (normTitle) {
      ownedTitleMap.set(normTitle, owned);
    }
  }

  const seenIsbn = new Map<string, BookInputRow>();
  const seenTitle = new Map<string, BookInputRow>();

  let unique = 0;
  let inListDuplicates = 0;
  let ownedDuplicates = 0;

  const processed: BookInputRow[] = rawBooks.map((item) => {
    const normalizedIsbn = normalizeIsbn(item.isbn);
    const normTitle = normalizeBookTitle(item.title);
    const normAuthor = normalizeAuthor(item.author);

    // 1. 기존 소장 도서 대조 (ISBN 일치 우선 -> 제목 일치 보조)
    if (normalizedIsbn.length >= 10 && ownedIsbnMap.has(normalizedIsbn)) {
      const matched = ownedIsbnMap.get(normalizedIsbn)!;
      ownedDuplicates += 1;
      return {
        ...item,
        normalizedIsbn,
        duplicateStatus: 'OWNED_DUP',
        duplicateReason: `기존 소장 도서와 ISBN 일치 (${matched.title})`,
      };
    }

    if (normTitle && ownedTitleMap.has(normTitle)) {
      const matched = ownedTitleMap.get(normTitle)!;
      const matchedAuthor = normalizeAuthor(matched.author);
      // 저자가 둘 다 있을 때는 저자 일부라도 겹치거나 한쪽이 비어 있으면 동일 도서로 판정
      const authorCompatible =
        !normAuthor ||
        !matchedAuthor ||
        normAuthor.includes(matchedAuthor) ||
        matchedAuthor.includes(normAuthor);

      if (authorCompatible) {
        ownedDuplicates += 1;
        return {
          ...item,
          normalizedIsbn,
          duplicateStatus: 'OWNED_DUP',
          duplicateReason: `기존 소장 도서와 도서명 일치 (${matched.title})`,
        };
      }
    }

    // 2. 신청 목록 내 중복 대조 (ISBN 일치)
    if (normalizedIsbn.length >= 10 && seenIsbn.has(normalizedIsbn)) {
      const original = seenIsbn.get(normalizedIsbn)!;
      inListDuplicates += 1;
      return {
        ...item,
        normalizedIsbn,
        duplicateStatus: 'IN_LIST_DUP',
        duplicateOfId: original.id,
        duplicateReason: `목록 내 ISBN 중복 (${original.title})`,
      };
    }

    // 3. 신청 목록 내 중복 대조 (정규화 도서명 일치 + 저자 호환)
    if (normTitle && seenTitle.has(normTitle)) {
      const original = seenTitle.get(normTitle)!;
      const originalAuthor = normalizeAuthor(original.author);
      const authorCompatible =
        !normAuthor ||
        !originalAuthor ||
        normAuthor.includes(originalAuthor) ||
        originalAuthor.includes(normAuthor);

      if (authorCompatible) {
        inListDuplicates += 1;
        return {
          ...item,
          normalizedIsbn,
          duplicateStatus: 'IN_LIST_DUP',
          duplicateOfId: original.id,
          duplicateReason: `목록 내 도서명 중복 (${original.title})`,
        };
      }
    }

    // 4. 신규 검토 대상
    unique += 1;
    const row: BookInputRow = {
      ...item,
      normalizedIsbn,
      duplicateStatus: 'UNIQUE',
    };

    if (normalizedIsbn.length >= 10) {
      seenIsbn.set(normalizedIsbn, row);
    }
    if (normTitle) {
      seenTitle.set(normTitle, row);
    }

    return row;
  });

  return {
    books: processed,
    stats: {
      total: processed.length,
      unique,
      inListDuplicates,
      ownedDuplicates,
    },
  };
}

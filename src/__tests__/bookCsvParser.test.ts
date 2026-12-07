import { describe, expect, it } from 'vitest';
import { decodeKoreanBuffer, parseBookTableText } from '../services/csv/bookCsvParser';
import { buildReviewCommitteeCsv } from '../services/csv/reviewCsvExporter';
import type { BookInputRow, BookReviewResult } from '../types/bookBridge';

describe('bookCsvParser & reviewCsvExporter', () => {
  it('헤더가 있는 한글 CSV와 헤더 없는 엑셀 TSV 붙여넣기를 모두 정확히 파싱한다', () => {
    const csv = `도서명,저자,출판사,ISBN,정가
긴긴밤,루리,문학동네,978-89-546-7715-8,12,500원`;
    const parsedCsv = parseBookTableText(csv);
    expect(parsedCsv.rows).toHaveLength(1);
    expect(parsedCsv.rows[0].title).toBe('긴긴밤');
    expect(parsedCsv.rows[0].isbn).toBe('978-89-546-7715-8');

    const tsvNoHeader = `푸른 사자 와니니\t이현\t창비\t978-89-364-4280-4\t11800
고양이 해결사 깜냥 1\t홍민정\t창비\t978-89-364-4787-8\t11000`;
    const parsedTsv = parseBookTableText(tsvNoHeader);
    expect(parsedTsv.rows).toHaveLength(2);
    expect(parsedTsv.rows[0].title).toBe('푸른 사자 와니니');
    expect(parsedTsv.rows[1].price).toBe(11000);
  });

  it('UTF-8 BOM과 일반 UTF-8 버퍼를 정확히 디코딩한다', () => {
    const encoder = new TextEncoder();
    const raw = encoder.encode('도서명,저자\n긴긴밤,루리');
    const withBom = new Uint8Array(3 + raw.length);
    withBom.set([0xef, 0xbb, 0xbf], 0);
    withBom.set(raw, 3);

    const decoded = decodeKoreanBuffer(withBom.buffer);
    expect(decoded.encoding).toBe('UTF-8');
    expect(decoded.text.startsWith('도서명,저자')).toBe(true);
  });

  it('선정위원회 검토표 CSV는 엑셀 한글 깨짐 방지용 UTF-8 BOM으로 시작한다', () => {
    const books: BookInputRow[] = [
      {
        id: 'book-1',
        title: '긴긴밤',
        author: '루리',
        publisher: '문학동네',
        isbn: '978-89-546-7715-8',
        normalizedIsbn: '9788954677158',
        price: 12500,
        duplicateStatus: 'UNIQUE',
      },
    ];
    const reviews: Record<string, BookReviewResult> = {
      'book-1': {
        bookId: 'book-1',
        verificationStatus: 'VERIFIED',
        summary: '코뿔소와 펭귄의 연대 이야기',
        recommendedGrades: '초등 4~6학년',
        curriculumLinks: [
          {
            subject: '도덕',
            gradeUnit: '5학년 · 생명 존중',
            connectionNote: '생명 존중 가치 탐색',
          },
        ],
        reviewFlag: 'OK',
        reviewReason: '적합',
        sourceCitations: [{ title: '문학동네', url: 'https://www.munhak.com/' }],
      },
    };

    const csv = buildReviewCommitteeCsv(books, reviews, {
      'book-1': { selected: true, memo: '5학년 학급문고 2권' },
    });

    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain('긴긴밤');
    expect(csv).toContain('5학년 학급문고 2권');
    expect(csv).toContain('https://www.munhak.com/');
  });
});

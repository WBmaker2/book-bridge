import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { DEFAULT_BUDGET_SETTINGS } from '../services/committee/budgetCalculator';
import { buildCommitteeReportHwpx } from '../services/hwpx/committeeReportHwpxBuilder';
import { HWPX_MIMETYPE } from '../services/hwpx/templates/containerXml';
import type { BookInputRow, BookReviewResult, CommitteeDecision } from '../types/bookBridge';

describe('committeeReportHwpxBuilder', () => {
  it('mimetype 최우선 STORE 헤더와 예산·선정/제외 표·특수문자 이스케이프를 포함한 심의서 .hwpx를 생성한다', async () => {
    const books: BookInputRow[] = [
      {
        id: 'book-1',
        title: '지구 & 우주 <탐험>',
        author: '김별',
        publisher: '푸른별',
        isbn: '978-89-546-7715-8',
        normalizedIsbn: '9788954677158',
        price: 14000,
        duplicateStatus: 'UNIQUE',
      },
      {
        id: 'book-2',
        title: '중복 소장 도서',
        author: '박달',
        publisher: '샘플',
        isbn: '978-89-491-6140-2',
        normalizedIsbn: '9788949161402',
        price: 11000,
        duplicateStatus: 'OWNED_DUP',
        duplicateReason: '기존 소장 도서와 ISBN 일치',
      },
    ];

    const reviews: Record<string, BookReviewResult> = {
      'book-1': {
        bookId: 'book-1',
        verificationStatus: 'VERIFIED',
        summary: '태양계와 별자리 교양 도서',
        recommendedGrades: '초등 5~6학년',
        kdcCode: '400',
        kdcLabel: '400 과학',
        curriculumLinks: [
          { subject: '과학', gradeUnit: '5학년 1학기 · 태양계', connectionNote: '단원 연계' },
        ],
        reviewFlag: 'OK',
        reviewReason: '적합',
        sourceCitations: [],
      },
    };

    const decisions: Record<string, CommitteeDecision> = {
      'book-1': { selected: true, memo: '과학실 비치', quantity: 3 },
    };

    const out = await buildCommitteeReportHwpx(books, reviews, decisions, {
      ...DEFAULT_BUDGET_SETTINGS,
      schoolName: '한빛초등학교 도서관',
      meetingDate: '2026-03-15',
      committeeChair: '홍길동',
      discountRatePercent: 10,
      targetBudget: 500000,
    });

    // ZIP 첫 엔트리 mimetype STORE 검증
    const bytes = out.data;
    expect(bytes[8] | (bytes[9] << 8)).toBe(0);
    const nameLen = bytes[26] | (bytes[27] << 8);
    expect(new TextDecoder().decode(bytes.slice(30, 30 + nameLen))).toBe('mimetype');

    const loaded = await JSZip.loadAsync(out.data);
    expect(await loaded.file('mimetype')?.async('string')).toBe(HWPX_MIMETYPE);
    const sectionXml = (await loaded.file('Contents/section0.xml')?.async('string')) ?? '';

    expect(sectionXml).toContain('도서선정위원회 신간 도서 심의 결과보고서');
    expect(sectionXml).toContain('한빛초등학교 도서관');
    expect(sectionXml).toContain('지구 &amp; 우주 &lt;탐험&gt;');
    expect(sectionXml).toContain('37,800원'); // 14000 * 3 * 0.9
    expect(sectionXml).toContain('기존 소장 중복');
  });
});

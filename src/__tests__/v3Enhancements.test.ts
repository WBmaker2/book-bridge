import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  lookupPublicBookCatalog,
  parseKdcMajorFromClassNo,
} from '../services/catalog/publicCatalogClient';
import { DEFAULT_BUDGET_SETTINGS } from '../services/committee/budgetCalculator';
import { buildEdufineBudgetXlsx } from '../services/committee/edufineExporter';
import { parseExcelArrayBuffer } from '../services/csv/bookExcelParser';
import { buildOfflineFallbackOneBookPackage } from '../services/gemini/oneBookGenerator';
import { buildOfflineFallbackWorksheet } from '../services/gemini/worksheetGenerator';
import {
  buildAnnualCollectionReportHwpx,
  buildParentNewsletterHwpx,
  buildParentNoticeText,
} from '../services/hwpx/newsletterHwpxBuilder';
import { buildStudentWorksheetHwpx } from '../services/hwpx/readingWorksheetHwpxBuilder';
import { HWPX_MIMETYPE } from '../services/hwpx/templates/containerXml';
import {
  buildStudentPlayShareUrl,
  countCompletedBingoLines,
  decodeStudentPlayToken,
  extractPlayTokenFromHash,
} from '../services/share/studentShareCodec';
import {
  parseSessionBundle,
  serializeSessionBundle,
} from '../services/storage/sessionJsonCodec';
import type {
  BookInputRow,
  BookReviewResult,
  CommitteeDecision,
  SemesterArchiveRecord,
} from '../types/bookBridge';

const sampleBook: BookInputRow = {
  id: 'book-1',
  title: '긴긴밤',
  author: '루리',
  publisher: '문학동네',
  isbn: '978-89-546-7715-8',
  normalizedIsbn: '9788954677158',
  price: 12500,
  duplicateStatus: 'UNIQUE',
};

const sampleReview: BookReviewResult = {
  bookId: 'book-1',
  verificationStatus: 'VERIFIED',
  summary: '코뿔소 노든과 어린 펭귄의 연대를 그린 창작 동화입니다.',
  recommendedGrades: '초등 4~6학년',
  kdcCode: '800',
  kdcLabel: '800 문학',
  curriculumLinks: [
    {
      subject: '국어',
      gradeUnit: '5학년 1학기 · 작품 감상',
      connectionNote: '인물의 삶과 가치관 탐색',
    },
  ],
  reviewFlag: 'OK',
  reviewReason: '온책읽기 적합',
  sourceCitations: [{ title: '문학동네', url: 'https://www.munhak.com/' }],
};

describe('BookBridge v3 고도화 통합 단위 테스트', () => {
  it('학교 프로필 · 검토 세션 JSON 직렬화/역직렬화 및 잘못된 파일 거부를 검증한다', () => {
    const json = serializeSessionBundle({
      config: { schoolLevel: '초등', targetGrades: ['초등 고(5~6)'], batchSize: 10 },
      budgetSettings: { ...DEFAULT_BUDGET_SETTINGS, schoolName: '푸른초등학교' },
      books: [sampleBook],
      ownedBooks: [],
      reviews: { 'book-1': sampleReview },
      decisions: { 'book-1': { selected: true, memo: '온책읽기', quantity: 5 } },
      worksheets: {},
      oneBookPackages: {},
      cardQuotes: { 'book-1': '강력 추천!' },
      cardCovers: {},
      semesterArchives: [],
    });

    const parsed = parseSessionBundle(json);
    expect(parsed.budgetSettings.schoolName).toBe('푸른초등학교');
    expect(parsed.books).toHaveLength(1);
    expect(parsed.decisions['book-1'].quantity).toBe(5);

    expect(() => parseSessionBundle('{"format":"unknown"}')).toThrow();
    expect(() => parseSessionBundle('not-json')).toThrow();
  });

  it('공공 서지 API(도서관 정보나루 / Google Books 폴백)로 KDC 분류번호와 표지 URL을 추출한다', async () => {
    expect(parseKdcMajorFromClassNo('813.8')).toBe('800');
    expect(parseKdcMajorFromClassNo('408')).toBe('400');
    expect(parseKdcMajorFromClassNo('004.6')).toBe('000');

    const mockFetch = (async (url: string | URL) => {
      const u = String(url);
      if (u.includes('data4library.kr')) {
        return new Response(
          JSON.stringify({
            response: {
              detail: [
                {
                  book: {
                    bookname: '긴긴밤',
                    authors: '루리',
                    publisher: '문학동네',
                    publication_year: '2021',
                    class_no: '813.8',
                    bookImageURL: 'http://image.aladin.co.kr/cover.jpg',
                  },
                },
              ],
            },
          }),
          { status: 200 },
        );
      }
      return new Response('{}', { status: 404 });
    }) as unknown as typeof fetch;

    const meta = await lookupPublicBookCatalog(sampleBook, {
      data4LibraryKey: 'demo-key',
      fetchFn: mockFetch,
    });
    expect(meta?.source).toBe('DATA4LIBRARY');
    expect(meta?.kdcCode).toBe('800');
    expect(meta?.coverImageUrl).toBe('https://image.aladin.co.kr/cover.jpg');
  });

  it('K-에듀파인 산출기초서(.xlsx) 2개 시트를 생성하고 다시 파싱했을 때 금액·합계가 일치한다', async () => {
    const decisions: Record<string, CommitteeDecision> = {
      'book-1': { selected: true, memo: '5학년 학급문고', quantity: 4 },
    };
    const out = await buildEdufineBudgetXlsx(
      [sampleBook],
      { 'book-1': sampleReview },
      decisions,
      { ...DEFAULT_BUDGET_SETTINGS, schoolName: '한빛초', discountRatePercent: 10 },
    );

    expect(out.filename).toContain('K에듀파인_도서구입_산출기초서');
    const parsed = await parseExcelArrayBuffer(out.data.buffer as ArrayBuffer);
    expect(parsed.sheets.map((s) => s.name)).toEqual(['산출기초서_요약', '선정도서_구입내역']);
    // 12500 * 4 = 50000 -> 10% 할인 = 45000
    const detailFlat = parsed.sheets[1].matrix.flat().join(' ');
    expect(detailFlat).toContain('50000');
    expect(detailFlat).toContain('45000');
    expect(detailFlat).toContain('합계');
  });

  it('학부모 가정통신문(.hwpx), 알리미 공지, 학기 누적 장서 개발 보고서(.hwpx)를 정상 생성한다', async () => {
    const decisions: Record<string, CommitteeDecision> = {
      'book-1': { selected: true, memo: '', quantity: 2 },
    };
    const notice = buildParentNoticeText(
      [sampleBook],
      { 'book-1': sampleReview },
      decisions,
      DEFAULT_BUDGET_SETTINGS,
    );
    expect(notice).toContain('신간 도서 안내 가정통신문');
    expect(notice).toContain('긴긴밤');

    const newsletter = await buildParentNewsletterHwpx(
      [sampleBook],
      { 'book-1': sampleReview },
      decisions,
      DEFAULT_BUDGET_SETTINGS,
    );
    const nlZip = await JSZip.loadAsync(newsletter.data);
    expect(await nlZip.file('mimetype')?.async('string')).toBe(HWPX_MIMETYPE);
    const nlXml = (await nlZip.file('Contents/section0.xml')?.async('string')) ?? '';
    expect(nlXml).toContain('가 정 통 신 문');
    expect(nlXml).toContain('긴긴밤');

    const archives: SemesterArchiveRecord[] = [
      {
        id: 'sem-2026-1',
        semesterLabel: '2026-1학기',
        savedAt: '2026-03-10T00:00:00Z',
        schoolName: '한빛초',
        selectedTitleCount: 10,
        totalCopyCount: 25,
        listPriceTotal: 320000,
        discountedTotal: 288000,
        discountRatePercent: 10,
        targetBudget: 500000,
        kdcCounts: { '800': 6, '400': 4 },
        gradeCounts: { '초등 4~6학년': 10 },
        sampleTitles: ['긴긴밤'],
      },
    ];
    const annual = await buildAnnualCollectionReportHwpx(archives, '한빛초');
    const annZip = await JSZip.loadAsync(annual.data);
    const annXml = (await annZip.file('Contents/section0.xml')?.async('string')) ?? '';
    expect(annXml).toContain('2026-1학기');
    expect(annXml).toContain('288,000원');
  });

  it('학생 참여형 #play= 공유 URL 인코딩/디코딩과 빙고 완성 줄 수 판정이 정확히 동작한다', async () => {
    const pkg = buildOfflineFallbackOneBookPackage(
      sampleBook,
      sampleReview,
      '초등 고(5~6)',
      4,
      3,
    );
    const shareUrl = await buildStudentPlayShareUrl(
      sampleBook,
      pkg,
      'https://wbmaker2.github.io/book-bridge/',
    );
    const hashPart = shareUrl.slice(shareUrl.indexOf('#'));
    const token = extractPlayTokenFromHash(hashPart);
    expect(token).toBeTruthy();

    const decoded = await decodeStudentPlayToken(token!);
    expect(decoded?.bookTitle).toBe('긴긴밤');
    expect(decoded?.quizItems.length).toBe(pkg.quizItems.length);
    expect(decoded?.bingoBoard.cells).toHaveLength(9);

    // 3x3: 첫 가로줄(0,1,2) + 주대각선(0,4,8) = 2줄 완성
    expect(countCompletedBingoLines(3, new Set([0, 1, 2, 4, 8]))).toBe(2);
    // 4x4: 첫 세로줄(0,4,8,12) = 1줄 완성
    expect(countCompletedBingoLines(4, new Set([0, 4, 8, 12]))).toBe(1);
  });

  it('다문화 이중언어(베트남어/영어) 독후활동지 생성 및 .hwpx 병기 출력을 검증한다', async () => {
    const ws = buildOfflineFallbackWorksheet(
      sampleBook,
      sampleReview,
      '초등 중(3~4)',
      'CURRICULUM',
      'VI',
    );
    expect(ws.beforeReadingTranslation).toContain('bìa và tên sách');
    expect(ws.afterReadingQuestions[0].translatedQuestion).toBeTruthy();

    const out = await buildStudentWorksheetHwpx(sampleBook, sampleReview, ws);
    const zip = await JSZip.loadAsync(out.data);
    const xml = (await zip.file('Contents/section0.xml')?.async('string')) ?? '';
    expect(xml).toContain('bìa và tên sách');
  });
});

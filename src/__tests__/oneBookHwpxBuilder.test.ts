import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { buildOfflineFallbackOneBookPackage } from '../services/gemini/oneBookGenerator';
import {
  buildOneBookUnitQuizHwpx,
  buildReadingBingoHwpx,
} from '../services/hwpx/oneBookHwpxBuilder';
import { HWPX_MIMETYPE } from '../services/hwpx/templates/containerXml';
import {
  generateQrSvgString,
  resolveCardQrUrl,
} from '../services/qr/qrCodeGenerator';
import type { BookInputRow, BookReviewResult } from '../types/bookBridge';

const sampleBook: BookInputRow = {
  id: 'book-1',
  title: '긴긴밤 & 바다 <이야기>',
  author: '루리',
  publisher: '문학동네',
  isbn: '978-89-546-7715-8',
  normalizedIsbn: '9788954677158',
  duplicateStatus: 'UNIQUE',
};

const sampleReview: BookReviewResult = {
  bookId: 'book-1',
  verificationStatus: 'VERIFIED',
  summary: '코뿔소 노든과 어린 펭귄의 연대 이야기',
  recommendedGrades: '초등 4~6학년',
  curriculumLinks: [
    { subject: '국어', gradeUnit: '5학년 1학기 · 작품 감상', connectionNote: '인물의 삶 이해' },
  ],
  reviewFlag: 'OK',
  reviewReason: '온책읽기 우수 도서',
  sourceCitations: [{ title: '문학동네', url: 'https://www.munhak.com/book/1' }],
};

describe('oneBookHwpxBuilder & qrCodeGenerator', () => {
  it('6차시 온책읽기 수업안·퀴즈 .hwpx와 4x4 독서 빙고판 .hwpx를 정상 생성한다', async () => {
    const pkg = buildOfflineFallbackOneBookPackage(
      sampleBook,
      sampleReview,
      '초등 고(5~6)',
      6,
      4,
    );

    expect(pkg.sessions).toHaveLength(6);
    expect(pkg.quizItems.length).toBeGreaterThanOrEqual(6);
    expect(pkg.bingoBoard.cells).toHaveLength(16);

    const unitOut = await buildOneBookUnitQuizHwpx(sampleBook, sampleReview, pkg);
    const unitZip = await JSZip.loadAsync(unitOut.data);
    expect(await unitZip.file('mimetype')?.async('string')).toBe(HWPX_MIMETYPE);
    const unitXml = (await unitZip.file('Contents/section0.xml')?.async('string')) ?? '';
    expect(unitXml).toContain('긴긴밤 &amp; 바다 &lt;이야기&gt;');
    expect(unitXml).toContain('6차시');
    expect(unitXml).toContain('교사용 퀴즈 정답 및 해설');

    const bingoOut = await buildReadingBingoHwpx(sampleBook, pkg);
    const bingoZip = await JSZip.loadAsync(bingoOut.data);
    const bingoXml = (await bingoZip.file('Contents/section0.xml')?.async('string')) ?? '';
    expect(bingoXml).toContain('4×4');
    expect(bingoXml).toContain('16.');
  });

  it('도서 출처 URL과 공통 학급 독서록 URL에 대해 유효한 오프라인 SVG QR 코드를 생성한다', async () => {
    const sourceResolved = resolveCardQrUrl(sampleBook, sampleReview, 'BOOK_SOURCE');
    expect(sourceResolved.url).toBe('https://www.munhak.com/book/1');

    const fallbackResolved = resolveCardQrUrl(sampleBook, undefined, 'BOOK_SOURCE');
    expect(fallbackResolved.url).toContain('nl.go.kr');
    expect(fallbackResolved.url).toContain('9788954677158');

    const customResolved = resolveCardQrUrl(
      sampleBook,
      sampleReview,
      'CUSTOM_URL',
      'https://padlet.com/class5/reading',
    );
    expect(customResolved.url).toBe('https://padlet.com/class5/reading');

    const svg = await generateQrSvgString(sourceResolved.url, '#1B5E4B');
    expect(svg).toContain('<svg');
    expect(svg).toContain('#1B5E4B');
  });
});

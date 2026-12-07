import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import {
  buildBatchWorksheetsZip,
  buildStudentWorksheetHwpx,
  buildTeacherGuideHwpx,
} from '../services/hwpx/readingWorksheetHwpxBuilder';
import { HWPX_MIMETYPE } from '../services/hwpx/templates/containerXml';
import { xmlEscape } from '../services/hwpx/xmlEscape';
import type { BookInputRow, BookReviewResult, ReadingWorksheet } from '../types/bookBridge';

const sampleBookWithSpecialChars: BookInputRow = {
  id: 'book-special',
  title: '지구 & 우주 <비밀> "탐험" 노트',
  author: '김별 & 박달',
  publisher: '푸른별<출판>',
  isbn: '978-89-1234-567-8',
  normalizedIsbn: '9788912345678',
  duplicateStatus: 'UNIQUE',
};

const sampleReview: BookReviewResult = {
  bookId: 'book-special',
  verificationStatus: 'VERIFIED',
  summary: '어린이들이 지구와 우주의 연결 고리를 탐구하는 과학 교양서입니다.',
  recommendedGrades: '초등 5~6학년',
  curriculumLinks: [
    {
      subject: '과학',
      gradeUnit: '5학년 1학기 · 태양계와 별',
      connectionNote: '행성의 특징과 밤하늘 별자리 관찰 단원과 연계됩니다.',
    },
  ],
  reviewFlag: 'OK',
  reviewReason: '초등 과학 교과 연계 우수 도서',
  sourceCitations: [{ title: '출판사', url: 'https://example.com' }],
};

function makeWorksheet(targetGrade: ReadingWorksheet['targetGrade']): ReadingWorksheet {
  return {
    bookId: 'book-special',
    worksheetTitle: `『${sampleBookWithSpecialChars.title}』 독후활동지`,
    targetGrade,
    activityStyle: 'CURRICULUM',
    beforeReadingPrompt: '책 제목의 "비밀"은 무엇을 뜻할까요? & 어떤 별이 궁금한가요?',
    duringReadingPrompts: ['기억에 남는 행성 특징 표시하기', '새로 알게 된 과학 용어 적기'],
    afterReadingQuestions: [
      {
        question: '지구와 다른 행성의 가장 큰 차이점은 무엇인가요?',
        guidanceHint: '온도, 대기, 물의 유무를 비교해 보세요.',
        boxHeightLines: 4,
      },
      {
        question: '우주 탐사대가 된다면 가 보고 싶은 곳 <1곳>을 고르고 이유를 써 보세요.',
        guidanceHint: '책 속 근거를 함께 적어 보세요.',
        boxHeightLines: 5,
      },
    ],
    creativeActivity: {
      title: '미래 우주 기지 설계도 & 소개글',
      instruction: '내가 설계한 우주 기지를 그리고 특징을 설명해 보세요.',
      boxType: 'DRAW_AND_WRITE',
    },
    teacherGuide: {
      discussionPoints: [
        '인류가 우주를 탐사해야 하는 이유는 무엇일까요?',
        '지구를 지키기 위해 우주 과학 기술이 어떻게 쓰이고 있을까요?',
      ],
      curriculumGoal: '태양계 행성의 특징을 비교하고 과학적 상상력을 글과 그림으로 표현할 수 있다.',
      teachingTips: '모둠별 행성 카드 활동과 함께 진행하면 참여도가 높아집니다.',
    },
  };
}

describe('readingWorksheetHwpxBuilder', () => {
  it('mimetype이 ZIP의 최우선 엔트리로 무압축(STORE) 저장되고 필수 OWPML 파일이 포함된다', async () => {
    const worksheet = makeWorksheet('초등 고(5~6)');
    const output = await buildStudentWorksheetHwpx(sampleBookWithSpecialChars, sampleReview, worksheet);

    // ZIP Local File Header 검증: 첫 번째 엔트리 파일명이 "mimetype"이고 compression method가 0(STORE)
    const bytes = output.data;
    // PK\x03\x04 시그니처 확인
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);
    // compression method (offset 8..9 little-endian) === 0 (STORE)
    const compressionMethod = bytes[8] | (bytes[9] << 8);
    expect(compressionMethod).toBe(0);
    // filename length (offset 26..27) === 8 ("mimetype")
    const fileNameLength = bytes[26] | (bytes[27] << 8);
    const firstFileName = new TextDecoder().decode(bytes.slice(30, 30 + fileNameLength));
    expect(firstFileName).toBe('mimetype');

    const loaded = await JSZip.loadAsync(output.data);
    expect(await loaded.file('mimetype')?.async('string')).toBe(HWPX_MIMETYPE);
    expect(loaded.file('META-INF/container.xml')).toBeTruthy();
    expect(loaded.file('Contents/content.hpf')).toBeTruthy();
    expect(loaded.file('Contents/header.xml')).toBeTruthy();
    expect(loaded.file('Contents/section0.xml')).toBeTruthy();
  });

  it('도서명 및 발문의 특수문자(&, <, >, ")를 XML 엔티티로 안전하게 이스케이프한다', async () => {
    expect(xmlEscape('A & B <C> "D" \'E\'')).toBe('A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos;');

    const worksheet = makeWorksheet('초등 고(5~6)');
    const output = await buildStudentWorksheetHwpx(sampleBookWithSpecialChars, sampleReview, worksheet);
    const loaded = await JSZip.loadAsync(output.data);
    const sectionXml = (await loaded.file('Contents/section0.xml')?.async('string')) ?? '';
    const hpfXml = (await loaded.file('Contents/content.hpf')?.async('string')) ?? '';

    expect(sectionXml).toContain('지구 &amp; 우주 &lt;비밀&gt; &quot;탐험&quot; 노트');
    expect(sectionXml).not.toContain('<비밀>');
    expect(hpfXml).toContain('지구 &amp; 우주 &lt;비밀&gt;');
  });

  it('저학년(초 1~2)과 고학년(초 5~6) 템플릿에 따라 글꼴 스타일(charPrIDRef)이 자동 전환된다', async () => {
    const lowerOut = await buildStudentWorksheetHwpx(
      sampleBookWithSpecialChars,
      sampleReview,
      makeWorksheet('초등 저(1~2)'),
    );
    const upperOut = await buildStudentWorksheetHwpx(
      sampleBookWithSpecialChars,
      sampleReview,
      makeWorksheet('초등 고(5~6)'),
    );

    const lowerXml =
      (await (await JSZip.loadAsync(lowerOut.data)).file('Contents/section0.xml')?.async('string')) ?? '';
    const upperXml =
      (await (await JSZip.loadAsync(upperOut.data)).file('Contents/section0.xml')?.async('string')) ?? '';

    // 저학년은 큰 본문/질문 글꼴(charPrIDRef="6", "7"), 고학년은 기본/논술 글꼴(charPrIDRef="8") 사용
    expect(lowerXml).toContain('charPrIDRef="7"');
    expect(upperXml).toContain('charPrIDRef="8"');
  });

  it('교사용 지도안 .hwpx와 일괄 ZIP 패키지를 정상 생성한다', async () => {
    const ws = makeWorksheet('중등(1~3)');
    const teacherOut = await buildTeacherGuideHwpx(sampleBookWithSpecialChars, sampleReview, ws);
    const teacherZip = await JSZip.loadAsync(teacherOut.data);
    const teacherSection =
      (await teacherZip.file('Contents/section0.xml')?.async('string')) ?? '';
    expect(teacherSection).toContain('학급 토론 및 모둠 토의 발문 가이드');
    expect(teacherSection).toContain('인류가 우주를 탐사해야 하는 이유는 무엇일까요?');

    const batchZip = await buildBatchWorksheetsZip(
      [{ book: sampleBookWithSpecialChars, review: sampleReview, worksheet: ws }],
      {
        books: [sampleBookWithSpecialChars],
        reviews: { [sampleBookWithSpecialChars.id]: sampleReview },
        decisions: { [sampleBookWithSpecialChars.id]: { selected: true, memo: '과학 연계 추천' } },
      },
    );

    const loadedBatch = await JSZip.loadAsync(batchZip.data);
    const paths = Object.keys(loadedBatch.files);
    expect(paths.some((p) => p.startsWith('학생용_독후활동지/') && p.endsWith('.hwpx'))).toBe(true);
    expect(paths.some((p) => p.startsWith('교사용_독서지도안/') && p.endsWith('.hwpx'))).toBe(true);
    expect(paths).toContain('도서선정위원회_검토표.csv');
  });
});

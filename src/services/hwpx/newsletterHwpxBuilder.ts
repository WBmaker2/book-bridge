import type {
  BookInputRow,
  BookReviewResult,
  BudgetSettings,
  CommitteeDecision,
  SemesterArchiveRecord,
} from '../../types/bookBridge';
import { KDC_CATEGORIES, resolveBookKdc } from '../kdc/kdcClassifier';
import {
  buildHwpxSectionOpeningPara,
  buildHwpxTableParagraph,
  buildHwpxTextParagraph,
  createHwpxXmlContext,
  HWPX_CONTENT_WIDTH,
  packageHwpxDocument,
  wrapHwpxSectionXml,
  type HwpxBuildOutput,
  type HwpxTableCellSpec,
} from './hwpxPackager';
import { sanitizeFilename } from './xmlEscape';

/**
 * 하이클래스 · e알리미 · 클래스팅용 학부모 신간 안내 텍스트 공지 생성
 */
export function buildParentNoticeText(
  books: BookInputRow[],
  reviews: Record<string, BookReviewResult>,
  decisions: Record<string, CommitteeDecision>,
  settings: BudgetSettings,
): string {
  const selected = books.filter(
    (b) => b.duplicateStatus === 'UNIQUE' && decisions[b.id]?.selected && reviews[b.id],
  );
  const target =
    selected.length > 0
      ? selected
      : books.filter(
          (b) => b.duplicateStatus === 'UNIQUE' && reviews[b.id]?.verificationStatus !== 'NOT_FOUND',
        );

  const lines = target.slice(0, 15).map((book, idx) => {
    const rev = reviews[book.id];
    const kdc = resolveBookKdc(book, rev);
    const curr = rev?.curriculumLinks?.[0]
      ? `[${rev.curriculumLinks[0].subject}] ${rev.curriculumLinks[0].gradeUnit}`
      : '범교과 독서';
    return `${idx + 1}. 『${book.title}』 (${book.author || '저자 미상'} · ${book.publisher || '출판사'})
   • 분류/권장: ${kdc.shortLabel} · ${rev?.recommendedGrades ?? '-'}
   • 교과 연계: ${curr}
   • 도서 소개: ${rev?.summary ?? ''}`;
  });

  return `[${settings.schoolName || '학교 도서관'} 신간 도서 안내 가정통신문]

학부모님, 안녕하십니까?
가정에 건강과 행복이 가득하시길 기원합니다.
우리 학교 도서관에 새롭게 비치되는 교과 연계 신간 도서 ${target.length}종을 안내해 드립니다. 자녀와 함께 흥미로운 책을 골라 대화를 나누어 보시길 권장합니다.

${lines.join('\n\n')}

※ 안내된 도서는 정리 작업이 완료되는 대로 학교 도서관 신간 코너에서 대출할 수 있습니다.
${settings.meetingDate || new Date().toISOString().slice(0, 10)}  ${settings.schoolName || '학교 도서관'}`;
}

/**
 * 학부모 배부용 이달의 신간 도서 안내 가정통신문(.hwpx) 생성
 */
export async function buildParentNewsletterHwpx(
  books: BookInputRow[],
  reviews: Record<string, BookReviewResult>,
  decisions: Record<string, CommitteeDecision>,
  settings: BudgetSettings,
): Promise<HwpxBuildOutput> {
  const ctx = createHwpxXmlContext();
  const selected = books.filter(
    (b) => b.duplicateStatus === 'UNIQUE' && decisions[b.id]?.selected && reviews[b.id],
  );
  const target =
    selected.length > 0
      ? selected
      : books.filter(
          (b) => b.duplicateStatus === 'UNIQUE' && reviews[b.id]?.verificationStatus !== 'NOT_FOUND',
        );

  const parts: string[] = [buildHwpxSectionOpeningPara(ctx)];
  const school = settings.schoolName || '학교 도서관';
  const dateStr = settings.meetingDate || new Date().toISOString().slice(0, 10);

  parts.push(buildHwpxTextParagraph(ctx, '가 정 통 신 문', 1, 1));
  parts.push(
    buildHwpxTextParagraph(
      ctx,
      `${school}  |  발행일: ${dateStr}  |  제목: 새 학기 교과 연계 신간 도서 안내`,
      1,
      2,
    ),
  );

  // 인사말 박스
  parts.push(
    buildHwpxTableParagraph(
      ctx,
      [
        [
          {
            colAddr: 0,
            rowAddr: 0,
            width: HWPX_CONTENT_WIDTH,
            height: 3600,
            borderFillIDRef: 5,
            paragraphsXml: [
              buildHwpxTextParagraph(
                ctx,
                '학부모님 안녕하십니까? 늘 우리 학교 독서교육에 따뜻한 관심을 보내 주셔서 감사드립니다.',
                4,
                0,
              ),
              buildHwpxTextParagraph(
                ctx,
                `도서선정위원회 심의를 거쳐 새로 구비하는 교과 연계 신간 도서 ${target.length}종을 소개합니다. 가정에서도 자녀와 함께 책 속 질문을 나누어 보시길 바랍니다.`,
                4,
                0,
              ),
            ].join('\n'),
          },
        ],
      ],
      1,
      3600,
    ),
  );

  // 신간 추천 목록 표
  parts.push(buildHwpxTextParagraph(ctx, `■ 주요 신간 추천 도서 안내 (${target.length}종)`, 2, 3));
  const colW = [3000, 13458, 8000, 26000];
  const rows: HwpxTableCellSpec[][] = [
    ['번호', '도서명 / 저자·출판사', '권장 학년 · 분야', '핵심 소개 및 교과 연계'].map(
      (label, cIdx) => ({
        colAddr: cIdx,
        rowAddr: 0,
        width: colW[cIdx],
        height: 1900,
        borderFillIDRef: 3,
        paragraphsXml: buildHwpxTextParagraph(ctx, label, 3, 4),
      }),
    ),
    ...target.map((book, idx) => {
      const rev = reviews[book.id];
      const kdc = resolveBookKdc(book, rev);
      const curr = rev?.curriculumLinks?.[0]
        ? `연계: [${rev.curriculumLinks[0].subject}] ${rev.curriculumLinks[0].gradeUnit}`
        : '';
      return [
        {
          colAddr: 0,
          rowAddr: idx + 1,
          width: colW[0],
          height: 2800,
          borderFillIDRef: 2,
          paragraphsXml: buildHwpxTextParagraph(ctx, String(idx + 1), 3, 0),
        },
        {
          colAddr: 1,
          rowAddr: idx + 1,
          width: colW[1],
          height: 2800,
          borderFillIDRef: 2,
          paragraphsXml: buildHwpxTextParagraph(
            ctx,
            `『${book.title}』 (${book.author || '-'} · ${book.publisher || '-'})`,
            4,
            8,
          ),
        },
        {
          colAddr: 2,
          rowAddr: idx + 1,
          width: colW[2],
          height: 2800,
          borderFillIDRef: 2,
          paragraphsXml: buildHwpxTextParagraph(
            ctx,
            `${rev?.recommendedGrades ?? '-'} / ${kdc.shortLabel}`,
            3,
            5,
          ),
        },
        {
          colAddr: 3,
          rowAddr: idx + 1,
          width: colW[3],
          height: 2800,
          borderFillIDRef: 2,
          paragraphsXml: [
            buildHwpxTextParagraph(ctx, rev?.summary ?? '', 4, 0),
            curr ? buildHwpxTextParagraph(ctx, curr, 4, 5) : '',
          ]
            .filter(Boolean)
            .join('\n'),
        },
      ];
    }),
  ];

  parts.push(
    buildHwpxTableParagraph(ctx, rows, 4, 1900 + Math.max(1, target.length) * 2800),
  );

  parts.push(buildHwpxTextParagraph(ctx, `${dateStr}`, 1, 0));
  parts.push(buildHwpxTextParagraph(ctx, `${school}장`, 1, 3));

  const section0 = wrapHwpxSectionXml(parts);
  const filename = `${sanitizeFilename(school, 20)}_신간안내_가정통신문_${dateStr}.hwpx`;
  return packageHwpxDocument(`${school} 신간 도서 안내 가정통신문`, section0, filename);
}

/**
 * 학기 누적 연간 장서 개발 분석 리포트(.hwpx) 생성
 */
export async function buildAnnualCollectionReportHwpx(
  archives: SemesterArchiveRecord[],
  schoolName = '학교 도서관',
): Promise<HwpxBuildOutput> {
  const ctx = createHwpxXmlContext();
  const parts: string[] = [buildHwpxSectionOpeningPara(ctx)];

  const totalTitles = archives.reduce((s, a) => s + a.selectedTitleCount, 0);
  const totalCopies = archives.reduce((s, a) => s + a.totalCopyCount, 0);
  const totalSpent = archives.reduce((s, a) => s + a.discountedTotal, 0);

  parts.push(buildHwpxTextParagraph(ctx, '학교 도서관 학기 누적 장서 개발 분석 보고서', 1, 1));
  parts.push(
    buildHwpxTextParagraph(
      ctx,
      `${schoolName}  |  누적 학기: ${archives.length}개  |  총 구입: ${totalTitles}종 / ${totalCopies}권 (${totalSpent.toLocaleString()}원)`,
      1,
      2,
    ),
  );

  // 1. 학기별 구입 추이 표
  parts.push(buildHwpxTextParagraph(ctx, '1. 학기별 신간 도서 구입 추이', 2, 3));
  const colW = [9000, 9000, 9000, 11458, 12000];
  const semRows: HwpxTableCellSpec[][] = [
    ['학기 구분', '선정 종수', '총 구입 부수', '실구입액(할인)', '주요 비치 도서'].map(
      (label, cIdx) => ({
        colAddr: cIdx,
        rowAddr: 0,
        width: colW[cIdx],
        height: 1900,
        borderFillIDRef: 3,
        paragraphsXml: buildHwpxTextParagraph(ctx, label, 3, 4),
      }),
    ),
    ...archives.map((rec, idx) => [
      {
        colAddr: 0,
        rowAddr: idx + 1,
        width: colW[0],
        height: 2200,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, rec.semesterLabel, 3, 8),
      },
      {
        colAddr: 1,
        rowAddr: idx + 1,
        width: colW[1],
        height: 2200,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, `${rec.selectedTitleCount}종`, 3, 0),
      },
      {
        colAddr: 2,
        rowAddr: idx + 1,
        width: colW[2],
        height: 2200,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, `${rec.totalCopyCount}권`, 3, 0),
      },
      {
        colAddr: 3,
        rowAddr: idx + 1,
        width: colW[3],
        height: 2200,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(
          ctx,
          `${rec.discountedTotal.toLocaleString()}원`,
          3,
          0,
        ),
      },
      {
        colAddr: 4,
        rowAddr: idx + 1,
        width: colW[4],
        height: 2200,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(
          ctx,
          rec.sampleTitles.slice(0, 2).join(', ') || '-',
          4,
          5,
        ),
      },
    ]),
  ];

  parts.push(buildHwpxTableParagraph(ctx, semRows, 5, 1900 + Math.max(1, archives.length) * 2200));

  // 2. 누적 KDC 주제별 장서 분포 표
  parts.push(buildHwpxTextParagraph(ctx, '2. 누적 KDC 000~900 주제별 장서 분포', 2, 3));
  const kdcAgg = KDC_CATEGORIES.map((cat) => {
    const cnt = archives.reduce((s, a) => s + (a.kdcCounts[cat.code] ?? 0), 0);
    return { cat, cnt, pct: totalTitles > 0 ? Math.round((cnt / totalTitles) * 100) : 0 };
  }).filter((item) => item.cnt > 0);

  const kdcColW = [16000, 14000, 20458];
  const kdcRows: HwpxTableCellSpec[][] = [
    ['KDC 주제 분류', '누적 구입 종수', '전체 비중 (%)'].map((label, cIdx) => ({
      colAddr: cIdx,
      rowAddr: 0,
      width: kdcColW[cIdx],
      height: 1800,
      borderFillIDRef: 3,
      paragraphsXml: buildHwpxTextParagraph(ctx, label, 3, 4),
    })),
    ...kdcAgg.map((item, idx) => [
      {
        colAddr: 0,
        rowAddr: idx + 1,
        width: kdcColW[0],
        height: 1900,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, item.cat.shortLabel, 3, 8),
      },
      {
        colAddr: 1,
        rowAddr: idx + 1,
        width: kdcColW[1],
        height: 1900,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, `${item.cnt}종`, 3, 0),
      },
      {
        colAddr: 2,
        rowAddr: idx + 1,
        width: kdcColW[2],
        height: 1900,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, `${item.pct}%`, 3, 0),
      },
    ]),
  ];

  parts.push(buildHwpxTableParagraph(ctx, kdcRows, 3, 1800 + Math.max(1, kdcAgg.length) * 1900));

  const section0 = wrapHwpxSectionXml(parts);
  const datePart = new Date().toISOString().slice(0, 10);
  const filename = `${sanitizeFilename(schoolName, 20)}_누적_장서개발_분석보고서_${datePart}.hwpx`;
  return packageHwpxDocument('학교 도서관 학기 누적 장서 개발 분석 보고서', section0, filename);
}

import type {
  BookInputRow,
  BookReviewResult,
  OneBookPackage,
} from '../../../types/bookBridge';
import {
  buildHwpxSectionOpeningPara,
  buildHwpxTableParagraph,
  buildHwpxTextParagraph,
  createHwpxXmlContext,
  HWPX_CONTENT_WIDTH,
  wrapHwpxSectionXml,
  type HwpxTableCellSpec,
} from '../hwpxPackager';

/**
 * 온책읽기 차시별 수업 계획표 + 학급 독서 골든벨 퀴즈(학생용 + 교사용 정답표) section0.xml
 */
export function buildOneBookUnitAndQuizSectionXml(
  book: BookInputRow,
  review: BookReviewResult | undefined,
  pkg: OneBookPackage,
): string {
  const ctx = createHwpxXmlContext();
  const parts: string[] = [buildHwpxSectionOpeningPara(ctx)];

  parts.push(buildHwpxTextParagraph(ctx, pkg.unitTitle, 1, 1));
  parts.push(
    buildHwpxTextParagraph(
      ctx,
      `도서: 『${book.title}』 (${book.author || '미상'} · ${book.publisher || '미상'})  |  대상: ${pkg.targetGrade}  |  총 ${pkg.sessionCount}차시`,
      1,
      2,
    ),
  );

  // 프로젝트 개요 박스
  const curriculumLine =
    review?.curriculumLinks && review.curriculumLinks.length > 0
      ? `연계 교과: ${review.curriculumLinks.map((c) => `[${c.subject}] ${c.gradeUnit}`).join(' · ')}`
      : '연계 교과: 국어 · 한 학기 한 권 읽기';

  parts.push(
    buildHwpxTableParagraph(
      ctx,
      [
        [
          {
            colAddr: 0,
            rowAddr: 0,
            width: HWPX_CONTENT_WIDTH,
            height: 3200,
            borderFillIDRef: 5,
            paragraphsXml: [
              buildHwpxTextParagraph(ctx, pkg.overview, 4, 0),
              buildHwpxTextParagraph(ctx, curriculumLine, 4, 5),
            ].join('\n'),
          },
        ],
      ],
      1,
      3200,
    ),
  );

  // 1. 차시별 수업 흐름표
  parts.push(buildHwpxTextParagraph(ctx, `1. 온책읽기 ${pkg.sessionCount}차시 수업 계획표`, 2, 3));
  // 5열 합계 = 50458
  const colW = [3800, 5600, 11000, 22058, 8000];
  const sessionRows: HwpxTableCellSpec[][] = [
    ['차시', '단계', '수업 주제', '학습 목표 및 주요 활동', '준비물'].map((label, cIdx) => ({
      colAddr: cIdx,
      rowAddr: 0,
      width: colW[cIdx],
      height: 1900,
      borderFillIDRef: 3,
      paragraphsXml: buildHwpxTextParagraph(ctx, label, 3, 4),
    })),
    ...pkg.sessions.map((s, idx) => [
      {
        colAddr: 0,
        rowAddr: idx + 1,
        width: colW[0],
        height: 3200,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, `${s.sessionNo}차시`, 3, 8),
      },
      {
        colAddr: 1,
        rowAddr: idx + 1,
        width: colW[1],
        height: 3200,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, s.phase, 3, 4),
      },
      {
        colAddr: 2,
        rowAddr: idx + 1,
        width: colW[2],
        height: 3200,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, s.title, 4, 8),
      },
      {
        colAddr: 3,
        rowAddr: idx + 1,
        width: colW[3],
        height: 3200,
        borderFillIDRef: 2,
        paragraphsXml: [
          buildHwpxTextParagraph(ctx, `[목표] ${s.objective}`, 4, 5),
          buildHwpxTextParagraph(ctx, `[활동] ${s.mainActivity}`, 4, 0),
        ].join('\n'),
      },
      {
        colAddr: 4,
        rowAddr: idx + 1,
        width: colW[4],
        height: 3200,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, s.materials, 4, 5),
      },
    ]),
  ];

  parts.push(
    buildHwpxTableParagraph(
      ctx,
      sessionRows,
      5,
      1900 + pkg.sessions.length * 3200,
    ),
  );

  // 2. 학급 독서 골든벨 퀴즈 (학생 배부용)
  parts.push(buildHwpxTextParagraph(ctx, '2. 학급 독서 골든벨 퀴즈 (학생 활동용)', 2, 3));
  pkg.quizItems.forEach((q, idx) => {
    const tag = q.type === 'OX' ? '[O/X]' : '[객관식]';
    parts.push(buildHwpxTextParagraph(ctx, `${idx + 1}. ${tag} ${q.question}`, 0, 8));
    if (q.type === 'OX') {
      parts.push(buildHwpxTextParagraph(ctx, '    정답 표시:   (   O   )    /    (   X   )', 0, 0));
    } else if (q.options && q.options.length > 0) {
      parts.push(buildHwpxTextParagraph(ctx, `    ${q.options.join('   ')}`, 0, 0));
    }
  });

  // 3. 교사용 정답 및 해설표
  parts.push(buildHwpxTextParagraph(ctx, '3. 교사용 퀴즈 정답 및 해설', 2, 3));
  const ansColW = [4200, 12258, 34000];
  const ansRows: HwpxTableCellSpec[][] = [
    ['문항', '정답', '지도 해설'].map((label, cIdx) => ({
      colAddr: cIdx,
      rowAddr: 0,
      width: ansColW[cIdx],
      height: 1800,
      borderFillIDRef: 3,
      paragraphsXml: buildHwpxTextParagraph(ctx, label, 3, 4),
    })),
    ...pkg.quizItems.map((q, idx) => [
      {
        colAddr: 0,
        rowAddr: idx + 1,
        width: ansColW[0],
        height: 2000,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, `${idx + 1}번`, 3, 8),
      },
      {
        colAddr: 1,
        rowAddr: idx + 1,
        width: ansColW[1],
        height: 2000,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, q.answer, 4, 4),
      },
      {
        colAddr: 2,
        rowAddr: idx + 1,
        width: ansColW[2],
        height: 2000,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, q.explanation || '-', 4, 0),
      },
    ]),
  ];

  parts.push(
    buildHwpxTableParagraph(ctx, ansRows, 3, 1800 + pkg.quizItems.length * 2000),
  );

  return wrapHwpxSectionXml(parts);
}

/**
 * A4 학급 독서 빙고판 (3x3 / 4x4) section0.xml
 */
export function buildReadingBingoSectionXml(
  book: BookInputRow,
  pkg: OneBookPackage,
): string {
  const ctx = createHwpxXmlContext();
  const parts: string[] = [buildHwpxSectionOpeningPara(ctx)];
  const size = pkg.bingoBoard.size;

  parts.push(buildHwpxTextParagraph(ctx, pkg.bingoBoard.title, 1, 1));
  parts.push(
    buildHwpxTextParagraph(
      ctx,
      `도서: 『${book.title}』 (${book.author || '미상'})  |  학년: ____  반: ____  이름: ____________`,
      1,
      2,
    ),
  );

  // 활동 안내 박스
  parts.push(
    buildHwpxTableParagraph(
      ctx,
      [
        [
          {
            colAddr: 0,
            rowAddr: 0,
            width: HWPX_CONTENT_WIDTH,
            height: 2600,
            borderFillIDRef: 5,
            paragraphsXml: buildHwpxTextParagraph(ctx, `활동 안내: ${pkg.bingoBoard.instruction}`, 4, 0),
          },
        ],
      ],
      1,
      2600,
    ),
  );

  // 정사각형 빙고 보드 표
  const cellW = Math.floor(HWPX_CONTENT_WIDTH / size);
  const lastCellW = HWPX_CONTENT_WIDTH - cellW * (size - 1);
  const cellH = size === 3 ? 14500 : 11200;

  const bingoRows: HwpxTableCellSpec[][] = [];
  for (let r = 0; r < size; r++) {
    const rowCells: HwpxTableCellSpec[] = [];
    for (let c = 0; c < size; c++) {
      const idx = r * size + c;
      const cellText = pkg.bingoBoard.cells[idx] ?? `독서 미션 ${idx + 1}`;
      rowCells.push({
        colAddr: c,
        rowAddr: r,
        width: c === size - 1 ? lastCellW : cellW,
        height: cellH,
        borderFillIDRef: 4,
        paragraphsXml: [
          buildHwpxTextParagraph(ctx, `${idx + 1}.`, 3, 4),
          buildHwpxTextParagraph(ctx, cellText, 3, size === 3 ? 7 : 8),
          buildHwpxTextParagraph(ctx, '□ 완료 확인', 3, 5),
        ].join('\n'),
      });
    }
    bingoRows.push(rowCells);
  }

  parts.push(buildHwpxTableParagraph(ctx, bingoRows, size, cellH * size));

  parts.push(
    buildHwpxTextParagraph(
      ctx,
      '★ 가장 재미있었던 빙고 미션과 느낀 점을 한 줄로 적어 보세요:',
      2,
      3,
    ),
  );
  parts.push(
    buildHwpxTableParagraph(
      ctx,
      [
        [
          {
            colAddr: 0,
            rowAddr: 0,
            width: HWPX_CONTENT_WIDTH,
            height: 4500,
            borderFillIDRef: 4,
            paragraphsXml: buildHwpxTextParagraph(ctx, '', 4, 0),
          },
        ],
      ],
      1,
      4500,
    ),
  );

  return wrapHwpxSectionXml(parts);
}

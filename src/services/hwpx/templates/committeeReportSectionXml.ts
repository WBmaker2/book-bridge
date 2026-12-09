import type {
  BookInputRow,
  BookReviewResult,
  BudgetSettings,
  CommitteeDecision,
} from '../../../types/bookBridge';
import { calculateCommitteeBudget } from '../../committee/budgetCalculator';
import { resolveBookKdc } from '../../kdc/kdcClassifier';
import {
  buildHwpxSectionOpeningPara,
  buildHwpxTableParagraph,
  buildHwpxTextParagraph,
  createHwpxXmlContext,
  HWPX_CONTENT_WIDTH,
  wrapHwpxSectionXml,
  type HwpxTableCellSpec,
} from '../hwpxPackager';

function formatWon(amount: number): string {
  return `${amount.toLocaleString('ko-KR')}원`;
}

/**
 * 공문 첨부용 도서선정위원회 심의서 · 결과보고서 section0.xml 생성
 */
export function buildCommitteeReportSectionXml(
  books: BookInputRow[],
  reviews: Record<string, BookReviewResult>,
  decisions: Record<string, CommitteeDecision>,
  settings: BudgetSettings,
): string {
  const ctx = createHwpxXmlContext();
  const budget = calculateCommitteeBudget(books, reviews, decisions, settings);

  const uniqueBooks = books.filter((b) => b.duplicateStatus === 'UNIQUE');
  const dupOwned = books.filter((b) => b.duplicateStatus === 'OWNED_DUP');
  const dupInList = books.filter((b) => b.duplicateStatus === 'IN_LIST_DUP');
  const excludedUnique = uniqueBooks.filter((b) => !decisions[b.id]?.selected);

  const parts: string[] = [buildHwpxSectionOpeningPara(ctx)];

  // 문서 제목
  parts.push(buildHwpxTextParagraph(ctx, '도서선정위원회 신간 도서 심의 결과보고서', 1, 1));
  parts.push(
    buildHwpxTextParagraph(
      ctx,
      `${settings.schoolName || '학교 도서관'}  |  회의일: ${settings.meetingDate || '-'}  |  작성: BookBridge`,
      1,
      2,
    ),
  );

  // 1. 회의 및 예산 집행 개요 표
  parts.push(buildHwpxTextParagraph(ctx, '1. 심의 개요 및 예산 집행 요약', 2, 3));
  const labelW = 10800;
  const valW = Math.floor((HWPX_CONTENT_WIDTH - labelW * 2) / 2);
  const lastValW = HWPX_CONTENT_WIDTH - labelW * 2 - valW;
  const rowH = 2200;

  const metaRows: HwpxTableCellSpec[][] = [
    [
      {
        colAddr: 0,
        rowAddr: 0,
        width: labelW,
        height: rowH,
        borderFillIDRef: 3,
        paragraphsXml: buildHwpxTextParagraph(ctx, '학교(도서관)명', 3, 4),
      },
      {
        colAddr: 1,
        rowAddr: 0,
        width: valW,
        height: rowH,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, settings.schoolName || '-', 4, 0),
      },
      {
        colAddr: 2,
        rowAddr: 0,
        width: labelW,
        height: rowH,
        borderFillIDRef: 3,
        paragraphsXml: buildHwpxTextParagraph(ctx, '심의 일자', 3, 4),
      },
      {
        colAddr: 3,
        rowAddr: 0,
        width: lastValW,
        height: rowH,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, settings.meetingDate || '-', 4, 0),
      },
    ],
    [
      {
        colAddr: 0,
        rowAddr: 1,
        width: labelW,
        height: rowH,
        borderFillIDRef: 3,
        paragraphsXml: buildHwpxTextParagraph(ctx, '위원장 / 담당', 3, 4),
      },
      {
        colAddr: 1,
        rowAddr: 1,
        width: valW,
        height: rowH,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, settings.committeeChair || '-', 4, 0),
      },
      {
        colAddr: 2,
        rowAddr: 1,
        width: labelW,
        height: rowH,
        borderFillIDRef: 3,
        paragraphsXml: buildHwpxTextParagraph(ctx, '목표 구입 예산', 3, 4),
      },
      {
        colAddr: 3,
        rowAddr: 1,
        width: lastValW,
        height: rowH,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, formatWon(budget.targetBudget), 4, 8),
      },
    ],
    [
      {
        colAddr: 0,
        rowAddr: 2,
        width: labelW,
        height: rowH,
        borderFillIDRef: 3,
        paragraphsXml: buildHwpxTextParagraph(ctx, '선정 확정 규모', 3, 4),
      },
      {
        colAddr: 1,
        rowAddr: 2,
        width: valW,
        height: rowH,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(
          ctx,
          `${budget.selectedTitleCount}종 / 총 ${budget.totalCopyCount}권`,
          4,
          8,
        ),
      },
      {
        colAddr: 2,
        rowAddr: 2,
        width: labelW,
        height: rowH,
        borderFillIDRef: 3,
        paragraphsXml: buildHwpxTextParagraph(
          ctx,
          `실구입액 (${budget.discountRatePercent}% 할인)`,
          3,
          4,
        ),
      },
      {
        colAddr: 3,
        rowAddr: 2,
        width: lastValW,
        height: rowH,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(
          ctx,
          `${formatWon(budget.discountedTotal)} (정가 ${formatWon(budget.listPriceTotal)})`,
          4,
          8,
        ),
      },
    ],
    [
      {
        colAddr: 0,
        rowAddr: 3,
        width: labelW,
        height: rowH + 600,
        borderFillIDRef: 3,
        paragraphsXml: buildHwpxTextParagraph(ctx, '선정 심의 기준', 3, 4),
      },
      {
        colAddr: 1,
        rowAddr: 3,
        colSpan: 3,
        width: HWPX_CONTENT_WIDTH - labelW,
        height: rowH + 600,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(
          ctx,
          settings.selectionCriteria || '교육과정 연계성 및 장서 균형 검토',
          4,
          0,
        ),
      },
    ],
  ];

  parts.push(buildHwpxTableParagraph(ctx, metaRows, 4, rowH * 4 + 600));

  // 2. 신청 및 중복 필터 집계 + KDC 주제별 장서 균형 요약
  parts.push(buildHwpxTextParagraph(ctx, '2. 신청 도서 검토 현황 및 KDC 주제별 균형', 2, 3));
  const summaryLines = [
    `• 전체 희망 신청: ${books.length}건  |  기존 소장 중복 제외: ${dupOwned.length}건  |  목록 내 중복 제외: ${dupInList.length}건`,
    `• 신규 심의 대상: ${uniqueBooks.length}종  →  선정 확정: ${budget.selectedTitleCount}종(${budget.totalCopyCount}권)  /  보류·미선정: ${excludedUnique.length}종`,
    `• 예산 집행 현황: 목표 ${formatWon(budget.targetBudget)} 대비 실구입 ${formatWon(budget.discountedTotal)} (${budget.usageRatioPercent}%, 잔액 ${formatWon(budget.remainingBudget)})`,
    budget.kdcBalance.items.length > 0
      ? `• KDC 주제 분포: ${budget.kdcBalance.items.map((i) => `${i.meta.shortLabel} ${i.bookCount}종(${i.ratioPercent}%)`).join(' · ')}`
      : '• KDC 주제 분포: 선정된 도서가 없습니다.',
    budget.kdcBalance.imbalanceWarning ? `• 장서 균형 참고: ${budget.kdcBalance.imbalanceWarning}` : '',
  ].filter(Boolean);

  parts.push(
    buildHwpxTableParagraph(
      ctx,
      [
        [
          {
            colAddr: 0,
            rowAddr: 0,
            width: HWPX_CONTENT_WIDTH,
            height: summaryLines.length * 1600 + 800,
            borderFillIDRef: 5,
            paragraphsXml: summaryLines
              .map((line) => buildHwpxTextParagraph(ctx, line, 4, 0))
              .join('\n'),
          },
        ],
      ],
      1,
      summaryLines.length * 1600 + 800,
    ),
  );

  // 3. 선정 도서 구입 목록 표
  parts.push(
    buildHwpxTextParagraph(
      ctx,
      `3. 선정 확정 도서 구입 내역 (${budget.selectedTitleCount}종 / 총 ${budget.totalCopyCount}권)`,
      2,
      3,
    ),
  );

  // 6열 합계 = 50458
  const colW = [3200, 14800, 7400, 5200, 7400, 12458];
  const headerRow: HwpxTableCellSpec[] = [
    '연번',
    '도서명 / 저자·출판사',
    'KDC · 권장학년',
    '부수',
    '실구입액',
    '연계 교과 · 위원회 메모',
  ].map((label, cIdx) => ({
    colAddr: cIdx,
    rowAddr: 0,
    width: colW[cIdx],
    height: 2000,
    borderFillIDRef: 3,
    paragraphsXml: buildHwpxTextParagraph(ctx, label, 3, 4),
  }));

  const selectedTableRows: HwpxTableCellSpec[][] = [headerRow];

  if (budget.selectedRows.length === 0) {
    selectedTableRows.push([
      {
        colAddr: 0,
        rowAddr: 1,
        colSpan: 6,
        width: HWPX_CONTENT_WIDTH,
        height: 2200,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, '선정된 도서가 없습니다.', 3, 2),
      },
    ]);
  } else {
    budget.selectedRows.forEach((item, idx) => {
      const kdc = resolveBookKdc(item.book, item.review);
      const currText = item.review?.curriculumLinks?.[0]
        ? `[${item.review.curriculumLinks[0].subject}] ${item.review.curriculumLinks[0].gradeUnit}`
        : '-';
      const noteText = item.memo ? `${currText} / 메모: ${item.memo}` : currText;

      const rAddr = idx + 1;
      selectedTableRows.push([
        {
          colAddr: 0,
          rowAddr: rAddr,
          width: colW[0],
          height: 2400,
          borderFillIDRef: 2,
          paragraphsXml: buildHwpxTextParagraph(ctx, String(idx + 1), 3, 0),
        },
        {
          colAddr: 1,
          rowAddr: rAddr,
          width: colW[1],
          height: 2400,
          borderFillIDRef: 2,
          paragraphsXml: buildHwpxTextParagraph(
            ctx,
            `${item.book.title} (${item.book.author || '미상'} · ${item.book.publisher || '미상'})`,
            4,
            0,
          ),
        },
        {
          colAddr: 2,
          rowAddr: rAddr,
          width: colW[2],
          height: 2400,
          borderFillIDRef: 2,
          paragraphsXml: buildHwpxTextParagraph(
            ctx,
            `${kdc.shortLabel} / ${item.review?.recommendedGrades ?? '-'}`,
            3,
            5,
          ),
        },
        {
          colAddr: 3,
          rowAddr: rAddr,
          width: colW[3],
          height: 2400,
          borderFillIDRef: 2,
          paragraphsXml: buildHwpxTextParagraph(ctx, `${item.quantity}권`, 3, 0),
        },
        {
          colAddr: 4,
          rowAddr: rAddr,
          width: colW[4],
          height: 2400,
          borderFillIDRef: 2,
          paragraphsXml: buildHwpxTextParagraph(
            ctx,
            item.unitPrice > 0 ? formatWon(item.discountedSubtotal) : '정가 미기재',
            3,
            0,
          ),
        },
        {
          colAddr: 5,
          rowAddr: rAddr,
          width: colW[5],
          height: 2400,
          borderFillIDRef: 2,
          paragraphsXml: buildHwpxTextParagraph(ctx, noteText, 4, 5),
        },
      ]);
    });
  }

  parts.push(
    buildHwpxTableParagraph(
      ctx,
      selectedTableRows,
      6,
      2000 + Math.max(1, budget.selectedRows.length) * 2400,
    ),
  );

  // 4. 보류 · 중복 제외 도서 및 사유
  const excludedAll = [
    ...excludedUnique.map((b) => ({
      book: b,
      category: reviews[b.id]?.reviewFlag === 'NOT_FOUND' ? '정보 미확인' : '보류/미선정',
      reason:
        decisions[b.id]?.memo ||
        reviews[b.id]?.reviewReason ||
        '도서선정위원회 검토 결과 보류',
    })),
    ...dupOwned.map((b) => ({
      book: b,
      category: '기존 소장 중복',
      reason: b.duplicateReason || '학교 도서관 기소장 도서',
    })),
    ...dupInList.map((b) => ({
      book: b,
      category: '신청 목록 중복',
      reason: b.duplicateReason || '동일 도서 중복 신청',
    })),
  ];

  if (excludedAll.length > 0) {
    parts.push(
      buildHwpxTextParagraph(
        ctx,
        `4. 보류 및 중복 제외 도서 현황 (${excludedAll.length}건)`,
        2,
        3,
      ),
    );
    const exColW = [16000, 9458, 25000];
    const exRows: HwpxTableCellSpec[][] = [
      ['도서명 (저자)', '제외 구분', '제외 · 보류 사유'].map((label, cIdx) => ({
        colAddr: cIdx,
        rowAddr: 0,
        width: exColW[cIdx],
        height: 1900,
        borderFillIDRef: 3,
        paragraphsXml: buildHwpxTextParagraph(ctx, label, 3, 4),
      })),
      ...excludedAll.map((ex, idx) => [
        {
          colAddr: 0,
          rowAddr: idx + 1,
          width: exColW[0],
          height: 2000,
          borderFillIDRef: 2,
          paragraphsXml: buildHwpxTextParagraph(
            ctx,
            `${ex.book.title} (${ex.book.author || '-'})`,
            4,
            0,
          ),
        },
        {
          colAddr: 1,
          rowAddr: idx + 1,
          width: exColW[1],
          height: 2000,
          borderFillIDRef: 2,
          paragraphsXml: buildHwpxTextParagraph(ctx, ex.category, 3, 5),
        },
        {
          colAddr: 2,
          rowAddr: idx + 1,
          width: exColW[2],
          height: 2000,
          borderFillIDRef: 2,
          paragraphsXml: buildHwpxTextParagraph(ctx, ex.reason, 4, 5),
        },
      ]),
    ];

    parts.push(
      buildHwpxTableParagraph(ctx, exRows, 3, 1900 + excludedAll.length * 2000),
    );
  }

  // 5. 도서선정위원회 확인 서명란
  parts.push(buildHwpxTextParagraph(ctx, '위와 같이 신간 도서 선정 심의를 완료하였음을 확인합니다.', 1, 0));
  const sigW = Math.floor(HWPX_CONTENT_WIDTH / 4);
  const sigLastW = HWPX_CONTENT_WIDTH - sigW * 3;
  const sigRows: HwpxTableCellSpec[][] = [
    ['직위', '성명', '서명(날인)', '비고'].map((label, cIdx) => ({
      colAddr: cIdx,
      rowAddr: 0,
      width: cIdx === 3 ? sigLastW : sigW,
      height: 1800,
      borderFillIDRef: 3,
      paragraphsXml: buildHwpxTextParagraph(ctx, label, 3, 4),
    })),
    ...['위원장', '사서교사(담당)', '심의위원', '심의위원'].map((role, idx) => [
      {
        colAddr: 0,
        rowAddr: idx + 1,
        width: sigW,
        height: 2000,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, role, 3, 0),
      },
      {
        colAddr: 1,
        rowAddr: idx + 1,
        width: sigW,
        height: 2000,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(
          ctx,
          idx === 0 ? settings.committeeChair || '' : '',
          3,
          0,
        ),
      },
      {
        colAddr: 2,
        rowAddr: idx + 1,
        width: sigW,
        height: 2000,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, '(인)', 3, 5),
      },
      {
        colAddr: 3,
        rowAddr: idx + 1,
        width: sigLastW,
        height: 2000,
        borderFillIDRef: 2,
        paragraphsXml: buildHwpxTextParagraph(ctx, '', 3, 0),
      },
    ]),
  ];

  parts.push(buildHwpxTableParagraph(ctx, sigRows, 4, 1800 + 4 * 2000));

  return wrapHwpxSectionXml(parts);
}

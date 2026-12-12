import type {
  BookInputRow,
  BookReviewResult,
  BudgetSettings,
  CommitteeDecision,
} from '../../types/bookBridge';
import { buildExcelWorkbookBlob } from '../csv/bookExcelParser';
import { resolveBookKdc } from '../kdc/kdcClassifier';
import { calculateCommitteeBudget } from './budgetCalculator';

/**
 * K-에듀파인 도서 구입 품의 첨부용 2-시트 엑셀 산출기초서(.xlsx) 생성기
 * - Sheet 1: 산출기초서_요약 (기관명, 예산 총괄, 정가/할인 실구입액, KDC 주제별 분포)
 * - Sheet 2: 선정도서_구입내역 (연번, 도서명, 저자, 출판사, ISBN, KDC, 부수, 정가, 정가소계, 할인실구입액, 비고 + 합계 행)
 */
export async function buildEdufineBudgetXlsx(
  books: BookInputRow[],
  reviews: Record<string, BookReviewResult>,
  decisions: Record<string, CommitteeDecision>,
  settings: BudgetSettings,
): Promise<{ filename: string; data: Uint8Array; blob: Blob }> {
  const summary = calculateCommitteeBudget(books, reviews, decisions, settings);

  const summaryRows: string[][] = [
    ['K-에듀파인 신간 도서 구입 산출기초서 (요약)'],
    ['항목', '내용', '비고'],
    ['학교(도서관)명', settings.schoolName || '학교 도서관', ''],
    ['심의 일자', settings.meetingDate || '-', ''],
    ['위원장 / 담당', settings.committeeChair || '-', ''],
    ['목표 구입 예산(원)', String(summary.targetBudget), ''],
    ['선정 종수', `${summary.selectedTitleCount}종`, `총 ${summary.totalCopyCount}권`],
    ['정가 합계(원)', String(summary.listPriceTotal), ''],
    [
      `도서정가제 할인액 (${summary.discountRatePercent}%)`,
      String(summary.discountAmount),
      `할인율 ${summary.discountRatePercent}% 적용`,
    ],
    ['실구입 예정액(원)', String(summary.discountedTotal), `예산 집행률 ${summary.usageRatioPercent}%`],
    ['잔여 예산(원)', String(summary.remainingBudget), summary.isOverBudget ? '예산 초과 확인 필요' : '예산 범위 내'],
    [''],
    ['KDC 주제별 장서 균형', '선정 종수', '비율(%)'],
    ...summary.kdcBalance.items.map((item) => [
      item.meta.shortLabel,
      `${item.bookCount}종 (${item.copyCount}권)`,
      `${item.ratioPercent}%`,
    ]),
  ];

  const detailRows: string[][] = [
    [
      '연번',
      '도서명',
      '저자',
      '출판사',
      'ISBN',
      'KDC분류',
      '구입부수',
      '정가(원)',
      '정가소계(원)',
      `실구입액(${summary.discountRatePercent}%할인)`,
      '연계교과·비고',
    ],
    ...summary.selectedRows.map((row, idx) => {
      const kdc = resolveBookKdc(row.book, row.review);
      const curr = row.review?.curriculumLinks?.[0]
        ? `[${row.review.curriculumLinks[0].subject}] ${row.review.curriculumLinks[0].gradeUnit}`
        : '';
      const note = [curr, row.memo].filter(Boolean).join(' / ');
      return [
        String(idx + 1),
        row.book.title,
        row.book.author || '',
        row.book.publisher || '',
        row.book.isbn || row.book.normalizedIsbn || '',
        kdc.shortLabel,
        String(row.quantity),
        String(row.unitPrice),
        String(row.listSubtotal),
        String(row.discountedSubtotal),
        note,
      ];
    }),
    [
      '합계',
      `${summary.selectedTitleCount}종`,
      '',
      '',
      '',
      '',
      String(summary.totalCopyCount),
      '',
      String(summary.listPriceTotal),
      String(summary.discountedTotal),
      `할인율 ${summary.discountRatePercent}% 적용`,
    ],
  ];

  const built = await buildExcelWorkbookBlob([
    { name: '산출기초서_요약', rows: summaryRows },
    { name: '선정도서_구입내역', rows: detailRows },
  ]);

  const datePart = (settings.meetingDate || new Date().toISOString().slice(0, 10)).replace(
    /[^0-9-]/g,
    '',
  );
  const schoolSafe = (settings.schoolName || '학교도서관')
    .replace(/[\\/:*?"<>|\s]+/g, '_')
    .slice(0, 20);

  return {
    ...built,
    filename: `${schoolSafe}_K에듀파인_도서구입_산출기초서_${datePart}.xlsx`,
  };
}

export async function downloadEdufineBudgetXlsx(
  books: BookInputRow[],
  reviews: Record<string, BookReviewResult>,
  decisions: Record<string, CommitteeDecision>,
  settings: BudgetSettings,
): Promise<string> {
  const out = await buildEdufineBudgetXlsx(books, reviews, decisions, settings);
  const url = URL.createObjectURL(out.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = out.filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return out.filename;
}
